import {createHash} from 'node:crypto';
export const hash=value=>createHash('sha256').update(value).digest('hex');
const schema=[
  'CREATE TABLE IF NOT EXISTS aw_meta_consent (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS aw_meta_jobs (request_id TEXT PRIMARY KEY, consent TEXT NOT NULL, agent TEXT NOT NULL, created INTEGER NOT NULL, due INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS aw_meta_due ON aw_meta_jobs(due)',
  'CREATE INDEX IF NOT EXISTS aw_meta_expiry ON aw_meta_jobs(created)'
];
let ready=new WeakMap();
export async function initialize(db){
  if(!ready.has(db))ready.set(db,(async()=>{for(const sql of schema)await db.exec(sql);})().catch(err=>{ready.delete(db);throw err;}));
  await ready.get(db);
}
export async function hasConsent(db,grant){
  await initialize(db);
  return !!await db.prepare('SELECT 1 FROM aw_meta_consent WHERE id=? AND expires>unixepoch()').get(hash(grant));
}
export async function cleanup(db,clearLegacy=false){
  await initialize(db);
  await db.exec("DELETE FROM aw_meta_jobs WHERE created<=unixepoch()-86400 OR consent NOT IN (SELECT id FROM aw_meta_consent WHERE expires>unixepoch())");
  await db.exec('DELETE FROM aw_meta_consent WHERE expires<=unixepoch()');
  // Legacy staging ledger has no timestamps. Its event lookup window was one hour.
  if(clearLegacy && await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='aw_meta_sent'").get())
    await db.exec('DELETE FROM aw_meta_sent');
}
export async function stage(db,key,grant,agent){
  await initialize(db);
  await db.prepare(`INSERT INTO aw_meta_jobs(request_id,consent,agent,created,due)
    SELECT ?,id,?,unixepoch(),unixepoch() FROM aw_meta_consent WHERE id=? AND expires>unixepoch()
    AND NOT EXISTS (SELECT 1 FROM journal_orders WHERE request_id=?) ON CONFLICT(request_id) DO NOTHING`)
    .run(key,agent.slice(0,300),hash(grant),key);
}
export async function drain(db,env,id,orderEvent,post,origin){
  await cleanup(db,env.VERCEL_ENV==='preview');
  if(!env.META_CAPI_ACCESS_TOKEN || !id)return;
  for(let i=0;i<3;i++){
    const job=await db.prepare(`UPDATE aw_meta_jobs SET due=unixepoch()+MIN(3600,30*(1<<MIN(attempts,7))),attempts=attempts+1
      WHERE request_id=(SELECT j.request_id FROM aw_meta_jobs j JOIN journal_orders o USING(request_id)
      JOIN aw_meta_consent c ON c.id=j.consent WHERE c.expires>unixepoch() AND j.created>unixepoch()-86400
      AND j.due<=unixepoch() ORDER BY j.due LIMIT 1) RETURNING request_id,agent,consent`).get();
    if(!job)return;
    const row=await db.prepare(`SELECT o.details,unixepoch(o.submitted_at) ts FROM journal_orders o
      JOIN aw_meta_jobs j USING(request_id) JOIN aw_meta_consent c ON c.id=j.consent
      WHERE o.request_id=? AND c.expires>unixepoch() AND j.created>unixepoch()-86400`).get(job.request_id);
    const event=row && orderEvent(row,job.request_id);
    if(!event)continue;
    const body=new URLSearchParams({
      access_token:env.META_CAPI_ACCESS_TOKEN.trim(),
      data:JSON.stringify([{...event,event_time:Number(row.ts),action_source:'website',
        event_source_url:origin+'/order',user_data:{external_id:[job.consent],client_user_agent:job.agent}}])
    });
    if(env.VERCEL_ENV==='preview')body.set('test_event_code',env.META_TEST_EVENT_CODE);
    const response=await post('https://graph.facebook.com/v25.0/'+id+'/events',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(3500),body});
    const receipt=await response.json().catch(()=>null);
    if(response.ok && receipt?.events_received===1)
      await db.prepare('DELETE FROM aw_meta_jobs WHERE request_id=?').run(job.request_id);
    else
      console.warn('Meta CAPI rejected event',{status:response.status,code:Number.isInteger(receipt?.error?.code)?receipt.error.code:null});
  }
}
