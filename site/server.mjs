import {page,serveIdentity} from './brand.mjs';
import {initializeAlliance,submit,directory,expirePrivateDetails} from './alliance-store.mjs';
import {execFile} from 'node:child_process';
import {stagingDatabase,adminTarget} from './staging-database.mjs';
import {admin} from './admin.mjs';
import {initializeOperations} from './operations.mjs';
import {initializeNotifications,notifyAfterSave} from './order-notifications.mjs';
import {exportOrders} from './export-orders.mjs';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID, timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
const localTest = !process.env.VERCEL && !!process.env.AW_DB;
if (!localTest && !process.env.TURSO_AUTH_TOKEN) throw new Error('Missing staging credential');
const remote = !localTest;
const db=remote ? stagingDatabase() : new DatabaseSync(process.env.AW_DB || 'staging.sqlite');
export const database = () => db;
await initializeAlliance(db);
await db.exec('CREATE TABLE IF NOT EXISTS join_applications(reference TEXT PRIMARY KEY, request_id TEXT UNIQUE, application TEXT NOT NULL)');
if(!(await db.prepare('PRAGMA table_info(join_applications)').all()).some(c=>c.name==='submitted_at')) await db.exec('ALTER TABLE join_applications ADD COLUMN submitted_at TEXT');
if (!(await db.prepare('PRAGMA table_info(join_applications)').all()).some(column => column.name === 'retention_hold')) {
  await db.exec('ALTER TABLE join_applications ADD COLUMN retention_hold INTEGER NOT NULL DEFAULT 0');
}
if (!remote) await db.exec('PRAGMA secure_delete = ON');
const expireApplications = db.prepare(`
  DELETE FROM join_applications
  WHERE retention_hold = 0 AND datetime(submitted_at) <= datetime('now', '-120 days')
`);
async function cleanExpiredApplications() {
  await expireApplications.run();
  await expirePrivateDetails(db);
}
import {unitPrice, catalog, placeOrder} from './journal-orders.mjs';
await db.exec('CREATE TABLE IF NOT EXISTS journal_orders(reference TEXT PRIMARY KEY, request_id TEXT UNIQUE, details TEXT NOT NULL, submitted_at TEXT DEFAULT CURRENT_TIMESTAMP)');
let operationsReady = false;
if (localTest || adminTarget()) {
  try {
    await initializeNotifications(db);
    await initializeOperations(db);
    operationsReady = true;
  } catch {
    // An unavailable administration schema must not take checkout offline.
    console.warn('order_administration_unavailable');
  }
}
if(process.argv[2]==='lookup' && process.argv[3]?.startsWith('AW-ORDER-')){
 console.log(await db.prepare('SELECT reference,details,submitted_at FROM journal_orders WHERE reference=?').get(process.argv[3]) || 'Missing');process.exit();
}
if(process.argv[2]==='lookup'){
 console.log(await db.prepare('SELECT reference,submitted_at,application FROM join_applications WHERE reference=?').get(process.argv[3]) || 'Missing');process.exit();
}
if(process.argv[2]==='export-orders'){await exportOrders(db,process.argv[3]);process.exit()}
const rates=new Map();
setInterval(()=>rates.clear(),60000).unref();
export default async function handler(req,res){
 const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 try{
 const url = new URL(req.url, 'https://localhost');
 if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
   if (!operationsReady) return reply(503,{});
   return await admin(db,req,res,url);
 }
 req.url = req.url.split('?')[0];
 if(req.method === 'GET' && req.url === '/api/alliance/directory') return reply(200,await directory(db));
 if(req.method==='GET' && req.url==='/api/journal/catalog') return reply(200,await catalog(db));
 if(serveIdentity(req,res))return;
 const pages={'/':'home.html','/join':'join.html','/journal':'journal.html','/order':'order.html','/alliance':'alliance.html','/privacy-en':'privacy-en.html','/privacy-ar':'privacy-ar.html'};
 const template=Object.hasOwn(pages,req.url)?pages[req.url]:/^\/philosophy\/(mindset|mind|body|spirit|code)$/.test(req.url)?'philosophy.html':null;
 if(['GET','HEAD'].includes(req.method) && template){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   if(req.method==='HEAD') return res.end();
   let html=page(template,req.url);
   if(template==='journal.html' || template==='home.html'){
     res.setHeader('Cache-Control','no-store');
     const offer=await catalog(db);
     const active=offer.promotionalRemaining>0;
     const price=(unitPrice-(active ? offer.discountPerUnit : 0)).toLocaleString('en-US');
     html=html.replaceAll('__JOURNAL_PRICE_EN__',price+' DZD'+(active?' · 30% off the first 30 journals':''))
              .replaceAll('__JOURNAL_PRICE_AR__',price+' دج'+(active?' · خصم 30٪ على أول 30 دفترًا':''));
   }
   return res.end(html);
 }
 const assets = {'/destination-picker.js':'destination-picker.js','/checkout.js':'checkout.js','/app.js':'app.js','/dock.js':'dock.js','/alliance.js':'alliance.js','/aw.css':'aw.css'};
 if(req.method === 'GET' && Object.hasOwn(assets,req.url)) {
   const file=assets[req.url];
   res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8');
   return res.end(readFileSync(new URL(file,import.meta.url)));
 }
 if (req.method === 'GET' && req.url === '/api/retention') {
   const secret = process.env.CRON_SECRET;
   const received = Buffer.from(req.headers.authorization || '');
   const expected = Buffer.from('Bearer ' + (secret || ''));
   if (process.env.VERCEL_ENV !== 'production' || !secret ||
       received.length !== expected.length || !timingSafeEqual(received, expected)) {
     return reply(401, {});
   }
   await cleanExpiredApplications();
   return reply(200, {ok: true});
 }
 if(req.method==='GET' && /^\/photos\/(?:shield\.png|journal-share\.jpg|[1-5]\.webp)$/.test(req.url)){
   res.setHeader('Content-Type',req.url.endsWith('.png')?'image/png':req.url.endsWith('.jpg')?'image/jpeg':'image/webp');
   return res.end(readFileSync(new URL('.'+req.url,import.meta.url)));
 }
 if(req.method!=='POST'||!['/api/join','/api/orders','/api/alliance'].includes(req.url))return reply(404,{});
 if(!req.headers['content-type']?.startsWith('application/json'))return reply(415,{});
 const ip=req.socket.remoteAddress,n=rates.get(ip)||0;rates.set(ip,n+1);if(n>=40)return reply(429,{});
 let body='';for await(const part of req){body+=part;if(body.length>8192)return reply(413,{})}
 let d;try{d=JSON.parse(body)}catch{return reply(400,{})}
 if(!d||typeof d!=='object')return reply(400,{});
 if(req.url==='/api/alliance') return await submit(db,d,reply);
 const str=k=>typeof d[k]==='string'?d[k].trim():'';
 const name=str('name'),topic=str('topic'),phone=str('phone').replace(/[ ()-]/g,'').replace(/^0/,'+213');
 if(req.url==='/api/orders') return await placeOrder(db,d,reply,operationsReady ? notifyAfterSave : null);
 const checks={name:name.length<=120&&/^[\p{L}][\p{L}\p{M} .’ʼ'-]*$/u.test(name),age:Number.isSafeInteger(d.age)&&d.age>=0,phone:/^\+213(?:[567]\d{8}|[1-4]\d{7})$/.test(phone),wilaya:Number.isInteger(d.wilaya)&&d.wilaya>=1&&d.wilaya<=69,topic:topic.length>0&&topic.length<=500,agree:d.agree===true};
 const errors=Object.keys(checks).filter(k=>!checks[k]);if(errors.length)return reply(422,{errors});
 if(!/^[a-f0-9-]{36}$/i.test(str('key')))return reply(400,{});
 const data=JSON.stringify({name,age:d.age,phone,wilaya:d.wilaya,topic,agree:true});
 const reference='AW-JOIN-'+randomUUID().toUpperCase();
 await db.prepare('INSERT INTO join_applications(reference,request_id,application,submitted_at) VALUES(?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(request_id) DO NOTHING').run(reference,d.key,data);
 const row=await db.prepare('SELECT * FROM join_applications WHERE request_id=?').get(d.key);
 return row.application===data?reply(200,{reference:row.reference}):reply(409,{});
 }catch{return reply(503,{})}
}
