(() => {
  const form=document.querySelector('#application'), output=form.querySelector('output');
  let records, failed=false, receipt='', error='', key=crypto.randomUUID(), previous='';
  const ar=()=>localStorage.awLanguage!=='en';
  const t=(en,arabic)=>ar()?arabic:en;
  function record(parent, obj, keys){
    const box=document.createElement('article');box.className='entry';
    for(const k of keys){
      if(!obj[k])continue;
      const el=document.createElement(k==='name'?'h3':k==='image'?'img':k==='website'?'a':'p');
      if(k==='image'){el.src=obj[k];el.alt='';el.loading='lazy';}
      else if(k==='website'){el.href=obj[k];el.textContent=obj[k];el.rel='noopener noreferrer';}
      else el.textContent=obj[k];
      box.append(el);
    }
    parent.append(box);
  }
  function render(){document.title=t('AW — THE ALLIANCE','تحالف AW');
    document.documentElement.lang=t('en','ar');document.documentElement.dir=t('ltr','rtl');
    document.querySelector('#language').textContent=t('العربية','English');
    form.querySelectorAll('option[data-ar]').forEach(o=>o.textContent=ar()?o.dataset.ar:o.dataset.en);
    const allies=document.querySelector('#allies'),ops=document.querySelector('#operations');
    const waiting=failed?t('Could not load records. Refresh to retry.','تعذّر تحميل السجلات. حدّث الصفحة للمحاولة مجددًا.'):t('Loading…','جارٍ التحميل…');
    allies.textContent=records?t('The first place in our directory is open. Approved clubs will appear here with their permission.','مكان النادي الأول شاغر. ستظهر هنا النوادي المعتمدة بعد موافقتها.'):waiting;
    ops.textContent=records?t('Our first documented collaboration will appear here.','سيظهر هنا أول نشاط مشترك بعد توثيقه.'):waiting;
    if(records?.allies.length){allies.replaceChildren();for(const a of records.allies)record(allies,a,['image','name','organization','wilaya','category','description','website','projects']);}
    if(records?.operations.length){ops.replaceChildren();for(const o of records.operations)record(ops,{...o,clubs:o.clubs.map(ref=>records.allies.find(a=>a.ref===ref)?.name).join(' · ')},['image','name','description','clubs','date','location','status']);}
    output.textContent=receipt?t('Proposal received. Reference ','استلمنا المقترح. مرجعك ')+receipt:error;
  }
  document.querySelector('#language').onclick=()=>{localStorage.awLanguage=t('ar','en');render()};
  form.onsubmit=async event=>{
    event.preventDefault();
    const d=Object.fromEntries(new FormData(form));d.agree=form.elements.agree.checked;d.consentVersion='alliance-2026-11-23';
    if(!d.email.trim()&&!d.phone.trim()){output.textContent=t('Enter an email or phone number.','أدخل بريدًا إلكترونيًا أو رقم هاتف.');form.elements.email.focus();return;}
    const fingerprint=JSON.stringify(d);
    if(fingerprint!==previous){key=crypto.randomUUID();previous=fingerprint;}
    const button=form.querySelector('button');button.disabled=true;receipt='';output.textContent=t('Sending…','جارٍ الإرسال…');
    try{
      const res=await fetch('/api/alliance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,key})});
      const result=await res.json();
      if(!res.ok||!result.reference){if(result.errors?.length)form.elements.namedItem(result.errors[0])?.focus();throw Error();}
      receipt=result.reference;form.reset();previous='';error='';
    }catch{error=t('Could not confirm your submission. Check the fields and try again.','تعذّر تأكيد الاستلام. راجع الحقول وحاول مجددًا.');}
    finally{button.disabled=false;render();}
  };
  render();
  fetch('/api/alliance/directory').then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{records=d;render()}).catch(()=>{failed=true;render()});
})();

