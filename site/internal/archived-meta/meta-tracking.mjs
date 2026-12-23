import {randomBytes,randomUUID} from 'node:crypto';
import {hash,initialize,stage,cleanup,drain,hasConsent} from './meta-queue.mjs';
import {readFileSync} from 'node:fs';

const product = 'warriors-journal';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest = hash;
const publicPaths = new Set(['/','/journal','/order']);
const policies = new Set(['/privacy-ar','/privacy-en']);
const productionHost = 'www.algerianwarriors.com';
const productionDatabase = 'awproduction-solomon-aw.aws-eu-central-1.turso.io';
const productionPixel = '1057002097450677';
const previewPixel = '3358892920988117';
const consentAge = 180 * 24 * 60 * 60;
const frameScript = readFileSync(new URL('./meta-frame.js',import.meta.url),'utf8');

function releaseTarget(env) {
  if (env.VERCEL_ENV === 'preview' && /^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL || '')) return 'preview';
  if (env.VERCEL_ENV !== 'production' || !/^algerian-warriors-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL || '')) return null;
  try {
    const db = new URL(env.TURSO_DATABASE_URL);
    if (['https:','libsql:'].includes(db.protocol) && db.hostname === productionDatabase &&
        !db.username && !db.password && !db.port && !db.search && !db.hash &&
        ['', '/'].includes(db.pathname)) return 'production';
  } catch { /* An incorrect database setting keeps measurement disabled. */ }
  return null;
}

export function dataset(env) {
  const id = env.NEXT_PUBLIC_META_PIXEL_ID;
  const target = releaseTarget(env);
  if (env.META_TRACKING_ENABLED !== 'true' || !env.META_CAPI_ACCESS_TOKEN?.trim()) return null;
  if (target === 'production') return id === productionPixel && !env.META_TEST_EVENT_CODE ? id : null;
  if (target === 'preview') return id === previewPixel && /^TEST\d+$/.test(env.META_TEST_EVENT_CODE || '') ? id : null;
  return null;
}
function send(res,code,type,body='') {
  res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff'});
  res.end(body);
}
export function orderEvent(row,key) {
  const {quantity,subtotal,discount,total,deliveryFee}=JSON.parse(row.details);
  if (![quantity,subtotal,discount,total,deliveryFee].every(Number.isSafeInteger) ||
    quantity<1 || discount<0 || discount>subtotal || deliveryFee<0 || total!==subtotal-discount+deliveryFee) return null;
  return {event_name:'OrderPlaced',event_id:digest('AW:OrderPlaced:'+key),
    custom_data:{currency:'DZD',value:total,num_items:quantity,content_ids:[product],
      content_type:'product',contents:[{id:product,quantity,item_price:(subtotal-discount)/quantity}]}};
}
function preferenceCookies(choice,grant) {
  const settings = '; Path=/; Secure; SameSite=Strict; Max-Age=';
  return [
    'aw_ads='+choice+settings+consentAge,
    '__Host-aw-ads='+grant+'; HttpOnly'+settings+(grant ? consentAge : 0)
  ];
}

export function withMeta(handler,getDb,env=process.env,post=fetch,defer=null) {
  let connection,lastSweep=0;
  const db=()=>connection??=getDb();
  const background=p=>{const safe=p.catch(()=>{});if(defer)defer(safe);return safe;};
  const target=releaseTarget(env);
  const hostname=target==='production' ? productionHost : target==='preview' ? env.VERCEL_URL : null;
  const origin=hostname && 'https://'+hostname;
  const id=dataset(env);
  const sweep=()=>id ? drain(db(),env,id,orderEvent,post,origin) : cleanup(db(),target==='preview');
  return async function(req,res) {
    const path=req.url.split('?')[0];
    const onStorefront=hostname && req.headers.host===hostname;
    const same=onStorefront && req.headers.origin===origin && !['cross-site','same-site'].includes(req.headers['sec-fetch-site']);
    const grant=/(?:^|;\s*)__Host-aw-ads=([^;]+)/.exec(req.headers.cookie||'')?.[1] || '';
    if(target && req.method==='POST' && req.url==='/aw-meta/consent'){
      if(!same)return send(res,403,'text/plain');
      try{
        await initialize(db());
        if(req.headers['x-aw-choice']==='withdraw'){
          if(uuid.test(grant)){
            await db().prepare('DELETE FROM aw_meta_consent WHERE id=?').run(hash(grant));
            await db().prepare('DELETE FROM aw_meta_jobs WHERE consent=?').run(hash(grant));
          }
          res.setHeader('Set-Cookie',preferenceCookies('denied',''));
        }else if(id && req.headers['x-aw-choice']==='allow'){
          const next=uuid.test(grant) && await hasConsent(db(),grant) ? grant : randomUUID();
          await db().prepare(`INSERT INTO aw_meta_consent VALUES(?,unixepoch()+${consentAge})
            ON CONFLICT(id) DO UPDATE SET expires=excluded.expires`).run(hash(next));
          res.setHeader('Set-Cookie',preferenceCookies('granted',next));
        }else return send(res,400,'text/plain');
        return send(res,204,'text/plain');
      }catch{return send(res,503,'text/plain');}
    }
    if(id && target==='production' && req.method==='GET' && path==='/api/retention'){
      const result=await handler(req,res);
      if(res.statusCode===200)await background(sweep());
      return result;
    }
    if(id && onStorefront && req.method==='GET' && publicPaths.has(path) && Date.now()-lastSweep>60000){
      lastSweep=Date.now();background(sweep());
    }
    if(id && req.method==='POST' && req.url==='/api/orders' && same && uuid.test(grant) && uuid.test(req.headers['x-aw-order-key']||'')){
      try{await stage(db(),req.headers['x-aw-order-key'],grant,req.headers['user-agent']||'');}catch{/* Checkout remains available. */}
      const completion=(async()=>{
        try{return await handler(req,res);}
        finally{await sweep().catch(()=>{});}
      })();
      if(defer)defer(completion.catch(()=>{}));
      return completion;
    }
    if(req.method==='GET' && id && onStorefront && req.url==='/aw-meta/frame') {
      try {
        if(!uuid.test(grant) || !await hasConsent(db(),grant))return send(res,403,'text/plain');
        const nonce=randomBytes(18).toString('base64');
        res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'nonce-${nonce}' https://connect.facebook.net; connect-src https://www.facebook.com https://connect.facebook.net; img-src https://www.facebook.com; frame-ancestors 'self'; base-uri 'none'; sandbox allow-scripts`);
        return send(res,200,'text/html','<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><script nonce="'+nonce+'" data-pixel="'+id+'">\n'+frameScript+'\n</script>');
      } catch { return send(res,503,'text/plain'); }
    }
    if(req.method==='GET' && id && onStorefront && req.url==='/aw-meta/ui.js')
      return send(res,200,'text/javascript; charset=utf-8',readFileSync(new URL('./meta-ui.js',import.meta.url)));
    if(req.method==='GET' && id && onStorefront && (publicPaths.has(path)||policies.has(path))) {
      res.setHeader('Referrer-Policy','no-referrer');
      const end=res.end.bind(res);
      res.end=(body,...args)=>end(typeof body==='string' ? body + '<script defer src="/aw-meta/ui.js"></script>' : body,...args);
    }
    return handler(req,res);
  };
}
