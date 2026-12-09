// AW-TECH-003: staging-only, fail closed before importing a DB-connected module.
export default async function handler(req,res) {
 if(process.env.VERCEL_ENV!=='preview'||!/^aw-warriors-staging-[a-z0-9-]+\.vercel\.app$/.test(process.env.VERCEL_URL||'')){
  res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end('Preview environment required');
 }
 const {default:existing}=await import('../server.mjs');
 return existing(req,res);
}
