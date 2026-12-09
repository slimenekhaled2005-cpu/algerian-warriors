import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {beginLogin,finishLogin,logout,session,validOrigin} from './admin-auth.mjs';
import {adjustStock,csv,inventoryQuery,transitions,updateOrder} from './operations.mjs';
import {dispatchOne} from './order-notifications.mjs';
import {locations} from './locations.mjs';
const sections=['Overview','Orders','Inventory','Logistics','Finances','Notifications','Settings'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const payment=v=>['Uncollected','Collected','Refunded'][Number(v)]||'Unknown';
const money=v=>v==null?'Unavailable':Number(v).toLocaleString('en-GB')+' DZD';
const fmtDate=v=>v ? new Date(v.replace(' ','T')+'Z').toLocaleString('en-GB',{timeZone:'Africa/Algiers'}) : '—';
const keyLink=r=>'<a class="ref" href="/admin/order?ref='+encodeURIComponent(r)+'">'+esc(r)+'</a>';
const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v)+'">';
const form=(action,s,body)=>'<form method="post" action="/admin/'+action+'">'+(s?hidden('csrf',s.csrf):'')+body+'</form>';
const btn=s=>'<button>'+esc(s)+'</button>';
const options=(list,val)=>list.map(x=>'<option'+(x===val?' selected':'')+'>'+esc(x)+'</option>').join('');
const field=(name,title,value='',attrs='')=>'<label>'+title+'<input name="'+name+'" value="'+esc(value)+'" '+attrs+'></label>';
const table=(cols,rows)=>rows.length?'<div class="scroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="muted">No records match this view.</p>';
const cards=arr=>'<div class="cards">'+arr.map(([k,v])=>'<article><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></article>').join('')+'</div>';
function page(res,title,body,s=null,code=200){
  const nav=s?'<nav>'+sections.map(n=>'<a '+(title===n?'aria-current="page"':'')+' href="/admin/'+n.toLowerCase()+'">'+n+'</a>').join('')+'</nav>':'';
  res.writeHead(code,{'Content-Type':'text/html; charset=utf-8'});
  res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · AW — COMMAND CENTER</title><link rel="stylesheet" href="/admin/style.css"><header><div><span class="brand"><img src="/photos/shield.png" alt=""> AW — COMMAND CENTER</span>'+(s?form('logout',s,btn('Sign out')):'')+'</div></header><main>'+nav+body+'</main></html>');
}
const redirect=(res,url)=>{res.writeHead(303,{Location:url});res.end()};
const refPath=ref=>/^AW-ORDER-[A-Z0-9-]{1,70}$/.test(ref||'')?'/admin/order?ref='+encodeURIComponent(ref):'/admin/overview';
const filters=(period)=>'<form class="filters"><label>Order date in Algeria<select name="period">'+options(['All time','Today','This week','This month'],period)+'</select></label>'+btn('Apply')+'</form>';
const periods={'Today':"date(submitted_at,'+1 hour')=date('now','+1 hour')",'This month':"strftime('%Y-%m',submitted_at,'+1 hour')=strftime('%Y-%m','now','+1 hour')",'This week':"date(submitted_at,'+1 hour')>=date('now','+1 hour','-6 days','weekday 1')"};
async function summary(db,period,financial){
  const where=Object.hasOwn(periods,period)?periods[period]:'1';
  const val=k=>"json_extract(details,'$."+k+"')";
  const sum=x=>'COALESCE(SUM('+x+'),0)';
  const active="status NOT IN ('CANCELLED','RETURNED')";
  const amount=(k,cond)=>sum('CASE WHEN '+cond+' THEN '+val(k)+' ELSE 0 END');
  const rows=await db.prepare('SELECT status,COUNT(*) n FROM aw_orders WHERE '+where+' GROUP BY status').all();
  const counts=Object.fromEntries(rows.map(r=>[r.status,Number(r.n)]));
  const f=await db.prepare('SELECT '+[
    amount('total',active+' AND paid=0')+' expected',amount('total','paid=1')+' collected',amount('total','paid=2')+' refunded',
    amount('discount',active)+' discounts',amount('subtotal',active)+' gross',amount('deliveryFee',active)+' fees',
    amount('deliveryFee','paid=1')+' collectedFees',sum('carrier')+' carrier',sum('cost')+' cost',
    'count(carrier) carrierRecords','count(cost) costRecords',
    "sum(CASE WHEN paid=1 AND (carrier IS NULL OR cost IS NULL) THEN 1 ELSE 0 END) missing",
    "sum(CASE WHEN paid=1 THEN "+val('total')+"-carrier-cost END) profit"
  ].join(',')+' FROM aw_orders WHERE '+where).get();
  const stock=await db.prepare(inventoryQuery).get();
  const finances=[['Expected COD · unpaid',money(f.expected)],['Collected COD · net of refunds',money(f.collected)],['Refunds',money(f.refunded)],
    ['Gross product value · active orders',money(f.gross)],['Discounts · active orders',money(f.discounts)],
    ['Delivery charged · active orders',money(f.fees)],['Delivery collected',money(f.collectedFees)]];
  return filters(period)+(financial?cards([...finances,['Carrier charges recorded',Number(f.carrierRecords)?money(f.carrier):'Unrecorded'],
    ['Production costs recorded',Number(f.costRecords)?money(f.cost):'Unrecorded'],['Margin on collected orders',Number(f.missing)?'Costs incomplete':money(f.profit)],
    ['Returned',counts.RETURNED||0],['Cancelled',counts.CANCELLED||0]]):
    cards([['Total orders',Object.values(counts).reduce((a,b)=>a+b,0)],...Object.keys(transitions).map(k=>[k,counts[k]||0])])+
    '<h2>Inventory now</h2>'+cards(Object.entries(stock))+'<h2>Payments</h2>'+cards(finances));
}
async function orderDetail(db,r,s,print){
  const d=JSON.parse(r.details);
  const pairs=[['Reference',r.reference],['Order date · Algeria',fmtDate(r.submitted_at)],['Customer',d.name],['Phone',d.phone],
    ['Wilaya',locations[d.wilaya]?.fr??d.wilaya],['Commune',d.commune],['Address',d.address],['Delivery',d.method==='desk'?'Stop Desk':'Home'],
    ['Product',"THE WARRIOR'S JOURNAL"],['Quantity',d.quantity],['Unit price',money(d.unitPrice)],['Subtotal',money(d.subtotal)],
    ['Discount',money(d.discount)],['Delivery fee',money(d.deliveryFee)],['Total COD',money(d.total)],['Order status',r.status],
    ['Payment',payment(r.paid)],['Tracking',r.tracking]];
  let body='<div class="panel"><dl>'+pairs.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v||'—')+'</dd>').join('')+'</dl></div>';
  if(print)return body+'<p class="noprint">Use your browser’s Print command to print this shipment summary.</p>';
  const statusList=[r.status,...(transitions[r.status]||[])];
  body+='<a href="/admin/print?ref='+encodeURIComponent(r.reference)+'">Printable shipment summary</a><h2>Update order</h2><div class="panel">'+form('update',s,
    hidden('operation',randomUUID())+hidden('reference',r.reference)+hidden('version',r.version)+'<div class="fields"><label>Status<select name="status">'+options(statusList,r.status)+'</select></label>'+
    '<label>COD payment<select name="paid">'+options(['Uncollected','Collected','Refunded'],payment(r.paid))+'</select></label>'+
    field('tracking','Shipment tracking',r.tracking,'maxlength="100"')+field('carrier','Carrier cost · DZD',r.carrier,'type="number" min="0"')+
    field('cost','Total production cost · DZD',r.cost,'type="number" min="0"')+'</div><label>Internal notes<textarea name="note" maxlength="1000">'+esc(r.note)+'</textarea></label>'+
    '<p class="muted">Mark RETURNED after inspecting the parcel. Cancellation releases stock once. A return restores stock only if marked resellable when recording the return. Mark Collected after reconciling the full COD remittance.</p>'+'<label><span><input type="checkbox" name="restock" value="yes"> Returned journal received in resellable condition</span></label>'+btn('Save update'))+'</div>';
  const history=await db.prepare('SELECT * FROM aw_actions WHERE reference=? ORDER BY id DESC').all(r.reference);
  return body+'<h2>Order history</h2>'+table(['Algeria time','Status','COD','Tracking','Internal notes'],[...history.map(h=>[esc(fmtDate(h.created)),esc(h.status),payment(h.paid),esc(h.tracking),esc(h.note)]),[esc(fmtDate(r.submitted_at)),'NEW','Uncollected','','']]);
}
async function list(db,q,logistics){
  const status=q.get('status')||'', search=(q.get('q')||'').trim().slice(0,120);
  const choices=logistics?['READY TO SHIP','SHIPPED','DELIVERED']:Object.keys(transitions);
  const where=(logistics?"status IN ('READY TO SHIP','SHIPPED','DELIVERED') AND ":'')+
    "(?='' OR status=?) AND (?='' OR instr(lower(reference||' '||COALESCE(json_extract(details,'$.name'),'')||' '||COALESCE(json_extract(details,'$.phone'),'')||' '||tracking),lower(?))>0)";
  const offset=Math.max(0,Math.min(100000,parseInt(q.get('offset'),10)||0));
  const rows=await db.prepare('SELECT * FROM aw_orders WHERE '+where+' ORDER BY submitted_at DESC,reference LIMIT 51 OFFSET CAST(? AS INTEGER)').all(status,status,search,search,offset);
  const next=new URLSearchParams(q);next.set('offset',String(offset+50));
  return '<form class="filters">'+field('q','Reference, customer, phone or tracking',search)+'<label>Status<select name="status"><option value="">All statuses</option>'+options(choices,status)+'</select></label>'+btn('Search')+'</form>'+
    (logistics?'<p><a href="/admin/shipments.csv">Export ready-to-ship CSV</a> · Enter shipments manually in the carrier portal.</p>':'')+
    table(['Order','Customer','Destination','Status','COD'],rows.slice(0,50).map(r=>{const d=JSON.parse(r.details);return [keyLink(r.reference),esc(d.name),esc(d.commune),esc(r.status),esc(money(d.total))]}))+
    (rows.length>50?'<a href="?'+esc(next.toString())+'">Next 50</a>':'');
}
async function inventory(db,s){
  const stock=await db.prepare(inventoryQuery).get();
  const moves=await db.prepare(`SELECT created,delta,reason FROM aw_stock UNION ALL
    SELECT submitted_at,-json_extract(details,'$.quantity'),'Reserved · '||reference FROM journal_orders WHERE json_extract(details,'$.inventoryAllocation')='journal-launch-31' UNION ALL
    SELECT a.created,json_extract(o.details,'$.quantity'),a.status||' · '||a.reference FROM aw_actions a JOIN journal_orders o USING(reference)
    WHERE (a.status='CANCELLED' OR (a.status='RETURNED' AND a.restock=1)) AND a.id=(SELECT MIN(b.id) FROM aw_actions b WHERE b.reference=a.reference AND b.status=a.status)
    AND json_extract(o.details,'$.inventoryAllocation')='journal-launch-31' ORDER BY 1 DESC LIMIT 100`).all();
  return cards(Object.entries(stock))+(Number(stock.available)<=5?'<p class="notice">Low stock · five or fewer journals available.</p>':'')+
    '<h2>Adjust physical stock</h2>'+form('adjust',s,hidden('operation',randomUUID())+'<div class="filters">'+field('delta','Units to add (+) or remove (−)','','type="number" required')+field('reason','Reason','','required maxlength="250"')+btn('Record adjustment')+'</div>')+
    '<h2>Latest inventory movements</h2>'+table(['Algeria time','Units','Reason'],moves.map(r=>[esc(fmtDate(r.created)),esc(r.delta),esc(r.reason)]));
}
async function notifications(db,s){
  const rows=await db.prepare('SELECT * FROM journal_notification_outbox ORDER BY rowid DESC LIMIT 100').all();
  const hist=await db.prepare('SELECT * FROM aw_notice_history ORDER BY id DESC LIMIT 100').all();
  return table(['Order','State','Attempts','Result','Action'],rows.map(r=>[keyLink(r.reference),esc(r.state),esc(r.attempts),esc(r.reason),
    r.state==='pending'&&Number(r.due)<=Date.now()/1000?form('retry',s,hidden('reference',r.reference)+btn('Send due notification')):
    r.state==='failed'?form('requeue',s,hidden('reference',r.reference)+btn('Retry after fixing cause')):
    r.state==='uncertain'?'Check Telegram manually before contacting the customer.':'—']))+
    '<h2>Recent notification history</h2>'+table(['Algeria time','Order','State','Result'],hist.map(r=>[esc(fmtDate(r.created)),keyLink(r.reference),esc(r.state),esc(r.reason)]));
}
const heading=s=>'<h1>'+esc(s)+'</h1>';
export async function admin(db,req,res,url){
  for(const [k,v] of Object.entries({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; img-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}))res.setHeader(k,v);
  const route=url.pathname.slice(7).replace(/\/+$/,'')||'overview', q=url.searchParams;
  if(route==='style.css'&&req.method==='GET'){res.setHeader('Content-Type','text/css');return res.end(readFileSync(new URL('./admin.css',import.meta.url)))}
  const s=await session(db,req);
  if(req.method==='POST'){
    if(!validOrigin(req)||req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return page(res,'Forbidden','Request rejected.',null,403);
    let raw='';for await(const part of req){raw+=part;if(Buffer.byteLength(raw)>8192)return page(res,'Invalid','Form too large.',null,413)}
    const d=Object.fromEntries(new URLSearchParams(raw));
    if(route==='login'){
      const code=await beginLogin(db,res);
      if(code!==200)return page(res,'Sign in',code===429?'Please wait before requesting another code.':'Sign-in delivery is unavailable.',null,code);
      return redirect(res,'/admin/verify?ref='+encodeURIComponent(d.reference||''));
    }
    if(route==='verify'){
      if(!await finishLogin(db,req,res,d.code))return page(res,'Sign in','Code expired or incorrect. <a href="/admin/verify">Try again</a>.',null,401);
      return redirect(res,refPath(d.reference));
    }
    if(!s||d.csrf!==s.csrf)return page(res,'Forbidden','Session or form expired.',null,403);
    if(route==='logout'){await logout(db,res,s);return redirect(res,'/admin')}
    if(route==='update'&&await updateOrder(db,{...d,paid:({'Collected':1,'Uncollected':0,'Refunded':2})[d.paid],version:Number(d.version),restock:d.restock==='yes'?1:0,
      cost:d.cost===''?null:Number(d.cost),carrier:d.carrier===''?null:Number(d.carrier)}))return redirect(res,refPath(d.reference));
    if(route==='adjust'&&await adjustStock(db,{...d,delta:Number(d.delta)}))return redirect(res,'/admin/inventory');
    if(route==='requeue')await db.prepare("UPDATE journal_notification_outbox SET state='pending',reason='admin_retry',attempts=0,due=0 WHERE reference=? AND state='failed'").run(d.reference);
    if(['requeue','retry'].includes(route)&&d.reference){await dispatchOne(db,d.reference);return redirect(res,'/admin/notifications')}
    return page(res,'Update declined',heading('Update declined')+'<p>Check the current order version, transition, tracking, payment and stock. Refresh before retrying.</p><a href="/admin">Overview</a>',s,409);
  }
  if(req.method!=='GET')return page(res,'Method unavailable','Method unavailable.',null,405);
  if(!s){
    const verify=route==='verify';
    return page(res,'Administrator sign-in','<section class="login panel">'+heading(verify?'Verify sign-in':'Administrator sign-in')+
      '<p class="muted">'+(verify?'Enter the 8-digit code in your private Telegram chat.':'Request a code in the authorized AW Telegram chat.')+'</p>'+
      form(verify?'verify':'login',null,hidden('reference',q.get('ref'))+(verify?field('code','Sign-in code','','inputmode="numeric" autocomplete="one-time-code" maxlength="8" required'):'')+btn(verify?'Verify code':'Send sign-in code'))+'</section>',null,route==='overview'||verify?200:401);
  }
  // Authenticated users revisiting sign-in or verification must return to the dashboard.
  if(route==='login'||route==='verify')return redirect(res,refPath(q.get('ref')));
  if(route==='shipments.csv'){
    const rows=await db.prepare("SELECT * FROM aw_orders WHERE status='READY TO SHIP' ORDER BY submitted_at").all();
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="AW-shipments.csv"'});
    return res.end(csv([['Reference','Name','Phone','Wilaya','Commune','Address','Delivery','Quantity','Delivery DZD','COD DZD'],...rows.map(r=>{const d=JSON.parse(r.details);return [r.reference,d.name,d.phone,locations[d.wilaya]?.fr||d.wilaya,d.commune,d.address,d.method,d.quantity,d.deliveryFee,d.total]})]));
  }
  if(route==='order'||route==='print'){
    const r=await db.prepare('SELECT * FROM aw_orders WHERE reference=?').get(q.get('ref')||'');
    if(!r)return page(res,'Order unavailable','Order unavailable.',s,404);
    const title=route==='print'?'Shipment summary':'Order detail';
    return page(res,title,heading(title)+await orderDetail(db,r,s,route==='print'),s);
  }
  const title=sections.find(x=>x.toLowerCase()===route);
  if(!title)return page(res,'Unknown page','Page unavailable.',s,404);
  let content;
  if(['overview','finances'].includes(route))content=await summary(db,q.get('period')||'All time',route==='finances');
  if(['orders','logistics'].includes(route))content=await list(db,q,route==='logistics');
  if(route==='inventory')content=await inventory(db,s);
  if(route==='notifications')content=await notifications(db,s);
  if(route==='settings')content='<div class="panel"><dl><dt>Environment</dt><dd>'+esc(process.env.VERCEL_ENV||'Local')+'</dd><dt>Currency</dt><dd>DZD</dd><dt>Time zone</dt><dd>Africa/Algiers</dd><dt>Administrator</dt><dd>Owner of configured private Telegram chat</dd><dt>Session lifetime</dt><dd>4 hours</dd><dt>Collection</dt><dd>Full COD remittance recorded by administrator</dd></dl></div>';
  return page(res,title,heading(title)+content,s);
}
