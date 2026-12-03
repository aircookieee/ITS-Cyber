import * as ip from './ipv4.js';

import { $, $$, count, plural, esc, mono, saved, save, sessionKey, setMessage, showError, copyText } from './ui.js';
import * as v6view from './v6view.js';
import * as ios from './ios.js';
import * as iosref from './iosref.js';
import * as v6 from './ipv6.js';

const fmt = ip.format;
const ORDINAL = ['first', 'second', 'third', 'fourth'];
const cidr = (network, prefix) => `${fmt(network)}/${prefix}`;

/* Navigation */

const navLinks = $$('.sidebar a[data-view]');
const VIEWS = navLinks.map((link) => link.dataset.view);
let currentView = null;

function selectView(name) {
  if (!VIEWS.includes(name)) name = 'calc';
  currentView = name;
  for (const link of navLinks) {
    if (link.dataset.view === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const view of $$('.view')) view.hidden = view.id !== `view-${name}`;
  if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
  save({ tab: name });
  if (name === 'calc') positionBits();
  if (name === 'v6calc') v6view.show();
  if (name === 'prefixes') renderPrefixes();
  if (name === 'practice' && !exercise) newExercise();
  if (name === 'ios') ios.show();
}

// The sidebar folds down to a rail of icons to give the views more room.
const layout = $('.tool-layout');
const sidebarToggle = $('#sidebar-toggle');
function setSidebar(collapsed) {
  layout.classList.toggle('sidebar-collapsed', collapsed);
  sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
  const label = collapsed ? 'Expand the sidebar' : 'Collapse the sidebar';
  sidebarToggle.title = label;
  $('.visually-hidden', sidebarToggle).textContent = label;
}
setSidebar(Boolean(saved.sidebarCollapsed));
sidebarToggle.addEventListener('click', () => {
  const collapsed = !layout.classList.contains('sidebar-collapsed');
  setSidebar(collapsed);
  save({ sidebarCollapsed: collapsed });
});

window.addEventListener('hashchange', () => {
  selectView(location.hash.slice(1));
  // Start the new view at its top. On narrow screens the nav sits above the views, so scroll to them too.
  const views = $('.views');
  const stacked = getComputedStyle($('.sidebar')).position !== 'sticky';
  if (stacked || views.getBoundingClientRect().top < 0) views.scrollIntoView({ block: 'start' });
});

/* Calculate */

const calcAddress = $('#calc-address');
const calcPrefix = $('#calc-prefix');
const calcRange = $('#calc-range');
const calcRangeOut = $('#calc-range-out');
const bitsEl = $('#calc-bits');
const calc = { address: ip.parseAddress('192.168.10.77'), prefix: 26 };
const SUFFIX = /\s*(?:\/\s*\S*|\s+\S+)$/;

const ROWS = ['Address', 'Mask', 'Network', 'Broadcast'];
const cells = [];
const decimals = [];
const cellRows = [];
const overlay = { bands: [], dividers: [], tag: null, ticks: [] };

function buildBits() {
  let html = '';
  ROWS.forEach((name, r) => {
    html += `<span class="bit-name r${r + 1}">${name}</span><span class="bit-cells r${r + 1}">`;
    for (let i = 0; i < 32; i++) {
      if (i && i % 8 === 0) html += '<span class="dot">.</span>';
      html += '<span class="bit"></span>';
    }
    html += `</span><span class="bit-dec r${r + 1}"></span>`;
  });
  for (let i = 0; i < ROWS.length; i++) html += '<span class="net-band"></span><span class="divider"></span>';
  html += '<span class="tick">/8</span><span class="tick">/16</span><span class="tick">/24</span><span class="divider-tag"></span>';
  bitsEl.innerHTML = html;
  $$('.bit-cells', bitsEl).forEach((row, r) => {
    cellRows[r] = row;
    cells[r] = $$('.bit', row);
  });
  decimals.push(...$$('.bit-dec', bitsEl));
  overlay.bands = $$('.net-band', bitsEl);
  overlay.dividers = $$('.divider', bitsEl);
  overlay.ticks = $$('.tick', bitsEl);
  overlay.tag = $('.divider-tag', bitsEl);
}

function renderBits() {
  const { address, prefix } = calc;
  const info = ip.describe(address, prefix);
  const values = [address, info.mask, info.network, info.broadcast];
  const hostClass = ['bit', 'bit dim', 'bit dim', 'bit lit'];
  values.forEach((value, r) => {
    const binary = ip.toBinary(value);
    cells[r].forEach((cell, i) => {
      cell.textContent = binary[i];
      cell.className = i < prefix ? 'bit net' : hostClass[r];
    });
    decimals[r].textContent = fmt(value);
  });
  overlay.tag.textContent = `/${prefix}`;
  positionBits();
}

// x of the line between bit k-1 and bit k, relative to the grid.
function boundaryX(k, base) {
  const row = cells[0];
  if (k === 0) return row[0].getBoundingClientRect().left - base.left;
  if (k === 32) return row[31].getBoundingClientRect().right - base.left;
  return (row[k - 1].getBoundingClientRect().right + row[k].getBoundingClientRect().left) / 2 - base.left;
}

function positionBits() {
  if (!cells.length || bitsEl.offsetParent === null) return;
  const base = bitsEl.getBoundingClientRect();
  const x = boundaryX(calc.prefix, base);
  const left = boundaryX(0, base) - 4;
  // Merge rows that touch into one segment so the band and line stay continuous.
  const segments = [];
  for (const row of cellRows) {
    const rect = row.getBoundingClientRect();
    const top = rect.top - base.top;
    const bottom = rect.bottom - base.top;
    const last = segments[segments.length - 1];
    if (last && top - last.bottom < 2) last.bottom = bottom;
    else segments.push({ top, bottom });
  }
  overlay.bands.forEach((band, i) => {
    const segment = segments[i];
    band.hidden = !segment || calc.prefix === 0;
    if (band.hidden) return;
    Object.assign(band.style, { left: `${left}px`, width: `${x - left}px`, top: `${segment.top}px`, height: `${segment.bottom - segment.top}px` });
  });
  overlay.dividers.forEach((line, i) => {
    const segment = segments[i];
    line.hidden = !segment;
    if (line.hidden) return;
    Object.assign(line.style, { left: `${x}px`, top: `${segment.top - 4}px`, height: `${segment.bottom - segment.top + 8}px` });
  });
  overlay.tag.style.left = `${x}px`;
  overlay.ticks.forEach((tick, i) => {
    const tx = boundaryX((i + 1) * 8, base);
    tick.style.left = `${tx}px`;
    tick.style.visibility = Math.abs(tx - x) < 32 ? 'hidden' : '';
  });
}

function nearestBoundary(clientX) {
  const base = bitsEl.getBoundingClientRect();
  let best = 0;
  let distance = Infinity;
  for (let k = 0; k <= 32; k++) {
    const d = Math.abs(boundaryX(k, base) + base.left - clientX);
    if (d < distance) { distance = d; best = k; }
  }
  return best;
}

bitsEl.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  bitsEl.setPointerCapture(event.pointerId);
  setPrefix(nearestBoundary(event.clientX));
});
bitsEl.addEventListener('pointermove', (event) => {
  if (!bitsEl.hasPointerCapture(event.pointerId)) return;
  const k = nearestBoundary(event.clientX);
  if (k !== calc.prefix) setPrefix(k);
});

