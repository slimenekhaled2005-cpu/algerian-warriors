import assert from 'node:assert/strict';
import {test, after} from 'node:test';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {adminTarget} from '../staging-database.mjs';
import {initializeNotifications,dispatchOne} from '../order-notifications.mjs';
import {initializeOperations} from '../operations.mjs';
import {catalog,placeOrder} from '../journal-orders.mjs';

for (const k of Object.keys(process.env)) {
  if (/^(VERCEL|TELEGRAM_|TURSO_|CRON_SECRET|AW_ENABLE_PRODUCTION_ADMIN)/.test(k)) delete process.env[k];
}
process.env.AW_DB=':memory:';
const host = 'aw-warriors-staging-fixture.vercel.app';
const settings = {VERCEL_ENV:'preview',VERCEL_URL:host,TELEGRAM_CHAT_ID:'12345',TELEGRAM_BOT_TOKEN:'fake-for-tests'};
Object.assign(process.env,settings);
const messages = [];
let mode = 'ok';
globalThis.fetch = async (url, options) => {
  assert.equal(url,'https://api.telegram.org/botfake-for-tests/sendMessage');
  const {text,chat_id} = JSON.parse(options.body);
  assert.equal(chat_id,'12345');
  messages.push(text);
  if (mode==='offline') throw new Error('Simulated outage');
  if (mode==='rate') return Response.json({ok:false,error_code:429,parameters:{retry_after:90}},{status:429});
  if (mode==='rejected') return Response.json({ok:false,error_code:403},{status:403});
  return Response.json({ok:true,result:{message_id:messages.length,chat:{id:12345,type:'private'}}});
};
const {default:handler}=await import('../api/index.mjs');
const {database}=await import('../server.mjs');
const db=database();
after(()=>db.close());

