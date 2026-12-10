import {readFileSync} from 'node:fs';
import {waitUntil} from '@vercel/functions';
import existingHandler, {database} from '../server.mjs';
import {catalog} from '../journal-orders.mjs';
import {withMeta} from '../meta-tracking.mjs';

const assets = new Map([
  ['/', ['home.html','text/html']],
  ['/about', ['about.html','text/html']],
  ['/home.css', ['home.css','text/css']],
  ['/home.js', ['home.js','text/javascript']]
]);
export async function storefront(req,res) {
  const path = req.url.split('?')[0];
  if (!assets.has(path) || !['GET','HEAD'].includes(req.method)) return existingHandler(req,res);
  const [name,type] = assets.get(path);
  res.setHeader('Content-Type', type+'; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  if (req.method === 'HEAD') return res.end();
  let body = readFileSync(new URL('../'+name,import.meta.url),'utf8');
  if (path === '/') {
    let en = 'See current price', ar = 'اطّلع على السعر الحالي', stockEn = 'Check availability', stockAr = 'تحقّق من التوفر';
    try {
      const offer = await catalog(database());
      const active = offer.promotionalRemaining > 0;
      const price = (offer.unitPrice - (active ? offer.discountPerUnit : 0)).toLocaleString('en-US');
      en = price+' DZD'+(active?' · 30% off the first 30 journals':'');
      ar = price+' دج'+(active?' · خصم 30٪ على أول 30 دفترًا':'');
      stockEn = offer.remaining+' in stock';
      stockAr = 'المتوفر: '+offer.remaining;
      if (!offer.remaining) body=body.replace('class="primary order"','hidden class="primary order"');
    } catch { /* The product page can retry the live catalog independently. */ }
    body=body.replace('__JOURNAL_PRICE_EN__',en).replace('__JOURNAL_PRICE_AR__',ar)
      .replace('__STOCK_EN__',stockEn).replace('__STOCK_AR__',stockAr);
  }
  res.end(body);
}
export default withMeta(storefront,database,process.env,fetch,waitUntil);
