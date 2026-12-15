import { t } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const money = (n) => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-PK');
export const num = (n) => (Number(n) || 0).toLocaleString('en-PK');
// the same, wrapped so numbers stay left-to-right and in a clean font inside Urdu / Pashto text
export const mh = (n) => `<span class="num">${esc(money(n))}</span>`;
export const nh = (n) => `<span class="num">${esc(num(n))}</span>`;

const p2 = (n) => String(n).padStart(2, '0');
export const dmy = (ts) => { const d = new Date(ts); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const hm = (ts) => { const d = new Date(ts); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const dt = (ts) => dmy(ts) + ' ' + hm(ts);

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

const stack = [];
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close();
});

// actions: [{label, cls, submit?: formId, onClick?: (api) => void}]
export function modal({ title, body, actions = [], wide = false, onMount }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button type="button" class="x" aria-label="${esc(t('close'))}">×</button></header><div class="mbody">${body}</div>${actions.length ? '<footer></footer>' : ''}</div>`;
  const prev = document.activeElement;
  const api = {
    el: ov.firstElementChild,
    close() {
      ov.remove();
      const i = stack.indexOf(api);
      if (i >= 0) stack.splice(i, 1);
      if (prev && prev.focus) prev.focus();
    }
  };
  ov.querySelector('.x').addEventListener('click', () => api.close());
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) api.close(); });
  const foot = ov.querySelector('footer');
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.type = a.submit ? 'submit' : 'button';
    if (a.submit) b.setAttribute('form', a.submit);
    b.className = a.cls || 'btn';
    b.textContent = a.label;
    if (a.onClick) b.addEventListener('click', (e) => a.onClick(api, e));
    foot.appendChild(b);
  });
  document.body.appendChild(ov);
  stack.push(api);
  const first = ov.querySelector('input:not([type=hidden]),select,textarea') || ov.querySelector('.x');
  if (first) first.focus();
  if (onMount) onMount(api);
  return api;
}

export function confirmBox(msg, { ok = t('ok'), danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v, api) => { if (!done) { done = true; resolve(v); } api.close(); };
    const m = modal({
      title: t('confirm'),
      body: `<p>${esc(msg)}</p>`,
      actions: [
        { label: t('cancel'), cls: 'btn', onClick: (api) => fin(false, api) },
        { label: ok, cls: 'btn ' + (danger ? 'danger' : 'primary'), onClick: (api) => fin(true, api) }
      ]
    });
    const orig = m.close;
    m.close = () => { orig(); if (!done) { done = true; resolve(false); } };
  });
}

export function askPin(msg) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (v, api) => { if (!done) { done = true; resolve(v); } api.close(); };
    const m = modal({
      title: t('approval'),
      body: `<form id="pinf" class="form"><p>${esc(msg)}</p><label class="f">${esc(t('pin'))}<input id="pinv" type="password" inputmode="numeric" autocomplete="off" maxlength="8"></label></form>`,
      actions: [
        { label: t('cancel'), cls: 'btn', onClick: (api) => fin(null, api) },
        { label: t('approve'), cls: 'btn primary', submit: 'pinf' }
      ],
      onMount: (api) => {
        api.el.querySelector('#pinf').addEventListener('submit', (e) => { e.preventDefault(); fin(api.el.querySelector('#pinv').value, api); });
      }
    });
    const orig = m.close;
    m.close = () => { orig(); if (!done) { done = true; resolve(null); } };
  });
}
