import { db, save, audit } from './store.js';
import { rid } from './crypto.js';

// Fills the app with made-up data so the owner can try every screen. Nothing here is real.
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// en, ur, ps, category, unit, cost, price, popularity
const P = [
  ['Rice 5 kg', 'چاول 5 کلو', 'وریجې 5 کیلو', 'grocery', 'pcs', 1100, 1250, 9],
  ['Cooking oil 1 L', 'کھانے کا تیل 1 لیٹر', 'د پخلي غوړي 1 لیتر', 'grocery', 'pcs', 470, 520, 10],
  ['Tea 190 g', 'چائے 190 گرام', 'چای 190 ګرامه', 'grocery', 'pcs', 300, 340, 10],
  ['Sugar 1 kg', 'چینی 1 کلو', 'بوره 1 کیلو', 'grocery', 'kg', 140, 160, 12],
  ['Flour 10 kg', 'آٹا 10 کلو', 'اوړه 10 کیلو', 'grocery', 'pcs', 1450, 1650, 6],
  ['Lentils 1 kg', 'دال 1 کلو', 'دال 1 کیلو', 'grocery', 'kg', 260, 300, 6],
  ['Salt 800 g', 'نمک 800 گرام', 'مالګه 800 ګرامه', 'grocery', 'pcs', 40, 55, 7],
  ['Milk powder 400 g', 'خشک دودھ 400 گرام', 'وچې شیدې 400 ګرامه', 'grocery', 'pcs', 620, 690, 5],
  ['Soap', 'صابن', 'صابون', 'household', 'pcs', 85, 110, 9],
  ['Detergent 1 kg', 'سرف 1 کلو', 'سرف 1 کیلو', 'household', 'pcs', 390, 450, 6],
  ['Dish wash liquid', 'برتن دھونے کا محلول', 'د لوښو مینځلو مایع', 'household', 'pcs', 150, 190, 4],
  ['Tissue box', 'ٹشو باکس', 'ټشو بکس', 'household', 'box', 90, 120, 3],
  ['Biscuits', 'بسکٹ', 'بسکټ', 'snacks', 'pack', 45, 60, 11],
  ['Chips', 'چپس', 'چپس', 'snacks', 'pack', 40, 50, 10],
  ['Chocolate bar', 'چاکلیٹ', 'چاکلیټ', 'snacks', 'pcs', 70, 90, 6],
  ['Namkeen 200 g', 'نمکین 200 گرام', 'نمکین 200 ګرامه', 'snacks', 'pack', 110, 140, 5],
  ['Cola 1.5 L', 'کولا 1.5 لیٹر', 'کولا 1.5 لیتر', 'drinks', 'pcs', 150, 190, 9],
  ['Mineral water 1.5 L', 'منرل واٹر 1.5 لیٹر', 'منرل اوبه 1.5 لیتر', 'drinks', 'pcs', 60, 80, 9],
  ['Juice pack 1 L', 'جوس 1 لیٹر', 'جوس 1 لیتر', 'drinks', 'pack', 210, 260, 5],
  ['Green tea box', 'گرین ٹی ڈبہ', 'شنه چای بکس', 'drinks', 'box', 180, 230, 3],
  ['Batteries AA', 'سیل AA (پیک)', 'بیټرۍ AA (پېک)', 'other', 'pack', 120, 160, 3],
  ['Candle pack', 'موم بتیاں', 'شمعې', 'other', 'pack', 60, 80, 2],
  ['Notebook', 'کاپی', 'کاپي', 'other', 'pcs', 70, 95, 3],
  ['Pen', 'قلم', 'قلم', 'other', 'pcs', 18, 25, 4]
];
const CUST = ['Ahmad Khan', 'Bilal Shah', 'Gul Rehman', 'Hamid Ali', 'Ibrar Khan', 'Javed Iqbal', 'Kamran Afridi', 'Latif Jan'];
const SUP = [['Wholesale Traders A', ['grocery']], ['Food Distributors B', ['snacks', 'grocery']], ['Household Supply C', ['household', 'other']], ['Beverage Agency D', ['drinks']]];
const METHODS = ['cash', 'cash', 'cash', 'cash', 'card', 'wallet', 'wallet', 'khata'];

