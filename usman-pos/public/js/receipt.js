import { db, find } from './store.js';
import { t, lname } from './i18n.js';
import { esc, modal, num, dt, money } from './ui.js';
import { openWA } from './util.js';

const nameOf = (i) => { const p = find.product(i.pid); return p ? lname(p.name) : i.name; };

export function receiptHTML(s) {
  const st = db.settings;
  const cust = s.customerId ? find.customer(s.customerId) : null;
  const u = find.user(s.uid);
  const rows = s.items.map((i) => `<div class="r"><span>${num(i.qty)} × ${esc(nameOf(i))}</span><span class="num">${num(i.price * i.qty)}</span></div>`).join('');
  return `<div class="receipt"><h3>${esc(lname(st.name))}</h3>
<div class="c">${esc(lname(st.address))}${st.phone ? '<br><span class="num">' + esc(st.phone) + '</span>' : ''}</div><hr>
<div class="r"><span>${esc(t('r.bill'))}</span><span class="num">#${s.no}</span></div>
<div class="r"><span>${esc(t('r.date'))}</span><span class="num">${dt(s.ts)}</span></div>
${u ? `<div class="r"><span>${esc(t('r.cashier'))}</span><span>${esc(u.name)}</span></div>` : ''}
${cust ? `<div class="r"><span>${esc(t('r.customer'))}</span><span>${esc(cust.name)}</span></div>` : ''}<hr>
${rows}<hr>
<div class="r"><span>${esc(t('sub'))}</span><span class="num">${num(s.subtotal)}</span></div>
${s.discount ? `<div class="r"><span>${esc(t('disc'))}</span><span class="num">-${num(s.discount)}</span></div>` : ''}
<div class="r t"><span>${esc(t('total'))}</span><span class="num">Rs ${num(s.total)}</span></div>
<div class="r"><span>${esc(t('r.paidBy'))}</span><span>${esc(t('m.' + s.method))}</span></div>
${s.method === 'cash' && s.tendered ? `<div class="r"><span>${esc(t('r.cash'))}</span><span class="num">${num(s.tendered)}</span></div><div class="r"><span>${esc(t('r.change'))}</span><span class="num">${num(s.change)}</span></div>` : ''}
${s.status === 'refunded' ? `<div class="c"><b>${esc(t('r.refunded'))}</b></div>` : ''}<hr>
<div class="c">${esc(lname(st.footer))}</div></div>`;
}

export function receiptText(s) {
  const st = db.settings;
  const lines = s.items.map((i) => `${i.qty} x ${nameOf(i)} = ${money(i.price * i.qty)}`);
  return [lname(st.name), `${t('r.bill')} #${s.no} - ${dt(s.ts)}`, '', ...lines, '',
    s.discount ? `${t('disc')}: -${money(s.discount)}` : null,
    `${t('total')}: ${money(s.total)}`, `${t('r.paidBy')}: ${t('m.' + s.method)}`, '', lname(st.footer)].filter((x) => x !== null).join('\n');
}

export function printReceipt(s) {
  const pa = document.getElementById('print-area');
  pa.innerHTML = receiptHTML(s);
  window.print();
  setTimeout(() => { pa.innerHTML = ''; }, 500);
}

export function showReceipt(s, { onClose } = {}) {
  const cust = s.customerId ? find.customer(s.customerId) : null;
  const m = modal({
    title: `${t('r.bill')} #${s.no}`,
    body: `${receiptHTML(s)}<label class="f" style="margin-top:14px">${esc(t('wa.sendTo'))}<input id="rphone" type="tel" dir="ltr" value="${esc(cust ? cust.phone : '')}" placeholder="03XX XXXXXXX"></label>`,
    actions: [
      { label: t('print'), cls: 'btn', onClick: () => printReceipt(s) },
      { label: t('wa.send'), cls: 'btn wa', onClick: (api) => { if (!openWA(api.el.querySelector('#rphone').value, receiptText(s))) alert(t('v.phone')); } },
      { label: t('done'), cls: 'btn primary', onClick: (api) => { api.close(); } }
    ]
  });
  if (onClose) {
    const orig = m.close;
    m.close = () => { orig(); onClose(); m.close = () => {}; };
  }
  return m;
}
