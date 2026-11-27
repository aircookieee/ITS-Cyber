// Helpers shared by every view on the page.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const count = (value) => value.toLocaleString('en-US');
export const plural = (value, one, many = `${one}s`) => `${count(value)} ${value === 1 || value === 1n ? one : many}`;
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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

export function setMessage(input, message, fallback) {
  const node = document.getElementById(input.getAttribute('aria-describedby'));
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (!node) return;
  node.className = message ? 'error' : 'hint';
  node.textContent = message || fallback;
}

export function showError(node, error) {
  node.hidden = !error;
  node.textContent = error ? error.message || String(error) : '';
}

export async function copyText(text, button) {
  const label = $('span', button) || button;
  const original = label.dataset.label || label.textContent;
  label.dataset.label = original;
  try {
    await navigator.clipboard.writeText(text);
    label.textContent = 'Copied';
  } catch {
    label.textContent = 'Copy blocked by the browser';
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
