import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {beginLogin,finishLogin,session,logout} from '../site/admin-auth.mjs';
import {catalog,placeOrder} from '../site/journal-orders.mjs';
import {initializeNotifications} from '../site/order-notifications.mjs';
import {initializeOperations,inventoryQuery,updateOrder,adjustStock,csv} from '../site/operations.mjs';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE journal_orders(reference TEXT PRIMARY KEY,request_id TEXT UNIQUE,details TEXT NOT NULL,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP)');
await initializeNotifications(db);await initializeOperations(db);await initializeOperations(db);
delete process.env.TELEGRAM_BOT_TOKEN;
const data={name:'Synthetic',phone:'0500000000',wilaya:1,communeCode:'0101',method:'desk',quantity:1,quotedDiscountUnits:1};
const order=(changes={})=>placeOrder(db,{...data,key:randomUUID(),...changes},(code,body)=>({code,...body}));
assert.equal((await order({communeCode:'9999'})).code,422);
assert.equal((await order({deliveryFee:0})).code,422);
const {reference}=await order();let version=0;
const change=async(status,extra={})=>{
  const ok=await updateOrder(db,{reference,operation:randomUUID(),version,status,paid:0,carrier:null,cost:null,note:'',tracking:'',...extra});
  if(ok)version=db.prepare('SELECT version FROM aw_orders WHERE reference=?').get(reference).version;
  return ok;
};
assert.ok(!await change('COMPLETED'));assert.ok(await change('CONTACTED'));assert.ok(await change('CONFIRMED'));
assert.ok(await change('READY TO SHIP'));assert.ok(!await change('SHIPPED'));
assert.ok(await change('SHIPPED',{tracking:'QA123'}));
assert.ok(await change('DELIVERED',{tracking:'QA123'}));
assert.ok(!await change('COMPLETED'));assert.ok(await change('COMPLETED',{paid:1,tracking:'QA123',carrier:980,cost:700}));
assert.equal(db.prepare(inventoryQuery).get().sold,1);
const other=await order();const cancel={reference:other.reference,operation:randomUUID(),version:0,status:'CANCELLED',paid:0,carrier:null,cost:null,note:'',tracking:''};
assert.ok(await updateOrder(db,cancel));assert.ok(!await updateOrder(db,cancel));
assert.equal((await catalog(db)).remaining,30);assert.equal((await catalog(db)).promotionalRemaining,28);
const adjust={operation:randomUUID(),delta:-29,reason:'Fixture allocation'};
assert.ok(await adjustStock(db,adjust));assert.ok(!await adjustStock(db,adjust));
assert.ok(!await adjustStock(db,{...adjust,operation:randomUUID(),delta:-2}));
const pair=await Promise.all([order(),order()]);assert.deepEqual(pair.map(x=>x.code).sort(),[200,409]);
assert.equal((await catalog(db)).remaining,0);
assert.ok(await adjustStock(db,{operation:randomUUID(),delta:40,reason:'Restock'}));
for(let i=3;i<30;i++) assert.equal((await order()).code,200);
assert.equal((await order()).code,409);assert.equal((await order({quotedDiscountUnits:0})).discount,0);
assert.ok(csv([['=2+2','+2135','a"b']]).includes('"\'=2+2","\'+2135","a""b"'));
const env={TELEGRAM_CHAT_ID:'1',TELEGRAM_BOT_TOKEN:randomUUID()};
let code,cookies;const res={setHeader:(_,v)=>cookies=v};
const send=async(_,init)=>{code=JSON.parse(init.body).text.match(/Code: (\d{8})/)[1];return Response.json({ok:true,result:{chat:{type:'private',id:1}}})};
assert.equal(await beginLogin(db,res,env,send),200);
assert.equal(await beginLogin(db,res,env,send),429);
const req={headers:{cookie:cookies.split(';')[0]}};
assert.equal(await finishLogin(db,req,res,'00000000',env),false);
assert.equal(await finishLogin(db,req,res,code,env),true);
assert.equal(await finishLogin(db,req,res,code,env),false);
const auth={headers:{cookie:cookies[0].split(';')[0]}};
const s=await session(db,auth);assert.ok(s);
assert.equal(await session(db,{headers:{}}),null);
db.exec('UPDATE aw_sessions SET expires=0');assert.equal(await session(db,auth),undefined);
await logout(db,res,s);assert.equal(db.prepare('SELECT COUNT(*) n FROM aw_sessions').get().n,0);
console.log('PASS: workflow, settlement, idempotent restoration, concurrent last unit, first 30 allocation, tariff validation, CSV, auth, throttling and session expiry');

const {admin}=await import('../site/admin.mjs');
const {createHash}=await import('node:crypto');
const testKey='a'.repeat(64), testDigest=createHash('sha256').update(testKey).digest('hex');
db.prepare('INSERT INTO aw_sessions(digest,csrf,expires) VALUES(?,?,unixepoch()+3600)').run(testDigest,'fixture-csrf');
async function checkPage(path,headers={},method='GET') {
 const result={headers:{}};
 const response={setHeader(k,v){result.headers[k]=v},writeHead(code,h){result.code=code;Object.assign(result.headers,h)},end(body=''){result.body=body}};
 await admin(db,{method,headers,socket:{encrypted:true}},response,new URL(path,'https://example.test'));
 return result;
}
const guest=await checkPage('/admin/overview');
assert.equal(guest.code,200);assert.match(guest.body,/Administrator sign-in/);assert.doesNotMatch(guest.body,/Synthetic/);
const guestOrders=await checkPage('/admin/orders');assert.equal(guestOrders.code,401);assert.doesNotMatch(guestOrders.body,/Synthetic/);
assert.equal(guest.headers['X-Frame-Options'],'DENY');assert.match(guest.headers['Cache-Control'],/no-store/);
const sessionHeaders={cookie:'__Host-aw-session='+testKey};
for(const section of ['overview','orders','inventory','finances','logistics','notifications','settings']){
 const p=await checkPage('/admin/'+section,sessionHeaders);assert.equal(p.code,200);assert.match(p.body,/AW — COMMAND CENTER/);
 if(section==='inventory')assert.match(p.body,/Latest inventory movements/);
 if(section==='orders')assert.match(p.body,/Synthetic/);
}
for(const route of ['/admin/verify','/admin/login','/admin/verify?ref=https%3A%2F%2Fexample.org']){
 const p=await checkPage(route,sessionHeaders);assert.equal(p.code,303);assert.equal(p.headers.Location,'/admin/overview');
}
const deep=await checkPage('/admin/verify?ref='+encodeURIComponent(reference),sessionHeaders);
assert.equal(deep.code,303);assert.equal(deep.headers.Location,'/admin/order?ref='+encodeURIComponent(reference));
assert.equal((await checkPage('/admin/overview/',sessionHeaders)).code,200);
assert.match((await checkPage('/admin/verify')).body,/Verify sign-in/);
const denied=await checkPage('/admin/adjust',{host:'example.test',origin:'https://other.test','sec-fetch-site':'cross-site','content-type':'application/x-www-form-urlencoded'},'POST');
assert.equal(denied.code,403);
console.log('AW-TECH-003 PASS: authenticated redirects, safe deep links, all admin pages, unauthenticated denial, CSRF and inventory fixtures');
