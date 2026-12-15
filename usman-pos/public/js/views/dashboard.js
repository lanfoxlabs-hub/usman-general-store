import { db, find, CATS } from '../store.js';
import { can } from '../auth.js';
import { t, lname, MONTHS, getLang } from '../i18n.js';
import { esc, mh, nh, money, confirmBox, toast } from '../ui.js';
import * as C from '../calc.js';
import { barPairs, bubbles, hbars, spark, shortMoney } from '../charts.js';
import { loadSample } from '../sample.js';

export function mount(root) {
  if (!db.products.length) { onboarding(root); return; }
  const owner = can('reports.profit');
  const now = Date.now();
  const ms = new Date();
  const monthA = new Date(ms.getFullYear(), ms.getMonth(), 1).getTime();
  const today = C.sod(now);
  const mT = C.totals(C.between(monthA, now + 1));
  const dT = C.totals(C.between(today, now + 1));
  const lows = C.reorder();
  const owed = db.customers.reduce((a, c) => a + c.balance, 0);

  let kpis;
  if (owner) {
    const g = C.yoy();
    kpis = [
      [t('k.revenue'), mh(mT.revenue), ''],
      [t('k.profit'), mh(mT.profit), ''],
      [t('k.dues'), mh(db.suppliers.reduce((a, s) => a + s.balance, 0)), 'red'],
      [t('k.growth'), g === null ? '<span class="num">—</span>' : `<span class="num">${g >= 0 ? '+' : ''}${g.toFixed(0)}%</span>`, '']
    ];
  } else {
    kpis = [
      [t('k.salesToday'), mh(dT.revenue), ''],
      [t('k.billsToday'), nh(dT.bills), ''],
      [t('k.lowStock'), nh(C.lowStock().length), C.lowStock().length ? 'red' : ''],
      [t('k.khata'), mh(owed), '']
    ];
  }

  // main chart
  let chart, legend;
  if (owner) {
    const L = getLang();
    chart = barPairs(C.monthly(6).map((m) => ({
      label: MONTHS[L][m.m], a: m.revenue, b: m.profit,
      tipA: `${t('leg.sales')} ${shortMoney(m.revenue)}`, tipB: `${t('leg.profit')} ${shortMoney(m.profit)}`
    })));
    legend = `<span><i style="background:var(--sky)"></i>${esc(t('leg.sales'))}</span><span><i style="background:var(--blue)"></i>${esc(t('leg.profit'))}</span>`;
  } else {
    chart = barPairs(C.daily(7).map((d) => ({ label: `${d.d}/${d.m + 1}`, a: d.revenue, b: 0, tipA: `${t('leg.sales')} ${shortMoney(d.revenue)}` })));
    legend = `<span><i style="background:var(--sky)"></i>${esc(t('leg.sales'))}</span>`;
  }

  const top = C.topProducts(monthA, now + 1, 5);
  const topRows = top.map((r) => {
    const p = find.product(r.pid);
    return `<tr><td>${esc(p ? lname(p.name) : r.name)}</td><td>${nh(r.qty)}</td><td>${mh(r.revenue)}</td></tr>`;
  }).join('');

  const cats = C.categoryShare(monthA, now + 1).map((c) => ({ pct: c.pct, label: t('cat.' + c.cat) }));
  const week = C.daily(7).map((d) => d.bills);
  const sups = C.supplierShare(now - 90 * C.DAY, now + 1).slice(0, 3).map((s) => ({ label: (find.supplier(s.id) || {}).name || '?', pct: s.pct }));

  root.innerHTML = `<div class="pg">
<div class="k4">${kpis.map((k) => `<div class="kpi"><span>${esc(k[0])}</span><b class="${k[2]}">${k[1]}</b></div>`).join('')}</div>
<div class="cols">
 <div class="stack">
  <div class="card"><div class="hd"><h2>${esc(owner ? t('chart.monthly') : t('chart.week'))}</h2><div class="legend">${legend}</div></div>${chart}</div>
  <div class="card"><div class="hd"><h2>${esc(t('top.products'))}</h2><span class="badge">${esc(t('this.month'))}</span></div>
   ${top.length ? `<div class="tw"><table class="tbl"><thead><tr><th>${esc(t('p.name'))}</th><th>${esc(t('sold'))}</th><th>${esc(t('earning'))}</th></tr></thead><tbody>${topRows}</tbody></table></div>` : `<div class="empty">${esc(t('none.yet'))}</div>`}
  </div>
 </div>
 <div class="stack">
  ${owner && sups.length ? `<div class="card"><h2 style="margin-bottom:12px">${esc(t('buy.by.supplier'))}</h2>${hbars(sups)}</div>` : ''}
  <div class="card"><div class="hd"><h2>${esc(t('top.cats'))}</h2><span class="badge">${esc(t('this.month'))}</span></div>${cats.length ? bubbles(cats) : `<div class="empty">${esc(t('none.yet'))}</div>`}</div>
  <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><span class="muted b">${esc(t('k.billsToday'))}</span><div class="b" style="font-size:32px;line-height:1.4">${nh(dT.bills)}</div></div>${spark(week)}</div>
  <div class="card"><h2 style="margin-bottom:10px">${esc(t('stock.alerts'))}</h2>${lows.length ? lows.slice(0, 6).map((x) => `<div class="sum" style="padding:6px 0;border-top:1px solid var(--line)"><span>${esc(lname(x.p.name))}</span><span><span class="badge red">${nh(x.p.stock)} ${esc(t('left'))}</span> <span class="sm muted">${esc(t('order'))} ${nh(x.qty)}</span></span></div>`).join('') : `<div class="empty">${esc(t('stock.ok'))}</div>`}</div>
 </div>
</div></div>`;
}

function onboarding(root) {
  const isOwner = can('settings');
  root.innerHTML = `<div class="card" style="max-width:720px;margin:24px auto"><h2 style="font-size:26px;margin-bottom:6px">${esc(t('welcome'))}</h2>
<p class="muted">${esc(t('welcome.sub'))}</p>
<ol style="display:flex;flex-direction:column;gap:6px;margin:14px 0">
<li>${esc(t('ob.1'))}</li><li>${esc(t('ob.2'))}</li><li>${esc(t('ob.3'))}</li><li>${esc(t('ob.4'))}</li><li>${esc(t('ob.5'))}</li></ol>
<div class="toolbar">${isOwner ? `<button class="btn primary" id="ob-sample">${esc(t('load.sample'))}</button>` : ''}<a class="btn" href="#/products">${esc(t('add.first'))}</a></div>
${isOwner ? `<p class="sm muted">${esc(t('sample.note'))}</p>` : ''}</div>`;
  const b = root.querySelector('#ob-sample');
  if (b) b.addEventListener('click', async () => {
    if (!(await confirmBox(t('sample.confirm')))) return;
    loadSample();
    toast(t('sample.done'));
    mount(root);
  });
}
