// Turn a phone number typed in any common Pakistani format into an international number for WhatsApp.
export function normPK(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(2);
  if (d.startsWith('92') && d.length === 12) return d;
  if (d.startsWith('0') && d.length === 11) return '92' + d.slice(1);
  if (d.length === 10 && d.startsWith('3')) return '92' + d;
  if (d.length >= 11 && d.length <= 15 && !d.startsWith('0')) return d;
  return null;
}

export function waLink(phone, text) {
  const n = normPK(phone);
  if (!n) return null;
  return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
}

export function openWA(phone, text) {
  const link = waLink(phone, text);
  if (!link) return false;
  window.open(link, '_blank', 'noopener');
  return true;
}

export function download(name, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// CSV cells that start with = + - @ could run as formulas in Excel, so they are prefixed.
const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n');

export const today = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
