import { STAGES, POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import { skills, flowLabel } from './catalog.js?v=3.0.1';
export const $ = (selector) => document.querySelector(selector);
export const esc = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
export const bi = (s) => `<bdi dir="ltr">${esc(s)}</bdi>`;
export const shortDate = (t) =>
  new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }).format(t);
export const ratio = (n, total) => bi(n + '/' + total);
export const button = (a, t, v = '', cl = '', attr = '') =>
  `<button type="button" data-action="${a}" data-value="${esc(v)}" class="${cl}" ${attr}>${t}</button>`;
export const empty = (text, action = '') => `<div class="box empty"><h3>${text}</h3>${action}</div>`;
export const selects = (key, label, opts, value) =>
  `<label class="select"><span>${label}</span><select id="${key}" data-option="${key}">${Object.entries(
    opts,
  )
    .map(
      ([k, v]) =>
        `<option value="${esc(k)}" ${k === String(value) ? 'selected' : ''}>${esc(v)}</option>`,
    )
    .join('')}</select></label>`;
export const stages = {
  all: 'כל השלבים',
  ...Object.fromEntries(STAGES.map((s) => [s.id, s.shortName])),
};
export const chips = (a, options, active) =>
  Object.entries(options)
    .map(([key, val]) => button(a, val, key, 'chip', `aria-pressed="${key === active}"`))
    .join('');
export const meter = (n, total) =>
  `<progress value="${Math.min(n, total)}" max="${total}" aria-label="${n} מתוך ${total}"></progress>`;
export const photo = (p, alt = p.imageAlt, cl = '', lazy = false) =>
  `<img class="photo ${cl}" src="${p.image}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ''} width="351" height="261">`;
export const pair = (p, state) =>
  `<span class="pair">${state.primary === 'he' ? `<strong>${esc(p.commonNameHe)}</strong><small>${bi(p.name)}</small>` : `<strong>${bi(p.name)}</strong><small>${esc(p.commonNameHe)}</small>`}</span>`;
export const reviewButton = (id, stats) =>
  button('pin', stats.due['visual:' + id] === 0 ? 'הסרה מהחזרות' : 'הוספה לחזרה', id);
export const topic = (q) =>
  q.skill === 'flow' ? flowLabel(q.context) : skills[q.skill] + ' · ' + poses[q.itemId].commonNameHe;
export const emptyChoice = 'טרם נמדד';
export function showDialog(id, title, body) {
  const d = $('#' + id);
  d.innerHTML = `<div class="dialogbar"><h2 id="${id}-title">${title}</h2>${button('close', '×', '', 'icon-btn', 'aria-label="סגירה" autofocus')}</div><div class="body">${body}</div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  d.querySelector('[autofocus]').focus({ preventScroll: true });
}
export function notify(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (t.hidden = true), 4000);
}
export async function copy(text, el) {
  try {
    await navigator.clipboard.writeText(text);
    if (el?.isConnected) el.textContent = 'הועתק';
    else notify('הועתק ללוח');
  } catch {
    window.prompt('העתקה ידנית', text);
  }
}
export function focusAt(selector) {
  const el = $(selector);
  if (el) {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  }
}
export function heading(title, help, settings) {
  return `<div class="line"><h1>${title}</h1><div class="actions">${help}</div></div>${settings}`;
}