function setPrefix(prefix) {
  calc.prefix = prefix;
  calcPrefix.value = `/${prefix}`;
  setMessage(calcPrefix, '', '/26, 255.255.255.192 or a wildcard');
  if (SUFFIX.test(calcAddress.value.trim())) {
    calcAddress.value = calcAddress.value.trim().replace(SUFFIX, `/${prefix}`);
  }
  renderCalc();
}

function readAddress() {
  try {
    const { address, prefix } = ip.parseCidr(calcAddress.value);
    calc.address = address;
    if (prefix !== null) {
      calc.prefix = prefix;
      calcPrefix.value = `/${prefix}`;
      setMessage(calcPrefix, '', '/26, 255.255.255.192 or a wildcard');
    }
    setMessage(calcAddress, '', 'Add /26 or a mask after a space to set the prefix');
    return true;
  } catch (error) {
    setMessage(calcAddress, error.message);
    return false;
  }
}

calcAddress.addEventListener('input', () => {
  if (readAddress()) renderCalc();
});
calcPrefix.addEventListener('input', () => {
  try {
    const prefix = ip.parsePrefix(calcPrefix.value);
    calc.prefix = prefix;
    setMessage(calcPrefix, '', '/26, 255.255.255.192 or a wildcard');
    if (SUFFIX.test(calcAddress.value.trim())) {
      calcAddress.value = calcAddress.value.trim().replace(SUFFIX, `/${prefix}`);
    }
    renderCalc();
  } catch (error) {
    setMessage(calcPrefix, error.message);
  }
});
calcPrefix.addEventListener('blur', () => {
  if (calcPrefix.getAttribute('aria-invalid') !== 'true') calcPrefix.value = `/${calc.prefix}`;
});
calcRange.addEventListener('input', () => setPrefix(Number(calcRange.value)));

