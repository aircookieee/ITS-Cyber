// The collapsed sidebar is a rail of icons. Hovering one (or reaching it with
// the keyboard) shows its full name in a pill drawn over the page from the
// same spot, as if the pill grew. The sidebar scrolls, so a pill grown inside
// it would be cut off at its edge.
import { $ } from './ui.js';

const layout = $('.tool-layout');
const sidebar = $('.sidebar');
const ITEMS = '.sidebar a, .section-link, .device-tab, .add-device, .add-choice, .lang-switch button';
const wide = matchMedia('(min-width: 961px)');

let pill = null;
let shownFor = null;

function hide() {
  pill?.remove();
  pill = null;
  shownFor = null;
}

function show(item) {
  if (item === shownFor) return;
  hide();
  if (!layout.classList.contains('sidebar-collapsed') || !wide.matches) return;
  const box = item.getBoundingClientRect();
  if (!box.width) return;
  const style = getComputedStyle(item);
  pill = document.createElement('div');
  pill.className = 'rail-flyout';
  pill.setAttribute('aria-hidden', 'true');
  if (item.matches('a[aria-current="page"]')) pill.classList.add('is-page');
  else if (item.matches('[aria-current]')) pill.classList.add('is-current');

  // What the open sidebar shows: icon, name, and any warning count, with the
  // icon (or the name) starting where it sits on the rail.
  let lead = 12;
  for (const child of item.children) {
    if (child.matches('.fold-mark')) continue;
    if (child.matches('svg')) {
      const r = child.getBoundingClientRect();
      lead = r.left - box.left;
      const icon = child.cloneNode(true);
      icon.style.width = `${r.width}px`;
      icon.style.height = `${r.height}px`;
      pill.append(icon);
    } else if (child.matches('span')) {
      const r = child.getBoundingClientRect();
      if (!pill.childElementCount && r.width) lead = r.left - box.left;
      const copy = child.cloneNode(true);
      copy.classList.remove('visually-hidden');
      copy.removeAttribute('id');
      pill.append(copy);
    }
  }
  // Two "Calculate" links: say which group each belongs to.
  const group = item.matches('a[data-view]') && item.closest('.nav-group')?.querySelector(':scope > .nav-label')?.textContent.trim();
  if (group && group !== item.textContent.trim()) {
    const sub = document.createElement('span');
    sub.className = 'flyout-sub';
    sub.textContent = group;
    pill.append(sub);
  }

  Object.assign(pill.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    height: `${box.height}px`,
    minWidth: `${box.width}px`,
    paddingLeft: `${Math.max(lead, 8)}px`,
    borderRadius: style.borderRadius,
    fontSize: style.fontSize,
  });
  pill.style.setProperty('--from', `${box.width}px`);
  pill.style.setProperty('--radius', style.borderRadius);
  document.body.append(pill);
  shownFor = item;
}

const itemAt = (target) => {
  const item = target?.closest?.(ITEMS);
  return item && sidebar.contains(item) ? item : null;
};

sidebar.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return;
  const item = itemAt(event.target);
  if (item) show(item);
  else hide();
});
sidebar.addEventListener('pointerleave', hide);
sidebar.addEventListener('focusin', (event) => {
  const item = itemAt(event.target);
  if (item?.matches(':focus-visible')) show(item);
});
sidebar.addEventListener('focusout', hide);
sidebar.addEventListener('scroll', hide, { passive: true });
window.addEventListener('scroll', hide, { passive: true });
window.addEventListener('resize', hide);
// A click can redraw the item or fold the rail open; show the pill again for
// whatever is under the pointer once that has happened.
sidebar.addEventListener('click', (event) => {
  hide();
  if (event.pointerType === 'touch' || (!event.clientX && !event.clientY)) return;
  requestAnimationFrame(() => {
    const item = itemAt(document.elementFromPoint(event.clientX, event.clientY));
    if (item) show(item);
  });
});
