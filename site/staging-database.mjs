import {readFileSync} from 'node:fs';

export function stagingDatabase() {
  const stagingHost = 'awstaging-solomon-aw.aws-eu-central-1.turso.io';
  const production = process.env.VERCEL_ENV === 'production';
  const database = new URL(production ? process.env.TURSO_DATABASE_URL : 'https://' + stagingHost);
  if (!['https:', 'libsql:'].includes(database.protocol) ||
      !database.hostname.endsWith('.turso.io') || database.username || database.password ||
      (production && database.hostname !== stagingHost.replace('awstaging-', 'awproduction-'))) {
    throw new Error('Invalid database target for this environment');
  }
  const endpoint = 'https://' + database.hostname + '/v2/pipeline';
  const credential = process.env.TURSO_AUTH_TOKEN || readFileSync(process.env.TURSO_TOKEN_FILE, 'utf8');
  const token = credential.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/)?.[0];
  if (!token) throw new Error('Invalid staging credential format');
  async function execute(sql, args = []) {
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify({requests: [
        {type:'execute', stmt:{sql, args:args.map(value => ({type:'text', value:String(value)}))}},
        {type:'close'}
      ]})
    });
    if (!response.ok) throw new Error('Staging database HTTP ' + response.status);
    const result = (await response.json()).results[0];
    if (result.type !== 'ok') throw new Error('Staging SQL request failed');
    const {cols, rows} = result.response.result;
    return rows.map(row => Object.fromEntries(cols.map((col,i) => [col.name,row[i].value ?? null])));
  }
  async function schema(statements) {
    const steps=statements.map((sql,i)=>({stmt:{sql},...(i?{condition:{type:'ok',step:i-1}}:{})}));
    const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({requests:[{type:'batch',batch:{steps}},{type:'close'}]})});
    if(!response.ok) throw Error('Schema initialization unavailable');
    const batch=(await response.json()).results[0];
    if(batch.type!=='ok'||batch.response.result.step_errors.some(Boolean)) throw Error('Schema initialization failed');
  }
  return {schema,exec:execute, prepare(sql) {
    const all = (...args) => execute(sql,args);
    return {all, run:all, get:async (...args) => (await all(...args))[0]};
  }};
}
