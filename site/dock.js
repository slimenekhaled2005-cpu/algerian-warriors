(() => {
  const routes = [
    ['/', 'Home','الرئيسية','M3 10l9-7 9 7v11h-6v-7H9v7H3z'],
    ['philosophy','Philosophy','الفلسفة','M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1z M12 6v14'],
    ['/journal','Journal','الدفتر','M5 3h14v18H5z M8 3v18 M11 8h5'],
    ['/alliance','Alliance','التحالف','M3 15l6-6 4 4 3-3 5 5 M3 19l6-6 4 4 3-3 5 5'],
    ['/join','Join AW','انضم','M12 4a4 4 0 1 0 .1 0 M4 21q0-8 8-8 M18 13v8 M14 17h8'],
    ['more','More','المزيد','M4 7h16 M4 12h16 M4 17h16']
  ];
  const groups={philosophy:[['/philosophy/mindset','Warrior mindset','عقلية المحارب'],['/philosophy/mind','The Mind','العقل'],['/philosophy/body','The Body','الجسد'],['/philosophy/spirit','The Spirit','الروح'],['/philosophy/code','The Code','الميثاق']],more:[['https://study.algerianwarriors.com/','AW STUDY','AW STUDY — الدراسة'],['/community','AW Community','مجتمع AW'],['/university-club','AW University Club','نادي AW الجامعي'],['/order','Order the Journal','اطلب الدفتر'],['/privacy-ar','الخصوصية بالعربية','الخصوصية بالعربية'],['/privacy-en','Privacy in English','الخصوصية بالإنجليزية']]};
  const dock=document.createElement('nav');
  dock.className='aw-dock';
  document.body.append(dock);
  document.documentElement.classList.add("aw-with-dock");
  const measure = () => document.documentElement.style.setProperty("--aw-dock-height", dock.offsetHeight+"px");
  if(typeof ResizeObserver==='function') new ResizeObserver(measure).observe(dock);else {measure();window.addEventListener('resize',measure,{passive:true});}
  let trigger;
  function close(focus=false){
    dock.querySelector('.aw-menu')?.remove();
    if(trigger){trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus();trigger=null;}
  }
  function render(){
    close();
    const lang=document.documentElement.lang==='ar'?2:1;
    dock.setAttribute('aria-label',lang===2?'التنقل الرئيسي':'Main navigation');
    dock.replaceChildren();
    for(const item of routes){
      const [path,,,icon]=item, group=groups[path];
      const el=document.createElement(group?'button':'a');
      const active=group?group.some(r=>r[0]===location.pathname):path===location.pathname;
      if(active)el.className='current';
      if(group){
        el.type='button';el.setAttribute('aria-expanded','false');
        el.onclick=()=>{
          const wasOpen=trigger===el;close();if(wasOpen)return;
          trigger=el;el.setAttribute('aria-expanded','true');
          const menu=document.createElement('div');menu.className='aw-menu';menu.id='aw-subnav';el.setAttribute('aria-controls',menu.id);
          const heading=document.createElement('div');heading.className='aw-menu-label';heading.textContent=lang===2?(path==='philosophy'?'فلسفة AW':'استكشف AW'):(path==='philosophy'?'AW PHILOSOPHY':'EXPLORE AW');menu.append(heading);
          group.forEach(r=>{const a=document.createElement('a');a.href=r[0];a.textContent=r[lang];if(r[0]===location.pathname)a.setAttribute('aria-current','page');menu.append(a)});
          el.after(menu);menu.querySelector('a')?.focus();
        };
      }else{el.href=path;if(active)el.setAttribute('aria-current','page');}
      el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icon+'"/></svg><span>'+item[lang]+'</span>';dock.append(el);
    }
  }
  render();new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&trigger)close(true)});
  document.addEventListener('pointerdown',e=>{if(!dock.contains(e.target))close()});
  dock.addEventListener('focusout',e=>{if(e.relatedTarget&&!dock.contains(e.relatedTarget))close()});
})();

