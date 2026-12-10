import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {createHandler,releaseTarget} from '../api/index.mjs';
import {dataset,withMeta} from '../meta-tracking.mjs';

const work=mkdtempSync(join(tmpdir(),'aw-release-'));
const file=join(work,'fixture.sqlite');
const configuration=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
const prodHost='www.algerianwarriors.com';
const prodOrigin='https://'+prodHost;
const prod={
  VERCEL_ENV:'production',
  VERCEL_URL:'algerian-warriors-fixture.vercel.app',
  AW_ENABLE_PRODUCTION_ADMIN:'true',
  TURSO_DATABASE_URL:'libsql://awproduction-solomon-aw.aws-eu-central-1.turso.io',
  META_TRACKING_ENABLED:'true',
  NEXT_PUBLIC_META_PIXEL_ID:'1057002097450677',
  META_CAPI_ACCESS_TOKEN:'synthetic-fixture'
};
const preview={
  ...prod,
  VERCEL_ENV:'preview',
  VERCEL_URL:'aw-warriors-staging-fixture.vercel.app',
  NEXT_PUBLIC_META_PIXEL_ID:'3358892920988117',
  META_TEST_EVENT_CODE:'TEST26467'
};

function request(handler,url,{method='GET',headers={},data}={}) {
  const req=Readable.from(data===undefined ? [] : [JSON.stringify(data)]);
  req.url=url;
  req.method=method;
  req.headers={host:prodHost,...headers};
  req.socket={remoteAddress:'fixture',encrypted:true};
  const result={body:'',headers:{}};
  const res={
    statusCode:200,
    setHeader(key,value){result.headers[key.toLowerCase()]=value;},
    writeHead(status,all={}){this.statusCode=status;for(const [k,v] of Object.entries(all))this.setHeader(k,v);},
    end(body=''){result.body=String(body);}
  };
  return handler(req,res).then(()=>({...result,status:res.statusCode}));
}

