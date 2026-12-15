import { db, save, audit, find } from '../store.js';
import { can } from '../auth.js';
import { t, lname } from '../i18n.js';
import { esc, mh, nh, money, modal, toast, dt, $ } from '../ui.js';
import { rid } from '../crypto.js';
import { normPK, openWA } from '../util.js';
import { showReceipt } from '../receipt.js';

const WAIC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 20.5l1.7-5.4A8.4 8.4 0 1 1 21 11.5z"/></svg>';
let q = '';

export function openCustomerForm(c, onSaved) {
  const edit = !!c;
  modal({
    title: edit ? t('edit.customer') : t('add.customer'),
    body: `<form id="cf" class="form">
<label class="f">${esc(t('c.name'))} *<input id="c-name" type="text" required maxlength="60" value="${esc(c ? c.name : '')}"></label>
<div class="f"><label for="c-phone">${esc(t('phone'))}</label><div class="frow"><input id="c-phone" type="tel" dir="ltr" placeholder="03XX XXXXXXX" value="${esc(c ? c.phone : '')}"><button type="button" class="btn wa" id="c-wa">${WAIC}${esc(t('wa'))}</button></div></div>
<label class="f">${esc(t('area'))}<input id="c-area" type="text" maxlength="80" value="${esc(c ? c.area : '')}"></label>
<div class="two"><label class="f">${esc(t('birthday'))}<input id="c-bd" type="text" inputmode="numeric" placeholder="DD/MM" maxlength="5" value="${esc(c ? c.birthday : '')}"></label>
${can('customers.credit') ? `<label class="f">${esc(t('credit.limit'))}<input id="c-cl" type="number" min="0" step="any" inputmode="decimal" value="${c ? c.creditLimit : 0}"></label>` : ''}</div>
<div class="err" id="c-err" role="alert"></div>
<p class="sm muted">${esc(t('wa.note'))}</p></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'cf' }],
    onMount(api) {
      const el = api.el;
      el.querySelector('#c-wa').addEventListener('click', () => {
        if (!openWA(el.querySelector('#c-phone').value, t('wa.hello', { name: el.querySelector('#c-name').value.trim() || '' }))) el.querySelector('#c-err').textContent = t('v.phone');
      });
      el.querySelector('#cf').addEventListener('submit', (e) => {
        e.preventDefault();
        const err = el.querySelector('#c-err');
        const name = el.querySelector('#c-name').value.trim();
        const phone = el.querySelector('#c-phone').value.trim();
        const bd = el.querySelector('#c-bd').value.trim();
        if (!name) { err.textContent = t('v.name'); return; }
        if (phone && !normPK(phone)) { err.textContent = t('v.phone'); return; }
        if (bd && !/^(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])$/.test(bd)) { err.textContent = t('v.bd'); return; }
        if (phone && db.customers.some((x) => x !== c && normPK(x.phone) === normPK(phone))) { err.textContent = t('v.dupphone'); return; }
        const clEl = el.querySelector('#c-cl');
        const rec = c || { id: rid(), balance: 0, creditLimit: 0, createdAt: Date.now() };
        Object.assign(rec, { name, phone, area: el.querySelector('#c-area').value.trim(), birthday: bd });
        if (clEl) rec.creditLimit = Math.max(0, Number(clEl.value) || 0);
        if (!edit) db.customers.push(rec);
        audit(edit ? 'customer.edit' : 'customer.add', name);
        save();
        api.close();
        toast(t('saved'));
        if (onSaved) onSaved(rec);
      });
    }
  });
}

export function receivePayment(c, done) {
  modal({
    title: `${t('receive')} – ${c.name}`,
    body: `<form id="rp" class="form"><div class="sum b"><span>${esc(t('khata.bal'))}</span>${mh(c.balance)}</div><label class="f">${esc(t('amount'))}<input id="rp-a" type="number" min="1" max="${c.balance}" step="any" inputmode="decimal" required value="${c.balance}"></label><div class="err" id="rp-e" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('receive'), cls: 'btn primary', submit: 'rp' }],
    onMount(api) {
      api.el.querySelector('#rp').addEventListener('submit', (e) => {
        e.preventDefault();
        const a = Number(api.el.querySelector('#rp-a').value);
        if (!(a > 0) || a > c.balance) { api.el.querySelector('#rp-e').textContent = t('v.amount'); return; }
        c.balance -= a;
        db.payments.push({ id: rid(), ts: Date.now(), type: 'khata', refId: c.id, amount: a });
        audit('khata.pay', `${c.name} ${money(a)}`);
        save(); api.close(); toast(t('saved')); if (done) done();
      });
    }
  });
}

