import { db, save, audit, ctx, find } from '../store.js';
import { can, verifyApprover, user } from '../auth.js';
import { t, lname } from '../i18n.js';
import { esc, mh, nh, money, num, modal, toast, confirmBox, askPin, dt } from '../ui.js';
import { rid } from '../crypto.js';
import { showReceipt } from '../receipt.js';
import { openCustomerForm } from './customers.js';

// The bill in progress lives here so it survives switching tabs.
const S = { cart: [], cust: null, disc: '', dtype: 'amt', method: 'cash', tender: '', q: '', cat: 'all' };
let root;

const CATS = ['all', 'grocery', 'household', 'snacks', 'drinks', 'other'];
const METHODS = ['cash', 'card', 'wallet', 'khata'];

function totals() {
  const sub = S.cart.reduce((a, l) => { const p = find.product(l.pid); return a + (p ? p.price * l.qty : 0); }, 0);
  let d = Number(S.disc) || 0;
  if (S.dtype === 'pct') d = (sub * d) / 100;
  d = Math.round(Math.min(Math.max(d, 0), sub));
  return { sub, d, total: sub - d };
}

export function mount(el) {
  root = el;
  root.innerHTML = `<div class="sell">
<div class="stack">
 <div class="card" style="display:flex;flex-direction:column;gap:12px">
  <label class="f">${esc(t('scan'))}<input id="q" type="text" autocomplete="off" placeholder="${esc(t('scan.ph'))}" value="${esc(S.q)}"></label>
  <div class="pills" id="cats"></div>
  <div class="tiles" id="tiles"></div>
 </div>
</div>
<aside class="card bill" id="bill" aria-label="${esc(t('bill'))}"></aside></div>`;
  const q = root.querySelector('#q');
  q.addEventListener('input', () => { S.q = q.value; drawTiles(); });
  q.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const s = S.q.trim().toLowerCase();
    if (!s) return;
    const exact = db.products.find((p) => p.active && p.barcode && p.barcode.toLowerCase() === s);
    const list = exact ? [exact] : filtered();
    if (list.length === 1) { add(list[0]); S.q = ''; q.value = ''; drawTiles(); } else if (!list.length) toast(t('not.found'), 'err');
  });
  root.querySelector('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (b) { S.cat = b.dataset.cat; drawCats(); drawTiles(); }
  });
  root.querySelector('#tiles').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pid]');
    if (b) { add(find.product(b.dataset.pid)); q.focus(); }
  });
  root.querySelector('#bill').addEventListener('click', onBill);
  root.querySelector('#bill').addEventListener('input', onBillInput);
  drawCats(); drawTiles(); drawBill();
  q.focus();
}

function drawCats() {
  root.querySelector('#cats').innerHTML = CATS.map((c) => `<button type="button" class="cat${S.cat === c ? ' on' : ''}" data-cat="${c}">${esc(c === 'all' ? t('cat.all') : t('cat.' + c))}</button>`).join('');
}

function filtered() {
  const s = S.q.trim().toLowerCase();
  return db.products.filter((p) => p.active && (S.cat === 'all' || p.category === S.cat) &&
    (!s || [p.name.en, p.name.ur, p.name.ps, p.barcode].some((x) => x && String(x).toLowerCase().includes(s))));
}

function drawTiles() {
  const list = filtered().slice(0, 80);
  const neg = db.settings.allowNegativeStock;
  root.querySelector('#tiles').innerHTML = list.length ? list.map((p) =>
    `<button type="button" class="tile" data-pid="${p.id}"${p.stock <= 0 && !neg ? ' disabled' : ''}><span class="sw"></span><span class="nm">${esc(lname(p.name))}</span><span class="pr">${mh(p.price)}</span><span class="sm muted">${esc(t('stock'))}: ${nh(p.stock)}</span></button>`).join('')
    : `<div class="empty" style="grid-column:1/-1">${esc(db.products.length ? t('not.found') : t('no.products'))}</div>`;
}

function add(p) {
  if (!p) return;
  const line = S.cart.find((l) => l.pid === p.id);
  const have = line ? line.qty : 0;
  if (have + 1 > p.stock && !db.settings.allowNegativeStock) { toast(t('v.stock', { n: p.stock }), 'err'); return; }
  if (line) line.qty += 1; else S.cart.push({ pid: p.id, qty: 1 });
  drawBill();
}

