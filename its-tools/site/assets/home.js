// The home page in Italian when that was chosen here or in a tool (the same
// cookiebox-lang setting). Runs at the end of <body>, before the first paint.
(() => {
  const KEY = 'cookiebox-lang';
  let lang = 'en';
  try { if (localStorage.getItem(KEY) === 'it') lang = 'it'; } catch { /* storage blocked: English */ }
  if (lang === 'it') {
    document.documentElement.lang = 'it';
    for (const el of document.querySelectorAll('[data-it]')) {
      if (el.localName === 'meta') el.content = el.dataset.it;
      else el.textContent = el.dataset.it;
    }
    for (const el of document.querySelectorAll('[data-it-label]')) el.setAttribute('aria-label', el.dataset.itLabel);
  }
  for (const button of document.querySelectorAll('[data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    button.addEventListener('click', () => {
      if (button.dataset.lang === lang) return;
      try { localStorage.setItem(KEY, button.dataset.lang); } catch { /* private mode: nothing to keep */ }
      location.reload();
    });
  }
})();
