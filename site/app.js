const provinces='Adrar|Chlef|Laghouat|Oum El Bouaghi|Batna|Béjaïa|Biskra|Béchar|Blida|Bouira|Tamanrasset|Tébessa|Tlemcen|Tiaret|Tizi Ouzou|Algiers|Djelfa|Jijel|Sétif|Saïda|Skikda|Sidi Bel Abbès|Annaba|Guelma|Constantine|Médéa|Mostaganem|M’Sila|Mascara|Ouargla|Oran|El Bayadh|Illizi|Bordj Bou Arréridj|Boumerdès|El Tarf|Tindouf|Tissemsilt|El Oued|Khenchela|Souk Ahras|Tipaza|Mila|Aïn Defla|Naâma|Aïn Témouchent|Ghardaïa|Relizane|Timimoun|Bordj Badji Mokhtar|Ouled Djellal|Béni Abbès|In Salah|In Guezzam|Touggourt|Djanet|El M’Ghair|El Meniaa|Aflou|Barika|El Kantara|Bir El Ater|El Aricha|Ksar Chellala|Aïn Oussara|Messaad|Ksar El Boukhari|Bou Saâda|El Abiodh Sidi Cheikh'.split('|');
const arabic='أدرار|الشلف|الأغواط|أم البواقي|باتنة|بجاية|بسكرة|بشار|البليدة|البويرة|تمنراست|تبسة|تلمسان|تيارت|تيزي وزو|الجزائر|الجلفة|جيجل|سطيف|سعيدة|سكيكدة|سيدي بلعباس|عنابة|قالمة|قسنطينة|المدية|مستغانم|المسيلة|معسكر|ورقلة|وهران|البيض|إليزي|برج بوعريريج|بومرداس|الطارف|تندوف|تيسمسيلت|الوادي|خنشلة|سوق أهراس|تيبازة|ميلة|عين الدفلى|النعامة|عين تموشنت|غرداية|غليزان|تيميمون|برج باجي مختار|أولاد جلال|بني عباس|عين صالح|عين قزام|تقرت|جانت|المغير|المنيعة|آفلو|بريكة|القنطرة|بئر العاتر|العريشة|قصر الشلالة|عين وسارة|مسعد|قصر البخاري|بوسعادة|الأبيض سيدي الشيخ'.split('|');
const $=s=>document.querySelector(s), f=$('form'),out=$('output'),submit=$('[type=submit]');
function newRequestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(18)), byte => byte.toString(16).padStart(2, '0')).join('');
}
let busy=false;
let ar=localStorage.awLanguage==='ar',reference='',errors=[],failed=false,key=newRequestKey(),last='';
const words=()=>ar?['الاسم الكامل','العمر','رقم الهاتف','الولاية','ما الموضوع الذي تحبّ أن تناقشه داخل Algerian Warriors؟','قرأتُ سياسة الخصوصية وأوافق على ميثاق Algerian Warriors.']:['Full name','Age','Phone number','Wilaya','What topic would you like to discuss within Algerian Warriors?','I have read the Privacy Policy and agree to the Algerian Warriors Code.'];
function render(){
 document.documentElement.lang=ar?'ar':'en';document.documentElement.dir=ar?'rtl':'ltr';$('#lang').textContent=ar?'English':'العربية';
 $('#title').textContent=ar?'انضمّ إلى الحركة':'Join the Movement';
 $('#notice').hidden=true;
 document.querySelectorAll('label span').forEach((s,i)=>s.textContent=words()[i]);
 const agreement=f.agree.parentElement.querySelector('span');
 const privacy=document.createElement('a'),code=document.createElement('a');
 privacy.textContent=ar?'سياسة الخصوصية':'Privacy Policy';
 privacy.href=ar?'/privacy-ar':'/privacy-en';
 code.textContent=ar?'ميثاق Algerian Warriors':'Algerian Warriors Code';
 code.href='/philosophy/code';
 for(const link of [privacy,code]){link.target='_blank';link.rel='noopener'}
 agreement.replaceChildren(ar?'قرأتُ ':'I have read the ',privacy,ar?' وأوافق على ':' and agree to the ',code,'.');
 $('#help').textContent=ar?'إجابتك تساعدنا نتعرّف على اهتماماتك ونربطوك بأعضاء يحبّوا يناقشوا نفس المواضيع.':'Your answer helps us understand your interests and connect you with members who enjoy discussing similar topics.';
 const selected=f.wilaya.value;f.wilaya.replaceChildren(new Option(ar?'اختر الولاية':'Select wilaya',''),...(ar?arabic:provinces).map((v,i)=>new Option(v,i+1)));f.wilaya.value=selected;
 submit.disabled=busy;
 submit.textContent=busy?(ar?'جارٍ الإرسال…':'Sending…'):ar?'أرسل طلب الانضمام':'Submit application';
 const ids=['name','age','phone','wilaya','topic','agree'];
 const hints=ar?['أدخل اسمك بالحروف.','أدخل العمر بالسنوات.','أدخل رقم هاتف جزائري صالحًا.','اختر ولايتك.','اكتب موضوعًا تحب مناقشته.','أكّد موافقتك للمتابعة.']:['Enter your name using letters.','Enter your age in years.','Enter a valid Algerian phone number.','Choose your wilaya.','Enter a topic you would like to discuss.','Confirm your agreement to continue.'];
 for(const [i,id] of ids.entries()){
   const field=f.elements[id],hintId='error-'+id;
   let hint=document.getElementById(hintId);
   if(!hint){hint=document.createElement('small');hint.id=hintId;hint.className='field-error';field.closest('label').append(hint);}
   const invalid=errors.includes(id);
   hint.hidden=!invalid;hint.textContent=invalid?hints[i]:'';
   field.setAttribute('aria-invalid',String(invalid));
   const description=[id==='topic'?'help':'',invalid?hintId:''].filter(Boolean).join(' ');
   if(description)field.setAttribute('aria-describedby',description);else field.removeAttribute('aria-describedby');
 }
 out.textContent=reference?(ar?'استلمنا طلبك. احتفظ برقم المرجع: ':'We received your application. Keep your reference number: ')+reference+'.':failed?(ar?'تعذّر تأكيد الحفظ. أعد المحاولة.':'Could not confirm saving. Please retry.'):errors.length?(ar?'راجع الحقول التالية: ':'Please check: ')+errors.map(k=>words()[ids.indexOf(k)]).join(ar?'، ':', '):'';
 if(reference){
   const receipt=document.createElement('strong');
   receipt.className='receipt';
   receipt.textContent=ar?'استلمنا طلبك.':'We received your application.';
   const number=document.createElement('bdi');
   number.dir='ltr';
   number.textContent=reference;
   out.replaceChildren(receipt, ar?' احتفظ برقم المرجع: ':' Keep your reference number: ',number,'.');
 }
 f.hidden=!!reference;f.style.display=reference?'none':'grid';
}
$('#lang').onclick=()=>{ar=!ar;localStorage.awLanguage=ar?'ar':'en';render()};render();
f.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;render();
 const data={name:f.elements.name.value,age:f.age.value===''?null:Number(f.age.value),phone:f.phone.value,wilaya:Number(f.wilaya.value),topic:f.topic.value,agree:f.agree.checked};
 if(last!==JSON.stringify(data))key=newRequestKey();last=JSON.stringify(data);
 try{const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,key})}),result=await r.json();errors=result.errors||[];failed=!r.ok&&!errors.length;if(r.ok&&result.reference)reference=result.reference;if(errors.length)f.elements[errors[0]].focus()}catch{failed=true}finally{busy=false;render()}};


