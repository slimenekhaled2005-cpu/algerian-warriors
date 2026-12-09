import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url));
const files=JSON.parse(read('base.json'));
const replacements=['checkout.js','meta-ui.js','meta-frame.js','meta-tracking.mjs','meta-queue.mjs','privacy-en.html','privacy-ar.html'];
for(const file of [...replacements,'api/index.mjs']){
  const bytes=read(file==='api/index.mjs'?'entry-built.mjs':'../../site/'+file);
  const item={file,data:bytes.toString('base64'),encoding:'base64'};
  const index=files.findIndex(x=>x.file===file);
  if(index<0)files.push(item);else files[index]=item;
}
console.log(JSON.stringify({name:'aw-warriors-staging',project:'prj_SlJC8DSh559ylPbAI6fLFq2GrpnL',files}));
