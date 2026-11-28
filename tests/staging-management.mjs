// Explicit Preview build verification. Uses the checkout and a single synthetic AW order.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {stagingDatabase} from '../site/staging-database.mjs';
import {initializeOperations,updateOrder} from '../site/operations.mjs';
import {initializeNotifications} from '../site/order-notifications.mjs';
import {placeOrder,catalog} from '../site/journal-orders.mjs';
assert.equal(process.env.VERCEL_ENV,'preview');
assert.match(process.env.VERCEL_URL||'',/^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/);
const db=stagingDatabase();
await initializeNotifications(db);await initializeOperations(db);
const key='a17d6135-9a17-4207-a37b-6ed51508cd01';
const existing=await db.prepare('SELECT reference FROM journal_orders WHERE request_id=?').get(key);
const before=await catalog(db);
const data={key,name:'AW Command Center QA',phone:'0500000000',wilaya:1,communeCode:'0101',method:'desk',quantity:1,quotedDiscountUnits:1};
const submit=()=>placeOrder(db,data,(code,body)=>({code,...body}));
const result=await submit();assert.equal(result.code,200);assert.equal(result.total,2730);
assert.deepEqual(result,await submit());
const ref=result.reference;
const notice=await db.prepare('SELECT state FROM journal_notification_outbox WHERE reference=?').get(ref);
assert.equal(notice.state,'sent','Telegram delivery was not confirmed');
let row=await db.prepare('SELECT * FROM aw_orders WHERE reference=?').get(ref);
for(const status of ['CONTACTED','CONFIRMED','READY TO SHIP','SHIPPED','DELIVERED','COMPLETED','RETURNED']){
  const stages=['NEW','CONTACTED','CONFIRMED','READY TO SHIP','SHIPPED','DELIVERED','COMPLETED','RETURNED'];
  if(stages.indexOf(row.status)>=stages.indexOf(status))continue;
  const command={reference:ref,operation:randomUUID(),version:Number(row.version),status,
    paid:status==='RETURNED'?2:status==='COMPLETED'?1:0,restock:1,tracking:'QA-INTERNAL',note:'Synthetic QA; never dispatch.',carrier:null,cost:null};
  assert.ok(await updateOrder(db,command));assert.ok(!await updateOrder(db,command));
  row=await db.prepare('SELECT * FROM aw_orders WHERE reference=?').get(ref);
}
assert.equal(row.status,'RETURNED');assert.equal(Number(row.paid),2);
if(!existing){const after=await catalog(db);assert.equal(after.remaining,before.remaining);assert.equal(after.promotionalRemaining,before.promotionalRemaining-1)}
console.log('AW_PREVIEW_QA_PASS '+ref+' Telegram accepted, workflow, settlement, refund, stock restoration, idempotency');