function drawBill() {
  const b = root.querySelector('#bill');
  const c = S.cust ? find.customer(S.cust) : null;
  const lines = S.cart.map((l) => {
    const p = find.product(l.pid);
    return `<div class="line"><div><div class="b">${esc(lname(p.name))}</div><div class="sm muted">${mh(p.price)}</div></div>
<div class="qty"><button type="button" data-act="dec" data-pid="${p.id}" aria-label="${esc(t('less'))}">−</button><span class="num b">${l.qty}</span><button type="button" data-act="inc" data-pid="${p.id}" aria-label="${esc(t('more'))}">+</button></div>
<button type="button" class="btn sm ghost" data-act="del" data-pid="${p.id}" aria-label="${esc(t('remove'))}">×</button></div>`;
  }).join('');
  b.innerHTML = `<div class="hd" style="margin:0"><h2>${esc(t('bill'))}</h2><span class="toolbar"><button type="button" class="btn sm" data-act="held">${esc(t('held'))}${db.held.length ? ' (' + db.held.length + ')' : ''}</button></span></div>
<div class="box"><div class="sum"><div><div class="sm muted b">${esc(t('customer'))}</div><div class="b">${esc(c ? c.name : t('walkin'))}</div>${c && c.balance ? `<div class="sm red">${esc(t('khata.bal'))}: ${mh(c.balance)}</div>` : ''}</div>
<button type="button" class="btn sm" data-act="cust">${esc(c ? t('change') : t('pick.customer'))}</button></div></div>
<div class="box">${lines || `<div class="empty" style="padding:14px">${esc(t('bill.empty'))}</div>`}</div>
<div class="frow"><label class="f">${esc(t('disc'))}<input id="disc" type="number" min="0" step="any" inputmode="decimal" value="${esc(S.disc)}"></label>
<label class="f">${esc(t('disc.type'))}<select id="dtype"><option value="amt"${S.dtype === 'amt' ? ' selected' : ''}>Rs</option><option value="pct"${S.dtype === 'pct' ? ' selected' : ''}>%</option></select></label></div>
<div class="box" id="sumbox"></div>
<div class="methods">${METHODS.map((m) => `<button type="button" data-act="method" data-m="${m}" class="${S.method === m ? 'on' : ''}">${esc(t('m.' + m))}</button>`).join('')}</div>
${S.method === 'cash' ? `<div class="frow"><label class="f">${esc(t('tendered'))}<input id="tender" type="number" min="0" step="any" inputmode="decimal" value="${esc(S.tender)}"></label><div class="b" id="chg" style="padding-bottom:10px"></div></div>` : ''}
<div class="frow"><button type="button" class="btn" data-act="hold"${S.cart.length ? '' : ' disabled'}>${esc(t('hold'))}</button><button type="button" class="btn" data-act="clear"${S.cart.length ? '' : ' disabled'}>${esc(t('clear'))}</button></div>
<button type="button" class="btn primary charge" data-act="charge"${S.cart.length ? '' : ' disabled'} id="charge"></button>`;
  updateTotals();
}

function updateTotals() {
  const { sub, d, total } = totals();
  const sb = root.querySelector('#sumbox');
  if (!sb) return;
  sb.innerHTML = `<div class="sum muted"><span>${esc(t('sub'))}</span>${mh(sub)}</div><div class="sum muted"><span>${esc(t('disc'))}</span>${mh(d)}</div><div class="sum total"><span>${esc(t('total'))}</span>${mh(total)}</div>`;
  root.querySelector('#charge').innerHTML = `${esc(t('charge'))} · ${mh(total)}`;
  const chg = root.querySelector('#chg');
  if (chg) {
    const tn = Number(S.tender) || 0;
    chg.innerHTML = tn >= total && total > 0 ? `${esc(t('r.change'))}: ${mh(tn - total)}` : '';
  }
}

function onBillInput(e) {
  if (e.target.id === 'disc') { S.disc = e.target.value; updateTotals(); }
  if (e.target.id === 'tender') { S.tender = e.target.value; updateTotals(); }
  if (e.target.id === 'dtype') { S.dtype = e.target.value; updateTotals(); }
}

function onBill(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const line = S.cart.find((l) => l.pid === b.dataset.pid);
  if (act === 'inc') add(find.product(b.dataset.pid));
  else if (act === 'dec' && line) { line.qty -= 1; if (line.qty <= 0) S.cart = S.cart.filter((l) => l !== line); drawBill(); } else if (act === 'del') { S.cart = S.cart.filter((l) => l !== line); drawBill(); } else if (act === 'method') { S.method = b.dataset.m; drawBill(); } else if (act === 'cust') pickCustomer();
  else if (act === 'clear') { reset(); drawBill(); } else if (act === 'hold') hold();
  else if (act === 'held') heldList();
  else if (act === 'charge') charge();
}

function reset() { S.cart = []; S.cust = null; S.disc = ''; S.dtype = 'amt'; S.tender = ''; S.method = 'cash'; }

function hold() {
  db.held.push({ id: rid(), ts: Date.now(), cart: S.cart, cust: S.cust, disc: S.disc, dtype: S.dtype });
  audit('hold', S.cart.length + ' lines');
  save(); reset(); drawBill(); toast(t('held.saved'));
}