function calcFacts() {
  const { address, prefix } = calc;
  const info = ip.describe(address, prefix);
  const klass = ip.addressClass(address);
  const type = ip.addressType(address);
  const hex = ip.octets(address).map((o) => o.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const noBroadcast = prefix >= 31;
  return [
    { label: 'Network', value: cidr(info.network, prefix), lead: true },
    { label: 'Broadcast', value: noBroadcast ? 'None' : fmt(info.broadcast), small: noBroadcast ? `a /${prefix} has none` : '', lead: true },
    { label: 'Usable hosts', value: count(info.usable), lead: true },
    { label: 'First host', value: fmt(info.first) },
    { label: 'Last host', value: fmt(info.last) },
    { label: 'Total addresses', value: count(info.total) },
    { label: 'Subnet mask', value: fmt(info.mask) },
    { label: 'Wildcard mask', value: fmt(info.wildcard) },
    { label: 'Address class', value: klass.name, small: klass.prefix ? `classful default /${klass.prefix}` : klass.name === 'D' ? 'multicast, no host mask' : 'reserved, no host mask' },
    { label: 'Address type', value: type.name, small: type.rfc || '', sans: true },
    { label: 'Previous network', value: info.previous === null ? 'None' : cidr(info.previous, prefix) },
    { label: 'Next network', value: info.next === null ? 'None' : cidr(info.next, prefix) },
    { label: 'Address in hex', value: hex },
    { label: 'Address as one number', value: String(address) },
    { label: 'Host bits', value: String(32 - prefix), small: `network bits ${prefix}` },
  ];
}

function renderCalc() {
  const { address, prefix } = calc;
  const info = ip.describe(address, prefix);
  calcRange.value = prefix;
  calcRangeOut.textContent = `/${prefix}`;
  calcRange.style.setProperty('--fill', `${(prefix / 32) * 100}%`);
  renderBits();

  $('#calc-facts').innerHTML = calcFacts().map((fact) => `
    <div${fact.lead ? ' class="lead"' : ''}>
      <dt>${fact.label}</dt>
      <dd${fact.sans ? ' class="sans"' : ''}>${esc(fact.value)}${fact.small ? ` <small>${esc(fact.small)}</small>` : ''}</dd>
    </div>`).join('');

  const note = $('#calc-note');
  let text = '';
  if (prefix === 31) text = `A /31 has no network or broadcast address. Both ${mono(fmt(info.network))} and ${mono(fmt(info.broadcast))} can be used on a point-to-point link (RFC 3021).`;
  else if (prefix === 32) text = `A /32 is a single address, used for loopbacks and host routes.`;
  else if (info.isNetworkAddress) text = `${mono(fmt(address))} is the network address of this subnet, so it can't be assigned to a host.`;
  else if (info.isBroadcastAddress) text = `${mono(fmt(address))} is the broadcast address of this subnet, so it can't be assigned to a host.`;
  note.hidden = !text;
  note.innerHTML = text;

  $('#calc-steps').innerHTML = stepsHtml(address, prefix);
  renderCompare();
  if (currentView === 'prefixes') renderPrefixes();
  save({ calcAddress: calcAddress.value, calcPrefix: `/${prefix}` });
}

function blockStarts(block) {
  const starts = [];
  for (let s = 0; s < 256; s += block) starts.push(s);
  if (starts.length <= 8) return `${starts.slice(0, -1).join(', ')} and ${starts[starts.length - 1]}`;
  return `${starts.slice(0, 4).join(', ')} and so on up to ${starts[starts.length - 1]}`;
}

function stepsHtml(address, prefix) {
  const items = [];
  for (const step of ip.steps(address, prefix)) {
    if (step.kind === 'bits') {
      if (prefix === 32) items.push(`/32 means all 32 bits are network bits, so there are no host bits.`);
      else if (prefix === 0) items.push(`/0 means there are no network bits: all 32 bits are host bits.`);
      else items.push(`/${prefix} means the first ${prefix} bits are the network part. That leaves 32 − ${prefix} = ${step.hostBits} host bits.`);
    } else if (step.kind === 'edge') {
      items.push(prefix === 32
        ? `The mask is ${mono('255.255.255.255')}, so the network, first and last host are all ${mono(fmt(address))}. It's a host route.`
        : `The mask is ${mono('0.0.0.0')}, so this matches every IPv4 address. It's the default route, ${mono('0.0.0.0/0')}.`);
    } else if (step.kind === 'mask') {
      const parts = Array(Math.floor(prefix / 8)).fill(8);
      if (prefix % 8) parts.push(prefix % 8);
      const sum = parts.length > 1 ? `${prefix} = ${parts.join(' + ')}, so the` : 'The';
      items.push(`${sum} mask is ${mono(step.mask)}. The ${ORDINAL[step.index]} octet is the first one not entirely in the network part. Its mask value is ${mono(step.maskOctet)}.`);
    } else if (step.kind === 'block') {
      items.push(step.block === 256
        ? `Block size = 256 − 0 = 256: the whole ${ORDINAL[step.index]} octet belongs to one network, which starts at 0.`
        : `Block size = 256 − ${step.maskOctet} = ${step.block}. In the ${ORDINAL[step.index]} octet, networks start at ${blockStarts(step.block)}.`);
    } else if (step.kind === 'range') {
      const info = ip.describe(address, prefix);
      const where = step.block === 256 ? `Any value of the ${ORDINAL[step.index]} octet is in that block` : `${step.value} is between ${step.start} and ${step.end}`;
      let line = `${where}, so the network is ${mono(fmt(info.network))} and the broadcast is ${mono(fmt(info.broadcast))}.`;
      if (step.index < 3) line += ` Octets after the ${ORDINAL[step.index]} become 0 in the network address and 255 in the broadcast.`;
      items.push(line);
    } else if (step.kind === 'hosts') {
      const info = ip.describe(address, prefix);
      if (prefix === 31) items.push(`A /31 has 2 addresses and both are usable on a point-to-point link: ${mono(fmt(info.first))} and ${mono(fmt(info.last))}.`);
      else items.push(`Usable hosts = 2<sup>${step.hostBits}</sup> − 2 = ${count(step.usable)}, from ${mono(fmt(info.first))} to ${mono(fmt(info.last))}. The 2 removed are the network and broadcast addresses.`);
    }
  }
  if (prefix > 0 && prefix < 32) {
    items.push(`To check in binary: network = address AND mask, so every host bit becomes 0. The broadcast sets every host bit to 1. Both are in the binary view above.`);
  }
  return items.map((item) => `<li>${item}</li>`).join('');
}

const compareInput = $('#compare-address');
compareInput.addEventListener('input', () => {
  renderCompare();
  save({ compare: compareInput.value });
});

function renderCompare() {
  const out = $('#compare-result');
  const value = compareInput.value.trim();
  const { address, prefix } = calc;
  if (!value) {
    out.innerHTML = `Enter a second address to see whether it's on the same network as ${mono(fmt(address))}.`;
    return;
  }
  let other;
  try {
    other = ip.parseCidr(value).address;
  } catch (error) {
    out.innerHTML = `<span class="error">${esc(error.message)}</span>`;
    return;
  }
  const mine = ip.network(address, prefix);
  const theirs = ip.network(other, prefix);
  if (mine === theirs) {
    out.innerHTML = `<span class="verdict same">Same network</span><br>Both are in ${mono(cidr(mine, prefix))}, so they can reach each other directly.`;
  } else {
    out.innerHTML = `<span class="verdict different">Different networks</span><br>With a /${prefix} mask, ${mono(fmt(other))} is in ${mono(cidr(theirs, prefix))}. Traffic between them has to go through a router.`;
  }
}

$('[data-copy="calc"]').addEventListener('click', (event) => {
  const lines = [`${fmt(calc.address)}/${calc.prefix}`, ...calcFacts().map((f) => `${f.label}: ${f.value}${f.small ? ` (${f.small})` : ''}`)];
  copyText(lines.join('\n'), event.currentTarget);
});

/* Split */

const splitNetwork = $('#split-network');
const splitValue = $('#split-value');
const splitModes = $$('input[name="split-mode"]');
const SPLIT_LIMIT = 1024;
const COPY_LIMIT = 65536;
let splitResult = null;

function splitMode() {
  return splitModes.find((radio) => radio.checked).value;
}

function computeSplit() {
  const { address, prefix } = ip.parseCidr(splitNetwork.value, { requirePrefix: true });
  const base = ip.network(address, prefix);
  const mode = splitMode();
  const raw = splitValue.value.trim();
  let newPrefix;
  let asked = null;
  if (mode === 'prefix') {
    newPrefix = ip.parsePrefix(raw);
    if (newPrefix < prefix) throw new ip.InputError(`/${newPrefix} is shorter than the network's /${prefix}. Pick a prefix from /${prefix} to /32.`);
  } else {
    if (!/^\d+$/.test(raw.replace(/[,\s]/g, ''))) throw new ip.InputError(mode === 'count' ? 'Enter how many subnets you need' : 'Enter how many hosts each subnet needs');
    asked = Number(raw.replace(/[,\s]/g, ''));
    if (asked < 1) throw new ip.InputError('Enter a number of at least 1');
    if (mode === 'count') {
      newPrefix = prefix + Math.ceil(Math.log2(asked));
      if (newPrefix > 32) throw new ip.InputError(`A /${prefix} can be split into at most ${count(ip.size(prefix))} subnets`);
    } else {
      newPrefix = ip.prefixForHosts(asked);
      if (newPrefix < prefix) throw new ip.InputError(`A /${prefix} holds ${plural(ip.usableHosts(prefix), 'usable host')}. ${count(asked)} hosts need a /${newPrefix} or larger network.`);
    }
  }
  return { address, base, prefix, newPrefix, mode, asked, split: ip.split(base, prefix, newPrefix) };
}

function renderSplit() {
  const error = $('#split-error');
  $('#split-value-label').textContent = { count: 'Subnets', hosts: 'Hosts each', prefix: 'New prefix' }[splitMode()];
  save({ splitNetwork: splitNetwork.value, splitMode: splitMode(), splitValue: splitValue.value });
  try {
    splitResult = computeSplit();
  } catch (err) {
    splitResult = null;
    showError(error, err);
    $('#split-result').hidden = true;
    return;
  }
  showError(error, null);
  $('#split-result').hidden = false;
  const { address, base, prefix, newPrefix, mode, asked, split } = splitResult;
  const borrowed = newPrefix - prefix;
  const usable = ip.usableHosts(newPrefix);
  let summary = '';
  if (address !== base) summary += `${mono(fmt(address))} isn't a network address, so this uses ${mono(cidr(base, prefix))}. `;
  summary += borrowed === 0
    ? `No bits need to be borrowed: the whole ${mono(cidr(base, prefix))} is one subnet of ${plural(usable, 'usable host')}.`
    : `Borrowing ${plural(borrowed, 'bit')} from the host part gives ${mono(`/${newPrefix}`)}: <strong>${plural(split.count, 'subnet')}</strong> of ${plural(usable, 'usable host')} each, mask ${mono(fmt(ip.maskOf(newPrefix)))}.`;
  if (mode === 'count' && asked < split.count) summary += ` You asked for ${count(asked)}, so ${count(split.count - asked)} ${split.count - asked === 1 ? 'is' : 'are'} spare.`;
  if (mode === 'hosts') summary += ` ${count(asked)} hosts plus the network and broadcast addresses need ${count(asked + 2)} addresses, rounded up to ${count(ip.size(newPrefix))}.`;
  if (newPrefix >= 31) summary += ` /${newPrefix} subnets have no network or broadcast address.`;
  $('#split-summary').innerHTML = summary;

  const shown = Math.min(split.count, SPLIT_LIMIT);
  $('#split-count').textContent = shown < split.count ? `Showing the first ${count(shown)} of ${count(split.count)} subnets` : plural(split.count, 'subnet');
  let rows = '';
  for (let i = 0; i < shown; i++) {
    const s = split.at(i);
    const broadcast = newPrefix >= 31 ? '—' : fmt(s.broadcast);
    rows += `<tr><td class="n">${i + 1}</td><td>${cidr(s.network, newPrefix)}</td><td>${fmt(s.first)}</td><td>${fmt(s.last)}</td><td>${broadcast}</td></tr>`;
  }
  if (shown < split.count) rows += `<tr class="more"><td colspan="5">${count(split.count - shown)} more not shown. Copy table includes up to ${count(COPY_LIMIT)} rows.</td></tr>`;
  $('#split-rows').innerHTML = rows;
}

splitNetwork.addEventListener('input', renderSplit);
splitValue.addEventListener('input', renderSplit);
splitModes.forEach((radio) => radio.addEventListener('change', () => {
  const defaults = { count: '4', hosts: '50', prefix: '/26' };
  splitValue.value = defaults[radio.value];
  renderSplit();
}));
$('[data-copy="split"]').addEventListener('click', (event) => {
  if (!splitResult) return;
  const { split, newPrefix } = splitResult;
  const lines = ['#\tNetwork\tFirst host\tLast host\tBroadcast'];
  for (let i = 0; i < Math.min(split.count, COPY_LIMIT); i++) {
    const s = split.at(i);
    lines.push([i + 1, cidr(s.network, newPrefix), fmt(s.first), fmt(s.last), newPrefix >= 31 ? '' : fmt(s.broadcast)].join('\t'));
  }
  copyText(lines.join('\n'), event.currentTarget);
});

/* VLSM */

const vlsmNetwork = $('#vlsm-network');
const vlsm31 = $('#vlsm-31');
const requestsBody = $('#vlsm-requests');
const DEFAULT_REQUESTS = [
  { name: 'Sales', hosts: '58', iface: 'g0/0.10' },
  { name: 'Office', hosts: '26', iface: 'g0/0.20' },
  { name: 'Lab', hosts: '12', iface: 'g0/0.30' },
  { name: 'Link to R2', hosts: '2', iface: 's0/0/0' },
];
let requests = Array.isArray(saved.vlsmRequests) ? saved.vlsmRequests : DEFAULT_REQUESTS.map((r) => ({ ...r }));
let vlsmResult = null;

function renderRequests(focusRow = -1) {
  requestsBody.innerHTML = requests.map((request, i) => `
    <tr>
      <td><input class="input" data-field="name" data-row="${i}" value="${esc(request.name)}" aria-label="Name of subnet ${i + 1}" placeholder="Subnet ${i + 1}" autocomplete="off"></td>
      <td><input class="input mono" data-field="hosts" data-row="${i}" value="${esc(request.hosts)}" aria-label="Hosts needed in subnet ${i + 1}" inputmode="numeric" autocomplete="off"></td>
      <td><input class="input mono" data-field="iface" data-row="${i}" value="${esc(request.iface)}" aria-label="Router interface for subnet ${i + 1}" placeholder="g0/0" autocomplete="off" spellcheck="false"></td>
      <td><button class="button icon remove" type="button" data-remove="${i}" aria-label="Remove subnet ${i + 1}" ${requests.length === 1 ? 'disabled' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></td>
    </tr>`).join('');
  if (focusRow >= 0) $(`[data-row="${focusRow}"][data-field="name"]`, requestsBody)?.focus();
}

requestsBody.addEventListener('input', (event) => {
  const { row, field } = event.target.dataset;
  if (row === undefined) return;
  requests[Number(row)][field] = event.target.value;
  renderVlsm();
});
requestsBody.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  requests.splice(Number(button.dataset.remove), 1);
  renderRequests(Math.min(Number(button.dataset.remove), requests.length - 1));
  renderVlsm();
});
$('#vlsm-add').addEventListener('click', () => {
  requests.push({ name: '', hosts: '', iface: '' });
  renderRequests(requests.length - 1);
  renderVlsm();
});
vlsmNetwork.addEventListener('input', renderVlsm);
vlsm31.addEventListener('change', renderVlsm);

