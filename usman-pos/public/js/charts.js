import { esc } from './ui.js';

// pick a top value so that four equal steps give clean tick labels
const nice = (m) => {
  if (m <= 0) return 400;
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];
  const p = 10 ** Math.floor(Math.log10(m / 4));
  for (const f of steps) if (f * p * 4 >= m) return f * p * 4;
  return 10 * p * 4;
};
const short = (n) => (n >= 1e5 ? +(n / 1e5).toFixed(2) + 'L' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
export const shortMoney = (n) => 'Rs ' + short(n);

// Paired bars: hatched = total, solid = part of it (profit). items: [{label,a,b,tipA,tipB}]
export function barPairs(items, h = 260) {
  const max = nice(Math.max(...items.map((i) => i.a), 1));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => max * f);
  const cols = items.map((i) => {
    const ah = Math.max(3, (i.a / max) * h);
    const bh = Math.max(0, Math.min(i.a, i.b)) / max * h;
    return `<div class="col"><div class="bar-a" tabindex="0" style="height:${ah.toFixed(0)}px"><div class="bar-b" style="height:${bh.toFixed(0)}px"></div><div class="tip">${esc(i.tipA)}${i.tipB ? '<br>' + esc(i.tipB) : ''}</div></div></div>`;
  }).join('');
  return `<div class="chart"><div class="yaxis" style="height:${h}px">${ticks.map((v) => `<span>${short(v)}</span>`).join('')}</div>` +
    `<div class="plot"><div class="bars" style="height:${h}px">${cols}</div><div class="xlabels">${items.map((i) => `<span>${esc(i.label)}</span>`).join('')}</div></div></div>`;
}

// Three overlapping circles for the biggest categories. items: [{pct,label}]
export function bubbles(items) {
  const L = [
    { l: 30, t: 0, s: 200, bg: 'var(--sky)', fg: 'var(--ink)' },
    { l: 0, t: 120, s: 124, bg: 'var(--ink)', fg: '#fff' },
    { l: 140, t: 134, s: 104, bg: 'var(--blue)', fg: '#fff' }
  ];
  return `<div class="bubbles">${items.slice(0, 3).map((it, i) => `<div class="bub" style="left:${L[i].l}px;top:${L[i].t}px;width:${L[i].s}px;height:${L[i].s}px;background:${L[i].bg};color:${L[i].fg}"><b>${Math.round(it.pct)}%</b><span>${esc(it.label)}</span></div>`).join('')}</div>`;
}

export function hbars(items) {
  return items.map((i) => `<div class="hrow"><div><span>${esc(i.label)}</span><span class="num">${Math.round(i.pct)}%</span></div><div class="hbar"><i style="width:${Math.min(100, i.pct).toFixed(0)}%"></i></div></div>`).join('');
}

export function spark(values, w = 150, h = 64) {
  const max = Math.max(...values, 1);
  const step = w / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 6 - (v / max) * (h - 14)).toFixed(1)}`);
  const last = pts[pts.length - 1].split(',');
  return `<svg class="ltr" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="#1B3A8C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="5" fill="#1B3A8C"/></svg>`;
}
