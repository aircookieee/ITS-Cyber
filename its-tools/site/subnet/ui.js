// Helpers shared by every view on the page.
import { t, tm, lang } from './i18n.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
// Italian groups thousands with a dot, and 'always' keeps it for four digits too (1.024).
export const count = (value) => (lang === 'it' ? value.toLocaleString('it-IT', { useGrouping: 'always' }) : value.toLocaleString('en-US'));
// Callers pass the translated singular and plural words.
export const plural = (value, one, many = `${one}s`) => `${count(value)} ${value === 1 || value === 1n ? one : many}`;
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// An address that has to wrap breaks after a dot or colon, or before its
// prefix, never inside a number ("192.168.10.64/2" + "6").
export const breakable = (text) => esc(text).replace(/([.:])(?=\w)/g, '$1<wbr>').replace(/\/(?=\d)/g, '<wbr>/');
// A count line such as "8 subnets": the figures stand out, the words stay quiet.
// The last row of a long subnet table: how many are left, and a button for more
// until the table reaches its limit. `rest` is already formatted.
export const moreRow = (rest, canShowMore, copyLimit = 65536) => (canShowMore
  ? `${esc(t('{rest} more subnets.', { rest }))} <button class="button small" type="button" data-more><span>${esc(t('Show more'))}</span></button>`
  : esc(t('{rest} more not shown. Copy table includes up to {limit} rows.', { rest, limit: count(copyLimit) })));
export const tally = (text) => esc(text).replace(/\d(?:[\d.,]*\d)?/g, '<b class="tally">$&</b>');
export const mono = (text) => `<span class="mono">${esc(text)}</span>`;
export const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

// Inputs persist on this device only.
const STORE = 'cookiebox-subnet:v1';
export const saved = (() => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
})();
let saveTimer;
export function save(patch) {
  Object.assign(saved, patch);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* storage full or blocked */ }
  }, 250);
}
export const sessionKey = (name) => `${STORE}:${name}`;

// An error built by the page itself already has its text in the chosen language.
export const localized = (error) => Object.assign(error, { localized: true });

// Messages from ipv4.js and ipv6.js are English, so they are translated here, where they are shown.
export function setMessage(input, message, fallback) {
  const node = document.getElementById(input.getAttribute('aria-describedby'));
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  // While a main input is wrong, the result below still shows the last good
  // value, so it is dimmed to show it is out of date.
  const row = input.closest('.input-row');
  row?.closest('.view')?.classList.toggle('stale', Boolean(row.querySelector('[aria-invalid="true"]')));
  if (!node) return;
  node.className = message ? 'error' : 'hint';
  node.textContent = message ? tm(message) : fallback;
}

export function showError(node, error) {
  node.hidden = !error;
  const text = error ? error.message || String(error) : '';
  node.textContent = error && !error.localized ? tm(text) : text;
}

export async function copyText(text, button) {
  const label = $('span', button) || button;
  const original = label.dataset.label || label.textContent;
  label.dataset.label = original;
  try {
    await navigator.clipboard.writeText(text);
    label.textContent = t('Copied');
  } catch {
    label.textContent = t('Copy blocked by the browser');
  }
  clearTimeout(button._reset);
  button._reset = setTimeout(() => { label.textContent = label.dataset.label; }, 1600);
}

// Grid of characters split by a draggable prefix line. Used by the IPv4
// binary view and the IPv6 hex view. `units` is how many bits each cell
// holds (1 for binary, 4 for hex); the line can sit inside a hex digit.
export function boundaryPosition(cellsRow, bit, unitBits, base) {
  const index = Math.floor(bit / unitBits);
  const frac = (bit % unitBits) / unitBits;
  const last = cellsRow.length - 1;
  if (index > last) return cellsRow[last].getBoundingClientRect().right - base.left;
  const rect = cellsRow[index].getBoundingClientRect();
  if (frac === 0 && index > 0) {
    const prev = cellsRow[index - 1].getBoundingClientRect();
    return (prev.right + rect.left) / 2 - base.left;
  }
  return rect.left + rect.width * frac - base.left;
}
