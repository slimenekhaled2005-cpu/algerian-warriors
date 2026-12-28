import {createPicker} from '/destination-picker.js';
const byId = id => document.getElementById(id);
const form = byId('checkout');
const fields = form.elements;
let ar = localStorage.awLanguage !== 'en';
let catalog, receipt, busy = false, message = '';
const t = (en, arabic) => ar ? arabic : en;
const money = amount => Number.isSafeInteger(amount) ? amount.toLocaleString('en-US') + t(' DZD',' دج') : '—';

const wilayaPicker=createPicker(byId('wilayaPicker'),'wilaya',t,()=>{
  communePicker.clear(); updateCommunes();resetDelivery();
});
const communePicker=createPicker(byId('communePicker'),'commune',t,resetDelivery);
function updateCommunes(){
  communePicker.set(wilayaPicker.value?.communes||[],Boolean(wilayaPicker.value));
}
function resetDelivery(){
  fields.address.value='';
  for(const radio of fields.method)radio.checked=false;
  render();
}
const whatsapp = text => 'https://wa.me/213780585353?text='+encodeURIComponent(text);
function translate() {
  document.title = t('Order the Journal','اطلب دفتر المحارب')+' | Algerian Warriors';
  document.documentElement.lang = t('en','ar');
  document.documentElement.dir = t('ltr','rtl');
  byId('lang').textContent = t('العربية','English');
  document.querySelectorAll('[data-en]').forEach(el => el.textContent = ar ? el.dataset.ar : el.dataset.en);
  byId('privacy').href = t('/privacy-en','/privacy-ar');
  wilayaPicker.set(Object.values(catalog?.locations||{}),Boolean(catalog));
  updateCommunes();
  render();
}
function toggleField(id, field, active) {
  byId(id).hidden = !active;
  field.disabled = !active;
  field.required = active;
}
function render() {
  const wilaya=wilayaPicker.value?.id, commune=communePicker.value;
  const selected=Boolean(commune);
  const row=commune && (wilaya==='19'?catalog.local[commune.localId]:catalog.wilayas[wilaya]);
  for (const radio of fields.method) {
    const amount = row?.[radio.value];
    radio.disabled = !Number.isSafeInteger(amount);
    if (radio.disabled) radio.checked = false;
    byId(radio.value+'Price').textContent = radio.disabled
      ? selected && catalog ? t('Not available in your destination.','غير متوفر في منطقتك.') : t('Select your destination','اختر وجهتك')
      : money(amount);
  }
  const unavailable = selected && catalog && !['home','desk'].some(method => Number.isSafeInteger(row?.[method]));
  const help = byId('noDelivery');
  help.hidden = !unavailable;
  if (unavailable) {
    const place = commune[t('fr','ar')]+' — '+wilayaPicker.value[t('fr','ar')];
    help.firstElementChild.textContent = t('Delivery to your area cannot be priced online yet. Message us and we will check with the carrier.','لا نستطيع حساب التوصيل إلى منطقتك من الموقع حاليًا. راسلنا وسنسأل شركة التوصيل.');
    help.lastElementChild.textContent = t('Ask on WhatsApp','اسألنا على واتساب');
    help.lastElementChild.href = whatsapp(t('Hello, I want to order The Warrior’s Journal to: ','السلام عليكم، أريد طلب دفتر المحارب إلى: ')+place);
  }
  toggleField('addressField',fields.address,fields.method.value === 'home');
  const max = catalog?.maximum ?? 0;
  fields.quantity.max = max;
  const quantity = fields.quantity.valueAsNumber;
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= max;
  const subtotal = valid ? quantity * catalog.unitPrice : null;
  const fee = row?.[fields.method.value];
  const discount = valid ? Math.min(quantity,catalog.promotionalRemaining) * catalog.discountPerUnit : 0;
  byId('discountRow').hidden = !discount;
  byId('discount').textContent = '−' + money(discount);
  const total = valid && Number.isSafeInteger(fee) ? subtotal - discount + fee : null;
  byId('capacity').textContent = !catalog ? '' : max ? t('Maximum per order: ','الحد الأقصى للطلب: ')+max : t('Ordering is currently unavailable.','الطلب غير متاح حاليًا.');
  byId('unit').textContent = (Number.isInteger(quantity)?quantity:'—')+' × '+money(catalog?.unitPrice);
  byId('subtotal').textContent = money(subtotal);
  byId('fee').textContent = money(fee);
  if(byId('total').textContent!==money(total)){
    const el=byId('total');el.classList.remove('quote-flash');void el.offsetWidth;el.classList.add('quote-flash');
    el.textContent=money(total);
  }
  byId('send').disabled = busy || total === null;
  form.hidden = Boolean(receipt);
  const errors = {stock:t('Stock or offer availability changed. Review the updated total before submitting again.','تغيّر المخزون أو توفر العرض. راجع المبلغ المحدّث قبل إرسال الطلب مجددًا.'),invalid:t('Check your phone and delivery details.','راجع رقم الهاتف وبيانات التوصيل.'),retry:t('Could not confirm your order. Please retry.','تعذّر تأكيد الطلب. أعد المحاولة.'),load:t('Could not load prices. Reload this page.','تعذّر تحميل الأسعار. أعد تحميل الصفحة.')};
  byId('status').textContent = receipt ? t('Order received · ','تم استلام طلبك · ')+receipt.reference+' · '+money(receipt.total) : errors[message] || '';
  const next = byId('nextStep');
  next.hidden = !receipt;
  if (receipt) {
    next.firstElementChild.textContent = t('We will contact you on your phone number to confirm the order before shipping. Keep your reference.','سنتواصل معك على رقم هاتفك لتأكيد الطلب قبل الإرسال. احتفظ برقم المرجع.');
    next.lastElementChild.textContent = t('Message us on WhatsApp','راسلنا على واتساب');
    next.lastElementChild.href = whatsapp(t('Hello, my order reference is: ','السلام عليكم، مرجع طلبي: ')+receipt.reference);
  }
}
async function refresh() {
  try {
    const response = await fetch('/api/journal/catalog');
    if (!response.ok) throw new Error();
    catalog = await response.json();
  } catch { catalog = null; message = 'load'; }
  translate();
}
byId('lang').onclick = () => { ar=!ar; localStorage.awLanguage=t('en','ar'); translate(); };
form.oninput = render;
form.onchange = render;
form.onsubmit = async event => {
  event.preventDefault();
  if (busy || byId('send').disabled || !form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form));
  data.quantity = Number(data.quantity);
  data.quotedDiscountUnits = Math.min(data.quantity,catalog.promotionalRemaining);
  data.wilaya = Number(wilayaPicker.value.id);
  data.communeCode = communePicker.value.id;
  busy = true; message=''; render();
  try {
    const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
    const slot = 'awPendingOrder:'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    const key = sessionStorage.getItem(slot) || crypto.randomUUID();
    sessionStorage.setItem(slot,key);
    const response = await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,key})});
    const result=await response.json();
    if (response.ok && result.reference) { receipt=result; sessionStorage.removeItem(slot); }
    else if (result.error==='availability_changed') { message='stock'; await refresh(); }
    else message=response.status===422 ? 'invalid' : 'retry';
  } catch { message='retry'; }
  finally { busy=false; render(); }
};
translate();
refresh();
