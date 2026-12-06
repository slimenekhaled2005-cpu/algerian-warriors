// Run privately with the staging database credential, or an explicit local test database.
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {stagingDatabase} from './staging-database.mjs';
import {initializeAlliance} from './alliance-store.mjs';
const db = process.env.AW_DB && !process.env.VERCEL ? new DatabaseSync(process.env.AW_DB) : stagingDatabase();
await initializeAlliance(db);
const [action,ref,arg] = process.argv.slice(2);
const get = sql=>db.prepare(sql);
const transitions = {NEW:['UNDER REVIEW'],'UNDER REVIEW':['MEETING','REJECTED'],MEETING:['APPROVED','REJECTED']};
function publicFields(input,fields) {
  const result={};
  for(const field of fields){
    if(input[field]===undefined)continue;
    if(typeof input[field]!=='string'||input[field].length>2000)throw Error('Check '+field);
    if(['image','website'].includes(field)&&!/^https:\/\//.test(input[field]))throw Error('Use an HTTPS URL');
    result[field]=input[field].trim();
  }
  if(!result.name || !result.description)throw Error('Name and description required');
  return result;
}
if(action==='list')console.table(await get('SELECT ref,status,created_at FROM alliance_requests ORDER BY created_at DESC').all());
else if(action==='show')console.log(await get('SELECT * FROM alliance_requests WHERE ref=?').get(ref));
else if(action==='status'){
  const row=await get('SELECT status FROM alliance_requests WHERE ref=?').get(ref);
  if(!transitions[row?.status]?.includes(arg))throw Error('Invalid transition');
  const updated=await get('UPDATE alliance_requests SET status=? WHERE ref=? AND status=? RETURNING ref').get(arg,ref,row.status);
  if(!updated)throw Error('Concurrent update');
}else if(action==='profile'){
  const request=await get('SELECT status FROM alliance_requests WHERE ref=?').get(ref);
  if(request?.status!=='APPROVED')throw Error('Approval required');
  const data=JSON.parse(readFileSync(arg,'utf8'));
  if(data.permissionConfirmed!==true)throw Error('Confirm club permission for the public profile');
  const profile=publicFields(data,['name','organization','wilaya','category','description','image','website','projects']);
  await get('INSERT OR REPLACE INTO alliance_profiles(ref,profile) VALUES(?,?)').run(ref,JSON.stringify(profile));
}else if(action==='operation'){
  const data=JSON.parse(readFileSync(arg,'utf8'));
  const operation=publicFields(data,['name','description','image','date','location','status','category']);
  if(!Array.isArray(data.clubs)||!data.clubs.length)throw Error('Supply participating club references');
  for(const id of data.clubs)if(!(await get("SELECT p.ref FROM alliance_profiles p JOIN alliance_requests r ON p.ref=r.ref WHERE r.status='APPROVED' AND p.ref=?").get(id)))throw Error('Approved published club required');
  await get('INSERT OR REPLACE INTO alliance_operations(id,operation) VALUES(?,?)').run(ref,JSON.stringify({...operation,clubs:data.clubs}));
}else if(action==='withdraw')await get('DELETE FROM alliance_profiles WHERE ref=?').run(ref);
else if(action==='remove-operation')await get('DELETE FROM alliance_operations WHERE id=?').run(ref);
else throw Error('Use list, show REF, status REF STATUS, profile REF FILE, operation ID FILE, withdraw REF or remove-operation ID');
