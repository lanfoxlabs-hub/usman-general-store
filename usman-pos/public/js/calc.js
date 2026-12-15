import { db, find } from './store.js';

export const DAY = 864e5;
export const sod = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const profitOf = (s) => s.items.reduce((a, i) => a + (i.price - i.cost) * i.qty, 0) - s.discount;
export const between = (a, b) => db.sales.filter((s) => s.status === 'done' && s.ts >= a && s.ts < b);

export function totals(list) {
  return {
    bills: list.length,
    revenue: list.reduce((a, s) => a + s.total, 0),
    profit: list.reduce((a, s) => a + profitOf(s), 0),
    discount: list.reduce((a, s) => a + s.discount, 0)
  };
}

export function monthly(n) {
  const d = new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const a = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const b = new Date(d.getFullYear(), d.getMonth() - i + 1, 1);
    out.push({ m: a.getMonth(), y: a.getFullYear(), ...totals(between(a.getTime(), b.getTime())) });
  }
  return out;
}

export function daily(n) {
  const out = [];
  const t0 = sod(Date.now());
  for (let i = n - 1; i >= 0; i--) {
    const a = t0 - i * DAY;
    const d = new Date(a);
    out.push({ d: d.getDate(), m: d.getMonth(), ...totals(between(a, a + DAY)) });
  }
  return out;
}

// last 90 days against the same 90 days a year earlier
export function yoy() {
  const now = Date.now();
  const a = totals(between(now - 90 * DAY, now + 1));
  const b = totals(between(now - 455 * DAY, now - 365 * DAY));
  return b.revenue > 0 ? ((a.revenue - b.revenue) / b.revenue) * 100 : null;
}

export function topProducts(from, to, limit = 5) {
  const map = new Map();
  for (const s of between(from, to)) {
    for (const i of s.items) {
      const r = map.get(i.pid) || { pid: i.pid, name: i.name, qty: 0, revenue: 0, profit: 0 };
      r.qty += i.qty; r.revenue += i.price * i.qty; r.profit += (i.price - i.cost) * i.qty;
      map.set(i.pid, r);
    }
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}

export function categoryShare(from, to) {
  const map = {};
  let all = 0;
  for (const s of between(from, to)) {
    for (const i of s.items) {
      const p = find.product(i.pid);
      const c = p ? p.category : 'other';
      const v = i.price * i.qty;
      map[c] = (map[c] || 0) + v; all += v;
    }
  }
  return Object.entries(map).map(([cat, v]) => ({ cat, pct: all ? (v / all) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
}

export function supplierShare(from, to) {
  const map = {};
  let all = 0;
  for (const p of db.purchases) {
    if (p.ts >= from && p.ts < to) { map[p.supplierId] = (map[p.supplierId] || 0) + p.total; all += p.total; }
  }
  return Object.entries(map).map(([id, v]) => ({ id, pct: all ? (v / all) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
}

export const lowStock = () => db.products.filter((p) => p.active && p.stock <= p.minStock);

// Simple rule: if an item sells fast and will run out within 7 days, suggest two weeks of stock.
export function reorder() {
  const now = Date.now();
  const sold = new Map();
  for (const s of between(now - 30 * DAY, now + 1)) for (const i of s.items) sold.set(i.pid, (sold.get(i.pid) || 0) + i.qty);
  const out = [];
  for (const p of db.products) {
    if (!p.active) continue;
    const perDay = (sold.get(p.id) || 0) / 30;
    if (perDay <= 0) { if (p.stock <= p.minStock) out.push({ p, days: null, qty: Math.max(p.minStock * 2 - p.stock, 1) }); continue; }
    const days = p.stock / perDay;
    if (days < 7 || p.stock <= p.minStock) out.push({ p, days: Math.floor(days), qty: Math.max(Math.ceil(perDay * 14 - p.stock), 1) });
  }
  return out.sort((a, b) => (a.days ?? 99) - (b.days ?? 99));
}
