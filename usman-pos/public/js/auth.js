import { db, ctx, audit, save } from './store.js';
import { hashPin } from './crypto.js';

// What each role may do. Screens and buttons check can('...') before showing.
export const PERMS = {
  owner: new Set(['dashboard', 'sell', 'products', 'products.edit', 'products.cost', 'customers', 'customers.credit',
    'suppliers', 'reports', 'reports.profit', 'refund', 'settings', 'discount.free', 'close']),
  manager: new Set(['dashboard', 'sell', 'products', 'products.edit', 'customers', 'customers.credit',
    'reports', 'refund', 'discount.free', 'close']),
  cashier: new Set(['sell', 'products', 'customers', 'close'])
};

let current = null;
let fails = 0;
let lockUntil = 0;

export const user = () => current;
export const can = (p) => !!current && PERMS[current.role].has(p);

export function lockedFor() {
  return Math.max(0, Math.ceil((lockUntil - Date.now()) / 1000));
}

export async function login(userId, pin) {
  if (lockedFor() > 0) return 'locked';
  const u = db.users.find((x) => x.id === userId && x.active);
  if (!u) return 'bad';
  const h = await hashPin(pin, u.salt);
  if (h !== u.pinHash) {
    fails += 1;
    if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; return 'locked'; }
    return 'bad';
  }
  fails = 0;
  current = u;
  ctx.userId = u.id;
  sessionStorage.setItem('ugs.sess', u.id);
  audit('login', u.name);
  save();
  return 'ok';
}

export function restore() {
  const id = sessionStorage.getItem('ugs.sess');
  const u = db.users.find((x) => x.id === id && x.active);
  current = u || null;
  ctx.userId = u ? u.id : null;
  return !!u;
}

export function logout() {
  if (current) { audit('logout', current.name); save(); }
  current = null;
  ctx.userId = null;
  sessionStorage.removeItem('ugs.sess');
}

// A manager or owner PIN approves things a cashier may not do alone (for example a big discount).
export async function verifyApprover(pin) {
  for (const u of db.users) {
    if (u.active && (u.role === 'owner' || u.role === 'manager') && (await hashPin(pin, u.salt)) === u.pinHash) return u;
  }
  return null;
}
