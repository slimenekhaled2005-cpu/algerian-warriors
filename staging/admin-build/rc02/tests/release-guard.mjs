import assert from 'node:assert/strict';
import {createHandler,releaseTarget} from '../api/index.mjs';
import {stagingDatabase} from '../staging-database.mjs';
import {readFileSync} from 'node:fs';
globalThis.fetch=async()=>{throw new Error('Network forbidden in RC fixture')};
const preview={VERCEL_ENV:'preview',VERCEL_URL:'aw-warriors-staging-qa.vercel.app'};
const prod={VERCEL_ENV:'production',VERCEL_URL:'algerian-warriors-qa.vercel.app',AW_ENABLE_PRODUCTION_ADMIN:'true',TURSO_DATABASE_URL:'libsql://awproduction-solomon-aw.aws-eu-central-1.turso.io'};
const denied=[{...preview,VERCEL_ENV:'production'},{...preview,VERCEL_URL:'algerian-warriors-qa.vercel.app'},{...preview,VERCEL_ENV:'development'},{...prod,AW_ENABLE_PRODUCTION_ADMIN:undefined},{...prod,VERCEL_URL:preview.VERCEL_URL},{...prod,TURSO_DATABASE_URL:'https://awstaging-solomon-aw.aws-eu-central-1.turso.io'},{...prod,TURSO_DATABASE_URL:'https://other.turso.io'},{...prod,TURSO_DATABASE_URL:'https://user:password@awproduction-solomon-aw.aws-eu-central-1.turso.io'},{...prod,TURSO_DATABASE_URL:'https://awproduction-solomon-aw.aws-eu-central-1.turso.io:444'},{...prod,TURSO_DATABASE_URL:undefined}];
let calls=0;
const load=async()=>{calls++;return {default:async(req,res)=>res.end('fixture only')}};
for(const env of denied){assert.equal(releaseTarget(env),null);let status;await createHandler(env,load)({}, {writeHead(s){status=s},end(){}});assert.equal(status,503);}
assert.equal(calls,0);
for(const [env,target] of [[preview,'preview'],[prod,'production']]){assert.equal(releaseTarget(env),target);let body;await createHandler(env,load)({}, {end(s){body=s}});assert.equal(body,'fixture only');}
assert.equal(calls,2);
process.env.VERCEL_ENV='production';
for(const url of ['https://awstaging-solomon-aw.aws-eu-central-1.turso.io','https://other.turso.io']){process.env.TURSO_DATABASE_URL=url;assert.throws(()=>stagingDatabase(),/Invalid database target/);}
const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
assert.ok(!config.crons?.length);
assert.equal(process.versions.node.split('.')[0],'24');
console.log('AW-RC02 PASS: Node 24; preview and production policy fixture; 10 denied environments; no real DB or network; no cron');