function bills(c) {
  const list = db.sales.filter((s) => s.customerId === c.id).slice(-15).reverse();
  const m = modal({
    title: t('bills.of', { name: c.name }), wide: true,
    body: list.length ? `<div class="tw"><table class="tbl"><thead><tr><th>#</th><th>${esc(t('r.date'))}</th><th>${esc(t('r.paidBy'))}</th><th>${esc(t('total'))}</th><th></th></tr></thead><tbody>${list.map((s) => `<tr><td class="num">${s.no}</td><td class="num">${dt(s.ts)}</td><td>${esc(t('m.' + s.method))}</td><td>${mh(s.total)}</td><td class="act"><button class="btn sm" data-s="${s.id}">${esc(t('view'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none.yet'))}</div>`,
    actions: [{ label: t('close'), cls: 'btn', onClick: (api) => api.close() }]
  });
  m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) showReceipt(db.sales.find((s) => s.id === b.dataset.s)); });
}

export function mount(root) {
  root.innerHTML = `<div class="card"><div class="hd"><h2>${esc(t('nav.customers'))}</h2><button class="btn primary" id="add">${esc(t('add.customer'))}</button></div>
<div class="toolbar" style="margin-bottom:12px"><input id="s" type="search" placeholder="${esc(t('search'))}" value="${esc(q)}"></div><div class="tw" id="list"></div></div>`;
  root.querySelector('#add').addEventListener('click', () => openCustomerForm(null, draw));
  root.querySelector('#s').addEventListener('input', (e) => { q = e.target.value; draw(); });
  root.querySelector('#list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const c = find.customer(b.dataset.id);
    const a = b.dataset.a;
    if (a === 'edit') openCustomerForm(c, draw);
    else if (a === 'pay') receivePayment(c, draw);
    else if (a === 'bills') bills(c);
    else if (a === 'wa') { if (!openWA(c.phone, t('wa.hello', { name: c.name }))) toast(t('v.phone'), 'err'); } else if (a === 'remind') {
      const store = lname(db.settings.name);
      if (!openWA(c.phone, t('wa.remind', { name: c.name, amount: money(c.balance), store }))) toast(t('v.phone'), 'err');
    }
  });
  function draw() {
    const s = q.trim().toLowerCase();
    const list = db.customers.filter((c) => !s || c.name.toLowerCase().includes(s) || (c.phone || '').includes(s)).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    root.querySelector('#list').innerHTML = list.length ? `<table class="tbl"><thead><tr><th>${esc(t('c.name'))}</th><th>${esc(t('phone'))}</th><th>${esc(t('area'))}</th><th>${esc(t('khata.bal'))}</th><th></th></tr></thead><tbody>${list.map((c) => `<tr><td class="b">${esc(c.name)}</td><td class="num">${esc(c.phone || '—')}</td><td>${esc(c.area || '—')}</td><td>${c.balance ? `<span class="red b">${mh(c.balance)}</span>` : mh(0)}</td>
<td class="act"><button class="btn sm wa" data-a="wa" data-id="${c.id}" aria-label="${esc(t('wa'))}">${WAIC}</button>
${c.balance > 0 ? `<button class="btn sm" data-a="remind" data-id="${c.id}">${esc(t('remind'))}</button><button class="btn sm sky" data-a="pay" data-id="${c.id}">${esc(t('receive'))}</button>` : ''}
<button class="btn sm" data-a="bills" data-id="${c.id}">${esc(t('bills'))}</button><button class="btn sm" data-a="edit" data-id="${c.id}">${esc(t('edit'))}</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${esc(t('none.yet'))}<button class="btn primary" id="add2">${esc(t('add.customer'))}</button></div>`;
    const a2 = root.querySelector('#add2');
    if (a2) a2.addEventListener('click', () => openCustomerForm(null, draw));
  }
  draw();
}
