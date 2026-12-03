// Packet Tracer lab builder: several devices, each with its own IOS
// configuration, plus the links between them.
import * as ip from './ipv4.js';
import { $, $$, esc, saved, save, copyText } from './ui.js';
import {
  TYPES, BLANK_ROW, blankDevice, normalizeDevice, defaultLab, newId, shortInterface, expandInterface,
  analyze, render, checkLab, verifyCommands, passwordList,
} from './iosgen.js';
import { parseRunningConfig } from './iosparse.js';
import { readPkt, builderType } from './pkt.js';
import { t, tm } from './i18n.js';

const ADD_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const REMOVE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// Whether an interface row names a Serial, Tunnel, ... interface.
const isKind = (row, kind) => (expandInterface(row.name) || '').startsWith(kind);

// The name of a device type, as iosgen.js spells it in English.
const typeName = (type) => tm(TYPES[type]);
const unnamed = () => t('(no name)');

// `remove` is the aria-label of a row's remove button, `empty` the text shown with no rows.
const LISTS = {
  interfaces: {
    container: '#ios-interfaces',
    remove: (n) => t('Remove interface {n}', { n }),
    empty: t('No interfaces yet'),
    fields: [
      { key: 'name', label: t('Interface'), placeholder: 'g0/0', mono: true },
      { key: 'desc', label: t('Description'), placeholder: 'LAN' },
      { key: 'v4', label: t('IPv4 address'), placeholder: '192.168.10.1/24', mono: true, wide: true },
      { key: 'v6', label: t('IPv6 address'), placeholder: '2001:db8:acad:10::1/64', mono: true, wide: true },
      { key: 'll', label: 'Link-local', placeholder: 'fe80::1', mono: true },
      { key: 'v6mode', label: t('IPv6 hosts use'), type: 'select', options: [['slaac', 'SLAAC'], ['stateless', t('SLAAC + DHCPv6 for DNS')], ['stateful', 'Stateful DHCPv6']], when: (row) => row.v6.trim() && !/^(autoconfig|dhcp)$/i.test(row.v6.trim()) },
      { key: 'nat', label: 'NAT', type: 'select', options: [['none', t('Not translated')], ['inside', t('Inside (LAN)')], ['outside', t('Outside (ISP)')]], only: ['router'] },
      { key: 'helper', label: t('DHCP relay to'), placeholder: '10.0.0.10', mono: true },
      { key: 'clock', label: t('Clock rate, DCE end only'), placeholder: '64000', mono: true, when: (row) => isKind(row, 'Serial') },
      { key: 'tunSrc', label: t('Tunnel source'), placeholder: 's0/0/0', mono: true, only: ['router'], when: (row) => isKind(row, 'Tunnel') },
      { key: 'tunDst', label: t('Tunnel destination'), placeholder: '10.0.0.2', mono: true, only: ['router'], when: (row) => isKind(row, 'Tunnel') },
      { key: 'tunMode', label: t('Tunnel carries'), type: 'select', options: [['gre', t('GRE: IPv4 and IPv6')], ['ipv6ip', t('IPv6 over IPv4 (6in4)')]], only: ['router'], when: (row) => isKind(row, 'Tunnel') },
    ],
    checks: [{ key: 'dhcp', label: t('DHCP pool for this subnet') }],
  },
  users: {
    container: '#ios-users',
    remove: (n) => t('Remove local user {n}', { n }),
    empty: t('No local users yet'),
    fields: [
      { key: 'name', label: t('Username'), placeholder: 'operator', mono: true },
      { key: 'privilege', label: t('Privilege'), placeholder: '1', mono: true },
      { key: 'secret', label: 'Secret', placeholder: 'cisco12345', mono: true },
    ],
  },
  routes: {
    container: '#ios-routes',
    card: 'route-card',
    remove: (n) => t('Remove route {n}', { n }),
    empty: t('No routes yet'),
    fields: [
      { key: 'dest', label: t('Destination'), placeholder: '0.0.0.0/0', mono: true },
      { key: 'via', label: t('Next hop or exit interface'), placeholder: '209.165.200.226', mono: true },
      { key: 'ad', label: t('Distance'), placeholder: '1', mono: true },
    ],
  },
  vlans: {
    container: '#ios-vlans',
    remove: (n) => t('Remove VLAN {n}', { n }),
    empty: t('No VLANs yet'),
    fields: [
      { key: 'id', label: 'VLAN ID', placeholder: '10', mono: true },
      { key: 'name', label: t('Name'), placeholder: t('Sales') },
      { key: 'ports', label: t('Access ports'), placeholder: 'f0/1-10', mono: true, wide: true },
    ],
  },
  channels: {
    container: '#ios-channels',
    remove: (n) => t('Remove EtherChannel {n}', { n }),
    empty: t('No EtherChannels yet'),
    fields: [
      { key: 'id', label: t('Channel number'), placeholder: '1', mono: true },
      { key: 'ports', label: t('Member ports'), placeholder: 'f0/1-2', mono: true },
      { key: 'protocol', label: t('Negotiation'), type: 'select', options: [['lacp-active', 'LACP active'], ['lacp-passive', 'LACP passive'], ['pagp-desirable', 'PAgP desirable'], ['pagp-auto', 'PAgP auto'], ['on', t('On, no protocol')]] },
      { key: 'mode', label: t('Carries'), type: 'select', options: [['trunk', 'Trunk'], ['access', t('One VLAN')]] },
      { key: 'vlan', label: 'VLAN', placeholder: '10', mono: true, when: (row) => row.mode === 'access' },
    ],
  },
  acls: {
    container: '#ios-acls',
    remove: (n) => t('Remove access list {n}', { n }),
    empty: t('No access lists yet'),
    fields: [
      { key: 'name', label: t('Number or name'), placeholder: t('101 or NO_WEB'), mono: true },
      { key: 'kind', label: t('Type'), type: 'select', options: [['standard', 'Standard'], ['extended', t('Extended')]] },
      { key: 'apply', label: t('Apply to'), placeholder: 'g0/0 in, vty', mono: true, wide: true },
      { key: 'rules', label: t('Rules, one per line'), type: 'textarea', full: true, mono: true, placeholder: 'deny tcp 192.168.10.0/24 any eq 80\npermit ip any any' },
    ],
  },
  hsrp: {
    container: '#ios-hsrp',
    remove: (n) => t('Remove HSRP group {n}', { n }),
    empty: t('No HSRP groups yet'),
    fields: [
      { key: 'iface', label: t('Interface'), placeholder: 'g0/0', mono: true },
      { key: 'group', label: t('Group'), placeholder: '1', mono: true },
      { key: 'vip', label: t('Virtual address'), placeholder: '192.168.10.254', mono: true },
      { key: 'priority', label: t('Priority'), placeholder: '100', mono: true },
    ],
    checks: [{ key: 'preempt', label: t('Preempt: take over again when it comes back') }],
  },
  forwards: {
    container: '#ios-forwards',
    remove: (n) => t('Remove port forward {n}', { n }),
    empty: t('No port forwards yet'),
    fields: [
      { key: 'proto', label: t('Forward'), type: 'select', options: [['tcp', t('A TCP port')], ['udp', t('A UDP port')], ['static', t('Every port (1:1)')]] },
      { key: 'local', label: t('Inside server'), placeholder: '192.168.10.10', mono: true },
      { key: 'localPort', label: t('Inside port'), placeholder: '80', mono: true, when: (row) => row.proto !== 'static' },
      { key: 'global', label: t('Public address'), placeholder: t('outside interface'), mono: true },
      { key: 'globalPort', label: t('Public port'), placeholder: t('same'), mono: true, when: (row) => row.proto !== 'static' },
    ],
  },
};

