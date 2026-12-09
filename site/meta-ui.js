(()=>{
  const pages=['/','/journal','/order'];
  if(location.search || location.hash || window!==top)return;
  const ar=document.documentElement.lang.startsWith('ar') || localStorage.awLanguage==='ar';
  const label=(en,arabic)=>ar?arabic:en;
  const read=()=>document.cookie.match(/(?:^|;\s*)aw_ads=([^;]+)/)?.[1];
  const granted=()=>!localStorage.awAdsWithdraw && /^[0-9a-f-]{36}$/.test(read()||'');
  let frame,ready=false,queue=[],request;
  const panel=document.createElement('aside');
  function button(name,fn){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=fn;panel.append(b);}
  function stop(){request?.abort();frame?.remove();frame=null;ready=false;queue=[];}
  function emit(name,id,params={}) {
    if(!granted() || !frame || location.search || location.hash)return;
    const seen='awMeta:'+id;
    if(sessionStorage.getItem(seen))return;
    const deliver=()=>{if(!granted() || !frame)return;frame.contentWindow.postMessage({name,id,params},'*');sessionStorage.setItem(seen,'1');};
    if(ready)deliver();else queue.push(deliver);
  }
  function start(){
    if(frame || !pages.includes(location.pathname) || !granted())return;
    frame=document.createElement('iframe');frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';frame.onload=()=>{ready=true;queue.splice(0).forEach(fn=>fn());};
    frame.src='/aw-meta/frame';document.body.append(frame);
    const visit=history.state?.awVisit||crypto.randomUUID();
    history.replaceState({...history.state,awVisit:visit},'');
    emit('PageView','pv-'+visit);
    if(location.pathname==='/journal')emit('ViewContent','view-'+visit,{content_ids:['warriors-journal'],content_type:'product'});
    if(location.pathname==='/order')emit('InitiateCheckout','checkout-'+visit,{content_ids:['warriors-journal'],content_type:'product'});
  }
  async function choose(yes){
    if(!yes){localStorage.awAdsWithdraw='1';stop();}
    try{
      const res=await fetch('/aw-meta/consent',{method:'POST',keepalive:true,headers:{'X-AW-Choice':yes?'allow':'withdraw'}});
      if(!res.ok)throw Error();
      delete localStorage.awAdsWithdraw;
      localStorage.setItem('awAdsChanged',crypto.randomUUID());sync();
    }catch{
      panel.replaceChildren(document.createTextNode(label('Could not save preferences. ','تعذر حفظ اختيارك. ')));
      button(label('Retry','أعد المحاولة'),()=>choose(yes));
    }
  }
  function sync(){
    panel.replaceChildren();if(granted())start();else stop();
    if(granted())button(label('Withdraw advertising consent','سحب الموافقة على الإعلانات'),()=>choose(false));
    else if(read()==='denied')button(label('Advertising preferences','تفضيلات الإعلانات'),options);
    else options();
  }
  function options(){
    panel.replaceChildren(document.createTextNode(label('Allow optional Meta advertising measurement? ','هل تسمح بقياس فعالية الإعلانات عبر Meta؟ ')));
    button(label('Allow','أوافق'),()=>choose(true));button(label('Decline','أرفض'),()=>choose(false));
    const link=document.createElement('a');link.href=ar?'/privacy-ar':'/privacy-en';link.textContent=label(' Privacy policy',' سياسة الخصوصية');panel.append(link);
  }
  window.addEventListener('aw:recorded',async({detail})=>{
    if(!granted()||!frame)return;
    const grant=read(),{key,quantity,subtotal,discount,total}=detail;
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('AW:OrderPlaced:'+key));
    const id=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
    if(read()===grant)emit('OrderPlaced',id,{currency:'DZD',value:total,num_items:quantity,content_ids:['warriors-journal'],
      content_type:'product',contents:[{id:'warriors-journal',quantity,item_price:(subtotal-discount)/quantity}]});
  });
  if(localStorage.awAdsWithdraw)choose(false);
  addEventListener('storage',e=>{if(['awAdsChanged','awAdsWithdraw'].includes(e.key))sync();});
  addEventListener('pageshow',sync);document.body.append(panel);sync();
})();
