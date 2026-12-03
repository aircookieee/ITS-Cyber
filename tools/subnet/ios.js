// Packet Tracer lab builder: several devices, each with its own IOS
// configuration, plus the links between them.
import * as ip from './ipv4.js';
import { $, $$, esc, saved, save, copyText } from './ui.js';
import {
  TYPES, BLANK_ROW, blankDevice, normalizeDevice, defaultLab, newId,
  analyze, render, checkLab, verifyCommands,
} from './iosgen.js';
import { parseRunningConfig } from './iosparse.js';

const ADD_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const REMOVE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const LISTS = {
  interfaces: {
    container: '#ios-interfaces',
    noun: 'interface',
    fields: [
      { key: 'name', label: 'Interface', placeholder: 'g0/0', mono: true },
      { key: 'desc', label: 'Description', placeholder: 'LAN' },
      { key: 'v4', label: 'IPv4 address', placeholder: '192.168.10.1/24', mono: true, wide: true },
      { key: 'v6', label: 'IPv6 address', placeholder: '2001:db8:acad:10::1/64', mono: true, wide: true },
      { key: 'll', label: 'Link-local', placeholder: 'fe80::1', mono: true },
      { key: 'v6mode', label: 'IPv6 hosts use', type: 'select', options: [['slaac', 'SLAAC'], ['stateless', 'SLAAC + DHCPv6 for DNS'], ['stateful', 'Stateful DHCPv6']], when: (row) => row.v6.trim() && !/^(autoconfig|dhcp)$/i.test(row.v6.trim()) },
      { key: 'nat', label: 'NAT', type: 'select', options: [['none', 'Not translated'], ['inside', 'Inside (LAN)'], ['outside', 'Outside (ISP)']], only: ['router'] },
      { key: 'helper', label: 'DHCP relay to', placeholder: '10.0.0.10', mono: true },
    ],
    checks: [{ key: 'dhcp', label: 'DHCP pool for this subnet' }],
  },
  routes: {
    container: '#ios-routes',
    noun: 'route',
    fields: [
      { key: 'dest', label: 'Destination', placeholder: '0.0.0.0/0', mono: true, wide: true },
      { key: 'via', label: 'Next hop or exit interface', placeholder: '209.165.200.226', mono: true },
      { key: 'ad', label: 'Distance', placeholder: '1', mono: true },
    ],
  },
  vlans: {
    container: '#ios-vlans',
    noun: 'VLAN',
    fields: [
      { key: 'id', label: 'VLAN ID', placeholder: '10', mono: true },
      { key: 'name', label: 'Name', placeholder: 'Sales' },
      { key: 'ports', label: 'Access ports', placeholder: 'f0/1-10', mono: true, wide: true },
    ],
  },
  channels: {
    container: '#ios-channels',
    noun: 'EtherChannel',
    fields: [
      { key: 'id', label: 'Channel number', placeholder: '1', mono: true },
      { key: 'ports', label: 'Member ports', placeholder: 'f0/1-2', mono: true },
      { key: 'protocol', label: 'Negotiation', type: 'select', options: [['lacp-active', 'LACP active'], ['lacp-passive', 'LACP passive'], ['pagp-desirable', 'PAgP desirable'], ['pagp-auto', 'PAgP auto'], ['on', 'On, no protocol']] },
      { key: 'mode', label: 'Carries', type: 'select', options: [['trunk', 'Trunk'], ['access', 'One VLAN']] },
      { key: 'vlan', label: 'VLAN', placeholder: '10', mono: true, when: (row) => row.mode === 'access' },
    ],
  },
  acls: {
    container: '#ios-acls',
    noun: 'access list',
    fields: [
      { key: 'name', label: 'Number or name', placeholder: '101 or NO_WEB', mono: true },
      { key: 'kind', label: 'Type', type: 'select', options: [['standard', 'Standard'], ['extended', 'Extended']] },
      { key: 'apply', label: 'Apply to', placeholder: 'g0/0 in, vty', mono: true, wide: true },
      { key: 'rules', label: 'Rules, one per line', type: 'textarea', full: true, mono: true, placeholder: 'deny tcp 192.168.10.0/24 any eq 80\npermit ip any any' },
    ],
  },
  hsrp: {
    container: '#ios-hsrp',
    noun: 'HSRP group',
    fields: [
      { key: 'iface', label: 'Interface', placeholder: 'g0/0', mono: true },
      { key: 'group', label: 'Group', placeholder: '1', mono: true },
      { key: 'vip', label: 'Virtual address', placeholder: '192.168.10.254', mono: true },
      { key: 'priority', label: 'Priority', placeholder: '100', mono: true },
    ],
    checks: [{ key: 'preempt', label: 'Preempt: take over again when it comes back' }],
  },
  forwards: {
    container: '#ios-forwards',
    noun: 'port forward',
    fields: [
      { key: 'proto', label: 'Forward', type: 'select', options: [['tcp', 'A TCP port'], ['udp', 'A UDP port'], ['static', 'Every port (1:1)']] },
      { key: 'local', label: 'Inside server', placeholder: '192.168.10.10', mono: true },
      { key: 'localPort', label: 'Inside port', placeholder: '80', mono: true, when: (row) => row.proto !== 'static' },
      { key: 'global', label: 'Public address', placeholder: 'outside interface', mono: true },
      { key: 'globalPort', label: 'Public port', placeholder: 'same', mono: true, when: (row) => row.proto !== 'static' },
    ],
  },
};

