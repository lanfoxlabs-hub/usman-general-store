import { db, save, audit, find, CATS, UNITS } from '../store.js';
import { can } from '../auth.js';
import { t, lname } from '../i18n.js';
import { esc, mh, nh, money, modal, toast, confirmBox } from '../ui.js';
import { rid } from '../crypto.js';

const F = { q: '', cat: 'all', low: false };

function form(p, done) {
  const edit = !!p;
  const costOK = can('products.cost');
  const opts = (arr, cur, key) => arr.map((x) => `<option value="${x}"${cur === x ? ' selected' : ''}>${esc(t(key + x))}</option>`).join('');
  modal({
    title: edit ? t('edit.product') : t('add.product'), wide: true,
    body: `<form id="pf" class="form">
<div class="two"><label class="f">${esc(t('p.name'))} (English) *<input id="n-en" required maxlength="80" value="${esc(p ? p.name.en : '')}"></label>
<label class="f">${esc(t('barcode'))}<input id="p-bc" dir="ltr" maxlength="40" value="${esc(p ? p.barcode : '')}"></label></div>
<div class="two"><label class="f">${esc(t('p.name'))} (اردو)<input id="n-ur" dir="rtl" maxlength="80" value="${esc(p ? p.name.ur : '')}"></label>
<label class="f">${esc(t('p.name'))} (پښتو)<input id="n-ps" dir="rtl" maxlength="80" value="${esc(p ? p.name.ps : '')}"></label></div>
<div class="two"><label class="f">${esc(t('category'))}<select id="p-cat">${opts(CATS, p ? p.category : 'grocery', 'cat.')}</select></label>
<label class="f">${esc(t('unit'))}<select id="p-unit">${opts(UNITS, p ? p.unit : 'pcs', 'unit.')}</select></label></div>
<div class="two">${costOK ? `<label class="f">${esc(t('cost'))} (Rs)<input id="p-cost" type="number" min="0" step="any" inputmode="decimal" value="${p ? p.cost : ''}"></label>` : ''}
<label class="f">${esc(t('price'))} (Rs) *<input id="p-price" type="number" min="0" step="any" inputmode="decimal" required value="${p ? p.price : ''}"></label></div>
<div class="two"><label class="f">${esc(t('stock'))}<input id="p-stock" type="number" step="any" inputmode="decimal" value="${p ? p.stock : 0}"></label>
<label class="f">${esc(t('min.stock'))}<input id="p-min" type="number" min="0" step="any" inputmode="decimal" value="${p ? p.minStock : 10}"></label></div>
<div class="err" id="p-err" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'pf' }],
    onMount(api) {
      const el = api.el;
      el.querySelector('#pf').addEventListener('submit', (e) => {
        e.preventDefault();
        const g = (id) => el.querySelector(id).value.trim();
        const err = el.querySelector('#p-err');
        const en = g('#n-en');
        const price = Number(g('#p-price'));
        if (!en) { err.textContent = t('v.name'); return; }
        if (!(price > 0)) { err.textContent = t('v.price'); return; }
        const bc = g('#p-bc');
        if (bc && db.products.some((x) => x !== p && x.active && x.barcode === bc)) { err.textContent = t('v.dupbarcode'); return; }
        const rec = p || { id: rid(), cost: 0, active: true };
        const oldPrice = p ? p.price : null;
        Object.assign(rec, {
          name: { en, ur: g('#n-ur'), ps: g('#n-ps') }, barcode: bc, category: g('#p-cat'), unit: g('#p-unit'),
          price, stock: Number(g('#p-stock')) || 0, minStock: Math.max(0, Number(g('#p-min')) || 0)
        });
        const c = el.querySelector('#p-cost');
        if (c) rec.cost = Math.max(0, Number(c.value) || 0);
        if (!edit) db.products.push(rec);
        audit(edit ? 'product.edit' : 'product.add', `${en}${oldPrice !== null && oldPrice !== price ? ` price ${oldPrice}→${price}` : ''}`);
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

function adjust(p, done) {
  modal({
    title: `${t('adjust')} – ${lname(p.name)}`,
    body: `<form id="af" class="form"><div class="sum b"><span>${esc(t('stock'))}</span>${nh(p.stock)}</div>
<label class="f">${esc(t('adjust.by'))}<input id="a-n" type="number" step="any" inputmode="decimal" required placeholder="+10 / -2"></label>
<label class="f">${esc(t('reason'))}<select id="a-r"><option value="received">${esc(t('r.received'))}</option><option value="damaged">${esc(t('r.damaged'))}</option><option value="count">${esc(t('r.count'))}</option></select></label>
<div class="err" id="a-e" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'af' }],
    onMount(api) {
      api.el.querySelector('#af').addEventListener('submit', (e) => {
        e.preventDefault();
        const n = Number(api.el.querySelector('#a-n').value);
        if (!n) return;
        if (p.stock + n < 0) { api.el.querySelector('#a-e').textContent = t('v.stock', { n: p.stock }); return; }
        p.stock += n;
        audit('stock.adjust', `${p.name.en} ${n > 0 ? '+' : ''}${n} (${api.el.querySelector('#a-r').value})`);
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

export function mount(root) {
  const edit = can('products.edit');
  const cost = can('products.cost');
  root.innerHTML = `<div class="card"><div class="hd"><h2>${esc(t('nav.products'))}</h2>${edit ? `<button class="btn primary" id="add">${esc(t('add.product'))}</button>` : ''}</div>
<div class="toolbar" style="margin-bottom:12px"><input id="s" type="search" placeholder="${esc(t('search'))}" value="${esc(F.q)}">
<select id="c"><option value="all">${esc(t('cat.all'))}</option>${CATS.map((c) => `<option value="${c}"${F.cat === c ? ' selected' : ''}>${esc(t('cat.' + c))}</option>`).join('')}</select>
<label style="display:flex;gap:8px;align-items:center;font-weight:700"><input id="l" type="checkbox"${F.low ? ' checked' : ''}>${esc(t('only.low'))}</label></div>
<div class="tw" id="list"></div></div>`;
  const draw = () => {
    const s = F.q.trim().toLowerCase();
    const list = db.products.filter((p) => p.active && (F.cat === 'all' || p.category === F.cat) && (!F.low || p.stock <= p.minStock) &&
      (!s || [p.name.en, p.name.ur, p.name.ps, p.barcode].some((x) => x && String(x).toLowerCase().includes(s))));
    root.querySelector('#list').innerHTML = list.length ? `<table class="tbl"><thead><tr><th>${esc(t('p.name'))}</th><th>${esc(t('category'))}</th><th>${esc(t('barcode'))}</th>${cost ? `<th>${esc(t('cost'))}</th>` : ''}<th>${esc(t('price'))}</th><th>${esc(t('stock'))}</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>${list.map((p) => `<tr><td class="b">${esc(lname(p.name))}</td><td>${esc(t('cat.' + p.category))}</td><td class="num">${esc(p.barcode || '—')}</td>${cost ? `<td>${mh(p.cost)}</td>` : ''}<td>${mh(p.price)}</td><td>${p.stock <= p.minStock ? `<span class="badge red">${nh(p.stock)}</span>` : nh(p.stock)}</td>${edit ? `<td class="act"><button class="btn sm" data-a="adj" data-id="${p.id}">${esc(t('adjust'))}</button> <button class="btn sm" data-a="edit" data-id="${p.id}">${esc(t('edit'))}</button> <button class="btn sm danger" data-a="del" data-id="${p.id}" aria-label="${esc(t('delete'))}">×</button></td>` : ''}</tr>`).join('')}</tbody></table>` : `<div class="empty">${esc(t('no.products'))}${edit ? `<button class="btn primary" id="add2">${esc(t('add.product'))}</button>` : ''}</div>`;
    const a2 = root.querySelector('#add2');
    if (a2) a2.addEventListener('click', () => form(null, draw));
  };
  const add = root.querySelector('#add');
  if (add) add.addEventListener('click', () => form(null, draw));
  root.querySelector('#s').addEventListener('input', (e) => { F.q = e.target.value; draw(); });
  root.querySelector('#c').addEventListener('change', (e) => { F.cat = e.target.value; draw(); });
  root.querySelector('#l').addEventListener('change', (e) => { F.low = e.target.checked; draw(); });
  root.querySelector('#list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const p = find.product(b.dataset.id);
    if (b.dataset.a === 'edit') form(p, draw);
    else if (b.dataset.a === 'adj') adjust(p, draw);
    else if (b.dataset.a === 'del' && (await confirmBox(t('del.product', { name: lname(p.name) }), { danger: true, ok: t('delete') }))) {
      p.active = false; audit('product.delete', p.name.en); save(); draw();
    }
  });
  draw();
}