function heldList() {
  if (!db.held.length) { toast(t('held.none')); return; }
  const m = modal({
    title: t('held'),
    body: db.held.map((h) => `<div class="box" style="margin-bottom:10px"><div class="sum"><span class="num">${dt(h.ts)}</span><span>${nh(h.cart.reduce((a, l) => a + l.qty, 0))} ${esc(t('items'))}</span></div><div class="toolbar"><button class="btn sm primary" data-r="${h.id}">${esc(t('resume'))}</button><button class="btn sm danger" data-d="${h.id}">${esc(t('delete'))}</button></div></div>`).join(''),
    actions: [{ label: t('close'), cls: 'btn', onClick: (api) => api.close() }]
  });
  m.el.addEventListener('click', (e) => {
    const r = e.target.closest('[data-r]');
    const d = e.target.closest('[data-d]');
    if (r) {
      if (S.cart.length) { toast(t('held.busy'), 'err'); return; }
      const h = db.held.find((x) => x.id === r.dataset.r);
      S.cart = h.cart; S.cust = h.cust; S.disc = h.disc; S.dtype = h.dtype;
      db.held = db.held.filter((x) => x !== h); save(); m.close(); drawBill();
    } else if (d) { db.held = db.held.filter((x) => x.id !== d.dataset.d); save(); m.close(); drawBill(); }
  });
}

function pickCustomer() {
  const m = modal({
    title: t('pick.customer'),
    body: `<div class="form"><input id="cq" type="text" placeholder="${esc(t('search'))}"><div id="cl"></div></div>`,
    actions: [
      { label: t('walkin'), cls: 'btn', onClick: (api) => { S.cust = null; api.close(); drawBill(); } },
      { label: t('add.customer'), cls: 'btn primary', onClick: (api) => { api.close(); openCustomerForm(null, (c) => { S.cust = c.id; drawBill(); }); } }
    ],
    onMount(api) {
      const draw = () => {
        const s = api.el.querySelector('#cq').value.trim().toLowerCase();
        const list = db.customers.filter((c) => !s || c.name.toLowerCase().includes(s) || (c.phone || '').includes(s)).slice(0, 30);
        api.el.querySelector('#cl').innerHTML = list.map((c) => `<button type="button" class="userbtn" data-c="${c.id}" style="margin-bottom:8px"><span><span class="b">${esc(c.name)}</span><small class="num">${esc(c.phone || '')}</small></span></button>`).join('') || `<div class="empty">${esc(t('none.yet'))}</div>`;
      };
      api.el.querySelector('#cq').addEventListener('input', draw);
      api.el.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { S.cust = b.dataset.c; api.close(); drawBill(); } });
      draw();
    }
  });
  return m;
}

async function charge() {
  const { sub, d, total } = totals();
  if (!S.cart.length) return;
  const me = user();
  // stock may have changed since the item was added
  for (const l of S.cart) {
    const p = find.product(l.pid);
    if (!db.settings.allowNegativeStock && l.qty > p.stock) { toast(`${lname(p.name)}: ${t('v.stock', { n: p.stock })}`, 'err'); return; }
  }
  let approvedBy = null;
  if (d > 0 && !can('discount.free')) {
    const pct = (d / sub) * 100;
    if (pct > db.settings.cashierDiscountMax) {
      const pin = await askPin(t('disc.approve', { n: db.settings.cashierDiscountMax }));
      if (!pin) return;
      const a = await verifyApprover(pin);
      if (!a) { toast(t('v.pin'), 'err'); return; }
      approvedBy = a.id;
    }
  }
  const cust = S.cust ? find.customer(S.cust) : null;
  if (S.method === 'khata') {
    if (!cust) { toast(t('v.khata.cust'), 'err'); return; }
    if (!(cust.creditLimit > 0) || cust.balance + total > cust.creditLimit) { toast(t('v.khata.limit', { n: Math.max(0, cust.creditLimit - cust.balance) }), 'err'); return; }
  }
  let tendered = 0, change = 0;
  if (S.method === 'cash' && S.tender !== '') {
    tendered = Number(S.tender);
    if (tendered < total) { toast(t('v.tender'), 'err'); return; }
    change = tendered - total;
  }
  const items = S.cart.map((l) => { const p = find.product(l.pid); return { pid: p.id, name: p.name.en, qty: l.qty, price: p.price, cost: p.cost }; });
  const sale = { id: rid(), no: ++db.counters.sale, ts: Date.now(), uid: me.id, customerId: cust ? cust.id : null, items, subtotal: sub, discount: d, total, method: S.method, tendered, change, status: 'done' };
  if (approvedBy) sale.approvedBy = approvedBy;
  db.sales.push(sale);
  S.cart.forEach((l) => { find.product(l.pid).stock -= l.qty; });
  if (S.method === 'khata') cust.balance += total;
  audit('sale', `#${sale.no} ${money(total)} ${S.method}${approvedBy ? ' approved' : ''}`);
  if (!save()) toast(t('v.save'), 'err');
  reset();
  drawBill(); drawTiles();
  showReceipt(sale, { onClose: () => { const q = root.querySelector('#q'); if (q) q.focus(); } });
}