function computeVlsm() {
  const { address, prefix } = ip.parseCidr(vlsmNetwork.value, { requirePrefix: true });
  const list = requests.map((request, i) => {
    const raw = String(request.hosts).replace(/[,\s]/g, '');
    if (!/^\d+$/.test(raw) || Number(raw) < 1) {
      throw new ip.InputError(`Row ${i + 1}${request.name ? ` (${request.name})` : ''}: hosts must be a whole number of at least 1`);
    }
    return { name: request.name.trim() || `Subnet ${i + 1}`, hosts: Number(raw), iface: request.iface.trim() };
  });
  const result = ip.vlsm(address, prefix, list, { allow31: vlsm31.checked });
  if (!result.ok) {
    const network = cidr(ip.network(address, prefix), prefix);
    throw new ip.InputError(`These subnets need ${count(result.needed)} addresses but ${network} has ${count(result.available)}. A /${result.suggestion} would fit them.`);
  }
  return { ...result, base: ip.network(address, prefix), prefix, address };
}

function renderVlsm() {
  save({ vlsmNetwork: vlsmNetwork.value, vlsmRequests: requests, vlsm31: vlsm31.checked });
  const error = $('#vlsm-error');
  try {
    vlsmResult = computeVlsm();
  } catch (err) {
    vlsmResult = null;
    showError(error, err);
    $('#vlsm-result').hidden = true;
    return;
  }
  showError(error, null);
  $('#vlsm-result').hidden = false;
  const { allocations, free, base, prefix, address, available } = vlsmResult;
  const used = allocations.reduce((sum, a) => sum + a.total, 0);
  const percent = Math.round((used / available) * 1000) / 10;
  let summary = '';
  if (address !== base) summary += `${mono(fmt(address))} isn't a network address, so this uses ${mono(cidr(base, prefix))}. `;
  summary += `Uses <strong>${count(used)} of ${count(available)}</strong> addresses (${percent}%).`;
  if (free.length) {
    const shown = free.slice(0, 4).map((b) => mono(cidr(b.network, b.prefix)));
    summary += ` Still free: ${shown.join(', ')}${free.length > 4 ? ` and ${free.length - 4} more blocks` : ''}.`;
  } else {
    summary += ' No space left.';
  }
  $('#vlsm-summary').innerHTML = summary;

  const segments = [
    ...allocations.map((a) => ({ start: a.network, size: a.total, label: a.name, title: `${a.name}: ${cidr(a.network, a.prefix)}`, used: true })),
    ...free.map((b) => ({ start: b.network, size: ip.size(b.prefix), label: 'free', title: `Free: ${cidr(b.network, b.prefix)}`, used: false })),
  ].sort((a, b) => a.start - b.start);
  $('#vlsm-bar').innerHTML = segments.map((s) => {
    const share = s.size / available;
    const tiny = share < 0.04;
    return `<span class="${s.used ? 'used' : 'free'}${tiny ? ' tiny' : ''}" style="flex: ${share} 1 0" title="${esc(s.title)}">${tiny ? '' : esc(s.label)}</span>`;
  }).join('');
  $('#vlsm-scale').innerHTML = `<span>${fmt(base)}</span><span>${fmt(ip.broadcast(base, prefix))}</span>`;

  $('#vlsm-rows').innerHTML = allocations.map((a) => {
    const p2p = a.prefix >= 31;
    return `<tr>
      <td class="name">${esc(a.name)}</td>
      <td class="n">${count(a.hosts)}</td>
      <td class="n">${count(a.usable)}</td>
      <td>${cidr(a.network, a.prefix)}</td>
      <td>${fmt(a.mask)}</td>
      <td>${fmt(a.first)}</td>
      <td>${fmt(a.last)}</td>
      <td>${p2p ? '—' : fmt(a.broadcast)}</td>
    </tr>`;
  }).join('');
}