/* AW-UX-003 RC03: add isolated, read-only shopping enhancements. */
(() => {
  const path=location.pathname.replace(/\/$/,'');
  if(path!=='/journal'&&path!=='/order')return;
  const root=document.documentElement;
  const ar=()=>root.lang==='ar';
  const tr=(en,a)=>ar()?a:en;
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
  const localized=[];
  function copy(tag,cls,en,a){const n=el(tag,cls);localized.push(()=>n.textContent=tr(en,a));return n}
  function sync(){localized.forEach(fn=>fn())}
  const listen=()=>{sync();new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['lang']})};
  function initJournal(){
    const gallery=document.querySelector('aw-journal-gallery'),main=document.querySelector('main'),order=document.getElementById('orderLink'),price=document.getElementById('price');
    if(!gallery||!main||!order||!price)return;
    root.classList.add('aw-rc03-journal');
    const section=order.parentElement;
    const trust=el('div','aw-shop-trust');trust.append(copy('span','','Cash on delivery','الدفع عند الاستلام'),copy('span','','ZR Express','ZR Express'));order.after(trust);
    order.after(copy('p','aw-shop-note','Review your exact total, current offer and delivery fee at checkout.','راجع المبلغ النهائي والعرض الحالي ورسوم التوصيل عند الطلب.'));
    const detail=el('section','aw-shop-detail');detail.append(copy('div','aw-shop-kicker','INSIDE THE JOURNAL','داخل الدفتر'),copy('h2','','Your next 12 weeks, on paper.','اثنا عشر أسبوعًا من الانضباط، على الورق.'));
    const grid=el('div','aw-shop-grid');
    for(const [en,a,d,da] of [['01 / Personal Promise','01 / الوعد الشخصي','Set an intention and write the promise you want to keep.','حدّد نيتك واكتب الوعد الذي تريد الوفاء به.'],['02 / Weekly & daily planning','02 / التخطيط الأسبوعي واليومي','Plan your week and track your daily commitments.','خطّط لأسبوعك وتابع التزاماتك اليومية.'],['03 / Review & progress','03 / المراجعة والتقدّم','Review your progress and reflect on the next step.','راجع تقدّمك وفكّر في الخطوة التالية.']]){const card=el('article');card.append(copy('h3','',en,a),copy('p','',d,da));grid.append(card)}
    detail.append(grid,copy('h2','','Before you order','قبل الطلب'));
    const faq=el('div','aw-shop-faq');
    for(const [q,qa,a,aa] of [['How do I pay?','كيف أدفع؟','Payment is made on delivery. The order summary shows the payable total.','يتم الدفع عند الاستلام. يعرض ملخص الطلب المبلغ المستحق.'],['How much is delivery?','كم تبلغ رسوم التوصيل؟','Choose your wilaya, commune and available delivery method at checkout to see the fee.','اختر الولاية والبلدية وطريقة التوصيل المتاحة في صفحة الطلب لمعرفة الرسوم.'],['When will my order arrive?','متى يصل طلبي؟','Delivery takes 2–3 days after we confirm your order.','يتم التوصيل خلال يومين إلى ثلاثة أيام بعد تأكيد طلبك.'],['What happens after I order?','ماذا يحدث بعد تقديم الطلب؟','We contact you by phone or WhatsApp to confirm the order.','نتواصل معك عبر الهاتف أو واتساب لتأكيد طلبك.'],['Can I exchange or return the journal?','هل يمكنني استبدال الدفتر أو إرجاعه؟','For a defective, damaged or incorrect journal, return it within four working days of delivery. Other statutory rights, including late delivery, remain protected.','إذا كان الدفتر معيبًا أو تالفًا أو غير مطابق للطلب، يمكنك إرجاعه خلال أربعة أيام عمل من الاستلام. وتبقى الحقوق القانونية الأخرى، ومنها عدم احترام آجال التوصيل، محفوظة.'],['Why does the cover say 90 days?','لماذا يذكر الغلاف 90 يومًا؟','The printed cover says 90 days; the journal contains 12 guided weeks (84 days).','يذكر الغلاف المطبوع 90 يومًا، بينما يحتوي الدفتر على 12 أسبوعًا موجّهًا (84 يومًا).'],['Can I see the inside pages?','هل يمكنني رؤية الصفحات الداخلية؟','Use the image gallery to explore the cover and selected interior pages.','استخدم معرض الصور لاستكشاف الغلاف وصفحات داخلية مختارة.'],['Is the launch offer still available?','هل عرض الإطلاق ما زال متاحًا؟','The applicable offer depends on remaining promotional stock. Checkout confirms the current price before you submit.','يعتمد العرض على المخزون الترويجي المتبقي. تؤكد صفحة الطلب السعر الحالي قبل الإرسال.']]){const d=el('details');d.append(copy('summary','',q,qa),copy('p','',a,aa));faq.append(d)}
    const policy=copy('a','aw-trust-policy','Read the full delivery and returns policy','اقرأ سياسة التوصيل والاستبدال والاسترجاع كاملة');policy.href='/delivery-policy';detail.append(faq,policy);main.append(detail);
    // Use the same public catalog and one-unit promotion logic as checkout; never modify the order API.
    let catalog=null;let loaded=false;
    const sticky=el('div','aw-order-sticky'),stickyPrice=el('strong'),stickyLink=copy('a','','Order the Journal','اطلب دفتر المحارب');
    stickyLink.href='/order';sticky.append(stickyPrice,stickyLink);document.body.append(sticky);
    const measureSticky=()=>root.style.setProperty('--aw-sticky-height',sticky.offsetHeight+'px');
    if(typeof ResizeObserver==='function')new ResizeObserver(measureSticky).observe(sticky);measureSticky();
    
    function syncSticky(){stickyPrice.textContent=price.querySelector('.aw-price-now')?.textContent||price.textContent;stickyLink.hidden=loaded&&(!catalog||catalog.maximum===0);order.hidden=stickyLink.hidden;}
    const watchPrice=new MutationObserver(syncSticky);watchPrice.observe(price,{childList:true,subtree:true,characterData:true});
    function showPrice(){if(!loaded){syncSticky();return}
      const valid=catalog&&Number.isSafeInteger(catalog.unitPrice)&&Number.isSafeInteger(catalog.discountPerUnit)&&Number.isSafeInteger(catalog.promotionalRemaining)&&catalog.discountPerUnit>=0&&catalog.discountPerUnit<=catalog.unitPrice&&catalog.promotionalRemaining>=0;
      if(!valid){price.textContent=tr('Price unavailable. Contact us on WhatsApp.','تعذّر تحميل السعر. تواصل معنا عبر واتساب.');catalog=null;syncSticky();return}
      if(catalog.maximum===0){price.textContent=tr('Ordering currently unavailable','الطلب غير متاح حاليًا');syncSticky();return}
      const discount=catalog.promotionalRemaining>0?catalog.discountPerUnit:0;
      const amount=catalog.unitPrice-discount;
      const format=n=>n.toLocaleString('en-US')+tr(' DZD',' دج');
      const current=el('span','aw-price-now',format(amount));
      current.setAttribute('aria-label',tr('Current price: ','السعر الحالي: ')+format(amount));
      price.replaceChildren(current);
      if(discount>0&&catalog.unitPrice>0){
        const previous=el('del','aw-price-original',format(catalog.unitPrice));
        previous.setAttribute('aria-label',tr('Original price: ','السعر الأصلي: ')+format(catalog.unitPrice));
        const percentage=Number((discount/catalog.unitPrice*100).toFixed(2));
        const badge=el('span','aw-price-discount','−'+percentage+'%');
        badge.setAttribute('aria-label',tr('Discount: ','الخصم: ')+percentage+'%');
        price.append(previous,badge);
        if(!price.dataset.awOfferPlayed){price.dataset.awOfferPlayed='1';price.classList.add('aw-price-animated')}
        else price.classList.remove('aw-price-animated');
      }else{price.classList.remove('aw-price-animated');delete price.dataset.awOfferPlayed}
    }
    localized.push(showPrice);listen();
    fetch('/api/journal/catalog',{cache:'no-store',signal:AbortSignal.timeout(8000)}).then(r=>{if(!r.ok)throw Error('catalog');return r.json()}).then(d=>{catalog=d}).catch(()=>{}).finally(()=>{loaded=true;showPrice()});
    // Native accessible dialog; leaves existing gallery navigation and animation untouched.
    if(typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal)return;
    const actions=el('div','aw-shop-actions'),open=copy('button','','Enlarge image','تكبير الصورة');open.type='button';
    actions.append(copy('small','','Swipe or use the gallery arrows','اسحب أو استخدم أسهم المعرض'),open);gallery.append(actions);
    const dialog=el('dialog','aw-shop-zoom');dialog.setAttribute('aria-labelledby','aw-shop-zoom-title');
    const head=el('div','aw-shop-zoom-head'),title=el('strong');title.id='aw-shop-zoom-title';const controls=el('div','aw-shop-zoom-controls');
    const zoom=copy('button','','Zoom in / out','تكبير / تصغير'),close=copy('button','','Close','إغلاق');zoom.type=close.type='button';controls.append(zoom,close);head.append(title,controls);
    const frame=el('div','aw-shop-zoom-image'),image=el('img');frame.append(image);dialog.append(head,frame);document.body.append(dialog);
    function reset(){frame.dataset.expanded='false';zoom.setAttribute('aria-pressed','false');frame.scrollTop=0;frame.scrollLeft=0}
    open.addEventListener('click',()=>{const pic=gallery.picture||gallery.querySelector('.awj-stage>.awj-image');if(!pic?.src||gallery.busy)return;image.src=pic.src;image.alt=pic.alt||tr('Journal page','صفحة الدفتر');title.textContent=image.alt;reset();dialog.showModal();close.focus()});
    zoom.addEventListener('click',()=>{const next=frame.dataset.expanded!=='true';frame.dataset.expanded=String(next);zoom.setAttribute('aria-pressed',String(next));if(!next){frame.scrollTop=0;frame.scrollLeft=0}});
    close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{reset();open.focus()});dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});sync();
  }
  function initOrder(){
    const form=document.getElementById('checkout');if(!form)return;
    root.classList.add('aw-rc03-order');const parts=[...form.querySelectorAll(':scope > fieldset')],summary=form.querySelector(':scope > aside');if(parts.length!==3||!summary)return;
    const ids=['aw-order-customer','aw-order-delivery','aw-order-quantity'];parts.forEach((p,i)=>{if(!p.id)p.id=ids[i]});if(!summary.id)summary.id='aw-order-summary';
    const intro=el('div','aw-order-intro');intro.append(copy('strong','','Cash on delivery · ZR Express','الدفع عند الاستلام · ZR Express'),copy('p','','Choose your destination and delivery option, then review the total before placing your order.','اختر وجهتك وطريقة التوصيل، ثم راجع المبلغ النهائي قبل إرسال الطلب.'));
    const steps=el('ol','aw-order-steps');[[parts[0],'01 · Details','01 · البيانات'],[parts[1],'02 · Delivery','02 · التوصيل'],[parts[2],'03 · Quantity','03 · الكمية'],[summary,'04 · Review','04 · المراجعة']].forEach(([target,en,a])=>{const item=el('li'),link=copy('a','',en,a);link.href='#'+target.id;item.append(link);steps.append(item)});intro.append(steps);form.prepend(intro);
    const note=copy('p','aw-shop-note','Review your name, phone, destination and total. No online payment is requested here.','راجع الاسم والهاتف والوجهة والمبلغ. لا يُطلب منك دفع إلكتروني هنا.');const send=document.getElementById('send');if(send)send.before(note);
    listen();
  }
  const init=()=>{if(path==='/journal')initJournal();else initOrder()};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else if(document.readyState==='interactive')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

