import { db, save, audit, find, makeUser, replaceAll, validBackup, wipe } from '../store.js';
import { user } from '../auth.js';
import { t } from '../i18n.js';
import { esc, modal, toast, confirmBox, dt } from '../ui.js';
import { download } from '../util.js';
import { loadSample } from '../sample.js';

function userForm(u, done) {
  modal({
    title: u ? t('edit.user') : t('add.user'),
    body: `<form id="uf" class="form"><label class="f">${esc(t('c.name'))} *<input id="u-n" required maxlength="40" value="${esc(u ? u.name : '')}"></label>
<label class="f">${esc(t('role'))}<select id="u-r">${['owner', 'manager', 'cashier'].map((r) => `<option value="${r}"${u && u.role === r ? ' selected' : ''}>${esc(t('role.' + r))}</option>`).join('')}</select></label>
<label class="f">${esc(u ? t('new.pin.keep') : t('pin'))}<input id="u-p" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8"${u ? '' : ' required'}></label>
${u ? `<label style="display:flex;gap:8px;align-items:center;font-weight:700"><input id="u-a" type="checkbox"${u.active ? ' checked' : ''}>${esc(t('active'))}</label>` : ''}
<div class="err" id="u-e" role="alert"></div></form>`,
    actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('save'), cls: 'btn primary', submit: 'uf' }],
    onMount(api) {
      api.el.querySelector('#uf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const g = (id) => api.el.querySelector(id);
        const err = g('#u-e');
        const name = g('#u-n').value.trim();
        const role = g('#u-r').value;
        const pin = g('#u-p').value;
        const active = u ? g('#u-a').checked : true;
        if (!name) { err.textContent = t('v.name'); return; }
        if ((pin || !u) && !/^\d{4,8}$/.test(pin)) { err.textContent = t('v.pin.fmt'); return; }
        if (db.users.some((x) => x !== u && x.name.toLowerCase() === name.toLowerCase())) { err.textContent = t('v.dupuser'); return; }
        if (u) {
          const owners = db.users.filter((x) => x !== u && x.role === 'owner' && x.active).length;
          if (owners === 0 && (role !== 'owner' || !active)) { err.textContent = t('v.lastowner'); return; }
          u.name = name; u.role = role; u.active = active;
          if (pin) { const fresh = await makeUser(name, role, pin); u.salt = fresh.salt; u.pinHash = fresh.pinHash; u.defaultPin = false; }
          audit('user.edit', name + (pin ? ' (pin changed)' : ''));
        } else {
          db.users.push(await makeUser(name, role, pin));
          audit('user.add', name);
        }
        save(); api.close(); toast(t('saved')); done();
      });
    }
  });
}

function nameFields(prefix, obj) {
  return ['en', 'ur', 'ps'].map((l) => `<label class="f">${l === 'en' ? 'English' : l === 'ur' ? 'اردو' : 'پښتو'}<input id="${prefix}-${l}" maxlength="120" ${l !== 'en' ? 'dir="rtl"' : ''} value="${esc(obj[l] || '')}"></label>`).join('');
}