$('[data-copy="vlsm"]').addEventListener('click', (event) => {
  if (!vlsmResult) return;
  const lines = ['Name\tHosts needed\tUsable\tNetwork\tMask\tGateway\tLast host\tBroadcast'];
  for (const a of vlsmResult.allocations) {
    lines.push([a.name, a.hosts, a.usable, cidr(a.network, a.prefix), fmt(a.mask), fmt(a.first), fmt(a.last), a.prefix >= 31 ? '' : fmt(a.broadcast)].join('\t'));
  }
  copyText(lines.join('\n'), event.currentTarget);
});

$('#vlsm-to-ios').addEventListener('click', () => {
  if (!vlsmResult) return;
  ios.importFromVlsm(vlsmResult.allocations);
  location.hash = 'ios';
});

/* Summarize */

const sumInput = $('#sum-input');
sumInput.addEventListener('input', renderSummary);

function renderSummary() {
  save({ summarize: sumInput.value });
  const error = $('#sum-error');
  const out = $('#sum-result');
  const networks = [];
  const lines = sumInput.value.split(/[\n,;]+/);
  try {
    lines.forEach((line, i) => {
      if (!line.trim()) return;
      try {
        const { address, prefix } = ip.parseCidr(line, { requirePrefix: true });
        networks.push({ network: address, prefix });
      } catch (err) {
        throw new ip.InputError(`Line ${i + 1}: ${err.message}`);
      }
    });
  } catch (err) {
    showError(error, err);
    out.innerHTML = '';
    return;
  }
  showError(error, null);
  if (!networks.length) {
    out.innerHTML = '<p>Add two or more networks, such as 10.1.0.0/24 and 10.1.1.0/24.</p>';
    return;
  }
  const result = ip.summarize(networks);
  const { route } = result;
  const listed = networks.reduce((sum, n) => sum + ip.size(n.prefix), 0);
  let html = `<div class="route">
      <p class="route-label">Summary route</p>
      <p class="route-value">${fmt(route.network)}<span class="pfx">/${route.prefix}</span></p>
      <p class="route-mask">mask ${fmt(ip.maskOf(route.prefix))}, wildcard ${fmt(ip.wildcardOf(route.prefix))}</p>
    </div>`;
  if (result.extra === 0) {
    html += `<p>It covers exactly the ${count(result.covered)} addresses in your list, nothing more.</p>`;
  } else {
    html += `<div><p>It covers ${count(ip.size(route.prefix))} addresses, and ${count(result.extra)} of them are not in your list. A router advertising this summary would also attract traffic for:</p>
      <ul class="block-list gaps">${result.gaps.map((b) => `<li>${cidr(b.network, b.prefix)}</li>`).join('')}</ul></div>`;
    html += `<div><p>To advertise only your networks, the shortest exact list is:</p>
      <ul class="block-list">${result.exact.map((b) => `<li>${cidr(b.network, b.prefix)}</li>`).join('')}</ul></div>`;
  }
  if (listed > result.covered) html += '<p>Some of the networks overlap. Overlapping space is counted once.</p>';
  html += `<p>Static route on the neighbouring router: ${mono(`ip route ${fmt(route.network)} ${fmt(ip.maskOf(route.prefix))} <next hop>`)}</p>`;
  out.innerHTML = html;
}