/* AW-UX-003 RC04.1 — Precision Touch: clipped, point-origin feedback. */
(() => {
  if(typeof Element.prototype.animate!=='function'||typeof matchMedia!=='function')return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const active=new Map();
  const selector='button, a[href], summary, [role="button"], label.card, .location-panel li[role="option"]';
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function clear(node){const record=active.get(node);if(!record)return;active.delete(node);record.animation.cancel();node.remove()}
  function clearAll(){for(const node of [...active.keys()])clear(node)}
  function feedback(event,keyboard=false){
    if(motion.matches||!(event.target instanceof Element)||event.defaultPrevented)return;
    if(!keyboard&&(!event.isPrimary||event.button!==0))return;
    if(event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    const target=event.target.closest(selector);
    if(!target||target.closest('[inert],[aria-disabled="true"],[disabled]')||target.matches(':disabled')||target.querySelector('input:disabled'))return;
    if(target.classList.contains('skip'))return;
    const rect=target.getBoundingClientRect();
    if(rect.width<4||rect.height<4||rect.width>innerWidth*1.5||rect.height>innerHeight*1.5)return;
    const x=keyboard?rect.width/2:clamp(event.clientX-rect.left,0,rect.width);
    const y=keyboard?rect.height/2:clamp(event.clientY-rect.top,0,rect.height);
    const radius=Math.max(1,Math.hypot(Math.max(x,rect.width-x),Math.max(y,rect.height-y)));
    const overlay=document.createElement('span');
    overlay.setAttribute('aria-hidden','true');
    overlay.className='aw-touch-feedback';
    const computed=getComputedStyle(target);
    Object.assign(overlay.style,{position:'fixed',display:'block',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',overflow:'hidden',borderRadius:computed.borderRadius,pointerEvents:'none',zIndex:'2147483000',margin:'0',padding:'0',isolation:'isolate'});
    const wave=document.createElement('span');
    const light=target.matches('.primary,#orderLink,#send,.join,.rc06action');
    Object.assign(wave.style,{display:'block',position:'absolute',pointerEvents:'none',left:x+'px',top:y+'px',width:(radius*2)+'px',height:(radius*2)+'px',borderRadius:'50%',background:light?'radial-gradient(circle,rgba(255,255,255,.33),rgba(255,255,255,.20) 70%,rgba(255,255,255,.08) 100%)':'radial-gradient(circle,rgba(180,213,224,.42),rgba(124,175,194,.28) 70%,rgba(124,175,194,.08) 100%)',transform:'translate(-50%,-50%) scale(.025)',opacity:'0'});
    overlay.append(wave);
    // A native modal is in the top layer, so place its feedback inside the modal.
    (target.closest('dialog[open]')||document.body).append(overlay);
    while(active.size>=5)clear(active.keys().next().value);
    const animation=wave.animate([
      {transform:'translate(-50%,-50%) scale(.025)',opacity:.95},
      {transform:'translate(-50%,-50%) scale(.72)',opacity:.65,offset:.50},
      {transform:'translate(-50%,-50%) scale(1)',opacity:0}
    ],{duration:480,easing:'cubic-bezier(.2,.65,.3,1)',fill:'both'});
    active.set(overlay,{animation,pointerId:keyboard?null:event.pointerId});
    animation.finished.then(()=>clear(overlay),()=>clear(overlay));
  }
  document.addEventListener('pointerdown',event=>feedback(event),{passive:true});
  document.addEventListener('click',event=>{if(event.detail===0&&event.isTrusted)feedback(event,true)},{passive:true});
  document.addEventListener('pointercancel',event=>{for(const [node,record] of active)if(record.pointerId===event.pointerId)clear(node)},{passive:true});
  document.addEventListener('scroll',clearAll,{capture:true,passive:true});
  window.addEventListener('resize',clearAll,{passive:true});
  window.addEventListener('pagehide',clearAll);
  motion.addEventListener?.('change',clearAll);
})();

