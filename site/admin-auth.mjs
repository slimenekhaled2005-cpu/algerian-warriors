import {createHash, createHmac, randomBytes, randomInt} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const cookie=(name,value,age)=>'__Host-aw-'+name+'='+value+'; Max-Age='+age+'; Path=/; Secure; HttpOnly; SameSite=Strict';
function readCookie(req,name) {
  return (req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-aw-'+name+'='))?.split('=')[1]||'';
}
export function validOrigin(req) {
  const protocol=process.env.VERCEL?'https':(req.socket?.encrypted?'https':'http');
  if (process.env.VERCEL && process.env.VERCEL_ENV === 'preview' && req.headers.host !== process.env.VERCEL_URL) return false;
  if (process.env.VERCEL && process.env.VERCEL_ENV === 'production' &&
      !['www.algerianwarriors.com','algerianwarriors.com',process.env.VERCEL_URL].includes(req.headers.host)) return false;
  return req.headers.origin===protocol+'://'+req.headers.host && !['cross-site','same-site'].includes(req.headers['sec-fetch-site']);
}
export async function session(db,req) {
  const key=readCookie(req,'session');
  if(!/^[a-f0-9]{64}$/.test(key))return null;
  return db.prepare('SELECT * FROM aw_sessions WHERE digest=? AND expires>unixepoch()').get(digest(key));
}
export async function beginLogin(db,res,env=process.env,send=fetch) {
  if(!env.TELEGRAM_BOT_TOKEN||!/^[1-9]\d{0,17}$/.test(env.TELEGRAM_CHAT_ID||'')) return 503;
  const nonce=token(), code=String(randomInt(10000000,100000000));
  const proof=createHmac('sha256',env.TELEGRAM_BOT_TOKEN).update(nonce+code).digest('hex');
  await db.prepare('DELETE FROM aw_challenges WHERE created<unixepoch()-3600').run();
  await db.prepare('DELETE FROM aw_sessions WHERE expires<=unixepoch()').run();
  const created=await db.prepare(`INSERT INTO aw_challenges(digest,proof,created,expires)
    SELECT ?,?,unixepoch(),unixepoch()+300 WHERE NOT EXISTS
    (SELECT 1 FROM aw_challenges WHERE created>unixepoch()-60)
    AND (SELECT count(*) FROM aw_challenges)<6 RETURNING digest`).get(digest(nonce),proof);
  if(!created)return 429;
  try{
    const r=await send('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json'},
      body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,protect_content:true,
        text:'AW — COMMAND CENTER\n'+(env.VERCEL_ENV==='production'?'Production':'Preview')+
        ' administrator sign-in\nCode: '+code+'\nExpires in 5 minutes. Enter only in the browser where you requested it. Never share this code.'})});
    const result=await r.json();
    if(!r.ok||!result.ok||result.result?.chat?.type!=='private'||String(result.result.chat.id)!==env.TELEGRAM_CHAT_ID)return 503;
  }catch{return 503}
  res.setHeader('Set-Cookie',cookie('challenge',nonce,300));
  return 200;
}
export async function finishLogin(db,req,res,code,env=process.env) {
  const nonce=readCookie(req,'challenge');
  if(!/^[a-f0-9]{64}$/.test(nonce)||!/^\d{8}$/.test(code)||!env.TELEGRAM_BOT_TOKEN)return false;
  const proof=createHmac('sha256',env.TELEGRAM_BOT_TOKEN).update(nonce+code).digest('hex');
  const challenge=await db.prepare(`UPDATE aw_challenges SET tries=tries+1,
    expires=CASE WHEN proof=? THEN 0 ELSE expires END WHERE digest=? AND tries<5 AND expires>unixepoch()
    RETURNING expires`).get(proof,digest(nonce));
  if(!challenge||Number(challenge.expires)!==0)return false;
  const key=token();
  await db.prepare('INSERT INTO aw_sessions(digest,csrf,expires) VALUES(?,?,unixepoch()+14400)').run(digest(key),token());
  res.setHeader('Set-Cookie',[cookie('session',key,14400),cookie('challenge','',0)]);
  return true;
}
export async function logout(db,res,s) {
  await db.prepare('DELETE FROM aw_sessions WHERE digest=?').run(s.digest);
  res.setHeader('Set-Cookie',cookie('session','',0));
}