/* Practice */

const practiceKind = $('#practice-kind');
const practiceLevel = $('#practice-level');
const practiceForm = $('#practice-form');
const score = (() => {
  try { return JSON.parse(sessionStorage.getItem(sessionKey('score'))) || { right: 0, total: 0 }; } catch { return { right: 0, total: 0 }; }
})();
let exercise = null;

const rnd = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function randomAddress() {
  const pick = rnd(0, 3);
  if (pick === 0) return ip.parseAddress(`192.168.${rnd(0, 255)}.${rnd(0, 255)}`);
  if (pick === 1) return ip.parseAddress(`10.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(0, 255)}`);
  if (pick === 2) return ip.parseAddress(`172.${rnd(16, 31)}.${rnd(0, 255)}.${rnd(0, 255)}`);
  return ip.parseAddress(`${rnd(1, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(0, 255)}`);
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Addresses with runs of zeros and leading zeros, so shortening has something to do.
function randomV6() {
  const starts = [[0x2001, 0xdb8], [0x2001, 0xdb8], [0xfd00 + rnd(0, 255), rnd(0, 0xffff)], [0xfe80, 0], [0x2001, 0xdb8]];
  const groups = [...pick(starts)];
  while (groups.length < 8) {
    const roll = Math.random();
    if (roll < 0.25 && groups.length < 7) {
      const run = rnd(2, Math.min(4, 8 - groups.length));
      for (let i = 0; i < run; i++) groups.push(0);
    } else if (roll < 0.45) groups.push(0);
    else if (roll < 0.7) groups.push(rnd(1, 0xff));
    else groups.push(rnd(0x100, 0xffff));
  }
  return groups.slice(0, 8).reduce((acc, g) => (acc << 16n) | BigInt(g), 0n);
}

function makeV6Exercise(kind) {
  const address = randomV6();
  if (kind === 'v6compress') {
    return {
      kind,
      address,
      question: `Write this address in its shortest form <span class="mono">${v6.expand(address)}</span>`,
      fields: [{ id: 'short', label: 'Shortest form', answer: v6.compress(address), type: 'v6short' }],
    };
  }
  if (kind === 'v6expand') {
    return {
      kind,
      address,
      question: `Write this address in full, all 32 hex digits <span class="mono">${v6.compress(address)}</span>`,
      fields: [{ id: 'full', label: 'Full form', answer: v6.expand(address), type: 'v6full' }],
    };
  }
  const prefix = pick([48, 56, 64, 64, 60, 52, 62]);
  const info = v6.describe(address, prefix);
  return {
    kind,
    address,
    prefix,
    question: `Find the network prefix and the last address for <span class="mono">${v6.compress(address)}/${prefix}</span>`,
    fields: [
      { id: 'network', label: 'Network prefix', answer: `${v6.compress(info.network)}/${prefix}`, type: 'v6addr' },
      { id: 'last', label: 'Last address', answer: v6.compress(info.last), type: 'v6addr' },
    ],
  };
}

function makeExercise() {
  let kind = practiceKind.value;
  if (kind === 'mixed') kind = Math.random() < 0.6 ? 'range' : 'hosts';
  if (kind === 'v6mixed') kind = pick(['v6compress', 'v6expand', 'v6prefix']);
  if (kind.startsWith('v6')) return makeV6Exercise(kind);
  const easy = practiceLevel.value === 'easy';
  if (kind === 'range') {
    const prefix = easy ? rnd(24, 30) : rnd(8, 30);
    let address;
    let info;
    do {
      address = randomAddress();
      info = ip.describe(address, prefix);
    } while (address === info.network || address === info.broadcast || (ip.addressClass(address).name !== 'A' && ip.addressClass(address).name !== 'B' && ip.addressClass(address).name !== 'C'));
    return {
      kind,
      address,
      prefix,
      question: `Find the network, broadcast and host range for <span class="mono">${fmt(address)}/${prefix}</span>`,
      fields: [
        { id: 'network', label: 'Network address', answer: fmt(info.network), type: 'address' },
        { id: 'broadcast', label: 'Broadcast address', answer: fmt(info.broadcast), type: 'address' },
        { id: 'first', label: 'First host', answer: fmt(info.first), type: 'address' },
        { id: 'last', label: 'Last host', answer: fmt(info.last), type: 'address' },
        { id: 'usable', label: 'Usable hosts', answer: String(info.usable), type: 'number' },
      ],
    };
  }
  const prefix = easy ? rnd(25, 30) : rnd(10, 30);
  const upper = ip.usableHosts(prefix);
  const lower = prefix === 30 ? 2 : ip.usableHosts(prefix + 1) + 1;
  const hosts = rnd(lower, upper);
  return {
    kind,
    hosts,
    prefix,
    question: `A LAN needs <strong>${count(hosts)}</strong> hosts. What is the smallest subnet that fits?`,
    fields: [
      { id: 'prefix', label: 'Prefix', answer: `/${prefix}`, type: 'prefix', placeholder: '/24' },
      { id: 'mask', label: 'Subnet mask', answer: fmt(ip.maskOf(prefix)), type: 'mask' },
      { id: 'usable', label: 'Usable hosts', answer: String(upper), type: 'number' },
    ],
  };
}

function renderScore() {
  $('#practice-score').textContent = score.total ? `${count(score.right)} of ${count(score.total)} exercises fully correct this session` : '';
}

function newExercise({ focus = false } = {}) {
  exercise = makeExercise();
  exercise.checked = false;
  $('#practice-question').innerHTML = exercise.question;
  $('#practice-answers').innerHTML = exercise.fields.map((field) => `
    <div class="field" data-id="${field.id}">
      <label for="answer-${field.id}">${field.label}</label>
      <input class="input mono" id="answer-${field.id}" autocomplete="off" spellcheck="false" ${field.placeholder ? `placeholder="${field.placeholder}"` : ''} inputmode="${field.type === 'address' || field.type === 'number' ? 'decimal' : 'text'}">
      <p class="verdict-line"></p>
    </div>`).join('');
  $('#practice-check').textContent = 'Check answers';
  $('#practice-steps').hidden = true;
  $('#practice-answers').classList.toggle('wide-answers', exercise.kind.startsWith('v6'));
  if (focus) $('#practice-answers input').focus();
}

// Returns { right, note }: note explains a near miss, such as a valid but longer IPv6 form.
function checkField(field, value) {
  const text = value.trim();
  if (!text) return { right: false };
  try {
    if (field.type === 'address') return { right: ip.parseAddress(text) === ip.parseAddress(field.answer) };
    if (field.type === 'number') return { right: text.replace(/[,.\s]/g, '') === field.answer };
    if (field.type === 'v6short') {
      if (text.toLowerCase() === field.answer) return { right: true };
      const same = v6.parseAddress(text) === v6.parseAddress(field.answer);
      return { right: false, note: same ? 'Same address, but not the shortest form.' : '' };
    }
    if (field.type === 'v6full') {
      if (text.toLowerCase() === field.answer) return { right: true };
      const same = v6.parseAddress(text) === v6.parseAddress(field.answer);
      return { right: false, note: same ? 'Same address, but every group needs all 4 digits.' : '' };
    }
    if (field.type === 'v6addr') {
      const [answer, answerPrefix] = field.answer.split('/');
      const [given, givenPrefix] = text.split('/');
      const right = v6.parseAddress(given) === v6.parseAddress(answer) && (!givenPrefix || givenPrefix.trim() === answerPrefix);
      return { right };
    }
    return { right: ip.parsePrefix(text) === ip.parsePrefix(field.answer) };
  } catch {
    return { right: false };
  }
}

function v6CompressSteps(address) {
  const groups = v6.hextets(address).map((h) => h.toString(16));
  let bestStart = -1;
  let bestLength = 0;
  for (let i = 0; i < 8;) {
    if (groups[i] !== '0') { i++; continue; }
    let j = i;
    while (j < 8 && groups[j] === '0') j++;
    if (j - i > bestLength) { bestStart = i; bestLength = j - i; }
    i = j;
  }
  const items = [`Drop the leading zeros in each group: ${mono(groups.join(':'))}.`];
  if (bestLength >= 2) {
    items.push(`The longest run of zero groups is groups ${bestStart + 1} to ${bestStart + bestLength}. Replace it with ${mono('::')}, which may appear only once.`);
  } else {
    items.push(`There is no run of two or more zero groups, so ${mono('::')} isn't used. A single zero group stays as ${mono('0')}.`);
  }
  items.push(`Result: ${mono(v6.compress(address))}. Hex digits are written in lowercase (RFC 5952).`);
  return items.map((item) => `<li>${item}</li>`).join('');
}

function v6ExpandSteps(address) {
  const short = v6.compress(address);
  const written = short === '::' ? 0 : short.split('::').join(':').split(':').filter(Boolean).length;
  const items = [];
  if (short.includes('::')) items.push(`${mono(short)} shows ${written} group${written === 1 ? '' : 's'}, so ${mono('::')} stands for 8 − ${written} = ${8 - written} groups of zeros.`);
  items.push(`Pad every group to 4 hex digits with leading zeros: ${mono(v6.expand(address))}.`);
  return items.map((item) => `<li>${item}</li>`).join('');
}

function hostsStepsHtml(hosts, prefix) {
  const needed = hosts + 2;
  const bits = 32 - prefix;
  return [
    `${count(hosts)} hosts plus the network and broadcast addresses need ${count(needed)} addresses.`,
    `The smallest power of two that holds ${count(needed)} is 2<sup>${bits}</sup> = ${count(2 ** bits)}, so the subnet needs ${bits} host bits.`,
    `32 − ${bits} = ${prefix}, so the prefix is ${mono(`/${prefix}`)} and the mask is ${mono(fmt(ip.maskOf(prefix)))}.`,
    `Usable hosts = 2<sup>${bits}</sup> − 2 = ${count(ip.usableHosts(prefix))}.${prefix < 30 ? ` One bit fewer, a /${prefix + 1}, would only hold ${count(ip.usableHosts(prefix + 1))}.` : ''}`,
  ].map((item) => `<li>${item}</li>`).join('');
}

practiceForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (exercise.checked) {
    newExercise({ focus: true });
    return;
  }
  let allRight = true;
  for (const field of exercise.fields) {
    const wrap = $(`[data-id="${field.id}"]`, practiceForm);
    const { right, note } = checkField(field, $('input', wrap).value);
    allRight &&= right;
    wrap.dataset.state = right ? 'right' : 'wrong';
    $('.verdict-line', wrap).innerHTML = right ? 'Correct' : `${note ? `${esc(note)} ` : ''}Answer: ${mono(field.answer)}`;
  }
  exercise.checked = true;
  score.total += 1;
  if (allRight) score.right += 1;
  try { sessionStorage.setItem(sessionKey('score'), JSON.stringify(score)); } catch { /* ignore */ }
  renderScore();
  const steps = $('#practice-steps');
  const stepBuilders = {
    range: () => stepsHtml(exercise.address, exercise.prefix),
    hosts: () => hostsStepsHtml(exercise.hosts, exercise.prefix),
    v6compress: () => v6CompressSteps(exercise.address),
    v6expand: () => v6ExpandSteps(exercise.address),
    v6prefix: () => v6view.stepsHtml(exercise.address, exercise.prefix),
  };
  $('ol', steps).innerHTML = stepBuilders[exercise.kind]();
  steps.hidden = false;
  $('#practice-check').textContent = 'Next exercise';
});
$('#practice-next').addEventListener('click', () => newExercise({ focus: true }));
function syncPracticeLevel() {
  $('#practice-level-field').hidden = practiceKind.value.startsWith('v6');
}
practiceKind.addEventListener('change', () => { save({ practiceKind: practiceKind.value }); syncPracticeLevel(); newExercise(); });
practiceLevel.addEventListener('change', () => { save({ practiceLevel: practiceLevel.value }); newExercise(); });

