// Interface language. English is the source text everywhere; Italian comes
// from a dictionary keyed by that English text. The choice is kept in this
// browser and switching reloads the page, so every label, including the ones
// modules build when they load, is made once in the right language.
//
//   t('Copy result')                       a fixed string
//   t('{n} hosts', { n })                  {name} slots, filled after lookup
//   tm(warning)                            a finished English message built
//                                          elsewhere (iosgen, iosparse, pkt,
//                                          thrown errors), matched against the
//                                          dictionary's {slot} templates
//
// Static text in index.html is translated once on load: text nodes, the
// placeholder/title/aria-label/alt attributes, and whole elements marked
// data-i18n (their innerHTML is the key, for sentences with inline markup).

const KEY = 'cookiebox-lang';
export const lang = document.documentElement.lang === 'it' ? 'it' : 'en';
const dict = lang === 'it' ? (await import('./it.js')).default : null;

/** English text shown in Italian mode because the dictionary lacks it. */
export const missing = new Set();
if (dict) globalThis.i18nMissing = missing;

const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (slot, name) => (name in vars ? String(vars[name]) : slot)) : text);

/** The interface text for an English string, with {name} slots filled from vars. */
export function t(text, vars) {
  if (!dict) return fill(text, vars);
  const out = dict.get(text);
  if (out === undefined) missing.add(text);
  return fill(out ?? text, vars);
}

// Templates such as "VLAN {vlan}: {names} are both set as root primary." turned
// into anchored patterns, the most specific (most fixed text) first. A template
// that is nearly all slots ("{a} or {b}") would match too much, so it only
// serves t().
let patterns = null;
function compile() {
  const list = [];
  for (const [key, value] of dict) {
    if (!key.includes('{')) continue;
    const fixed = key.replace(/\{\w+\}/g, '');
    if ((fixed.match(/[A-Za-z]/g) || []).length < 3) continue;
    const names = [];
    const source = key.split(/(\{\w+\})/).map((part) => {
      const slot = /^\{(\w+)\}$/.exec(part);
      if (!slot) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(slot[1]);
      return '(.+?)';
    }).join('');
    list.push({ re: new RegExp(`^${source}$`, 's'), names, value, weight: fixed.length, colon: key.includes(': ') });
  }
  return list.sort((a, b) => b.weight - a.weight);
}

const done = new Map();
/** Translates a finished English message. Unknown text comes back unchanged. */
export function tm(message, depth = 0) {
  if (!dict || message == null || message === '') return message;
  const text = String(message);
  const exact = dict.get(text);
  if (exact !== undefined) return exact;
  if (done.has(text)) return done.get(text);
  patterns ??= compile();
  const match = (allow) => {
    for (const { re, names, value, colon: has } of patterns) {
      if (!allow(has)) continue;
      const m = re.exec(text);
      if (!m) continue;
      const vars = {};
      // A slot's own text may be translatable too ("Enable secret", "3 hosts").
      names.forEach((name, i) => { vars[name] = depth < 2 ? tm(m[i + 1], depth + 1) : m[i + 1]; });
      return fill(value, vars);
    }
    return null;
  };
  // "g0/2: <an error from ipv4.js>" is a label and a message, each translated
  // on its own when no template with its own ": " covers the whole line. A
  // template without one ("IPv4 {net}") would swallow the label into a slot.
  const colon = text.indexOf(': ');
  let out = match((has) => colon < 0 || has);
  if (out === null && colon > 0 && depth < 2) {
    const head = tm(text.slice(0, colon), depth + 1);
    const tail = tm(text.slice(colon + 2), depth + 1);
    if (tail !== text.slice(colon + 2)) out = `${head}: ${tail}`;
  }
  if (out === null && colon > 0) out = match((has) => !has);
  if (out === null) {
    if (depth === 0) missing.add(text);
    out = text;
  }
  done.set(text, out);
  return out;
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = 'script, style, noscript, code, pre, kbd, textarea, [translate="no"], [data-i18n]';
const squash = (text) => text.replace(/\s+/g, ' ').trim();

/** Translates static markup in place: data-i18n blocks, text nodes, attributes. */
export function translateDom(root) {
  if (!dict) return;
  for (const el of root.querySelectorAll('[data-i18n]')) {
    const key = squash(el.innerHTML);
    const value = dict.get(key);
    if (value === undefined) missing.add(key);
    else el.innerHTML = value;
  }
  for (const el of root.querySelectorAll('*')) {
    for (const name of ATTRS) {
      const value = el.getAttribute(name);
      if (value && dict.has(squash(value))) el.setAttribute(name, dict.get(squash(value)));
      else if (value && /[A-Za-z]{2}/.test(value)) missing.add(squash(value));
    }
    if (el.localName === 'template') translateDom(el.content);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const key = squash(node.data);
    if (!/[A-Za-z]/.test(key) || node.parentElement?.closest(SKIP)) continue;
    const value = dict.get(key);
    if (value === undefined) { missing.add(key); continue; }
    // Keep the spacing around the text, which inline layout depends on.
    const [, before, , after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(node.data);
    node.data = before + value + after;
  }
}

if (dict) {
  translateDom(document.body);
  document.title = t(document.title);
}

// The English / Italiano switch in the sidebar.
for (const button of document.querySelectorAll('[data-lang]')) {
  button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  button.addEventListener('click', () => {
    if (button.dataset.lang === lang) return;
    try { localStorage.setItem(KEY, button.dataset.lang); } catch { /* private mode: nothing to keep */ }
    location.reload();
  });
}
