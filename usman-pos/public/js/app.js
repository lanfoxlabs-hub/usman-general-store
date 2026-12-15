import { init, db, save } from './store.js';
import { LANGS, setLang, getLang, t, lname } from './i18n.js';
import { restore, login, logout, user, can, lockedFor } from './auth.js';
import { esc, $, $$, toast } from './ui.js';
import { openCloseDay } from './closeday.js';
import { openHelp } from './help.js';
import * as dashboard from './views/dashboard.js';
import * as sell from './views/sell.js';
import * as products from './views/products.js';
import * as customers from './views/customers.js';
import * as suppliers from './views/suppliers.js';
import * as reports from './views/reports.js';
import * as settings from './views/settings.js';

const ROUTES = [
  ['dashboard', 'dashboard', dashboard], ['sell', 'sell', sell], ['products', 'products', products],
  ['customers', 'customers', customers], ['suppliers', 'suppliers', suppliers], ['reports', 'reports', reports], ['settings', 'settings', settings]
];
const LOGO = '<svg width="30" height="30" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 14 L10 6 H30 L34 14Z" fill="#fff"/><path d="M6 14 q3.5 5 7 0 q3.5 5 7 0 q3.5 5 7 0 q3.5 5 7 0z" fill="#7FB2F0"/><rect x="9" y="19" width="22" height="14" rx="2" fill="#fff"/><rect x="17" y="24" width="6" height="9" rx="1" fill="#1B3A8C"/></svg>';
const app = () => document.getElementById('app');

const homeRoute = () => (can('dashboard') ? 'dashboard' : 'sell');
function currentRoute() {
  const r = (location.hash || '').replace(/^#\/?/, '');
  const f = ROUTES.find((x) => x[0] === r && can(x[1]));
  return f ? f[0] : homeRoute();
}

const langSwitch = () => `<div class="seg" role="group" aria-label="Language">${LANGS.map((l) => `<button type="button" data-lang="${l.code}" class="${getLang() === l.code ? 'on' : ''}" lang="${l.code}">${l.label}</button>`).join('')}</div>`;
function wireLang(scope) {
  $$('[data-lang]', scope).forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.lang); user() ? renderApp() : renderLogin(); }));
}

/* ---------- login ---------- */
let pickedUser = null;
function renderLogin(msg = '') {
  const users = db.users.filter((u) => u.active);
  if (!users.find((u) => u.id === pickedUser)) pickedUser = null;
  app().innerHTML = `<div class="login"><div class="card"><div class="brand"><div class="logo">${LOGO}</div><div><b>${esc(lname(db.settings.name))}</b><small>${esc(lname(db.settings.address))}</small></div></div>
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h1 style="font-size:22px">${esc(t('login.title'))}</h1>${langSwitch()}</div>
<div id="ul">${users.map((u) => `<button type="button" class="userbtn${pickedUser === u.id ? ' on' : ''}" data-u="${u.id}" style="margin-bottom:8px"><span class="avatar">${esc(u.name.slice(0, 1).toUpperCase())}</span><span><span class="b">${esc(u.name)}</span><small>${esc(t('role.' + u.role))}</small></span></button>`).join('')}</div>
<form id="lf" class="form"><label class="f">${esc(t('pin'))}<input id="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required></label>
<div class="err" id="le" role="alert">${esc(msg)}</div><button class="btn primary" type="submit" style="min-height:52px">${esc(t('login.btn'))}</button></form></div></div>`;
  wireLang(app());
  $$('[data-u]').forEach((b) => b.addEventListener('click', () => { pickedUser = b.dataset.u; $$('[data-u]').forEach((x) => x.classList.toggle('on', x === b)); $('#pin').focus(); }));
  $('#lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#le');
    if (!pickedUser) { err.textContent = t('login.pick'); return; }
    const r = await login(pickedUser, $('#pin').value);
    if (r === 'ok') { location.hash = ''; renderApp(); }
    else if (r === 'locked') err.textContent = t('login.locked', { n: lockedFor() });
    else { err.textContent = t('login.bad'); $('#pin').value = ''; $('#pin').focus(); }
  });
}

/* ---------- main shell ---------- */
function renderApp() {
  const me = user();
  const nav = ROUTES.filter((r) => can(r[1])).map((r) => `<a class="pill" href="#/${r[0]}" data-route="${r[0]}">${esc(t('nav.' + r[0]))}</a>`).join('');
  const warn = me.role === 'owner' && db.users.some((u) => u.defaultPin);
  app().innerHTML = `<header class="topbar"><div class="brand"><div class="logo">${LOGO}</div><div><b>${esc(lname(db.settings.name))}</b><small>${esc(lname(db.settings.address))}</small></div></div>
<nav class="nav" aria-label="Main">${nav}</nav>
<div class="tools">${langSwitch()}${can('close') ? `<button class="btn sm" id="cd">${esc(t('close.day'))}</button>` : ''}<button class="btn sm" id="hp" aria-label="${esc(t('help'))}">?&nbsp;${esc(t('help'))}</button><span class="chip">${esc(t('role.' + me.role))}</span><button class="avatar" id="lo" title="${esc(t('logout'))}" aria-label="${esc(t('logout'))}">${esc(me.name.slice(0, 1).toUpperCase())}</button></div></header>
${warn ? `<div class="banner"><span>${esc(t('warn.pin'))}</span><a class="btn sm" href="#/settings">${esc(t('nav.settings'))}</a></div>` : ''}
<main id="view" tabindex="-1"></main>`;
  wireLang(app());
  const cd = $('#cd');
  if (cd) cd.addEventListener('click', openCloseDay);
  $('#hp').addEventListener('click', () => openHelp(currentRoute()));
  $('#lo').addEventListener('click', () => { logout(); renderLogin(); });
  renderView();
}

function renderView() {
  const r = currentRoute();
  $$('[data-route]').forEach((a) => { const on = a.dataset.route === r; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const root = $('#view');
  if (!root) return;
  root.innerHTML = '';
  ROUTES.find((x) => x[0] === r)[2].mount(root);
}

window.addEventListener('hashchange', () => { if (user()) renderView(); });
window.addEventListener('ugs:savefail', () => toast(t('v.save'), 'err'));

/* auto lock after idle time */
let idle;
function armIdle() {
  clearTimeout(idle);
  const m = db && db.settings ? db.settings.autoLockMin : 0;
  if (!user() || !m) return;
  idle = setTimeout(() => { logout(); renderLogin(t('login.timeout')); }, m * 60000);
}
['click', 'keydown', 'pointerdown'].forEach((ev) => document.addEventListener(ev, armIdle, { passive: true }));

(async function boot() {
  await init();
  setLang(getLang());
  if (restore()) renderApp(); else renderLogin();
  armIdle();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
