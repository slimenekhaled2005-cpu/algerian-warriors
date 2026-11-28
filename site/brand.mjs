import {readFileSync} from 'node:fs';

const origin = 'https://www.algerianwarriors.com';
const brand = '<a class="aw-brand" href="/"><img src="/photos/shield.png" width="44" height="44" alt="Algerian Warriors"><span aria-hidden="true" dir="ltr">ALGERIAN WARRIORS</span></a>';
const identityHead = `
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" type="image/x-icon">
<link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#131314">
<meta property="og:site_name" content="Algerian Warriors">
<meta property="og:type" content="website">
<meta property="og:image" content="${origin}/photos/shield.png">
<meta property="og:image:alt" content="Algerian Warriors">
<meta name="twitter:card" content="summary">
<meta name="twitter:image" content="${origin}/photos/shield.png">`;
const website = {'@context':'https://schema.org','@graph':[
  {'@type':'WebSite','@id':origin+'/#website',url:origin+'/',name:'Algerian Warriors',publisher:{'@id':origin+'/#organization'}},
  {'@type':'Organization','@id':origin+'/#organization',url:origin+'/',name:'Algerian Warriors',logo:origin+'/photos/shield.png'}
]};
export function page(file,path) {
  const template=readFileSync(new URL(file,import.meta.url),'utf8');
  const title=template.match(/<title>(.*?)<\/title>/i)?.[1] || 'Algerian Warriors';
  const meta=identityHead+`<link rel="canonical" href="${origin}${path}"><meta property="og:url" content="${origin}${path}"><meta property="og:title" content="${title}">`;
  return template.replace('<html ', '<html data-page="'+file.split('.')[0]+'" ').replace('<!--aw-brand-->',brand).replace('<!--aw-identity-->',meta+(path==='/'?'<script type="application/ld+json">'+JSON.stringify(website)+'</script>':''));
}
const types=new Map([['robots.txt','text/plain; charset=utf-8'],['favicon.ico','image/x-icon'],['site.webmanifest','application/manifest+json'],['apple-touch-icon.png','image/png']]);
for(const size of [16,32,48,96,192,512])types.set(`favicon-${size}x${size}.png`,'image/png');
export function serveIdentity(req,res) {
  const name=req.url.slice(1);
  if(!['GET','HEAD'].includes(req.method)||!types.has(name))return false;
  res.setHeader('Content-Type',types.get(name));
  res.setHeader('Cache-Control','public, max-age=3600, must-revalidate');
  res.end(req.method==='HEAD'?undefined:readFileSync(new URL('identity/'+name,import.meta.url)));
  return true;
}
