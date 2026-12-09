import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {stage,drain,initialize,cleanup,hash} from '../site/meta-queue.mjs';
import {dataset,orderEvent} from '../site/meta-tracking.mjs';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE journal_orders(request_id TEXT PRIMARY KEY,details TEXT,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP)');
await initialize(db);
const env={VERCEL_ENV:'preview',VERCEL_URL:'aw-warriors-staging-qa.vercel.app',NEXT_PUBLIC_META_PIXEL_ID:'3358892920988117',
  META_TEST_EVENT_CODE:'fixture',META_TRACKING_ENABLED:'true',META_CAPI_ACCESS_TOKEN:'fixture'};
assert.equal(dataset({...env,VERCEL_ENV:'production'}),null);
assert.equal(dataset({...env,NEXT_PUBLIC_META_PIXEL_ID:'1057002097450677'}),null);
const grant=randomUUID(),record=()=>db.prepare('INSERT OR REPLACE INTO aw_meta_consent VALUES(?,unixepoch()+300)').run(hash(grant));
const orders=[],key=randomUUID();
const save=k=>db.prepare('INSERT INTO journal_orders(request_id,details) VALUES(?,?)').run(k,JSON.stringify({quantity:1,subtotal:2500,discount:750,deliveryFee:980,total:2730}));
const send=async(u,o)=>{orders.push(JSON.parse(o.body).data[0]);return Response.json({events_received:1});};
const run=(post=send)=>drain(db,env,dataset(env),orderEvent,post);
const count=()=>db.prepare('SELECT count(*) n FROM aw_meta_jobs').get().n;
await stage(db,key,grant,'unit-test');assert.equal(count(),0);
record();await stage(db,key,grant,'unit-test');await run();assert.equal(orders.length,0);
save(key);await assert.rejects(run(async()=>{throw Error('offline');}));assert.equal(count(),1);
db.exec('UPDATE aw_meta_jobs SET due=0');await Promise.all([run(),run()]);assert.equal(orders.length,1);
assert.equal(orders[0].event_id,hash('AW:OrderPlaced:'+key));assert.equal(orders[0].custom_data.value,2730);
assert.equal(orders[0].event_name,'OrderPlaced');await stage(db,key,grant,'test');assert.equal(count(),0);
for(const revoke of [true,false]){
 record();const k=randomUUID();await stage(db,k,grant,'test');save(k);
 if(revoke) db.exec('DELETE FROM aw_meta_consent');else db.exec('UPDATE aw_meta_jobs SET created=unixepoch()-86401');
 await run();assert.equal(count(),0);assert.equal(orders.length,1);
}
db.exec('UPDATE aw_meta_consent SET expires=0');await cleanup(db);
assert.equal(db.prepare('SELECT COUNT(*) n FROM aw_meta_consent').get().n,0);
console.log('PASS server delivery without browser callback, no consent, unrecorded order, concurrency, retries, deduplication, withdrawal, expiry and cleanup');
