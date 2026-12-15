import { db, save, audit, ctx } from './store.js';
import { t } from './i18n.js';
import { modal, esc, mh, num, money, toast, dt } from './ui.js';
import { sod, between } from './calc.js';
import { rid } from './crypto.js';

export function expectedCash() {
  const a = sod(Date.now());
  const cashSales = between(a, a + 864e5).filter((s) => s.method === 'cash').reduce((x, s) => x + s.total, 0);
  const khata = db.payments.filter((p) => p.type === 'khata' && p.ts >= a).reduce((x, p) => x + p.amount, 0);
  return { cashSales, khata, total: cashSales + khata };
}

export function openCloseDay() {
  const e = expectedCash();
  const a = sod(Date.now());
  const earlier = db.closes.filter((c) => c.ts >= a);
  modal({
    title: t('close.title'),
    body: `<form id="cdf" class="form">
<div class="box"><div class="sum"><span>${esc(t('close.cashSales'))}</span>${mh(e.cashSales)}</div>
<div class="sum"><span>${esc(t('close.khata'))}</span>${mh(e.khata)}</div>
<div class="sum b"><span>${esc(t('close.expected'))}</span>${mh(e.total)}</div></div>
<label class="f">${esc(t('close.counted'))}<input id="cd-n" type="number" min="0" step="any" inputmode="decimal" required></label>
<div class="sum b"><span>${esc(t('close.diff'))}</span><span id="cd-d" class="num">—</span></div>
<label class="f">${esc(t('note'))}<input id="cd-note" type="text" maxlength="120"></label>
${earlier.length ? `<p class="muted sm">${esc(t('close.earlier'))}: ${earlier.map((c) => `<span class="num">${dt(c.ts)} (${money(c.counted)})</span>`).join(', ')}</p>` : ''}</form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('close.submit'), cls: 'btn primary', submit: 'cdf' }],
    onMount(api) {
      const n = api.el.querySelector('#cd-n');
      const d = api.el.querySelector('#cd-d');
      n.addEventListener('input', () => {
        const v = Number(n.value) - e.total;
        d.textContent = (v > 0 ? '+' : '') + money(v);
        d.style.color = v === 0 ? '' : 'var(--red)';
      });
      api.el.querySelector('#cdf').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const counted = Number(n.value);
        if (!(counted >= 0)) return;
        db.closes.push({ id: rid(), ts: Date.now(), uid: ctx.userId, expected: e.total, counted, diff: counted - e.total, note: api.el.querySelector('#cd-note').value.trim() });
        audit('closeday', `expected ${e.total}, counted ${counted}`);
        save();
        toast(t('close.saved'));
        api.close();
      });
    }
  });
}
