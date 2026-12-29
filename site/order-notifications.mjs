import {locations} from './locations.mjs';

export async function initializeNotifications(db) {
  await db.exec(`CREATE TABLE IF NOT EXISTS journal_notification_outbox (
    reference TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0,
    message_id TEXT, reason TEXT)`);
  await db.exec(`CREATE INDEX IF NOT EXISTS journal_notification_due
    ON journal_notification_outbox(state,due)`);
  // Enqueue in the same transaction as the new order. Existing orders stay historical.
  await db.exec(`CREATE TRIGGER IF NOT EXISTS journal_notify_insert AFTER INSERT ON journal_orders
    BEGIN INSERT OR IGNORE INTO journal_notification_outbox(reference) VALUES (NEW.reference); END`);
}

const divider = '━━━━━━━━━━━━━━━━━━';
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Africa/Algiers', dateStyle:'medium', timeStyle:'medium'
});

function message(row, test, host) {
  return [divider,'ALGERIAN WARRIORS','COMMAND CENTER — NEW ORDER',divider,'',
    test ? '🔴 TEST ORDER — NEW ORDER RECEIVED' : '🔴 NEW ORDER RECEIVED','',
    'Order ID: '+row.reference, "Product: THE WARRIOR\x27S JOURNAL",
    'Quantity: '+row.quantity,'Wilaya: '+(locations[row.wilaya]?.fr ?? row.wilaya),'Commune: '+row.commune,
    'Delivery: '+({home:'Home',desk:'Stop Desk'}[row.method]),'',divider,'',
    'Subtotal: '+row.subtotal+' DA','Discount: '+row.discount+' DA',
    'Delivery: '+row.fee+' DA','TOTAL COD: '+row.total+' DA','',divider,'',
    'Status: '+row.status,
    'Date: '+dateFormat.format(new Date(row.submitted_at.replace(' ','T')+'Z'))+' (Algeria)',
    ...(host?['','Order dashboard: https://'+host+'/admin/order?ref='+encodeURIComponent(row.reference)]:[]),'','AW — INTELLIGENCE DIVISION'].join('\n');
}

// A claim always names a single order. There is deliberately no queue-wide drain.
export async function dispatchOne(db, reference, env = process.env, send = fetch) {
  if (typeof reference !== 'string' || !/^AW-ORDER-[A-Z0-9-]{1,70}$/.test(reference)) return false;
  // An expired send lease is ambiguous. Automatic re-send could duplicate a delivered message.
  await db.prepare(`UPDATE journal_notification_outbox SET state='uncertain',reason='lease_expired'
    WHERE reference=? AND state='sending' AND due<=unixepoch()`).run(reference);
  const row = await db.prepare(`UPDATE journal_notification_outbox
    SET state='sending', attempts=attempts+1, due=unixepoch()+120
    WHERE reference=? AND state='pending' AND due<=unixepoch()
    RETURNING reference,attempts`).get(reference);
  if (!row) return false;
  let state='pending', reason='missing_configuration', delay=60, messageId='';
  if (/^[1-9]\d*$/.test(env.TELEGRAM_CHAT_ID || '') && env.TELEGRAM_BOT_TOKEN) {
    try {
      const order=await db.prepare(`SELECT reference,submitted_at,
      json_extract(details,'$.wilaya') wilaya,json_extract(details,'$.commune') commune,
      json_extract(details,'$.method') method,json_extract(details,'$.quantity') quantity,
      json_extract(details,'$.subtotal') subtotal,json_extract(details,'$.discount') discount,
      json_extract(details,'$.deliveryFee') fee,json_extract(details,'$.total') total,
      status FROM aw_orders WHERE reference=?`).get(row.reference);
      if (!order) throw new Error('Order unavailable');
      const body=JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,protect_content:true,link_preview_options:{is_disabled:true},text:message(order,env.VERCEL_ENV!=='production',env.VERCEL_ENV==='production'?'www.algerianwarriors.com':env.VERCEL_URL)});
      const response=await send('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
        headers:{'Content-Type':'application/json'},body
      });
      const result=await response.json();
      if (response.ok && result.ok && result.result?.chat?.type==='private' &&
          String(result.result.chat.id)===env.TELEGRAM_CHAT_ID && Number.isSafeInteger(result.result.message_id)) {
        state='sent'; reason='accepted'; messageId=String(result.result.message_id);
      } else if (result.ok===false && result.error_code===429) {
        reason='rate_limited'; delay=Math.max(delay,Number(result.parameters?.retry_after)||0);
      } else if (result.ok===false && result.error_code>=400 && result.error_code<500) {
        state='failed'; reason='api_rejected';
      } else { state='uncertain'; reason='unconfirmed_response'; }
    } catch { state='uncertain'; reason='unconfirmed_response'; }
  }
  if (state==='pending') {
    delay=Math.max(delay,60*2**(Number(row.attempts)-1));
    if (Number(row.attempts)>=5) state='failed';
  }
  await db.prepare(`UPDATE journal_notification_outbox SET state=?,reason=?,message_id=?,due=unixepoch()+?
    WHERE reference=? AND state='sending' AND attempts=CAST(? AS INTEGER)`)
    .run(state,reason,messageId,delay,row.reference,row.attempts);
  console.info('order_notification',state,reason);
  return true;
}

export async function notifyAfterSave(db, reference) {
  try {
    await dispatchOne(db,reference);
  } catch { console.warn('order_notification_worker_unavailable'); }
}
