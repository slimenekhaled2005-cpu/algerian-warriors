import {notifyAfterSave} from './order-notifications.mjs';
import {locations} from './locations.mjs';
import {randomUUID} from 'node:crypto';
import {SETIF_RATES, WILAYA_RATES, RATE_DATE, getDeliveryFee} from './aw-delivery-rates.mjs';

export const unitPrice = 2500;
const allocated = 31;
const promotionalUnits = 30;
const discountPerUnit = unitPrice * 30 / 100;
const parcelLimit = 1;
const reserved = `SELECT COALESCE(SUM(json_extract(details,'$.quantity')),0) AS sold
  FROM journal_orders WHERE json_extract(details,'$.inventoryAllocation')='journal-launch-31'`;

export async function catalog(db) {
  const row = await db.prepare('SELECT (' + reserved + ') AS reserved').get();
  const sold = Number(row.reserved);
  const remaining = Math.max(0, allocated - sold);
  return {locations,wilayas:WILAYA_RATES, local:SETIF_RATES, unitPrice, discountPerUnit,
    promotionalRemaining:Math.max(0,promotionalUnits-sold), remaining,
    maximum:Math.min(parcelLimit, remaining)};
}

const accepted = new Set(['name','phone','wilaya','communeCode','address','method','quantity','key','quotedDiscountUnits']);
const clean = value => typeof value === 'string' ? value.trim() : '';
export async function placeOrder(db, data, reply, notify = notifyAfterSave) {
  if (Object.keys(data).some(key => !accepted.has(key))) return reply(422,{});
  const {wilaya, communeCode, method, quantity, key} = data;
  const name = clean(data.name);
  const phone = clean(data.phone).replace(/[ ()-]/g,'').replace(/^0/,'+213');
  const address = clean(data.address);
  if (!Number.isInteger(wilaya) || typeof communeCode !== 'string') return reply(422,{});
  const destination=locations[wilaya]?.communes.find(row=>row.id===communeCode);
  if(!destination) return reply(422,{});
  const commune=destination.fr;
  const localId=destination.localId;
  const deliveryFee = getDeliveryFee({wilayaCode:wilaya,localId,method});
  if (!name || name.length > 120 || !/^\+213(?:[567]\d{8}|[1-4]\d{7})$/.test(phone) ||
      !commune || commune.length > 120 || !deliveryFee ||
      (method === 'home' ? !address || address.length > 300 : data.address !== undefined) ||
      !Number.isSafeInteger(quantity) || quantity < 1 || quantity > parcelLimit ||
      typeof key !== 'string' || !/^[a-f0-9-]{36}$/i.test(key)) return reply(422,{});
  const subtotal = unitPrice * quantity;
  const quotedUnits = data.quotedDiscountUnits;
  if (!Number.isInteger(quotedUnits) || quotedUnits < 0 || quotedUnits > quantity) return reply(422,{});
  const discount = quotedUnits * discountPerUnit;
  const total = subtotal - discount + deliveryFee;
  if (!Number.isSafeInteger(total)) return reply(422,{});
  const details = JSON.stringify({name,phone,wilaya,commune,communeCode,localId,address,method,quantity,
    unitPrice,subtotal,discount,deliveryFee,total,payment:'COD',rateDate:RATE_DATE,
    discountedUnits:quotedUnits,inventoryAllocation:'journal-launch-31',status:'received'});
  // The capacity check and reservation are one SQLite write, including across workers.
  const reference = 'AW-ORDER-'+randomUUID().toUpperCase();
  await db.prepare(`INSERT INTO journal_orders(reference,request_id,details)
    SELECT ?,?,? FROM (${reserved})
    WHERE sold <= CAST(? AS INTEGER)
      AND MIN(CAST(? AS INTEGER), MAX(0, CAST(? AS INTEGER) - sold)) = CAST(? AS INTEGER)
    ON CONFLICT(request_id) DO NOTHING`).run(reference,key,details,allocated-quantity,quantity,promotionalUnits,quotedUnits);
  const saved = await db.prepare('SELECT reference,details FROM journal_orders WHERE request_id=?').get(key);
  if (!saved) return reply(409,{error:'availability_changed'});
  if (saved.details !== details) return reply(409,{error:'request_changed'});
  // The insert trigger queues atomically. A replay must never send a historical order.
  if (notify && saved.reference === reference) {
    try { await notify(db, reference); }
    catch { console.warn('order_notification_worker_unavailable'); }
  }
  return reply(200,{reference:saved.reference,unitPrice,quantity,subtotal,discount,deliveryFee,total});
}