export function loadSample() {
  const r = rng(42);
  const now = Date.now();
  const DAY = 864e5;
  const cashier = db.users.find((u) => u.role === 'cashier') || db.users[0];

  db.products = P.map((p, i) => ({
    id: rid(), name: { en: p[0], ur: p[1], ps: p[2] }, barcode: '89010' + String(1000 + i), category: p[3], unit: p[4],
    cost: p[5], price: p[6], stock: 12 + Math.floor(r() * 50), minStock: 10, active: true, pop: p[7]
  }));
  // a few items running low so the alerts have something to show
  [0, 1, 12, 16, 17].forEach((i) => { db.products[i].stock = 3 + Math.floor(r() * 5); });

  db.customers = CUST.map((n, i) => ({
    id: rid(), name: n, phone: '0300123450' + i, area: 'Bara Bazar', birthday: '', creditLimit: 10000 + (i % 3) * 5000,
    balance: i < 5 ? Math.round((500 + r() * 6000) / 10) * 10 : 0, createdAt: now - 200 * DAY
  }));
  db.suppliers = SUP.map((s) => ({ id: rid(), name: s[0], phone: '', balance: 0, cats: s[1] }));
  db.sales = []; db.purchases = []; db.payments = []; db.held = []; db.closes = []; db.counters.sale = 1000;

  const tot = db.products.reduce((a, p) => a + p.pop, 0);
  const pick = () => { let x = r() * tot; for (const p of db.products) { x -= p.pop; if (x <= 0) return p; } return db.products[0]; };
  const days = 470;
  for (let d = days; d >= 0; d--) {
    const base = new Date(now - d * DAY);
    base.setHours(0, 0, 0, 0);
    const wd = base.getDay();
    const growth = 1 + (0.25 * (days - d)) / days;
    const n = Math.round((5 + (wd === 5 || wd === 6 ? 2 : 0) + r() * 3) * growth);
    for (let k = 0; k < n; k++) {
      const ts = base.getTime() + (9 + r() * 12) * 36e5;
      if (ts > now) continue;
      const items = [];
      const lines = 1 + Math.floor(r() * 3.5);
      for (let j = 0; j < lines; j++) {
        const p = pick();
        if (items.some((x) => x.pid === p.id)) continue;
        items.push({ pid: p.id, name: p.name.en, qty: p.price < 300 ? 1 + Math.floor(r() * 3) : 1, price: p.price, cost: p.cost });
      }
      const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0);
      const discount = r() < 0.1 ? Math.round((subtotal * r() * 0.05) / 5) * 5 : 0;
      let method = METHODS[Math.floor(r() * METHODS.length)];
      let cid = r() < 0.22 ? db.customers[Math.floor(r() * db.customers.length)].id : null;
      if (method === 'khata' && !cid) method = 'cash';
      db.sales.push({
        id: rid(), no: ++db.counters.sale, ts, uid: cashier.id, customerId: cid, items, subtotal, discount,
        total: subtotal - discount, method, tendered: 0, change: 0, status: 'done'
      });
    }
  }
  db.sales.sort((a, b) => a.ts - b.ts);

  for (let m = 15; m >= 0; m--) {
    db.suppliers.forEach((s, si) => {
      const ts = now - m * 30 * DAY - si * 3 * DAY;
      const pool = db.products.filter((p) => s.cats.includes(p.category));
      const items = pool.slice(0, 2 + (m % 3)).map((p) => ({ pid: p.id, qty: 10 + Math.floor(r() * 30), cost: p.cost }));
      const total = items.reduce((a, i) => a + i.qty * i.cost, 0);
      const paid = ts < now - 50 * DAY ? total : Math.round((total * r() * 0.6) / 10) * 10;
      db.purchases.push({ id: rid(), ts, supplierId: s.id, items, total, paid });
      s.balance += total - paid;
    });
  }
  db.settings.sampleLoaded = true;
  audit('sample', 'sample data loaded');
  save();
}