function fixture(overrides={}) {
  return {key:randomUUID(),name:'Synthetic <customer>',phone:'0500000000',wilaya:1,
    communeCode:'0101',method:'desk',quantity:1,quotedDiscountUnits:1,...overrides};
}
async function request(url,body,headers={}) {
  const form=url.startsWith('/admin/');
  const req=Readable.from(body ? [form?new URLSearchParams(body).toString():JSON.stringify(body)] : []);
  Object.assign(req,{url,method:body?'POST':'GET',socket:{remoteAddress:'fixture',encrypted:true},
    headers:{host,origin:'https://'+host,'sec-fetch-site':'same-origin',
      'content-type':form?'application/x-www-form-urlencoded':'application/json',...headers}});
  const r={status:200,headers:{},body:'',
    setHeader(k,v){this.headers[k.toLowerCase()]=v;},
    writeHead(n,h={}){this.status=n;for (const [k,v] of Object.entries(h))this.setHeader(k,v);},
    end(v=''){this.body=String(v);}};
  await handler(req,r);
  return r;
}
const order = data=>request('/api/orders',data);
const outbox = ref=>db.prepare('SELECT * FROM journal_notification_outbox WHERE reference=?').get(ref);
const saved = ref=>db.prepare('SELECT * FROM journal_orders WHERE reference=?').get(ref);
const old = 'AW-ORDER-OLD';
const data=fixture();
let reference,sessionCookie,csrf;
test('Only staging previews and explicitly enabled, pinned production qualify',()=>{
  assert.equal(adminTarget(settings),'preview');
  assert.equal(adminTarget({...settings,VERCEL_URL:'algerian-warriors-test.vercel.app'}),null);
  const prod={VERCEL_ENV:'production',VERCEL_URL:'algerian-warriors-fixture.vercel.app',
    TURSO_DATABASE_URL:'libsql://awproduction-solomon-aw.aws-eu-central-1.turso.io'};
  assert.equal(adminTarget(prod),null);
  prod.AW_ENABLE_PRODUCTION_ADMIN='true';
  assert.equal(adminTarget(prod),'production');
  assert.equal(adminTarget({...prod,TURSO_DATABASE_URL:'libsql://awstaging-solomon-aw.aws-eu-central-1.turso.io'}),null);
});
test('Storefront routes and the checkout contract remain available',async()=>{
  for (const path of ['/','/about','/journal','/order','/checkout.js','/dock.js','/aw.css','/home.js','/home.css','/privacy-en','/privacy-ar','/join','/alliance','/philosophy/mind']) {
    const res=await request(path);
    assert.equal(res.status,200,path);
    assert.doesNotMatch(res.body,/__JOURNAL_PRICE_|__STOCK_/);
  }
  const c=JSON.parse((await request('/api/journal/catalog')).body);
  assert.deepEqual([c.unitPrice,c.discountPerUnit,c.remaining,c.maximum],[2500,750,31,1]);
  assert.equal((await order(fixture({quantity:2}))).status,422);
  assert.equal((await order(fixture({extra:true}))).status,422);
  assert.equal((await order(fixture({quotedDiscountUnits:0}))).status,409);
  assert.equal(messages.length,0);
});
test('Historical orders and pending messages survive initialization, checkout and replay untouched',async()=>{
  const legacy=fixture();
  db.prepare('INSERT INTO journal_orders(reference,request_id,details) VALUES(?,?,?)').run(old,legacy.key,JSON.stringify({quantity:1}));
  const snapshot=outbox(old);
  await initializeNotifications(db);
  await initializeOperations(db);
  const res=await order(data);
  assert.equal(res.status,200);
  const receipt=JSON.parse(res.body);
  reference=receipt.reference;
  assert.equal(receipt.total,receipt.unitPrice-receipt.discount+receipt.deliveryFee);
  assert.equal(outbox(reference).state,'sent');
  assert.equal(outbox(reference).attempts,1);
  assert.match(messages[0],/TEST ORDER/);
  assert.match(messages[0],new RegExp('/admin/order\\?ref='+reference));
  assert.doesNotMatch(messages[0],/customer|500000000|fake-for-tests/);
  assert.equal((await order(data)).body,res.body);
  assert.equal((await order({...data,name:'changed'})).status,409);
  assert.equal(await dispatchOne(db,''),false);
  assert.equal(await dispatchOne(db),false);
  assert.equal(messages.length,1);
  assert.deepEqual(outbox(old),snapshot);
});
test('Telegram failure still saves the order once and never flushes the old queue',async()=>{
  for(const [failure,state] of [['offline','uncertain'],['rate','pending'],['rejected','failed'],['unconfigured','pending']]){
    mode=failure;
    if (mode==='unconfigured') delete process.env.TELEGRAM_BOT_TOKEN;
    const f=fixture();
    const output=await order(f);
    assert.equal(output.status,200);
    const ref=JSON.parse(output.body).reference;
    assert.equal(saved(ref).request_id,f.key);
    assert.equal(outbox(ref).state,state);
    assert.equal(outbox(ref).attempts,1);
    assert.equal((await order(f)).body,output.body);
    assert.equal(outbox(ref).attempts,1);
    assert.equal(outbox(old).attempts,0);
  }
  Object.assign(process.env,settings);
  mode='ok';
});
test('An exception in the notification worker cannot roll back an accepted order',async()=>{
  const row=await placeOrder(db,fixture(),(status,r)=>({status,...r}),async()=>{throw Error('Worker down')});
  assert.equal(row.status,200);
  assert.ok(saved(row.reference));
  assert.equal(outbox(row.reference).state,'pending');
});
test('Overlapping checkout requests with the same key create just one message',async()=>{
  const f=fixture(), before=messages.length;
  const [a,b]=await Promise.all([order(f),order(f)]);
  assert.equal(a.status,200);
  assert.equal(a.body,b.body);
  assert.equal(messages.length,before+1);
  assert.equal(outbox(old).attempts,0);
});
test('Admin routes require a session and sign-in rejects cross-origin requests',async()=>{
  for (const path of ['/admin/orders','/admin/order?ref='+reference,'/admin/shipments.csv','/admin/notifications']){
    const res=await request(path);
    assert.equal(res.status,401);
    assert.equal(res.headers['cache-control'],'private, no-store');
    assert.doesNotMatch(res.body,/Synthetic|500000000/);
  }
  assert.equal((await request('/admin/style.css')).status,200);
  assert.equal((await request('/admin/login',{}, {origin:'https://other.invalid'})).status,403);
  assert.equal((await request('/admin/retry',{reference:old,confirm:'yes'})).status,403);
  assert.equal(outbox(old).attempts,0);
});
test('Private Telegram OTP, single use, session cookie and direct order link',async()=>{
  const login=await request('/admin/login',{reference});
  assert.equal(login.status,303);
  assert.match(login.headers['set-cookie'],/Secure; HttpOnly; SameSite=Strict/);
  const challenge=login.headers['set-cookie'].split(';')[0];
  const code=messages.at(-1).match(/Code: (\d{8})/)[1];
  assert.equal((await request('/admin/login',{})).status,429);
  assert.equal((await request('/admin/verify',{code:'00000000'},{cookie:challenge})).status,401);
  const verify=await request('/admin/verify',{code,reference},{cookie:challenge});
  assert.equal(verify.status,303);
  assert.equal(verify.headers.location,'/admin/order?ref='+reference);
  assert.equal((await request('/admin/verify',{code},{cookie:challenge})).status,401);
  sessionCookie=verify.headers['set-cookie'][0].split(';')[0];
  const page=await request(verify.headers.location,undefined,{cookie:sessionCookie});
  assert.equal(page.status,200);
  assert.match(page.body,/Synthetic &lt;customer&gt;/);
  assert.doesNotMatch(page.body,/<customer>/);
  csrf=page.body.match(/name="csrf" value="([a-f0-9]{64})"/)[1];
});
test('Dashboard, payment and logistics views work; stock is read-only',async()=>{
  const h={cookie:sessionCookie};
  for(const path of ['overview','orders','inventory','logistics','finances','notifications','settings','shipments.csv','print?ref='+reference]) {
    const res=await request('/admin/'+path,undefined,h);
    assert.equal(res.status,200,path);
    if(path==='inventory') assert.doesNotMatch(res.body,/\/admin\/adjust/);
    if(path==='notifications') assert.match(res.body,/Confirm this order only/);
  }
  const stock=(await catalog(db)).remaining;
  const update={reference,operation:randomUUID(),status:'CANCELLED',version:'0',
    paid:'Uncollected',note:'Synthetic',tracking:'',carrier:'',cost:'',csrf};
  assert.equal((await request('/admin/update',{...update,csrf:'incorrect'},h)).status,403);
  assert.equal((await request('/admin/update',update,h)).status,303);
  assert.equal((await request('/admin/update',update,h)).status,409);
  assert.equal((await request('/admin/adjust',{csrf,delta:1,reason:'test'},h)).status,409);
  assert.equal((await catalog(db)).remaining,stock);
  assert.equal((await order(data)).status,200);
  assert.equal(outbox(reference).attempts,1);
});
test('Only an authenticated, confirmed, reference-specific retry can send a due row',async()=>{
  const h={cookie:sessionCookie};
  const before=messages.length;
  const ref=db.prepare("SELECT reference FROM journal_notification_outbox WHERE state='pending' AND reference<>? AND due=0").get(old).reference;
  assert.equal((await request('/admin/retry',{csrf,reference:ref},h)).status,409);
  assert.equal((await request('/admin/retry',{csrf,reference:ref,confirm:'yes'},h)).status,303);
  assert.equal((await request('/admin/retry',{csrf,reference:ref,confirm:'yes'},h)).status,303);
  assert.equal(messages.length,before+1);
  assert.equal(outbox(ref).state,'sent');
  assert.equal(outbox(old).attempts,0);
  assert.equal((await request('/admin/logout',{csrf},h)).status,303);
  assert.equal((await request('/admin/orders',undefined,h)).status,401);
});
test('Separation between legacy orders, offer exhaustion and final capacity',async()=>{
  const db2=new DatabaseSync(':memory:');
  try {
    db2.exec('CREATE TABLE journal_orders(reference TEXT PRIMARY KEY, request_id TEXT UNIQUE, details TEXT, submitted_at TEXT DEFAULT CURRENT_TIMESTAMP)');
    const reply=(code,payload)=>({code,...payload});
    const first=fixture();
    const legacy=await placeOrder(db2,first,reply,null);
    await initializeNotifications(db2);
    assert.equal(db2.prepare('SELECT count(*) n FROM journal_notification_outbox').get().n,0);
    db2.prepare("INSERT INTO journal_notification_outbox(reference) VALUES(?)").run(legacy.reference);
    let notified=0;
    const notify=()=>{notified++};
    assert.deepEqual(await placeOrder(db2,first,reply,notify),legacy);
    assert.equal(notified,0);
    for(let i=1;i<30;i++) assert.equal((await placeOrder(db2,fixture(),reply,null)).discount,750);
    assert.equal((await catalog(db2)).remaining,1);
    assert.equal((await catalog(db2)).promotionalRemaining,0);
    assert.equal((await placeOrder(db2,fixture(),reply,null)).code,409);
    const final=await placeOrder(db2,fixture({quotedDiscountUnits:0}),reply,null);
    assert.equal(final.discount,0);
    assert.equal(final.unitPrice,2500);
    assert.equal((await catalog(db2)).maximum,0);
    assert.equal((await placeOrder(db2,fixture({quotedDiscountUnits:0}),reply,null)).code,409);
    assert.equal(db2.prepare('SELECT count(*) n FROM journal_orders').get().n,31);
  } finally {db2.close()}
});
