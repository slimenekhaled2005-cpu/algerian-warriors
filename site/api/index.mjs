// AW-TECH-003 RC.02: fail closed before importing a DB-connected module.
const productionHost='awproduction-solomon-aw.aws-eu-central-1.turso.io';
export function releaseTarget(env) {
 const url=env.VERCEL_URL||'';
 if(env.VERCEL_ENV==='preview' && /^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(url)) return 'preview';
 if(env.VERCEL_ENV!=='production'||env.AW_ENABLE_PRODUCTION_ADMIN!=='true'||!/^algerian-warriors-[a-z0-9-]+\.vercel\.app$/.test(url))return null;
 try {
  const db=new URL(env.TURSO_DATABASE_URL);
  if(!['https:','libsql:'].includes(db.protocol)||db.hostname!==productionHost||db.username||db.password||db.port||db.search||db.hash||!['','/'].includes(db.pathname))return null;
 }catch{return null;}
 return 'production';
}
export function createHandler(env=process.env,load=()=>import('../storefront.mjs')) {
 return async function handler(req,res) {
  if(!releaseTarget(env)){
   res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end('Environment not authorized');
  }
  const {default:existing}=await load();
  return existing(req,res);
 };
}
export default createHandler();
