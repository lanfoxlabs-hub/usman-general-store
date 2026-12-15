import { hashPin, rid } from './crypto.js';

const KEY = 'ugs.v1';
export const CATS = ['grocery', 'household', 'snacks', 'drinks', 'other'];
export const UNITS = ['pcs', 'kg', 'litre', 'pack', 'dozen', 'box'];
export const ctx = { userId: null };
export let db = null;

const blank = () => ({
  v: 1,
  settings: {
    name: { en: 'Usman General Store', ur: 'عثمان جنرل سٹور', ps: 'عثمان جنرل سټور' },
    address: { en: 'Bara Bazar, Peshawar', ur: 'باڑہ بازار، پشاور', ps: 'باړه بازار، پېښور' },
    phone: '',
    footer: { en: 'Thank you for shopping with us.', ur: 'خریداری کا شکریہ۔', ps: 'له موږ سره د پېرود مننه.' },
    cashierDiscountMax: 5,
    allowNegativeStock: false,
    autoLockMin: 10,
    sampleLoaded: false
  },
  users: [], products: [], customers: [], suppliers: [], sales: [], purchases: [],
  payments: [], held: [], closes: [], audit: [], counters: { sale: 1000 }
});

export async function makeUser(name, role, pin, extra = {}) {
  const salt = rid();
  return { id: rid(), name, role, salt, pinHash: await hashPin(pin, salt), active: true, ...extra };
}

export async function init() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) db = JSON.parse(raw);
  } catch (e) { db = null; }
  if (!db || !Array.isArray(db.users)) {
    db = blank();
    db.users.push(await makeUser('Owner', 'owner', '1234', { defaultPin: true }));
    db.users.push(await makeUser('Cashier', 'cashier', '0000', { defaultPin: true }));
    save();
  }
  return db;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch (e) {
    window.dispatchEvent(new CustomEvent('ugs:savefail'));
    return false;
  }
}

export function audit(action, detail = '') {
  db.audit.unshift({ ts: Date.now(), uid: ctx.userId, action, detail: String(detail).slice(0, 200) });
  if (db.audit.length > 400) db.audit.length = 400;
}

// Used by backup restore. Only accepts data that has the expected shape.
export function validBackup(o) {
  const arrays = ['users', 'products', 'customers', 'suppliers', 'sales', 'purchases', 'payments', 'held', 'closes', 'audit'];
  return !!o && typeof o === 'object' && o.settings && o.counters && arrays.every((k) => Array.isArray(o[k])) &&
    o.users.some((u) => u.role === 'owner' && u.active);
}

export function replaceAll(obj) {
  db = obj;
  save();
}

export function wipe() {
  localStorage.removeItem(KEY);
  db = null;
}

export const find = {
  product: (id) => db.products.find((p) => p.id === id),
  customer: (id) => db.customers.find((c) => c.id === id),
  supplier: (id) => db.suppliers.find((s) => s.id === id),
  user: (id) => db.users.find((u) => u.id === id)
};
