import { t } from './i18n.js';
import { modal, esc } from './ui.js';
import { can } from './auth.js';

// [key, number of steps, permission needed]
const GUIDES = [['sell', 4, 'sell'], ['cust', 4, 'customers'], ['close', 3, 'close'], ['prod', 4, 'products.edit'], ['sup', 4, 'suppliers']];
const FIRST = { sell: 'sell', customers: 'cust', products: 'prod', suppliers: 'sup' };

export function openHelp(route) {
  const first = FIRST[route];
  const list = GUIDES.filter((g) => can(g[2])).sort((a, b) => (a[0] === first ? -1 : b[0] === first ? 1 : 0));
  const body = list.map(([k, n]) => `<div class="guide"><h3>${esc(t('g.' + k + '.title'))}</h3><ol>${Array.from({ length: n }, (_, i) => `<li>${esc(t(`g.${k}.${i + 1}`))}</li>`).join('')}</ol></div>`).join('');
  modal({ title: t('help'), body, wide: true, actions: [{ label: t('done'), cls: 'btn primary', onClick: (api) => api.close() }] });
}
