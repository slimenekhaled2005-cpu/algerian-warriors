import { randomUUID } from 'node:crypto';

export const categories = ['University','Scientific','Technology','Cultural','Sport','Community','Other'];
export async function initializeAlliance(db) {
  await db.exec("CREATE TABLE IF NOT EXISTS alliance_requests (ref TEXT PRIMARY KEY, request_key TEXT UNIQUE NOT NULL, payload TEXT NOT NULL, status TEXT DEFAULT 'NEW' NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
  await db.exec("CREATE TABLE IF NOT EXISTS alliance_profiles (ref TEXT PRIMARY KEY REFERENCES alliance_requests(ref), profile TEXT NOT NULL)");
  await db.exec("CREATE TABLE IF NOT EXISTS alliance_closures (ref TEXT PRIMARY KEY, closed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  await db.exec(`CREATE TRIGGER IF NOT EXISTS alliance_record_closure AFTER UPDATE OF status ON alliance_requests
    WHEN NEW.status IN ('APPROVED','REJECTED') BEGIN
      INSERT OR IGNORE INTO alliance_closures(ref) VALUES(NEW.ref);
    END`);
  await db.exec("INSERT OR IGNORE INTO alliance_closures(ref) SELECT ref FROM alliance_requests WHERE status IN ('APPROVED','REJECTED') AND payload <> '{}'");
  await db.exec("CREATE TABLE IF NOT EXISTS alliance_operations (id TEXT PRIMARY KEY, operation TEXT NOT NULL)");
}

export async function expirePrivateDetails(db) {
  await db.exec(`UPDATE alliance_requests SET payload='{}', request_key=ref
    WHERE payload <> '{}' AND ref IN (SELECT ref FROM alliance_closures WHERE closed_at <= datetime('now','-120 days'))`);
}

export async function submit(db, d, reply) {
  const data = {};
  const errors = [];
  for (const [key,max] of Object.entries({club:120,organization:160,wilaya:80,category:40,name:120,role:100,email:254,phone:30,website:400,intro:700,type:20,idea:1000})) {
    const value = typeof d[key] === 'string' ? d[key].trim() : '';
    if ((!value && !['email','phone'].includes(key)) || value.length > max) errors.push(key);
    data[key] = value;
  }
  if (!data.email && !data.phone) errors.push('email','phone');
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('email');
  if (data.phone && !/^\+?[\d ()-]{8,25}$/.test(data.phone)) errors.push('phone');
  try { if (!['https:','http:'].includes(new URL(data.website).protocol)) errors.push('website'); } catch {errors.push('website');}
  if (!categories.includes(data.category)) errors.push('category');
  if (!['SUPPORTS','INITIATES','BOTH'].includes(data.type)) errors.push('type');
  if (!d.agree || d.agree !== true || d.consentVersion !== 'alliance-2026-11-23') errors.push('agree');
  if (d.companyFax || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(d.key)) errors.push('request');
  if (errors.length) return reply(422,{errors});
  data.consentVersion = d.consentVersion;
  const payload = JSON.stringify(data);
  await db.prepare('INSERT INTO alliance_requests(ref,request_key,payload) VALUES(?,?,?) ON CONFLICT(request_key) DO NOTHING').run('AW-ALLY-'+randomUUID(),d.key,payload);
  const saved = await db.prepare('SELECT ref,payload FROM alliance_requests WHERE request_key=?').get(d.key);
  return saved.payload === payload ? reply(200,{reference:saved.ref}) : reply(409,{});
}

export async function directory(db) {
  const rows = await db.prepare("SELECT p.ref,p.profile FROM alliance_profiles p JOIN alliance_requests r ON p.ref=r.ref WHERE r.status='APPROVED' ORDER BY r.created_at").all();
  const allies = rows.map(({ref,profile})=>({ref,...JSON.parse(profile)}));
  const approved = new Set(allies.map(x=>x.ref));
  const operations = (await db.prepare('SELECT operation FROM alliance_operations ORDER BY id').all()).map(r=>JSON.parse(r.operation)).filter(o=>o.clubs.every(ref=>approved.has(ref)));
  return {allies,operations};
}