const icon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ROUTED = ['router', 'l3switch'];
const SWITCHED = ['switch', 'l3switch'];
const ALL = ['router', 'switch', 'l3switch'];
// Each device's settings, in the order a lab usually configures them.
const SECTIONS = [
  { id: 'basics', nav: t('Basics'), title: t('Basics'), types: ALL, icon: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>') },
  { id: 'access', nav: t('Remote access'), title: t('Remote access and hardening'), types: ALL, icon: icon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') },
  { id: 'interfaces', nav: t('Interfaces'), title: t('Interfaces'), types: ROUTED, icon: icon('<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7.5 11v2M12 11v2M16.5 11v2"/>') },
  { id: 'vlans', nav: t('VLANs and trunks'), title: t('VLANs and trunks'), types: SWITCHED, icon: icon('<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>') },
  { id: 'channels', nav: 'EtherChannel', title: 'EtherChannel', types: SWITCHED, icon: icon('<path d="M3 8h5c3.5 0 4.5 4 8 4h5M3 16h5c3.5 0 4.5-4 8-4"/>') },
  { id: 'stp', nav: 'Spanning tree', title: 'Spanning tree', types: SWITCHED, icon: icon('<circle cx="12" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/><path d="M12 7v5M6 17v-5h12v5"/>') },
  { id: 'l2sec', nav: 'Port security', title: t('Port security and DHCP snooping'), types: SWITCHED, icon: icon('<path d="M12 3l7 3v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6z"/>') },
  { id: 'mgmt', nav: t('Management'), title: t('Management address'), types: ['switch'], icon: icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>') },
  { id: 'dhcp', nav: 'DHCP', title: t('DHCP and DHCPv6'), types: ROUTED, icon: icon('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>') },
  { id: 'routing', nav: 'Routing', title: 'Routing', types: ROUTED, icon: icon('<path d="M5 20V10a4 4 0 0 1 4-4h11M16 2l4 4-4 4"/>') },
  { id: 'hsrp', nav: 'HSRP', title: t('HSRP gateway redundancy'), types: ROUTED, icon: icon('<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>') },
  { id: 'nat', nav: 'NAT', title: t('NAT and port forwarding'), types: ['router'], icon: icon('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>') },
  { id: 'acls', nav: t('Access lists'), title: t('Access lists'), types: ROUTED, icon: icon('<path d="M4 5h16l-6 7v6l-4 2v-8z"/>') },
  { id: 'services', nav: t('Services'), title: t('NTP, logging and discovery'), types: ALL, icon: icon('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>') },
];
const LAB_SECTIONS = [
  { id: 'links', nav: t('Cabling'), title: t('Cabling and checks'), icon: icon('<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h10"/>') },
  { id: 'read', nav: t('Import'), title: t('Import a lab or a config'), icon: icon('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>') },
];
const ALL_SECTIONS = [...SECTIONS, ...LAB_SECTIONS];

// Which section a warning belongs to, so the sidebar can point at it.
const WARNING_SECTIONS = [
  [/^(Hostname|Enable secret|Console password|Banner)/, 'basics'],
  [/^(SSH|VTY|Minimum password|Idle timeout|User )/, 'access'],
  [/^(Port security|DHCP snooping|Trusted ports|ARP inspection)/, 'l2sec'],
  [/^(VLAN|Native VLAN|Allowed VLANs|Trunk ports|Unused ports|Voice VLAN|Phone ports|VTP)/, 'vlans'],
  [/^EtherChannel/, 'channels'],
  [/^(Spanning tree|Root bridge|Backup root|Bridge priority)/, 'stp'],
  [/^(Management VLAN|Switch address|Default gateway)/, 'mgmt'],
  [/^(DHCP|IPv6 DNS|DNS server)/, 'dhcp'],
  [/^(Route \d|OSPF|EIGRP|RIP|Routing|Router ID|Passive|Interfaces left|Share the default|Point-to-point)/, 'routing'],
  [/^HSRP/, 'hsrp'],
  [/^(NAT|Port forward)/, 'nat'],
  [/^ACL/, 'acls'],
  [/^(NTP|Syslog|SNMP)/, 'services'],
];
function sectionOf(text, type) {
  for (const [re, id] of WARNING_SECTIONS) if (re.test(text)) return id;
  if (/^(Interface \d|(g|f|s|e|lo|te|po)\d|vlan \d|tunnel \d|\d+\.\d+\.\d+\.\d+ is used)/i.test(text)) return type === 'switch' ? (/^\d/.test(text) ? 'mgmt' : 'vlans') : 'interfaces';
  return null;
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const view = $('#view-ios');
const form = $('#ios-form');
let lab = loadLab();
// The class rule: every password is cisco or class. Clear the field to allow any.
lab.allowedPasswords ??= 'cisco, class';
let getVlsm = () => null;
let pane = 'config';
let latest = { text: '', verify: [] };
let removed = null;

function loadLab() {
  try {
    if (saved.lab?.devices?.length) {
      const out = clone(saved.lab);
      out.devices = out.devices.map(normalizeDevice);
      out.links = Array.isArray(out.links) ? out.links.map((row) => ({ ...BLANK_ROW.links, ...row })) : [];
      if (!out.devices.some((d) => d.id === out.selected)) out.selected = out.devices[0].id;
      out.wrap = out.wrap ?? true;
      out.section = out.section || 'basics';
      return out;
    }
    if (saved.ios) {
      // Single-device builder from before the lab existed.
      const old = clone(saved.ios);
      const device = normalizeDevice({ ...old, type: old.device === 'switch' ? 'switch' : 'router', id: newId(), dhcpReserve: '0' });
      delete device.device;
      delete device.wrap;
      return { devices: [device], selected: device.id, links: [], wrap: old.wrap ?? true, section: 'basics' };
    }
  } catch { /* fall through to the example lab */ }
  return { ...defaultLab(), section: 'basics' };
}

const current = () => lab.devices.find((d) => d.id === lab.selected) || lab.devices[0];

function nextName(type) {
  const prefix = type === 'router' ? 'R' : 'S';
  const used = new Set(lab.devices.map((d) => d.hostname.trim().toUpperCase()));
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/* Rendering */

const sectionsFor = (type) => SECTIONS.filter((sec) => sec.types.includes(type));
const sectionInfo = (id) => ALL_SECTIONS.find((sec) => sec.id === id);

// The selected device's sections sit under its button; clicking that button
// again folds them away.
let settingsOpen = true;

function renderTabs(problems = new Map()) {
  const node = $('#ios-devices');
  const settings = $('#ios-device-settings');
  const focused = settings.contains(document.activeElement) ? document.activeElement : null;
  node.before(settings);
  node.innerHTML = lab.devices.map((d) => {
    const count = problems.get(d.id) || 0;
    const selected = d.id === lab.selected;
    const name = d.hostname.trim() || unnamed();
    return `<button type="button" class="device-tab" id="ios-tab-${d.id}" data-device-id="${d.id}"${selected ? ' aria-current="true"' : ''} aria-expanded="${selected && settingsOpen}" aria-controls="ios-device-settings" title="${esc(`${name}, ${typeName(d.type)}`)}">
      <span class="tab-name mono">${esc(name)}</span>
      <span class="tab-type">${esc(typeName(d.type))}</span>
      ${count ? `<span class="tab-warn">${count}<span class="visually-hidden"> ${count > 1 ? t('warnings') : t('warning')}</span></span>` : ''}
    </button>`;
  }).join('');
  (document.getElementById(`ios-tab-${lab.selected}`) || node).after(settings);
  settings.hidden = !settingsOpen;
  focused?.focus({ preventScroll: true });
  form.setAttribute('aria-labelledby', `ios-tab-${lab.selected}`);
  $('#ios-remove-device').disabled = lab.devices.length < 2;
}

function navButton(sec, counts) {
  const count = counts.get(sec.id) || 0;
  const current = sec.id === lab.section;
  return `<button type="button" class="section-link" data-section="${sec.id}"${current ? ' aria-current="step"' : ''} title="${esc(sec.title)}${count ? ` (${count > 1 ? t('{n} warnings', { n: count }) : t('{n} warning', { n: count })})` : ''}">
    ${sec.icon}<span class="section-name">${esc(sec.nav)}</span>${count ? `<span class="section-warn">${count}<span class="visually-hidden"> ${count > 1 ? t('warnings') : t('warning')}</span></span>` : ''}
  </button>`;
}

function renderNav(counts = new Map()) {
  const device = current();
  $('#ios-sections-label').textContent = t('{name} settings', { name: device.hostname.trim() || t('Device') });
  $('#ios-sections').innerHTML = sectionsFor(device.type).map((sec) => navButton(sec, counts)).join('');
  $('#ios-lab-sections').innerHTML = LAB_SECTIONS.map((sec) => navButton(sec, counts)).join('');
}

// Keeps the current section's link in sight when the sidebar scrolls on its own.
function revealInSidebar(el) {
  const bar = el?.closest('.sidebar');
  if (!bar || bar.scrollHeight <= bar.clientHeight + 1) return;
  const r = el.getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  // Before the page scrolls, part of the sidebar is still below the window.
  const top = Math.max(b.top, 0) + 12;
  const bottom = Math.min(b.bottom, window.innerHeight) - 12;
  if (r.top < top) bar.scrollTop -= top - r.top;
  else if (r.bottom > bottom) bar.scrollTop += r.bottom - bottom;
}

// Shows one section at a time, with the previous and next ones a click away.
function showSection(id, { focus = false } = {}) {
  const device = current();
  const order = [...sectionsFor(device.type), ...LAB_SECTIONS];
  if (!order.some((sec) => sec.id === id)) id = 'basics';
  lab.section = id;
  for (const panel of $$('.ios-panel', form)) panel.hidden = panel.dataset.section !== id;
  const sec = sectionInfo(id);
  $('#ios-section-title').textContent = sec.title;
  const isLab = LAB_SECTIONS.includes(sec);
  $('#ios-editor-device').textContent = isLab ? t('Whole lab') : `${device.hostname.trim() || unnamed()} · ${typeName(device.type)}`;
  const index = order.indexOf(sec);
  for (const [button, target] of [[$('#ios-prev'), order[index - 1]], [$('#ios-next'), order[index + 1]]]) {
    button.hidden = !target;
    if (target) {
      button.dataset.goto = target.id;
      $('span', button).textContent = target.nav;
    }
  }
  for (const link of $$('.section-link')) {
    if (link.dataset.section === id) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  }
  if (!view.hidden) revealInSidebar($(`.section-link[data-section="${id}"]`));
  if (focus) {
    $('#ios-section-title').focus({ preventScroll: true });
    const top = form.getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.6) form.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  save({ lab, ios: undefined });
}


function fieldHtml(kind, i, f, item) {
  const id = `ios-${kind}-${i}-${f.key}`;
  const data = `data-list="${kind}" data-index="${i}" data-field="${f.key}"`;
  const span = f.full ? ' w4' : f.wide ? ' w2' : '';
  let control;
  if (f.type === 'select') {
    control = `<select class="input" id="${id}" ${data}>${f.options.map(([value, label]) => `<option value="${value}"${item[f.key] === value ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
  } else if (f.type === 'textarea') {
    const rows = Math.max(3, String(item[f.key] ?? '').split('\n').length + 1);
    control = `<textarea class="input${f.mono ? ' mono' : ''}" id="${id}" ${data} rows="${Math.min(rows, 14)}" placeholder="${esc(f.placeholder)}" spellcheck="false">${esc(item[f.key] ?? '')}</textarea>`;
  } else {
    control = `<input class="input${f.mono ? ' mono' : ''}" id="${id}" ${data} value="${esc(item[f.key] ?? '')}" placeholder="${esc(f.placeholder)}" spellcheck="false">`;
  }
  return `<div class="field${span}"><label for="${id}">${f.label}</label>${control}</div>`;
}

function renderList(kind, focusId = null) {
  const spec = LISTS[kind];
  const device = current();
  const items = device[kind];
  $(spec.container).innerHTML = items.map((item, i) => `
    <div class="list-card${spec.card ? ` ${spec.card}` : ''}">
      ${spec.fields.filter((f) => (!f.only || f.only.includes(device.type)) && (!f.when || f.when(item))).map((f) => fieldHtml(kind, i, f, item)).join('')}
      ${(spec.checks || []).map((c) => `<label class="check w2"><input type="checkbox" data-list="${kind}" data-index="${i}" data-field="${c.key}"${item[c.key] ? ' checked' : ''}><span>${c.label}</span></label>`).join('')}
      <button class="button icon remove" type="button" data-remove="${kind}" data-index="${i}" aria-label="${esc(spec.remove(i + 1))}">${REMOVE_ICON}</button>
    </div>`).join('') || `<p class="hint empty-list">${esc(spec.empty)}</p>`;
  if (focusId) document.getElementById(focusId)?.focus();
}

function renderLinks(focusId = null) {
  const options = (selectedId) => `<option value="">${esc(t('Device'))}</option>${lab.devices.map((d) => `<option value="${d.id}"${d.id === selectedId ? ' selected' : ''}>${esc(d.hostname.trim() || unnamed())}</option>`).join('')}`;
  $('#ios-links').innerHTML = lab.links.map((link, i) => `
    <div class="list-card link-card">
      <div class="field"><label for="ios-link-${i}-a">${esc(t('From'))}</label><select class="input" id="ios-link-${i}-a" data-list="links" data-index="${i}" data-field="a">${options(link.a)}</select></div>
      <div class="field"><label for="ios-link-${i}-ai">${esc(t('Interface'))}</label><input class="input mono" id="ios-link-${i}-ai" data-list="links" data-index="${i}" data-field="ai" value="${esc(link.ai)}" placeholder="g0/0" spellcheck="false"></div>
      <div class="field"><label for="ios-link-${i}-b">${esc(t('To'))}</label><select class="input" id="ios-link-${i}-b" data-list="links" data-index="${i}" data-field="b">${options(link.b)}</select></div>
      <div class="field"><label for="ios-link-${i}-bi">${esc(t('Interface'))}</label><input class="input mono" id="ios-link-${i}-bi" data-list="links" data-index="${i}" data-field="bi" value="${esc(link.bi)}" placeholder="g0/1" spellcheck="false"></div>
      <ul class="link-status w4" id="ios-link-${i}-status" aria-live="polite"></ul>
      <button class="button icon remove" type="button" data-remove="links" data-index="${i}" aria-label="${esc(t('Remove link {n}', { n: i + 1 }))}">${REMOVE_ICON}</button>
    </div>`).join('') || `<p class="hint empty-list">${esc(t('No links yet. Add one for each cable between two devices you configure here.'))}</p>`;
  if (focusId) document.getElementById(focusId)?.focus();
}

function writeInputs() {
  const device = current();
  for (const input of $$('[data-key]', form)) {
    const key = input.dataset.key;
    if (input.type === 'checkbox') input.checked = Boolean(device[key]);
    else if (input.type === 'radio') input.checked = input.value === device[key];
    else input.value = device[key] ?? '';
  }
  $('#ios-wrap').checked = lab.wrap;
  $('#ios-passwords').value = lab.allowedPasswords;
}

function syncVisibility() {
  const device = current();
  for (const el of $$('[data-device]', form)) el.hidden = !el.dataset.device.split(' ').includes(device.type);
  for (const el of $$('[data-when]', form)) {
    el.hidden = !el.dataset.when.split('|').some((cond) => {
      const m = cond.match(/^(\w+)(!?=)(\w+)$/);
      if (cond.startsWith('!')) return !device[cond.slice(1)];
      if (!m) return Boolean(device[cond]);
      return m[2] === '=' ? device[m[1]] === m[3] : device[m[1]] !== m[3];
    });
  }
}

function renderDevice() {
  writeInputs();
  syncVisibility();
  for (const kind of Object.keys(LISTS)) renderList(kind);
  $('#ios-import-msg').textContent = '';
  renderNav();
  showSection(lab.section);
}

function renderVerify(groups, hostname) {
  return `<p class="hint">${t('Run these on {host} at the {prompt} prompt, after the configuration is in.', { host: esc(hostname), prompt: `<span class="mono">${esc(hostname)}#</span>` })}</p>${
    groups.map((g) => `
      <section class="verify-group">
        <h4 class="sub-title">${esc(tm(g.title))}</h4>
        <dl>${g.items.map((item) => `<div class="verify-row"><dt><code>${esc(item.cmd)}</code></dt><dd>${esc(tm(item.look))}</dd></div>`).join('')}</dl>
      </section>`).join('')}`;
}

function output() {
  const infos = lab.devices.map((d) => analyze(d));
  const checks = checkLab(lab, infos);
  const index = Math.max(0, lab.devices.findIndex((d) => d.id === lab.selected));
  const info = infos[index];
  const text = render(info, { wrap: lab.wrap });
  const verify = verifyCommands(info, lab, infos);
  latest = { text, verify };

  $('#ios-code').innerHTML = text.split('\n')
    .map((line) => (line.startsWith('!') ? `<span class="c">${esc(line)}</span>` : esc(line)))
    .join('\n');
  $('#ios-verify').innerHTML = renderVerify(verify, info.hostname);
  $('#ios-output-title').textContent = pane === 'config' ? t('{name} configuration', { name: info.hostname }) : t('{name} checks', { name: info.hostname });

  const warnings = [...info.warnings, ...checks.devices.get(info.id)];
  const list = $('#ios-warnings');
  list.hidden = !warnings.length;
  list.innerHTML = warnings.map((w) => `<li>${esc(tm(w))}</li>`).join('');

  const problems = new Map(infos.map((d) => [d.id, d.warnings.length + checks.devices.get(d.id).length]));
  const counts = new Map();
  for (const w of warnings) {
    const id = sectionOf(w, info.type);
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const badLinks = checks.links.filter((result) => result.notes.some((n) => n.level === 'bad')).length + checks.general.length;
  if (badLinks) counts.set('links', badLinks);
  checks.links.forEach((result, i) => {
    for (const end of [lab.links[i].a, lab.links[i].b]) {
      if (problems.has(end) && result.notes.some((n) => n.level === 'bad')) problems.set(end, problems.get(end) + 1);
    }
    const node = document.getElementById(`ios-link-${i}-status`);
    if (node) node.innerHTML = result.notes.map((n) => `<li class="${n.level}">${esc(tm(n.text))}</li>`).join('');
  });
  const general = $('#ios-lab-warnings');
  general.hidden = !checks.general.length;
  general.innerHTML = checks.general.map((w) => `<li>${esc(tm(w))}</li>`).join('');
  renderTabs(problems);
  renderNav(counts);
  save({ lab, ios: undefined });
}

function selectDevice(id, { focusTab = false } = {}) {
  if (!lab.devices.some((d) => d.id === id)) return;
  lab.selected = id;
  settingsOpen = true;
  renderDevice();
  output();
  if (focusTab) document.getElementById(`ios-tab-${id}`)?.focus();
}

function addDevice(device) {
  lab.devices.push(device);
  removed = null;
  $('#ios-undo').hidden = true;
  renderLinks();
  selectDevice(device.id);
}

/* Events */

view.addEventListener('input', (event) => {
  const target = event.target;
  const { list, index, field, key } = target.dataset;
  const value = target.type === 'checkbox' ? target.checked : target.value;
  if (target.name === 'ios-pane') {
    pane = target.value;
    for (const el of $$('[data-pane]', view)) el.hidden = el.dataset.pane !== pane;
    $('#ios-copy span').textContent = pane === 'config' ? t('Copy') : t('Copy commands');
    $('#ios-copy span').dataset.label = $('#ios-copy span').textContent;
    output();
    return;
  }
  if (target.id === 'ios-wrap') {
    lab.wrap = target.checked;
    output();
    return;
  }
  if (target.id === 'ios-passwords') {
    lab.allowedPasswords = target.value;
    output();
    return;
  }
  if (list === 'links') {
    lab.links[Number(index)][field] = value;
  } else if (list) {
    const row = current()[list][Number(index)];
    row[field] = value;
    // Some fields only show for certain choices (a VLAN for access channels, ports for TCP forwards).
    if (LISTS[list].fields.some((f) => f.when)) {
      const before = $$(`[data-list="${list}"][data-index="${index}"]`).length;
      const visible = LISTS[list].fields.filter((f) => (!f.only || f.only.includes(current().type)) && (!f.when || f.when(row))).length + (LISTS[list].checks?.length || 0);
      if (before !== visible) {
        const caret = target.selectionStart;
        renderList(list, target.id);
        const again = document.getElementById(target.id);
        if (caret !== null && caret !== undefined && again?.setSelectionRange) again.setSelectionRange(caret, caret);
      }
    }
  } else if (key) {
    if (target.type === 'radio' && !target.checked) return;
    const device = current();
    if (key === 'type' && value !== device.type) {
      const wasDefault = /^[RS]\d+$/.test(device.hostname.trim());
      device.type = value;
      if (wasDefault && (value === 'router') !== device.hostname.trim().startsWith('R')) device.hostname = '';
      if (!device.hostname) device.hostname = nextName(value);
      renderDevice();
    } else {
      device[key] = value;
      syncVisibility();
    }
    if (key === 'hostname' || key === 'type') {
      renderLinks();
      if (key === 'hostname') $('#ios-editor-device').textContent = `${device.hostname.trim() || unnamed()} · ${typeName(device.type)}`;
    }
  } else return;
  output();
});

function onClick(event) {
  const add = event.target.closest('[data-add]');
  const remove = event.target.closest('[data-remove]');
  const tab = event.target.closest('[data-device-id]');
  const create = event.target.closest('[data-new]');
  const goto = event.target.closest('[data-section], [data-goto]');
  if (goto && (goto.classList.contains('section-link') || goto.dataset.goto)) {
    showSection(goto.dataset.goto || goto.dataset.section, { focus: Boolean(goto.dataset.goto) || matchMedia('(max-width: 960px)').matches });
    return;
  }
  if (tab && tab.dataset.deviceId === lab.selected) {
    settingsOpen = !settingsOpen;
    $('#ios-device-settings').hidden = !settingsOpen;
    tab.setAttribute('aria-expanded', String(settingsOpen));
  } else if (tab) {
    selectDevice(tab.dataset.deviceId);
  } else if (event.target.closest('#ios-add-toggle')) {
    const menu = $('#ios-add-menu');
    menu.hidden = !menu.hidden;
    $('#ios-add-toggle').setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) $('button', menu).focus();
  } else if (create) {
    $('#ios-add-menu').hidden = true;
    $('#ios-add-toggle').setAttribute('aria-expanded', 'false');
    const type = create.dataset.new;
    const device = blankDevice(type, nextName(type));
    if (type === 'router') device.interfaces = [{ ...BLANK_ROW.interfaces, name: 'g0/0' }, { ...BLANK_ROW.interfaces, name: 'g0/1' }];
    if (type === 'l3switch') {
      device.vlans = [{ ...BLANK_ROW.vlans, id: '10' }];
      device.interfaces = [{ ...BLANK_ROW.interfaces, name: 'vlan 10' }];
    }
    lab.section = 'basics';
    addDevice(device);
    $('#ios-hostname').focus();
    $('#ios-hostname').select();
  } else if (add) {
    const kind = add.dataset.add;
    if (kind === 'links') {
      const other = lab.devices.find((d) => d.id !== lab.selected);
      lab.links.push({ ...BLANK_ROW.links, a: lab.selected, b: other?.id || '' });
      renderLinks(`ios-link-${lab.links.length - 1}-ai`);
    } else {
      current()[kind].push(clone(BLANK_ROW[kind]));
      renderList(kind, `ios-${kind}-${current()[kind].length - 1}-${LISTS[kind].fields[0].key}`);
    }
    output();
  } else if (remove) {
    const kind = remove.dataset.remove;
    const index = Number(remove.dataset.index);
    if (kind === 'links') {
      lab.links.splice(index, 1);
      renderLinks();
    } else {
      current()[kind].splice(index, 1);
      const left = current()[kind].length;
      renderList(kind, left ? `ios-${kind}-${Math.min(index, left - 1)}-${LISTS[kind].fields[0].key}` : null);
    }
    output();
  }
}
view.addEventListener('click', onClick);
$('#ios-nav').addEventListener('click', onClick);

$('#ios-devices').addEventListener('keydown', (event) => {
  // Arrows move between devices, not within the section links nested here.
  if (!event.target.closest('.device-tab')) return;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const ids = lab.devices.map((d) => d.id);
  let i = ids.indexOf(lab.selected);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') i = (i - 1 + ids.length) % ids.length;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') i = (i + 1) % ids.length;
  if (event.key === 'Home') i = 0;
  if (event.key === 'End') i = ids.length - 1;
  event.preventDefault();
  selectDevice(ids[i], { focusTab: true });
});

$('#ios-remove-device').addEventListener('click', () => {
  if (lab.devices.length < 2) return;
  const index = lab.devices.findIndex((d) => d.id === lab.selected);
  const device = lab.devices[index];
  removed = { device, index, links: lab.links.map((l, i) => ({ l, i })).filter(({ l }) => l.a === device.id || l.b === device.id) };
  lab.devices.splice(index, 1);
  lab.links = lab.links.filter((l) => l.a !== device.id && l.b !== device.id);
  const bar = $('#ios-undo');
  const gone = device.hostname.trim() || t('the device');
  const goneLinks = removed.links.length;
  $('span', bar).textContent = !goneLinks ? t('Removed {name}.', { name: gone })
    : goneLinks > 1 ? t('Removed {name} and {n} links.', { name: gone, n: goneLinks })
      : t('Removed {name} and {n} link.', { name: gone, n: goneLinks });
  bar.hidden = false;
  renderLinks();
  selectDevice(lab.devices[Math.max(0, index - 1)].id, { focusTab: true });
});

$('#ios-undo-button').addEventListener('click', () => {
  if (!removed) return;
  if (removed.lab) {
    // A whole-lab snapshot, taken before opening a .pkt file.
    lab = removed.lab;
    removed = null;
    $('#ios-undo').hidden = true;
    showPktResult('');
    renderLinks();
    selectDevice(lab.selected, { focusTab: true });
    return;
  }
  lab.devices.splice(removed.index, 0, removed.device);
  for (const { l, i } of removed.links) lab.links.splice(i, 0, l);
  const id = removed.device.id;
  removed = null;
  $('#ios-undo').hidden = true;
  renderLinks();
  selectDevice(id, { focusTab: true });
});

/* Reading a running-config */

function showPasteResult(html, isError = false) {
  const node = $('#ios-paste-msg');
  node.className = `paste-result${isError ? ' error' : ''}`;
  node.innerHTML = html;
}

function readPaste(mode) {
  const text = $('#ios-paste').value;
  let result;
  try {
    result = parseRunningConfig(text, { passwords: passwordList(lab.allowedPasswords) });
  } catch (error) {
    showPasteResult(esc(tm(error.message)), true);
    return;
  }
  const { device, notes } = result;
  const parts = [];
  const routedCount = device.type === 'switch' ? 0 : device.interfaces.length;
  if (routedCount) parts.push(routedCount > 1 ? t('{n} interfaces', { n: routedCount }) : t('{n} interface', { n: routedCount }));
  const vlans = device.vlans.filter((v) => v.id !== '1').length;
  if (device.type !== 'router' && vlans) parts.push(vlans > 1 ? t('{n} VLANs', { n: vlans }) : t('{n} VLAN', { n: vlans }));
  const channelCount = device.channels.length;
  if (channelCount) parts.push(channelCount > 1 ? t('{n} EtherChannels', { n: channelCount }) : t('{n} EtherChannel', { n: channelCount }));
  const routeCount = device.routes.length;
  if (routeCount) parts.push(routeCount > 1 ? t('{n} static routes', { n: routeCount }) : t('{n} static route', { n: routeCount }));
  const protocols = ['ospf', 'ospf3', 'eigrp', 'rip'].filter((p) => device[p]).map((p) => ({ ospf: 'OSPF', ospf3: 'OSPFv3', eigrp: 'EIGRP', rip: 'RIP' })[p]);
  if (protocols.length) parts.push(protocols.join(` ${t('and')} `));
  const aclCount = device.acls.length;
  if (aclCount) parts.push(aclCount > 1 ? t('{n} access lists', { n: aclCount }) : t('{n} access list', { n: aclCount }));
  if (device.natMode !== 'none') parts.push('NAT');
  if (mode === 'replace') {
    const target = current();
    device.id = target.id;
    lab.devices[lab.devices.indexOf(target)] = device;
    renderLinks();
    selectDevice(device.id);
  } else {
    addDevice(device);
  }
  const name = device.hostname || t('the device');
  const read = parts.length
    ? t('Read {name} as a {type}: {parts}.', { name: esc(name), type: esc(typeName(device.type).toLowerCase()), parts: esc(parts.join(', ')) })
    : t('Read {name} as a {type}.', { name: esc(name), type: esc(typeName(device.type).toLowerCase()) });
  showPasteResult(`<p>${read}</p>${notes.length ? `<ul>${notes.map((n) => `<li>${esc(tm(n))}</li>`).join('')}</ul>` : ''}`);
}

$('#ios-paste-replace').addEventListener('click', () => readPaste('replace'));
$('#ios-paste-add').addEventListener('click', () => readPaste('add'));

/* Opening a Packet Tracer lab */

const devicesText = (n) => (n === 1 ? t('{n} device', { n }) : t('{n} devices', { n }));
const cablesText = (n) => (n === 1 ? t('{n} cable', { n }) : t('{n} cables', { n }));

function showPktResult(html, isError = false) {
  const node = $('#ios-pkt-msg');
  node.className = `paste-result${isError ? ' error' : ''}`;
  node.innerHTML = html;
}

async function importPkt(file) {
  const add = $('#ios-pkt-add').checked;
  showPktResult(`<p>${t('Reading {name}…', { name: esc(file.name) })}</p>`);
  let pt;
  try {
    pt = await readPkt(await file.arrayBuffer());
  } catch (error) {
    showPktResult(`${t("{name} couldn't be read.", { name: esc(file.name) })} ${esc(tm(error.message || ''))} ${t('Save it again in Packet Tracer 7 or later and retry.')}`, true);
    return;
  }

  const devices = [];
  const idByRef = new Map();
  const notes = [];
  const others = [];
  for (const source of pt.devices) {
    const type = builderType(source.kind);
    if (!type || !source.config.trim()) {
      if (!/^power distribution/i.test(source.kind)) others.push(source);
      continue;
    }
    let result;
    try {
      result = parseRunningConfig(source.config, { type, passwords: passwordList(lab.allowedPasswords) });
    } catch (error) {
      notes.push({ name: source.name, items: [error.message] });
      continue;
    }
    const { device } = result;
    let items = result.notes;
    // A device still called Router or Switch, or named like one read before
    // it, takes its Packet Tracer label (Router1, SW0(1) as SW0-1).
    const label = source.name.trim().replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    const taken = new Set([...(add ? lab.devices : []), ...devices].map((d) => d.hostname.toLowerCase()));
    if (label && (!device.hostname || /^(Router|Switch)$/.test(device.hostname))) {
      device.hostname = label;
      items = items.filter((n) => !/^No hostname/.test(n));
    } else if (label && taken.has(device.hostname.toLowerCase()) && !taken.has(label.toLowerCase())) {
      items = [`Named ${label}, because another device is already called ${device.hostname}.`, ...items];
      device.hostname = label;
    }
    idByRef.set(source.ref, device.id);
    devices.push(device);
    if (items.length) notes.push({ name: device.hostname, items });
  }
  if (!devices.length) {
    showPktResult(t('{name} has no routers or switches with a configuration, so there is nothing to bring in.', { name: esc(file.name) }), true);
    return;
  }

  const links = pt.links
    .filter((l) => idByRef.has(l.from) && idByRef.has(l.to))
    .map((l) => ({ ...BLANK_ROW.links, a: idByRef.get(l.from), ai: shortInterface(l.fromPort), b: idByRef.get(l.to), bi: shortInterface(l.toPort) }));

  removed = { lab: clone(lab) };
  if (add) {
    lab.devices.push(...devices);
    lab.links.push(...links);
  } else {
    lab.devices = devices;
    lab.links = links;
  }
  const bar = $('#ios-undo');
  $('span', bar).textContent = add ? t('Added the devices from {name}.', { name: file.name }) : t('Opened {name}.', { name: file.name });
  bar.hidden = false;
  renderLinks();
  selectDevice(devices[0].id);

  const kinds = [...new Set(others.map((d) => d.kind.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()))];
  const version = pt.version ? ` (Packet Tracer ${esc(pt.version.split('.').slice(0, 3).join('.'))})` : '';
  const summary = t('Read {devices} and {cables} between them from {name}{version}.', { devices: devicesText(devices.length), cables: cablesText(links.length), name: esc(file.name), version });
  const skipped = t("Not brought in: {devices} the builder doesn't configure ({kinds}).", { devices: devicesText(others.length), kinds: esc(kinds.join(', ')) });
  showPktResult(`<p>${summary}</p>${
    others.length ? `<p class="hint">${skipped}</p>` : ''}${
    notes.length ? `<ul>${notes.map((n) => `<li><strong>${esc(n.name)}</strong>: ${n.items.map((item) => esc(tm(item))).join(' ')}</li>`).join('')}</ul>` : ''}`);
}

$('#ios-pkt-file').addEventListener('change', (event) => {
  const [file] = event.target.files;
  if (file) importPkt(file);
  event.target.value = '';
});

// Dropping a .pkt file anywhere on the lab builder opens it.
view.addEventListener('dragover', (event) => {
  if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) {
    event.preventDefault();
    view.classList.add('dropping');
  }
});
view.addEventListener('dragleave', (event) => {
  if (!view.contains(event.relatedTarget)) view.classList.remove('dropping');
});
view.addEventListener('drop', (event) => {
  view.classList.remove('dropping');
  const file = [...event.dataTransfer.files].find((f) => /\.pk[at]$/i.test(f.name));
  if (!file) return;
  event.preventDefault();
  lab.section = 'read';
  showSection('read');
  importPkt(file);
});

/* VLSM import and copy */

$('#ios-import').addEventListener('click', () => {
  const allocations = getVlsm();
  if (!allocations) {
    $('#ios-import-msg').textContent = t('The VLSM view has no valid result to import yet.');
    return;
  }
  importFromVlsm(allocations);
});

$('#ios-copy').addEventListener('click', (event) => {
  const text = pane === 'config' ? latest.text : latest.verify.flatMap((g) => g.items.map((i) => i.cmd)).filter((c) => !c.startsWith('ssh ')).join('\n');
  copyText(text, event.currentTarget);
});

export function importFromVlsm(allocations) {
  let target = current();
  if (target.type === 'switch') target = lab.devices.find((d) => d.type === 'router');
  if (!target) {
    target = blankDevice('router', nextName('router'));
    lab.devices.push(target);
    renderLinks();
  }
  target.interfaces = allocations.map((a) => ({
    ...BLANK_ROW.interfaces,
    name: a.iface || '',
    desc: a.name,
    v4: `${ip.format(a.first)}/${a.prefix}`,
    dhcp: a.prefix <= 29,
  }));
  lab.section = 'interfaces';
  selectDevice(target.id);
  const missing = allocations.filter((a) => !a.iface).length;
  $('#ios-import-msg').textContent = `${t('Imported {n} subnets from VLSM into {name}, each with its first host as the gateway.', { n: allocations.length, name: target.hostname })}${missing ? ` ${t('Add interface names for {n} of them.', { n: missing })}` : ''}`;
}

// Called when the lab builder view opens.
export function show() {
  revealInSidebar($(`.section-link[data-section="${lab.section}"]`));
}

export function init({ vlsmAllocations } = {}) {
  if (vlsmAllocations) getVlsm = vlsmAllocations;
  renderDevice();
  renderLinks();
  output();
}