/* Prefix table */

const PREFIX_NOTES = {
  0: 'Default route',
  8: 'Class A default',
  12: 'Size of 172.16.0.0/12',
  16: 'Class B default',
  24: 'Class C default',
  30: 'Classic point-to-point link',
  31: 'Point-to-point link, RFC 3021',
  32: 'Single host',
};

function renderPrefixes() {
  const body = $('#prefix-rows');
  if (!body.children.length) {
    let html = '';
    for (let p = 0; p <= 32; p++) {
      html += `<tr data-prefix="${p}">
        <td><button type="button" data-prefix="${p}" aria-label="Open /${p} in Calculate">/${p}</button></td>
        <td>${fmt(ip.maskOf(p))}</td>
        <td>${fmt(ip.wildcardOf(p))}</td>
        <td class="n">${count(ip.size(p))}</td>
        <td class="n">${count(ip.usableHosts(p))}</td>
        <td class="note-cell">${PREFIX_NOTES[p] || ''}</td>
      </tr>`;
    }
    body.innerHTML = html;
  }
  for (const row of body.children) row.setAttribute('aria-current', String(Number(row.dataset.prefix) === calc.prefix));
}

$('#prefix-rows').addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-prefix]');
  if (!row) return;
  setPrefix(Number(row.dataset.prefix));
  selectView('calc');
  calcRange.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});

