import {randomUUID} from 'node:crypto';
import {hash,initialize,stage,cleanup,drain} from './meta-queue.mjs';
import {readFileSync} from 'node:fs';

const product = 'warriors-journal';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest = hash;
const publicPaths = new Set(['/','/journal','/order']);
const policies = new Set(['/privacy-ar','/privacy-en']);
export function dataset(env) {
  const id = env.NEXT_PUBLIC_META_PIXEL_ID;
  return env.VERCEL_ENV === 'preview' && env.META_TRACKING_ENABLED === 'true' &&
    /^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL || '') &&
    id === '3358892920988117' && env.META_TEST_EVENT_CODE ? id : null;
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
export function withMeta(handler,getDb,env=process.env,post=fetch,defer=null) {
  let connection,lastSweep=0;
  const db=()=>connection??=getDb();
  const background=p=>{const safe=p.catch(()=>{});if(defer)defer(safe);return safe;};
  return async function(req,res) {
    const path=req.url.split('?')[0], id=dataset(env);
    const preview=env.VERCEL_ENV==='preview' && /^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL||'');
    const same=req.headers.origin==='https://'+req.headers.host;
    const grant=/(?:^|;\s*)aw_ads=([^;]+)/.exec(req.headers.cookie||'')?.[1] || '';
    if(preview && req.method==='POST' && req.url==='/aw-meta/consent'){
      if(!same)return send(res,403,'text/plain');
      try{
        await initialize(db());
        if(req.headers['x-aw-choice']==='withdraw'){
          if(uuid.test(grant)){
            await db().prepare('DELETE FROM aw_meta_consent WHERE id=?').run(hash(grant));
            await db().prepare('DELETE FROM aw_meta_jobs WHERE consent=?').run(hash(grant));
          }
          res.setHeader('Set-Cookie','aw_ads=denied; Path=/; Secure; SameSite=Strict; Max-Age=15552000');
        }else if(id && req.headers['x-aw-choice']==='allow'){
          const next=randomUUID();
          await db().prepare('INSERT INTO aw_meta_consent VALUES(?,unixepoch()+15552000)').run(hash(next));
          res.setHeader('Set-Cookie','aw_ads='+next+'; Path=/; Secure; SameSite=Strict; Max-Age=15552000');
        }else return send(res,400,'text/plain');
        return send(res,204,'text/plain');
      }catch{return send(res,503,'text/plain');}
    }
    if(preview && req.method==='GET' && publicPaths.has(req.url) && Date.now()-lastSweep>60000){
      lastSweep=Date.now();background(id?drain(db(),env,id,orderEvent,post):cleanup(db()));
    }
    if(id && req.method==='POST' && req.url==='/api/orders' && same && uuid.test(grant) && uuid.test(req.headers['x-aw-order-key']||'')){
      try{await stage(db(),req.headers['x-aw-order-key'],grant,req.headers['user-agent']||'');}catch{/* Checkout remains available. */}
      const completion=(async()=>{
        try{return await handler(req,res);}
        finally{await drain(db(),env,id,orderEvent,post).catch(()=>{});}
      })();
      if(defer)defer(completion.catch(()=>{}));
      return completion;
    }
    if(req.method==='GET' && id && req.url==='/aw-meta/frame') {
      // Inline trusted bootstrap: avoid Vercel SSO redirects inside the opaque sandbox.
      const bootstrap = "// This sandbox has an opaque origin and cannot access checkout fields or parent URLs.\nconst pixel=document.currentScript.dataset.pixel;\nlet active=false;\nconst allowed=new Set(['PageView','ViewContent','InitiateCheckout','OrderPlaced']);\naddEventListener('message',({source,origin,data})=>{\n  if(source!==parent || origin!==new URL(location.href).origin || !allowed.has(data?.name)) return;\n  if(!active) {\n    active=true;\n    const fbq=window.fbq=function(){fbq.callMethod ? fbq.callMethod.apply(fbq,arguments) : fbq.queue.push(arguments);};\n    window._fbq=fbq; fbq.push=fbq; fbq.loaded=true; fbq.version='2.0'; fbq.queue=[];\n    fbq('set','autoConfig',false,pixel);\n    fbq('init',pixel);\n    const script=document.createElement('script');script.async=true;\n    script.src='https://connect.facebook.net/en_US/fbevents.js'; document.head.append(script);\n  }\n  window.fbq(data.name==='OrderPlaced'?'trackCustom':'track',data.name,data.params,{eventID:data.id});\n});\n";
      return send(res,200,'text/html','<!doctype html><meta name="referrer" content="no-referrer"><script data-pixel="'+id+'">'+bootstrap+'</script>');
    }
    if(req.method==='GET' && id && ['/aw-meta/ui.js','/aw-meta/frame.js'].includes(req.url))
      return send(res,200,'text/javascript',readFileSync(new URL(req.url.endsWith('ui.js')?'./meta-ui.js':'./meta-frame.js',import.meta.url)));
    if(req.method==='GET' && id && req.url===path && (publicPaths.has(path)||policies.has(path))) {
      res.setHeader('Referrer-Policy','no-referrer');
      const end=res.end.bind(res);
      res.end=(body,...args)=>end(typeof body==='string' ? body + '<script defer src="/aw-meta/ui.js"></script>' : body,...args);
    }
    return handler(req,res);
  };
}
