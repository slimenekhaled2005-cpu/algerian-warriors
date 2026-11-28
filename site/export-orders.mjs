import {writeFileSync} from 'node:fs';

export async function exportOrders(db, destination) {
  if (!destination) throw new Error('Provide a new private CSV file path.');
  const fields = ['reference','submitted_at','name','phone','wilaya','commune','address','method','localId','quantity','unitPrice','subtotal','discount','deliveryFee','total','status'];
  function csvCell(value) {
    let text = String(value ?? '');
    if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  }
  const lines = [fields.join(',')];
  for (const row of await db.prepare('SELECT reference, submitted_at, details FROM journal_orders ORDER BY submitted_at, reference').all()) {
    const order = {...JSON.parse(row.details), reference:row.reference, submitted_at:row.submitted_at};
    lines.push(fields.map(field => csvCell(order[field])).join(','));
  }
  writeFileSync(destination,'\ufeff'+lines.join('\r\n')+'\r\n',{flag:'wx',mode:0o600});
  console.log('Exported orders:', lines.length-1);
}