/* Start */

buildBits();
calcAddress.value = saved.calcAddress ?? '192.168.10.77/26';
calcPrefix.value = saved.calcPrefix ?? '/26';
compareInput.value = saved.compare ?? '';
if (readAddress()) {
  try { calc.prefix = ip.parsePrefix(calcPrefix.value); } catch { /* keep default */ }
  if (SUFFIX.test(calcAddress.value.trim())) readAddress();
}
renderCalc();

splitNetwork.value = saved.splitNetwork ?? '192.168.0.0/24';
(splitModes.find((radio) => radio.value === saved.splitMode) || splitModes[0]).checked = true;
splitValue.value = saved.splitValue ?? '6';
renderSplit();

vlsmNetwork.value = saved.vlsmNetwork ?? '192.168.1.0/24';
vlsm31.checked = Boolean(saved.vlsm31);
renderRequests();
renderVlsm();

sumInput.value = saved.summarize ?? '172.16.0.0/24\n172.16.1.0/24\n172.16.3.0/24';
renderSummary();

if (saved.practiceKind) practiceKind.value = saved.practiceKind;
if (saved.practiceLevel) practiceLevel.value = saved.practiceLevel;
syncPracticeLevel();
renderScore();

v6view.init();
ios.init({ vlsmAllocations: () => vlsmResult?.allocations });
iosref.init();
selectView(location.hash.slice(1) || saved.tab || 'calc');
new ResizeObserver(() => positionBits()).observe(bitsEl);
document.fonts?.ready.then(positionBits);
