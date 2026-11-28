export const transitions = {
  NEW:['CONTACTED','UNREACHABLE','CANCELLED'], CONTACTED:['CONFIRMED','UNREACHABLE','CANCELLED'],
  UNREACHABLE:['CONTACTED','CANCELLED'], CONFIRMED:['READY TO SHIP','CANCELLED'],
  'READY TO SHIP':['SHIPPED','CANCELLED'], SHIPPED:['DELIVERED','RETURNED'],
  DELIVERED:['COMPLETED','RETURNED'],COMPLETED:['RETURNED'],RETURNED:[],CANCELLED:[]
};
export const allocation = 31;
const active = "json_extract(o.details,'$.inventoryAllocation')='journal-launch-31'";
export const capacity = `SELECT ${allocation} + COALESCE((SELECT SUM(delta) FROM aw_stock),0) +
  COALESCE((SELECT SUM(json_extract(o.details,'$.quantity')) FROM journal_orders o
  JOIN aw_latest l ON l.reference=o.reference WHERE ${active} AND (l.status='CANCELLED' OR (l.status='RETURNED' AND l.restock=1))),0)`;
const schema = [
  `CREATE TABLE IF NOT EXISTS aw_actions(id INTEGER PRIMARY KEY, operation TEXT UNIQUE NOT NULL,
    reference TEXT NOT NULL, status TEXT NOT NULL, paid INTEGER NOT NULL, tracking TEXT NOT NULL,
    note TEXT NOT NULL, restock INTEGER NOT NULL DEFAULT 0, carrier INTEGER, cost INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP)`,
  'CREATE INDEX IF NOT EXISTS aw_actions_ref ON aw_actions(reference,id DESC)',
  `CREATE VIEW IF NOT EXISTS aw_latest AS SELECT a.* FROM aw_actions a WHERE id=
    (SELECT MAX(id) FROM aw_actions WHERE reference=a.reference)`,
  `CREATE TABLE IF NOT EXISTS aw_stock(id INTEGER PRIMARY KEY,operation TEXT NOT NULL UNIQUE,
    delta INTEGER NOT NULL,reason TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS aw_sessions(digest TEXT PRIMARY KEY,csrf TEXT NOT NULL,expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS aw_challenges(digest TEXT PRIMARY KEY,proof TEXT NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS aw_notice_history(id INTEGER PRIMARY KEY,reference TEXT NOT NULL,
    state TEXT NOT NULL,reason TEXT,attempt INTEGER,created TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TRIGGER IF NOT EXISTS aw_notice_changes AFTER UPDATE ON journal_notification_outbox
    BEGIN INSERT INTO aw_notice_history(reference,state,reason,attempt) VALUES(NEW.reference,NEW.state,NEW.reason,NEW.attempts); END`,
  `CREATE VIEW IF NOT EXISTS aw_orders AS SELECT o.reference,o.submitted_at,o.details,
    COALESCE(l.status,'NEW') status,COALESCE(l.paid,0) paid,COALESCE(l.tracking,'') tracking,
    COALESCE(l.note,'') note,l.carrier,l.cost,COALESCE(l.restock,0) restock,COALESCE(l.id,0) version FROM journal_orders o LEFT JOIN aw_latest l ON o.reference=l.reference`
];
export async function initializeOperations(db) {
  if(db.schema) return db.schema(schema);
  for(const sql of schema) await db.exec(sql);
}
const num = (x,max=10000000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const uuid = x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
export async function updateOrder(db,d) {
  const row=await db.prepare('SELECT * FROM aw_orders WHERE reference=?').get(d.reference);
  if(!row || !uuid(d.operation) || !num(d.version) || Number(row.version)!==d.version) return false;
  if(d.status!==row.status && !transitions[row.status]?.includes(d.status)) return false;
  if(typeof d.tracking!=='string'||d.tracking.length>100||typeof d.note!=='string'||d.note.length>1000) return false;
  const restock=d.status==='RETURNED'?(row.status==='RETURNED'?Number(row.restock):Number(d.restock===1)):0;
  if(![0,1,2].includes(d.paid)||Number(row.paid)>d.paid ||
    (d.paid===2 && (d.status!=='RETURNED'||Number(row.paid)===0)) ||
    (d.paid===1 && !['DELIVERED','COMPLETED'].includes(d.status) && !(d.status==='RETURNED' && Number(row.paid)===1)) ||
    (d.status==='COMPLETED' && !d.paid) || (d.status==='SHIPPED'&&!d.tracking.trim())) return false;
  if([d.carrier,d.cost].some(v=>v!==null&&!num(v))) return false;
  if(d.status===row.status&&d.paid===Number(row.paid)&&d.note===row.note&&d.tracking===row.tracking&&
    d.carrier===(row.carrier==null?null:Number(row.carrier))&&d.cost===(row.cost==null?null:Number(row.cost))) return false;
  const result=await db.prepare(`INSERT INTO aw_actions(operation,reference,status,paid,tracking,note,restock,carrier,cost)
    SELECT ?,?,?,?,?,?,?,NULLIF(?,''),NULLIF(?,'') FROM aw_orders WHERE reference=? AND version=CAST(? AS INTEGER)
    ON CONFLICT(operation) DO NOTHING RETURNING id`).get(d.operation,d.reference,d.status,d.paid,d.tracking.trim(),d.note.trim(),restock,d.carrier??'',d.cost??'',d.reference,d.version);
  return !!result;
}
export const allocatedOrders = `SELECT COALESCE(SUM(json_extract(o.details,'$.quantity')),0) FROM journal_orders o WHERE ${active}`;
export async function adjustStock(db,d) {
  if(!uuid(d.operation)||!Number.isInteger(d.delta)||!d.delta||Math.abs(d.delta)>10000||
    typeof d.reason!=='string'||!d.reason.trim()||d.reason.length>250) return false;
  return !!await db.prepare(`INSERT INTO aw_stock(operation,delta,reason)
    SELECT ?,?,? WHERE (${capacity})-(${allocatedOrders})+CAST(? AS INTEGER)>=0
    ON CONFLICT(operation) DO NOTHING RETURNING id`).get(d.operation,d.delta,d.reason.trim(),d.delta);
}
export const inventoryQuery=`SELECT (${capacity})-(${allocatedOrders}) available,
  COALESCE(SUM(CASE WHEN status NOT IN ('CANCELLED','RETURNED','DELIVERED','COMPLETED') THEN json_extract(details,'$.quantity') ELSE 0 END),0) reserved,
  COALESCE(SUM(CASE WHEN status IN ('DELIVERED','COMPLETED') THEN json_extract(details,'$.quantity') ELSE 0 END),0) sold
  FROM aw_orders WHERE json_extract(details,'$.inventoryAllocation')='journal-launch-31'`;
export function csv(rows) {
  const quote=x=>{let s=String(x??'');if(/^[\s]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n');
}