try {
  assert.equal(process.versions.node.split('.')[0],'24');
  assert.deepEqual(configuration.crons,[{path:'/api/retention',schedule:'15 3 * * *'}]);
  assert.equal(releaseTarget(prod),'production');
  assert.equal(dataset(prod),'1057002097450677');
  assert.equal(dataset(preview),'3358892920988117');
  for(const env of [
    {...prod,META_TRACKING_ENABLED:undefined},
    {...prod,META_CAPI_ACCESS_TOKEN:undefined},
    {...prod,META_TEST_EVENT_CODE:'TEST26467'},
    {...prod,NEXT_PUBLIC_META_PIXEL_ID:preview.NEXT_PUBLIC_META_PIXEL_ID},
    {...prod,TURSO_DATABASE_URL:'https://awstaging-solomon-aw.aws-eu-central-1.turso.io'},
    {...preview,NEXT_PUBLIC_META_PIXEL_ID:prod.NEXT_PUBLIC_META_PIXEL_ID}
  ]) assert.equal(dataset(env),null);
  const blocked=createHandler({...prod,TURSO_DATABASE_URL:undefined},async()=>assert.fail('unexpected database import'));
  assert.equal((await request(blocked,'/')).status,503);

  const baseline=new DatabaseSync(file);
  baseline.exec(`CREATE TABLE journal_orders(reference TEXT PRIMARY KEY,request_id TEXT UNIQUE,
    details TEXT NOT NULL,submitted_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
  for(let i=0;i<5;i++){
    baseline.prepare('INSERT INTO journal_orders(reference,request_id,details) VALUES(?,?,?)')
      .run('AW-ORDER-FIXTURE-'+i,randomUUID(),JSON.stringify({name:'Legacy fixture',quantity:1,
        ...(i<2 && {inventoryAllocation:'journal-launch-31'})}));
  }
  const snapshot=baseline.prepare('SELECT * FROM journal_orders ORDER BY reference').all();
  baseline.close();
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL_URL;
  process.env.AW_DB=file;
  const {database}=await import('../server.mjs');
  const {default:storefront}=await import('../storefront.mjs');
  const db=database();
  assert.deepEqual(db.prepare('SELECT * FROM journal_orders ORDER BY reference').all(),snapshot);
  assert.equal(db.prepare('SELECT count(*) n FROM journal_notification_outbox').get().n,0);
  const events=[];
  const bg=[];
  const route=withMeta(storefront,database,prod,async(url,init)=>{
    assert.equal(url,'https://graph.facebook.com/v25.0/1057002097450677/events');
    assert.equal(init.headers.Authorization,'Bearer synthetic-fixture');
    const body=JSON.parse(init.body);
    assert.equal(body.test_event_code,undefined);
    events.push(body.data[0]);
    return Response.json({events_received:1});
  },p=>bg.push(p));
  const app=createHandler(prod,async()=>({default:route}));

  for(const path of ['/','/about','/join','/alliance','/journal','/order','/privacy-ar','/privacy-en',
    '/philosophy/mind','/home.js','/home.css','/checkout.js','/favicon.ico','/photos/shield.png']){
    assert.equal((await request(app,path)).status,200,path);
  }
  const home=await request(app,'/');
  assert.match(home.body,/29 in stock/);
  assert.doesNotMatch(home.body,/__JOURNAL_PRICE_EN__|__STOCK_EN__/);
  assert.match(home.body,/\/aw-meta\/ui\.js/);
  assert.doesNotMatch(home.body,/connect\.facebook\.net/);
  assert.doesNotMatch((await request(app,'/order?ref=private')).body,/\/aw-meta\/ui\.js/);
  assert.doesNotMatch((await request(app,'/',{headers:{host:prod.VERCEL_URL}})).body,/\/aw-meta\/ui\.js/);
  assert.equal((await request(app,'/admin/orders')).status,401);
  assert.equal((await request(app,'/admin/orders')).headers['cache-control'],'private, no-store');
  assert.equal((await request(app,'/api/retention')).status,401);
  const catalog=JSON.parse((await request(app,'/api/journal/catalog')).body);
  assert.deepEqual([catalog.remaining,catalog.promotionalRemaining,catalog.unitPrice,catalog.maximum],[29,28,2500,1]);

  const fixtureOrder=()=>({key:randomUUID(),name:'Synthetic Test',phone:'0500000000',wilaya:1,
    communeCode:'0101',method:'desk',quantity:1,quotedDiscountUnits:1});
  const post=(url,headers={},data)=>request(app,url,{
    method:'POST',headers:{origin:prodOrigin,'sec-fetch-site':'same-origin',
      'content-type':'application/json',...headers},data
  });
  const order=(data,cookie)=>post('/api/orders',{'x-aw-order-key':data.key,cookie},data);
  const choice=(value,headers={})=>post('/aw-meta/consent',{'x-aw-choice':value,...headers});
  assert.equal((await request(app,'/aw-meta/frame')).status,403);
  assert.equal((await choice('allow',{origin:'https://other.example'})).status,403);
  assert.equal((await choice('allow',{host:prod.VERCEL_URL,origin:'https://'+prod.VERCEL_URL})).status,403);
  assert.equal((await choice('withdraw')).status,204);
  assert.equal((await order(fixtureOrder(),'aw_ads=denied')).status,200);
  await Promise.all(bg.splice(0));
  assert.equal(events.length,0);
  const consent=await choice('allow');
  assert.equal(consent.status,204);
  assert.match(consent.headers['set-cookie'][1],/HttpOnly.*Secure.*SameSite=Strict/);
  assert.equal((await request(app,'/aw-meta/frame',{headers:{cookie:'aw_ads=granted'}})).status,403);
  const cookies=consent.headers['set-cookie'].map(x=>x.split(';')[0]).join('; ');
  const frame=await request(app,'/aw-meta/frame',{headers:{cookie:cookies}});
  assert.equal(frame.status,200);
  assert.match(frame.body,/data-pixel="1057002097450677"/);
  assert.match(frame.headers['content-security-policy'],/sandbox allow-scripts/);
  const recorded=fixtureOrder();
  const receipt=await order(recorded,cookies);
  assert.equal(receipt.status,200);
  assert.equal((await order(recorded,cookies)).body,receipt.body);
  assert.equal(events.length,1);
  const id=createHash('sha256').update('AW:OrderPlaced:'+recorded.key).digest('hex');
  assert.equal(events[0].event_id,id);
  assert.equal(events[0].event_name,'OrderPlaced');
  assert.equal(events[0].event_source_url,prodOrigin+'/order');
  assert.equal(events[0].custom_data.value,JSON.parse(receipt.body).total);
  assert.doesNotMatch(JSON.stringify(events),/Synthetic Test|0500000000|synthetic-fixture/);
  assert.equal((await choice('withdraw',{cookie:cookies})).status,204);
  assert.equal((await request(app,'/aw-meta/frame',{headers:{cookie:cookies}})).status,403);
  assert.equal((await order(fixtureOrder(),cookies)).status,200);
  assert.equal(events.length,1);

  db.prepare(`INSERT INTO join_applications(reference,request_id,application,submitted_at,retention_hold)
    VALUES(?,?,?,datetime('now','-121 days'),?)`).run('expired-fixture',randomUUID(),'{}',0);
  db.prepare(`INSERT INTO join_applications(reference,request_id,application,submitted_at,retention_hold)
    VALUES(?,?,?,datetime('now','-121 days'),?)`).run('held-fixture',randomUUID(),'{}',1);
  process.env.VERCEL_ENV='production';
  process.env.CRON_SECRET='local-fixture-only';
  assert.equal((await request(app,'/api/retention',{headers:{authorization:'Bearer local-fixture-only'}})).status,200);
  assert.deepEqual(db.prepare('SELECT reference FROM join_applications').all().map(x=>x.reference),['held-fixture']);
  assert.deepEqual(db.prepare("SELECT * FROM journal_orders WHERE reference LIKE 'AW-ORDER-FIXTURE-%' ORDER BY reference").all(),snapshot);
  assert.equal(db.prepare('SELECT count(*) n FROM journal_orders').get().n,8);
  assert.equal(JSON.parse((await request(app,'/api/journal/catalog')).body).remaining,26);
  db.close();
  console.log('PASS: production routing, asset parity, cron, legacy orders and stock, consent, payload, event ID, and idempotency');
} finally {
  rmSync(work,{recursive:true,force:true});
}
