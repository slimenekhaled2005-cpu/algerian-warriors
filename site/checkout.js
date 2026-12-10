import {createPicker} from '/destination-picker.js';
const byId = id => document.getElementById(id);
const form = byId('checkout');
const fields = form.elements;
let ar = localStorage.awLanguage === 'ar';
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
function translate() {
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
    const response = await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json','X-AW-Order-Key':key},body:JSON.stringify({...data,key})});
    const result=await response.json();
    if (response.ok && result.reference) {
      receipt=result;
      sessionStorage.removeItem(slot);
      const {quantity,subtotal,discount,total}=result;
      window.dispatchEvent(new CustomEvent('aw:recorded',{detail:{key,quantity,subtotal,discount,total}}));
    }
    else if (result.error==='availability_changed') { message='stock'; await refresh(); }
    else message=response.status===422 ? 'invalid' : 'retry';
  } catch { message='retry'; }
  finally { busy=false; render(); }
};
translate();
refresh();