export function mount(root) {
  const draw = () => {
    const s = db.settings;
    root.innerHTML = `<div class="pg">
<div class="card"><h2 style="margin-bottom:12px">${esc(t('set.store'))}</h2><form id="stf" class="form">
<div class="b">${esc(t('set.name'))}</div><div class="two" style="grid-template-columns:repeat(3,1fr)">${nameFields('sn', s.name)}</div>
<div class="b">${esc(t('set.address'))}</div><div class="two" style="grid-template-columns:repeat(3,1fr)">${nameFields('sa', s.address)}</div>
<div class="b">${esc(t('set.footer'))}</div><div class="two" style="grid-template-columns:repeat(3,1fr)">${nameFields('sf', s.footer)}</div>
<div class="two"><label class="f">${esc(t('phone'))}<input id="sp" type="tel" dir="ltr" maxlength="20" value="${esc(s.phone)}"></label>
<label class="f">${esc(t('set.discmax'))}<input id="sd" type="number" min="0" max="100" step="any" value="${s.cashierDiscountMax}"></label></div>
<div class="two"><label class="f">${esc(t('set.lock'))}<input id="sl" type="number" min="0" max="240" value="${s.autoLockMin}"></label>
<label style="display:flex;gap:8px;align-items:center;font-weight:700;padding-top:22px"><input id="sneg" type="checkbox"${s.allowNegativeStock ? ' checked' : ''}>${esc(t('set.neg'))}</label></div>
<div><button class="btn primary" type="submit">${esc(t('save'))}</button></div></form></div>
<div class="card"><div class="hd"><h2>${esc(t('set.staff'))}</h2><button class="btn primary" id="au">${esc(t('add.user'))}</button></div>
<div class="tw"><table class="tbl"><thead><tr><th>${esc(t('c.name'))}</th><th>${esc(t('role'))}</th><th></th><th></th></tr></thead><tbody>${db.users.map((u) => `<tr><td class="b">${esc(u.name)}</td><td>${esc(t('role.' + u.role))}</td><td>${u.active ? '' : `<span class="badge red">${esc(t('inactive'))}</span>`}${u.defaultPin ? ` <span class="badge blue">${esc(t('default.pin'))}</span>` : ''}</td><td class="act"><button class="btn sm" data-u="${u.id}">${esc(t('edit'))}</button></td></tr>`).join('')}</tbody></table></div></div>
<div class="card"><h2 style="margin-bottom:12px">${esc(t('set.data'))}</h2><div class="toolbar"><button class="btn" id="bk">${esc(t('backup'))}</button><label class="btn" for="rs" style="cursor:pointer">${esc(t('restore'))}</label><input id="rs" type="file" accept="application/json,.json" hidden><button class="btn" id="sm">${esc(t('load.sample'))}</button><button class="btn danger" id="wp">${esc(t('wipe'))}</button></div><p class="muted sm">${esc(t('backup.note'))}</p></div>
<div class="card"><h2 style="margin-bottom:12px">${esc(t('set.audit'))}</h2><div class="tw"><table class="tbl"><thead><tr><th>${esc(t('r.date'))}</th><th>${esc(t('r.cashier'))}</th><th>${esc(t('action'))}</th><th>${esc(t('detail'))}</th></tr></thead><tbody>${db.audit.slice(0, 60).map((a) => `<tr><td class="num">${dt(a.ts)}</td><td>${esc((find.user(a.uid) || {}).name || '—')}</td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div></div></div>`;

    root.querySelector('#stf').addEventListener('submit', (e) => {
      e.preventDefault();
      const g = (id) => root.querySelector(id).value.trim();
      ['name:sn', 'address:sa', 'footer:sf'].forEach((p) => { const [k, pre] = p.split(':'); db.settings[k] = { en: g(`#${pre}-en`), ur: g(`#${pre}-ur`), ps: g(`#${pre}-ps`) }; });
      db.settings.phone = g('#sp');
      db.settings.cashierDiscountMax = Math.min(100, Math.max(0, Number(g('#sd')) || 0));
      db.settings.autoLockMin = Math.max(0, Number(g('#sl')) || 0);
      db.settings.allowNegativeStock = root.querySelector('#sneg').checked;
      audit('settings', 'store settings changed');
      save(); toast(t('saved'));
    });
    root.querySelector('#au').addEventListener('click', () => userForm(null, draw));
    root.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', () => userForm(find.user(b.dataset.u), draw)));
    root.querySelector('#bk').addEventListener('click', () => {
      download(`usman-pos-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(db), 'application/json');
      audit('backup', 'exported'); save();
    });
    root.querySelector('#rs').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const obj = JSON.parse(await f.text());
        if (!validBackup(obj)) throw new Error('bad');
        if (!(await confirmBox(t('restore.confirm'), { danger: true }))) return;
        replaceAll(obj);
        sessionStorage.removeItem('ugs.sess');
        location.reload();
      } catch (err) { toast(t('restore.bad'), 'err'); }
      e.target.value = '';
    });
    root.querySelector('#sm').addEventListener('click', async () => {
      if (!(await confirmBox(t('sample.confirm'), { danger: true }))) return;
      loadSample(); toast(t('sample.done')); draw();
    });
    root.querySelector('#wp').addEventListener('click', () => {
      const m = modal({
        title: t('wipe'),
        body: `<form id="wf" class="form"><p>${esc(t('wipe.confirm'))}</p><input id="wt" autocomplete="off" aria-label="DELETE"></form>`,
        actions: [{ label: t('cancel'), cls: 'btn', onClick: (api) => api.close() }, { label: t('wipe'), cls: 'btn danger', submit: 'wf' }],
        onMount(api) {
          api.el.querySelector('#wf').addEventListener('submit', (ev) => {
            ev.preventDefault();
            if (api.el.querySelector('#wt').value.trim() !== 'DELETE') return;
            wipe(); sessionStorage.removeItem('ugs.sess'); location.reload();
          });
        }
      });
      return m;
    });
  };
  draw();
}
