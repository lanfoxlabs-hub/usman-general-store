import { db, save, audit, find } from '../store.js';
import { can } from '../auth.js';
import { t, lname } from '../i18n.js';
import { esc, mh, nh, money, dt, dmy, toast, confirmBox } from '../ui.js';
import * as C from '../calc.js';
import { showReceipt } from '../receipt.js';
import { download, toCSV, today } from '../util.js';

const R = { preset: 'today', from: today(), to: today() };

function range() {
  const now = new Date();
  const d0 = C.sod(Date.now());
  if (R.preset === 'today') return [d0, d0 + C.DAY];
  if (R.preset === 'week') return [d0 - 6 * C.DAY, d0 + C.DAY];
  if (R.preset === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), d0 + C.DAY];
  if (R.preset === 'lastmonth') return [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime()];
  if (R.preset === 'year') return [new Date(now.getFullYear(), 0, 1).getTime(), d0 + C.DAY];
  const a = new Date(R.from + 'T00:00:00').getTime();
  const b = new Date(R.to + 'T00:00:00').getTime() + C.DAY;
  return [isNaN(a) ? d0 : a, isNaN(b) ? d0 + C.DAY : b];
}

export function mount(root) {
  const profit = can('reports.profit');
  const canRefund = can('refund');
  const presets = ['today', 'week', 'month', 'lastmonth', 'year', 'custom'];
  root.innerHTML = `<div class="pg"><div class="card"><div class="hd"><h2>${esc(t('nav.reports'))}</h2><button class="btn" id="csv">${esc(t('export.csv'))}</button></div>
<div class="toolbar"><select id="pre">${presets.map((p) => `<option value="${p}"${R.preset === p ? ' selected' : ''}>${esc(t('rp.' + p))}</option>`).join('')}</select>
<input id="from" type="date" value="${R.from}"${R.preset === 'custom' ? '' : ' hidden'}><input id="to" type="date" value="${R.to}"${R.preset === 'custom' ? '' : ' hidden'}></div></div>
<div id="out" class="pg"></div></div>`;
  const out = root.querySelector('#out');
  let rows = [];

  const draw = () => {
    const [a, b] = range();
    const all = db.sales.filter((s) => s.ts >= a && s.ts < b).sort((x, y) => y.ts - x.ts);
    rows = all;
    const done = all.filter((s) => s.status === 'done');
    const T = C.totals(done);
    const byMethod = {};
    done.forEach((s) => { byMethod[s.method] = (byMethod[s.method] || 0) + s.total; });
    const prods = C.topProducts(a, b, 10);
    out.innerHTML = `<div class="k4"><div class="kpi"><span>${esc(t('bills'))}</span><b>${nh(T.bills)}</b></div><div class="kpi"><span>${esc(t('k.revenue'))}</span><b>${mh(T.revenue)}</b></div>
${profit ? `<div class="kpi"><span>${esc(t('k.profit'))}</span><b>${mh(T.profit)}</b></div>` : ''}<div class="kpi"><span>${esc(t('disc'))}</span><b>${mh(T.discount)}</b></div></div>
<div class="card"><h2 style="margin-bottom:10px">${esc(t('by.method'))}</h2><div class="toolbar">${['cash', 'card', 'wallet', 'khata'].map((m) => `<span class="badge blue">${esc(t('m.' + m))}: ${mh(byMethod[m] || 0)}</span>`).join('')}</div></div>
<div class="card"><h2 style="margin-bottom:10px">${esc(t('sales.list'))}</h2>${all.length ? `<div class="tw"><table class="tbl"><thead><tr><th>#</th><th>${esc(t('r.date'))}</th><th>${esc(t('r.cashier'))}</th><th>${esc(t('r.customer'))}</th><th>${esc(t('r.paidBy'))}</th><th>${esc(t('total'))}</th>${profit ? `<th>${esc(t('k.profit'))}</th>` : ''}<th></th></tr></thead><tbody>${all.slice(0, 200).map((s) => `<tr><td class="num">${s.no}</td><td class="num">${dt(s.ts)}</td><td>${esc((find.user(s.uid) || {}).name || '?')}</td><td>${esc(s.customerId ? (find.customer(s.customerId) || {}).name || '' : '—')}</td><td>${esc(t('m.' + s.method))}</td><td>${mh(s.total)}</td>${profit ? `<td>${mh(C.profitOf(s))}</td>` : ''}<td class="act">${s.status === 'refunded' ? `<span class="badge red">${esc(t('r.refunded'))}</span> ` : ''}<button class="btn sm" data-v="${s.id}">${esc(t('view'))}</button>${canRefund && s.status === 'done' ? ` <button class="btn sm danger" data-r="${s.id}">${esc(t('refund'))}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>${all.length > 200 ? `<p class="muted sm">${esc(t('showing.200'))}</p>` : ''}` : `<div class="empty">${esc(t('none.yet'))}</div>`}</div>
<div class="card"><h2 style="margin-bottom:10px">${esc(t('by.product'))}</h2>${prods.length ? `<div class="tw"><table class="tbl"><thead><tr><th>${esc(t('p.name'))}</th><th>${esc(t('sold'))}</th><th>${esc(t('earning'))}</th>${profit ? `<th>${esc(t('k.profit'))}</th>` : ''}</tr></thead><tbody>${prods.map((r) => { const p = find.product(r.pid); return `<tr><td>${esc(p ? lname(p.name) : r.name)}</td><td>${nh(r.qty)}</td><td>${mh(r.revenue)}</td>${profit ? `<td>${mh(r.profit)}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none.yet'))}</div>`}</div>`;
  };

  root.querySelector('#pre').addEventListener('change', (e) => {
    R.preset = e.target.value;
    root.querySelector('#from').hidden = root.querySelector('#to').hidden = R.preset !== 'custom';
    draw();
  });
  root.querySelector('#from').addEventListener('change', (e) => { R.from = e.target.value; draw(); });
  root.querySelector('#to').addEventListener('change', (e) => { R.to = e.target.value; draw(); });
  root.querySelector('#csv').addEventListener('click', () => {
    const head = ['No', 'Date', 'Cashier', 'Customer', 'Method', 'Status', 'Subtotal', 'Discount', 'Total'];
    if (profit) head.push('Profit');
    const body = rows.map((s) => {
      const r = [s.no, dt(s.ts), (find.user(s.uid) || {}).name || '', s.customerId ? (find.customer(s.customerId) || {}).name || '' : '', s.method, s.status, s.subtotal, s.discount, s.total];
      if (profit) r.push(Math.round(C.profitOf(s)));
      return r;
    });
    download(`sales-${today()}.csv`, toCSV([head, ...body]), 'text/csv');
    audit('export', 'sales csv'); save();
  });
  out.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-v]');
    const r = e.target.closest('[data-r]');
    if (v) showReceipt(db.sales.find((s) => s.id === v.dataset.v));
    if (r) {
      const s = db.sales.find((x) => x.id === r.dataset.r);
      if (!(await confirmBox(t('refund.confirm', { no: s.no, amt: money(s.total) }), { danger: true, ok: t('refund') }))) return;
      s.status = 'refunded';
      s.items.forEach((i) => { const p = find.product(i.pid); if (p) p.stock += i.qty; });
      if (s.method === 'khata' && s.customerId) { const c = find.customer(s.customerId); if (c) c.balance = Math.max(0, c.balance - s.total); }
      audit('refund', `#${s.no} ${money(s.total)}`);
      save(); toast(t('saved')); draw();
    }
  });
  draw();
}
