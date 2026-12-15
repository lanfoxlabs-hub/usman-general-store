import { db, save, audit, find } from '../store.js';
import { t, lname } from '../i18n.js';
import { esc, mh, nh, money, modal, toast, dt } from '../ui.js';
import { rid } from '../crypto.js';

function supplierForm(s, done) {
  modal({
    title: s ? t('edit.supplier') : t('add.supplier'),
    body: `<form id="sf" class="form"><label class="f">${esc(t('c.name'))} *<input id="s-n" required maxlength="80" value="${esc(s ? s.name : '')}"></label>
<label class="f">${esc(t('phone'))}<input id="s-p" type="tel" dir="ltr" maxlength="20" value="${esc(s ? s.phone : '')}"></label></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'sf' }],
    onMount(api) {
      api.el.querySelector('#sf').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = api.el.querySelector('#s-n').value.trim();
        if (!name) return;
        const rec = s || { id: rid(), balance: 0 };
        rec.name = name; rec.phone = api.el.querySelector('#s-p').value.trim();
        if (!s) db.suppliers.push(rec);
        audit(s ? 'supplier.edit' : 'supplier.add', name);
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

function purchaseForm(s, done) {
  const lines = [];
  const prods = db.products.filter((p) => p.active);
  modal({
    title: `${t('new.purchase')} – ${s.name}`, wide: true,
    body: `<form id="pu" class="form">
<div class="frow"><label class="f">${esc(t('nav.products'))}<select id="u-p">${prods.map((p) => `<option value="${p.id}">${esc(lname(p.name))}</option>`).join('')}</select></label>
<label class="f">${esc(t('qty'))}<input id="u-q" type="number" min="1" step="any" value="10"></label>
<label class="f">${esc(t('unit.cost'))}<input id="u-c" type="number" min="0" step="any"></label>
<button type="button" class="btn" id="u-add">${esc(t('add.line'))}</button></div>
<div class="box" id="u-l"></div>
<label class="f">${esc(t('paid.now'))}<input id="u-paid" type="number" min="0" step="any" value="0"></label>
<div class="err" id="u-e" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'pu' }],
    onMount(api) {
      const el = api.el;
      const sel = el.querySelector('#u-p');
      const cost = el.querySelector('#u-c');
      const syncCost = () => { const p = find.product(sel.value); cost.value = p ? p.cost : ''; };
      sel.addEventListener('change', syncCost); syncCost();
      const draw = () => {
        const total = lines.reduce((a, l) => a + l.qty * l.cost, 0);
        el.querySelector('#u-l').innerHTML = (lines.map((l, i) => `<div class="sum"><span>${nh(l.qty)} × ${esc(lname(find.product(l.pid).name))}</span><span>${mh(l.qty * l.cost)} <button type="button" class="btn sm ghost" data-rm="${i}" aria-label="${esc(t('remove'))}">×</button></span></div>`).join('') || `<span class="muted">${esc(t('none.yet'))}</span>`) + `<div class="sum b"><span>${esc(t('total'))}</span>${mh(total)}</div>`;
      };
      el.querySelector('#u-add').addEventListener('click', () => {
        const qty = Number(el.querySelector('#u-q').value);
        const c = Number(cost.value);
        if (!(qty > 0) || !(c >= 0) || cost.value === '') return;
        lines.push({ pid: sel.value, qty, cost: c }); draw();
      });
      el.querySelector('#u-l').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { lines.splice(Number(b.dataset.rm), 1); draw(); } });
      draw();
      el.querySelector('#pu').addEventListener('submit', (e) => {
        e.preventDefault();
        const err = el.querySelector('#u-e');
        if (!lines.length) { err.textContent = t('v.lines'); return; }
        const total = lines.reduce((a, l) => a + l.qty * l.cost, 0);
        const paid = Math.min(total, Math.max(0, Number(el.querySelector('#u-paid').value) || 0));
        lines.forEach((l) => { const p = find.product(l.pid); p.stock += l.qty; p.cost = l.cost; });
        db.purchases.push({ id: rid(), ts: Date.now(), supplierId: s.id, items: lines.map((l) => ({ ...l })), total, paid });
        s.balance += total - paid;
        audit('purchase', `${s.name} ${money(total)} (paid ${money(paid)})`);
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

function payForm(s, done) {
  modal({
    title: `${t('pay.supplier')} – ${s.name}`,
    body: `<form id="pf2" class="form"><div class="sum b"><span>${esc(t('owed'))}</span>${mh(s.balance)}</div><label class="f">${esc(t('amount'))}<input id="y-a" type="number" min="1" max="${s.balance}" step="any" required value="${s.balance}"></label><div class="err" id="y-e" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('pay'), cls: 'btn primary', submit: 'pf2' }],
    onMount(api) {
      api.el.querySelector('#pf2').addEventListener('submit', (e) => {
        e.preventDefault();
        const a = Number(api.el.querySelector('#y-a').value);
        if (!(a > 0) || a > s.balance) { api.el.querySelector('#y-e').textContent = t('v.amount'); return; }
        s.balance -= a;
        db.payments.push({ id: rid(), ts: Date.now(), type: 'supplier', refId: s.id, amount: a });
        audit('supplier.pay', `${s.name} ${money(a)}`);
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

export function mount(root) {
  const draw = () => {
    const total = db.suppliers.reduce((a, s) => a + s.balance, 0);
    const hist = db.purchases.slice(-12).reverse();
    root.innerHTML = `<div class="pg"><div class="card"><div class="hd"><h2>${esc(t('nav.suppliers'))}</h2><span class="toolbar"><span class="b">${esc(t('k.dues'))}: <span class="red">${mh(total)}</span></span><button class="btn primary" id="add">${esc(t('add.supplier'))}</button></span></div>
${db.suppliers.length ? `<div class="tw"><table class="tbl"><thead><tr><th>${esc(t('c.name'))}</th><th>${esc(t('phone'))}</th><th>${esc(t('owed'))}</th><th></th></tr></thead><tbody>${db.suppliers.map((s) => `<tr><td class="b">${esc(s.name)}</td><td class="num">${esc(s.phone || '—')}</td><td>${s.balance ? `<span class="red b">${mh(s.balance)}</span>` : mh(0)}</td><td class="act"><button class="btn sm sky" data-a="buy" data-id="${s.id}">${esc(t('new.purchase'))}</button> ${s.balance > 0 ? `<button class="btn sm" data-a="pay" data-id="${s.id}">${esc(t('pay.supplier'))}</button> ` : ''}<button class="btn sm" data-a="edit" data-id="${s.id}">${esc(t('edit'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none.yet'))}</div>`}</div>
<div class="card"><h2 style="margin-bottom:12px">${esc(t('purchases'))}</h2>${hist.length ? `<div class="tw"><table class="tbl"><thead><tr><th>${esc(t('r.date'))}</th><th>${esc(t('nav.suppliers'))}</th><th>${esc(t('total'))}</th><th>${esc(t('paid'))}</th></tr></thead><tbody>${hist.map((p) => `<tr><td class="num">${dt(p.ts)}</td><td>${esc((find.supplier(p.supplierId) || {}).name || '?')}</td><td>${mh(p.total)}</td><td>${mh(p.paid)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('none.yet'))}</div>`}</div></div>`;
    root.querySelector('#add').addEventListener('click', () => supplierForm(null, draw));
    root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
      const s = find.supplier(b.dataset.id);
      if (b.dataset.a === 'edit') supplierForm(s, draw);
      else if (b.dataset.a === 'pay') payForm(s, draw);
      else if (!db.products.some((p) => p.active)) toast(t('no.products'), 'err');
      else purchaseForm(s, draw);
    }));
  };
  draw();
}