const icon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ROUTED = ['router', 'l3switch'];
const SWITCHED = ['switch', 'l3switch'];
const ALL = ['router', 'switch', 'l3switch'];
// Each device's settings, in the order a lab usually configures them.
const SECTIONS = [
  { id: 'basics', nav: 'Basics', title: 'Basics', types: ALL, icon: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>') },
  { id: 'access', nav: 'Remote access', title: 'Remote access and hardening', types: ALL, icon: icon('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') },
  { id: 'interfaces', nav: 'Interfaces', title: 'Interfaces', types: ROUTED, icon: icon('<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7.5 11v2M12 11v2M16.5 11v2"/>') },
  { id: 'vlans', nav: 'VLANs and trunks', title: 'VLANs and trunks', types: SWITCHED, icon: icon('<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>') },
  { id: 'channels', nav: 'EtherChannel', title: 'EtherChannel', types: SWITCHED, icon: icon('<path d="M3 8h5c3.5 0 4.5 4 8 4h5M3 16h5c3.5 0 4.5-4 8-4"/>') },
  { id: 'stp', nav: 'Spanning tree', title: 'Spanning tree', types: SWITCHED, icon: icon('<circle cx="12" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/><path d="M12 7v5M6 17v-5h12v5"/>') },
  { id: 'l2sec', nav: 'Port security', title: 'Port security and DHCP snooping', types: SWITCHED, icon: icon('<path d="M12 3l7 3v5c0 4.5-3 7.8-7 10-4-2.2-7-5.5-7-10V6z"/>') },
  { id: 'mgmt', nav: 'Management', title: 'Management address', types: ['switch'], icon: icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>') },
  { id: 'dhcp', nav: 'DHCP', title: 'DHCP and DHCPv6', types: ROUTED, icon: icon('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>') },
  { id: 'routing', nav: 'Routing', title: 'Routing', types: ROUTED, icon: icon('<path d="M5 20V10a4 4 0 0 1 4-4h11M16 2l4 4-4 4"/>') },
  { id: 'hsrp', nav: 'HSRP', title: 'HSRP gateway redundancy', types: ROUTED, icon: icon('<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>') },
  { id: 'nat', nav: 'NAT', title: 'NAT and port forwarding', types: ['router'], icon: icon('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>') },
  { id: 'acls', nav: 'Access lists', title: 'Access lists', types: ROUTED, icon: icon('<path d="M4 5h16l-6 7v6l-4 2v-8z"/>') },
  { id: 'services', nav: 'Services', title: 'NTP, logging and discovery', types: ALL, icon: icon('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>') },
];
const LAB_SECTIONS = [
  { id: 'links', nav: 'Cabling', title: 'Cabling and checks', icon: icon('<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h10"/>') },
  { id: 'read', nav: 'Read a config', title: 'Read a running-config', icon: icon('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>') },
];
const ALL_SECTIONS = [...SECTIONS, ...LAB_SECTIONS];

// Which section a warning belongs to, so the sidebar can point at it.
const WARNING_SECTIONS = [
  [/^(Hostname|Enable secret|Console password|Banner)/, 'basics'],
  [/^(SSH|VTY|Minimum password|Idle timeout)/, 'access'],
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
  if (/^(Interface \d|(g|f|s|e|lo|te|po)\d|vlan \d|\d+\.\d+\.\d+\.\d+ is used)/i.test(text)) return type === 'switch' ? (/^\d/.test(text) ? 'mgmt' : 'vlans') : 'interfaces';
  return null;
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const view = $('#view-ios');
const form = $('#ios-form');
let lab = loadLab();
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

function renderTabs(problems = new Map()) {
  const node = $('#ios-devices');
  node.innerHTML = lab.devices.map((d) => {
    const count = problems.get(d.id) || 0;
    const selected = d.id === lab.selected;
    const name = d.hostname.trim() || '(no name)';
    return `<button type="button" class="device-tab" role="tab" id="ios-tab-${d.id}" data-device-id="${d.id}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}" aria-controls="ios-form" title="${esc(`${name}, ${TYPES[d.type]}`)}">
      <span class="tab-name mono">${esc(name)}</span>
      <span class="tab-type">${TYPES[d.type]}</span>
      ${count ? `<span class="tab-warn">${count}<span class="visually-hidden"> warning${count > 1 ? 's' : ''}</span></span>` : ''}
    </button>`;
  }).join('');
  form.setAttribute('aria-labelledby', `ios-tab-${lab.selected}`);
  $('#ios-remove-device').disabled = lab.devices.length < 2;
}

function navButton(sec, counts) {
  const count = counts.get(sec.id) || 0;
  const current = sec.id === lab.section;
  return `<button type="button" class="section-link" data-section="${sec.id}"${current ? ' aria-current="step"' : ''} title="${esc(sec.title)}${count ? ` (${count} warning${count > 1 ? 's' : ''})` : ''}">
    ${sec.icon}<span class="section-name">${esc(sec.nav)}</span>${count ? `<span class="section-warn">${count}<span class="visually-hidden"> warning${count > 1 ? 's' : ''}</span></span>` : ''}
  </button>`;
}

function renderNav(counts = new Map()) {
  const device = current();
  $('#ios-sections-label').textContent = `${device.hostname.trim() || 'Device'} settings`;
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
  $('#ios-editor-device').textContent = isLab ? 'Whole lab' : `${device.hostname.trim() || '(no name)'} · ${TYPES[device.type]}`;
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
    <div class="list-card">
      ${spec.fields.filter((f) => (!f.only || f.only.includes(device.type)) && (!f.when || f.when(item))).map((f) => fieldHtml(kind, i, f, item)).join('')}
      ${(spec.checks || []).map((c) => `<label class="check w2"><input type="checkbox" data-list="${kind}" data-index="${i}" data-field="${c.key}"${item[c.key] ? ' checked' : ''}><span>${c.label}</span></label>`).join('')}
      <button class="button icon remove" type="button" data-remove="${kind}" data-index="${i}" aria-label="Remove ${spec.noun} ${i + 1}">${REMOVE_ICON}</button>
    </div>`).join('') || `<p class="hint empty-list">No ${spec.noun}s yet</p>`;
  if (focusId) document.getElementById(focusId)?.focus();
}

function renderLinks(focusId = null) {
  const options = (selectedId) => `<option value="">Device</option>${lab.devices.map((d) => `<option value="${d.id}"${d.id === selectedId ? ' selected' : ''}>${esc(d.hostname.trim() || '(no name)')}</option>`).join('')}`;
  $('#ios-links').innerHTML = lab.links.map((link, i) => `
    <div class="list-card link-card">
      <div class="field"><label for="ios-link-${i}-a">From</label><select class="input" id="ios-link-${i}-a" data-list="links" data-index="${i}" data-field="a">${options(link.a)}</select></div>
      <div class="field"><label for="ios-link-${i}-ai">Interface</label><input class="input mono" id="ios-link-${i}-ai" data-list="links" data-index="${i}" data-field="ai" value="${esc(link.ai)}" placeholder="g0/0" spellcheck="false"></div>
      <div class="field"><label for="ios-link-${i}-b">To</label><select class="input" id="ios-link-${i}-b" data-list="links" data-index="${i}" data-field="b">${options(link.b)}</select></div>
      <div class="field"><label for="ios-link-${i}-bi">Interface</label><input class="input mono" id="ios-link-${i}-bi" data-list="links" data-index="${i}" data-field="bi" value="${esc(link.bi)}" placeholder="g0/1" spellcheck="false"></div>
      <ul class="link-status w4" id="ios-link-${i}-status" aria-live="polite"></ul>
      <button class="button icon remove" type="button" data-remove="links" data-index="${i}" aria-label="Remove link ${i + 1}">${REMOVE_ICON}</button>
    </div>`).join('') || '<p class="hint empty-list">No links yet. Add one for each cable between two devices you configure here.</p>';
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
  return `<p class="hint">Run these on ${esc(hostname)} at the <span class="mono">${esc(hostname)}#</span> prompt, after the configuration is in.</p>${
    groups.map((g) => `
      <section class="verify-group">
        <h4 class="sub-title">${esc(g.title)}</h4>
        <dl>${g.items.map((item) => `<div class="verify-row"><dt><code>${esc(item.cmd)}</code></dt><dd>${esc(item.look)}</dd></div>`).join('')}</dl>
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
  $('#ios-output-title').textContent = `${info.hostname} ${pane === 'config' ? 'configuration' : 'checks'}`;

  const warnings = [...info.warnings, ...checks.devices.get(info.id)];
  const list = $('#ios-warnings');
  list.hidden = !warnings.length;
  list.innerHTML = warnings.map((w) => `<li>${esc(w)}</li>`).join('');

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
    if (node) node.innerHTML = result.notes.map((n) => `<li class="${n.level}">${esc(n.text)}</li>`).join('');
  });
  const general = $('#ios-lab-warnings');
  general.hidden = !checks.general.length;
  general.innerHTML = checks.general.map((w) => `<li>${esc(w)}</li>`).join('');
  renderTabs(problems);
  renderNav(counts);
  save({ lab, ios: undefined });
}

function selectDevice(id, { focusTab = false } = {}) {
  if (!lab.devices.some((d) => d.id === id)) return;
  lab.selected = id;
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
    $('#ios-copy span').textContent = pane === 'config' ? 'Copy' : 'Copy commands';
    $('#ios-copy span').dataset.label = $('#ios-copy span').textContent;
    output();
    return;
  }
  if (target.id === 'ios-wrap') {
    lab.wrap = target.checked;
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
      if (key === 'hostname') $('#ios-editor-device').textContent = `${device.hostname.trim() || '(no name)'} · ${TYPES[device.type]}`;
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
  if (tab) {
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
  $('span', bar).textContent = `Removed ${device.hostname.trim() || 'the device'}${removed.links.length ? ` and ${removed.links.length} link${removed.links.length > 1 ? 's' : ''}` : ''}.`;
  bar.hidden = false;
  renderLinks();
  selectDevice(lab.devices[Math.max(0, index - 1)].id, { focusTab: true });
});

$('#ios-undo-button').addEventListener('click', () => {
  if (!removed) return;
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
    result = parseRunningConfig(text);
  } catch (error) {
    showPasteResult(esc(error.message), true);
    return;
  }
  const { device, notes } = result;
  const parts = [];
  const routedCount = device.type === 'switch' ? 0 : device.interfaces.length;
  if (routedCount) parts.push(`${routedCount} interface${routedCount > 1 ? 's' : ''}`);
  const vlans = device.vlans.filter((v) => v.id !== '1').length;
  if (device.type !== 'router' && vlans) parts.push(`${vlans} VLAN${vlans > 1 ? 's' : ''}`);
  if (device.channels.length) parts.push(`${device.channels.length} EtherChannel${device.channels.length > 1 ? 's' : ''}`);
  if (device.routes.length) parts.push(`${device.routes.length} static route${device.routes.length > 1 ? 's' : ''}`);
  const protocols = ['ospf', 'ospf3', 'eigrp', 'rip'].filter((p) => device[p]).map((p) => ({ ospf: 'OSPF', ospf3: 'OSPFv3', eigrp: 'EIGRP', rip: 'RIP' })[p]);
  if (protocols.length) parts.push(protocols.join(' and '));
  if (device.acls.length) parts.push(`${device.acls.length} access list${device.acls.length > 1 ? 's' : ''}`);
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
  const name = device.hostname || 'the device';
  showPasteResult(`<p>Read ${esc(name)} as a ${TYPES[device.type].toLowerCase()}${parts.length ? `: ${esc(parts.join(', '))}` : ''}.</p>${notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`);
}

$('#ios-paste-replace').addEventListener('click', () => readPaste('replace'));
$('#ios-paste-add').addEventListener('click', () => readPaste('add'));

/* VLSM import and copy */

$('#ios-import').addEventListener('click', () => {
  const allocations = getVlsm();
  if (!allocations) {
    $('#ios-import-msg').textContent = 'The VLSM view has no valid result to import yet.';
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
  $('#ios-import-msg').textContent = `Imported ${allocations.length} subnets from VLSM into ${target.hostname}, each with its first host as the gateway.${missing ? ` Add interface names for ${missing} of them.` : ''}`;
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
