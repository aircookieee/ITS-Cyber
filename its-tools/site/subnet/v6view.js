// IPv6 calculator and subnetting views.
import * as v6 from './ipv6.js';
import { t, tm } from './i18n.js';
import { $, $$, count, plural, mono, esc, breakable, tally, moreRow, saved, save, setMessage, showError, copyText, boundaryPosition, localized } from './ui.js';

const ORDINAL = [t('1st'), t('2nd'), t('3rd'), t('4th'), t('5th'), t('6th'), t('7th'), t('8th')];
const PREFIX_HINT = t('/0 to /128');
const MAC_HINT = t("Any format, including Cisco's 0001.4295.a1b2");
const short = v6.compress;
// Same as v6.formatCount, in the chosen language's number format.
const big = (n) => count(BigInt(n));
const pow = (n) => {
  const k = v6.powerOfTwo(n);
  return k === null ? big(n) : `2<sup>${k}</sup>`;
};
// Exact figure for small counts, 2^k plus the exact figure as a note for large ones.
function sizeText(n) {
  const k = v6.powerOfTwo(n);
  if (k === null || k <= 20) return { value: big(n), small: '' };
  return { value: `2^${k}`, small: big(n) };
}

const PREFIX_USE = {
  32: t('Typical allocation to an ISP'),
  48: t('Typical site prefix'),
  56: t('Typical home or small site prefix'),
  64: t('Standard LAN size, needed for SLAAC and EUI-64'),
  127: t('Point-to-point link (RFC 6164)'),
  128: t('Single address, used for loopbacks'),
};

/* Calculator */

const addressInput = $('#v6-address');
const prefixInput = $('#v6-prefix');
const range = $('#v6-range');
const rangeOut = $('#v6-range-out');
const grid = $('#v6-grid');
const macInput = $('#v6-mac');
const state = { address: v6.parseAddress('2001:db8:acad:10::5'), prefix: 64 };

const ROWS = [t('Address'), t('Network'), t('Last address')];
const cells = [];
const cellRows = [];
const labels = [];
const overlay = { bands: [], dividers: [], tag: null };

function buildGrid() {
  let html = '';
  ROWS.forEach((name, r) => {
    html += `<span class="hex-name">${esc(name)}</span><span class="hex-short"></span><span class="bit-cells hex-row">`;
    for (let i = 0; i < 32; i++) {
      if (i && i % 4 === 0) html += '<span class="dot">:</span>';
      html += '<span class="bit"></span>';
    }
    html += '</span>';
  });
  for (let i = 0; i < ROWS.length; i++) html += '<span class="net-band"></span><span class="divider"></span>';
  html += '<span class="divider-tag"></span>';
  grid.innerHTML = html;
  $$('.hex-row', grid).forEach((row, r) => {
    cellRows[r] = row;
    cells[r] = $$('.bit', row);
  });
  labels.push(...$$('.hex-short', grid));
  overlay.bands = $$('.net-band', grid);
  overlay.dividers = $$('.divider', grid);
  overlay.tag = $('.divider-tag', grid);
}

function renderGrid() {
  const { address, prefix } = state;
  const info = v6.describe(address, prefix);
  const values = [address, info.network, info.last];
  const fullDigits = Math.floor(prefix / 4);
  const hostClass = ['bit', 'bit dim', 'bit lit'];
  values.forEach((value, r) => {
    const hex = v6.toHex(value);
    cells[r].forEach((cell, i) => {
      cell.textContent = hex[i];
      // A digit cut by the prefix line is shown as partly network.
      cell.className = i < fullDigits ? 'bit net' : i === fullDigits && prefix % 4 ? 'bit split' : hostClass[r];
    });
    labels[r].textContent = r === 1 ? `${short(value)}/${prefix}` : short(value);
  });
  overlay.tag.textContent = `/${prefix}`;
  positionGrid();
}

function positionGrid() {
  if (!cells.length || grid.offsetParent === null) return;
  const base = grid.getBoundingClientRect();
  const x = boundaryPosition(cells[0], state.prefix, 4, base);
  const left = boundaryPosition(cells[0], 0, 4, base) - 4;
  cellRows.forEach((row, i) => {
    const rect = row.getBoundingClientRect();
    const top = rect.top - base.top;
    const height = rect.height;
    const band = overlay.bands[i];
    band.hidden = state.prefix === 0;
    Object.assign(band.style, { left: `${left}px`, width: `${x - left}px`, top: `${top}px`, height: `${height}px` });
    Object.assign(overlay.dividers[i].style, { left: `${x}px`, top: `${top - 3}px`, height: `${height + 6}px` });
  });
  overlay.tag.style.left = `${Math.min(Math.max(x, 24), base.width - 24)}px`;
}

function nearestBit(clientX) {
  const base = grid.getBoundingClientRect();
  let best = 0;
  let distance = Infinity;
  for (let bit = 0; bit <= 128; bit++) {
    const d = Math.abs(boundaryPosition(cells[0], bit, 4, base) + base.left - clientX);
    if (d < distance) { distance = d; best = bit; }
  }
  return best;
}

grid.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  grid.setPointerCapture(event.pointerId);
  setPrefix(nearestBit(event.clientX));
});
grid.addEventListener('pointermove', (event) => {
  if (!grid.hasPointerCapture(event.pointerId)) return;
  const bit = nearestBit(event.clientX);
  if (bit !== state.prefix) setPrefix(bit);
});

function setPrefix(prefix) {
  state.prefix = prefix;
  prefixInput.value = `/${prefix}`;
  setMessage(prefixInput, '', PREFIX_HINT);
  if (addressInput.value.includes('/')) addressInput.value = addressInput.value.replace(/\/.*$/, `/${prefix}`);
  render();
}

function readAddress() {
  try {
    const { address, prefix } = v6.parseCidr(addressInput.value);
    state.address = address;
    if (prefix !== null) {
      state.prefix = prefix;
      prefixInput.value = `/${prefix}`;
      setMessage(prefixInput, '', PREFIX_HINT);
    }
    setMessage(addressInput, '', t('Short or full form. Add /64 to set the prefix'));
    return true;
  } catch (error) {
    setMessage(addressInput, error.message);
    return false;
  }
}

addressInput.addEventListener('input', () => { if (readAddress()) render(); });
prefixInput.addEventListener('input', () => {
  try {
    const prefix = v6.parsePrefix(prefixInput.value);
    state.prefix = prefix;
    setMessage(prefixInput, '', PREFIX_HINT);
    if (addressInput.value.includes('/')) addressInput.value = addressInput.value.replace(/\/.*$/, `/${prefix}`);
    render();
  } catch (error) {
    setMessage(prefixInput, error.message);
  }
});
prefixInput.addEventListener('blur', () => {
  if (prefixInput.getAttribute('aria-invalid') !== 'true') prefixInput.value = `/${state.prefix}`;
});
range.addEventListener('input', () => setPrefix(Number(range.value)));
macInput.addEventListener('input', () => { renderEui(); save({ v6mac: macInput.value }); });

function facts() {
  const { address, prefix } = state;
  const info = v6.describe(address, prefix);
  const type = v6.addressType(address);
  const total = sizeText(info.total);
  const iid = v6.hextets(address).slice(4).map((h) => h.toString(16)).join(':');
  const none = t('None');
  const list = [
    { label: t('Network prefix'), value: `${short(info.network)}/${prefix}`, lead: true },
    { label: t('Address, short'), value: short(address), lead: true },
    { label: t('Last address'), value: short(info.last), lead: true },
    { label: t('Address, full'), value: v6.expand(address), wide: true },
    { label: t('Addresses in the prefix'), value: total.value, small: total.small },
    { label: t('/64 subnets inside'), value: info.subnets64 === null ? none : sizeText(info.subnets64).value, small: info.subnets64 === null ? t('smaller than a /64') : sizeText(info.subnets64).small },
    { label: t('Prefix use'), value: PREFIX_USE[prefix] || '—', sans: true },
    { label: t('Address type'), value: tm(type.name), small: type.rfc || '', sans: true },
    { label: t('Interface ID (last 64 bits)'), value: iid },
    { label: t('Solicited-node multicast'), value: short(v6.solicitedNode(address)) },
    { label: t('Previous prefix'), value: info.previous === null ? none : `${short(info.previous)}/${prefix}` },
    { label: t('Next prefix'), value: info.next === null ? none : `${short(info.next)}/${prefix}` },
    { label: t('Subnet-router anycast'), value: prefix < 127 ? short(info.network) : none, small: prefix < 127 ? t('interface ID all zeros') : '' },
    { label: t('Reverse DNS name'), value: v6.reverseName(address), wide: true },
  ];
  return { list, type };
}

export function stepsHtml(address, prefix) {
  const info = v6.describe(address, prefix);
  const digits = Math.floor(prefix / 4);
  const extra = prefix % 4;
  const items = [];
  if (prefix === 0) {
    items.push(t('/0 has no prefix bits: it matches every IPv6 address. {route} is the IPv6 default route.', { route: mono('::/0') }));
    return items.map((item) => `<li>${item}</li>`).join('');
  }
  const bitsWord = (n) => (n === 1 ? t('the first {n} bit', { n }) : t('the first {n} bits', { n }));
  const keepWord = (n) => (n === 1 ? t('its first {n} bit', { n }) : t('its first {n} bits', { n }));
  const digitWord = (n) => (n === 1 ? t('{n} full digit', { n }) : t('{n} full digits', { n }));
  const groupNote = prefix % 16 === 0 ? (prefix === 16 ? t(', which is {n} full group', { n: prefix / 16 }) : t(', which is {n} full groups', { n: prefix / 16 })) : '';
  items.push(extra
    ? t("/{prefix} means the first {prefix} bits are the prefix. Each hex digit is 4 bits, so that's {digits} plus {bits} of digit {next}.", { prefix, digits: digitWord(digits), bits: bitsWord(extra), next: digits + 1 })
    : t("/{prefix} means the first {prefix} bits are the prefix. Each hex digit is 4 bits, so that's the first {digits} hex digits{note}.", { prefix, digits, note: groupNote }));
  items.push(t('Write the address in full so every digit is visible: {full}.', { full: mono(v6.expand(address)) }));
  if (extra) {
    const digit = parseInt(v6.toHex(address)[digits], 16);
    const bits = digit.toString(2).padStart(4, '0');
    const kept = parseInt(bits.slice(0, extra).padEnd(4, '0'), 2);
    items.push(t('Digit {next} is {digit} = {binary} in binary. Keep {keep} and zero the rest: {padded} = {hex}.', { next: digits + 1, digit: mono(digit.toString(16)), binary: mono(bits), keep: keepWord(extra), padded: mono(bits.slice(0, extra).padEnd(4, '0')), hex: mono(kept.toString(16)) }));
  }
  if (prefix < 128) {
    items.push(t('Keep the prefix and set every bit after it to 0: the network is {network}.', { network: mono(`${short(info.network)}/${prefix}`) }));
    items.push(t('Set every bit after the prefix to 1 for the last address: {last}.', { last: mono(short(info.last)) }));
    items.push(`${t('128 − {prefix} = {left} bits are left, so the prefix holds {total} addresses.', { prefix, left: 128 - prefix, total: pow(info.total) })}${prefix === 64 ? ` ${t('/64 is the standard LAN size: SLAAC and EUI-64 build the last 64 bits themselves.')}` : ''}`);
    items.push(t('IPv6 has no broadcast address. Multicast does that job, for example {multicast} reaches every node on the link.', { multicast: mono('ff02::1') }));
  } else {
    items.push(t('A /128 is one address, {address}. Use it for loopbacks and host routes.', { address: mono(short(address)) }));
  }
  items.push(t('To shorten an address, drop leading zeros in each group and replace the longest run of zero groups with {colons}, once.', { colons: mono('::') }));
  return items.map((item) => `<li>${item}</li>`).join('');
}

function renderEui() {
  const out = $('#v6-eui');
  const value = macInput.value.trim();
  if (!value) {
    out.innerHTML = `<li class="plain">${t('Enter a MAC address to build its EUI-64 interface ID. In Packet Tracer the MAC is on the interface\'s Config tab, or in <span class="mono">show interfaces</span>.')}</li>`;
    setMessage(macInput, '', MAC_HINT);
    return;
  }
  let e;
  try {
    e = v6.eui64(value);
    setMessage(macInput, '', MAC_HINT);
  } catch (error) {
    setMessage(macInput, error.message);
    out.innerHTML = '';
    return;
  }
  const pairs = (hex) => hex.match(/.{2}/g).join(':');
  const iid = short(e.interfaceId).replace(/^::/, '');
  const { address, prefix } = state;
  const net = v6.network(address, prefix);
  const items = [
    t('Split the MAC {mac} in half and put {fffe} in the middle: {inserted}.', { mac: mono(pairs(e.mac)), fffe: mono('ff:fe'), inserted: mono(pairs(e.inserted)) }),
    t('Flip the 7th bit of the first byte (the universal/local bit): {first} becomes {flipped}.', { first: mono(e.firstByte), flipped: mono(e.flippedByte) }),
    t('Interface ID: {iid}.', { iid: mono(v6.expand(e.interfaceId).split(':').slice(4).join(':')) }),
    t('Link-local address: {address}.', { address: mono(short(v6.parseAddress('fe80::') | e.interfaceId)) }),
  ];
  if (prefix === 64) {
    items.push(t('In {network}: {address}. On a Cisco interface: {command}.', { network: mono(`${short(net)}/64`), address: mono(short(net | e.interfaceId)), command: mono(`ipv6 address ${short(net)}/64 eui-64`) }));
  } else {
    items.push(t('EUI-64 needs a /64 prefix. Set the prefix to /64 to see the full address for {iid}.', { iid: mono(iid) }));
  }
  out.innerHTML = items.map((item) => `<li>${item}</li>`).join('');
}

function render() {
  const { address, prefix } = state;
  range.value = prefix;
  range.style.setProperty('--fill', `${(prefix / 128) * 100}%`);
  rangeOut.textContent = `/${prefix}`;
  renderGrid();
  const { list, type } = facts();
  $('#v6-facts').innerHTML = list.map((fact) => `
    <div class="${[fact.lead ? 'lead' : '', fact.wide ? 'wide' : ''].join(' ').trim()}">
      <dt>${esc(fact.label)}</dt>
      <dd${fact.sans ? ' class="sans"' : ''}>${(fact.sans ? esc(fact.value) : breakable(fact.value)).replace(/\^(\d+)/, '<sup>$1</sup>')}${fact.small ? ` <small>${esc(fact.small)}</small>` : ''}</dd>
    </div>`).join('');
  const note = $('#v6-note');
  note.hidden = !type.note;
  note.textContent = type.note ? `${tm(type.name)}: ${tm(type.note)}` : '';
  $('#v6-steps').innerHTML = stepsHtml(address, prefix);
  renderEui();
  save({ v6Address: addressInput.value, v6Prefix: `/${prefix}` });
}

$('[data-copy="v6calc"]').addEventListener('click', (event) => {
  const lines = [`${short(state.address)}/${state.prefix}`, ...facts().list.map((f) => `${f.label}: ${f.value}${f.small ? ` (${f.small})` : ''}`)];
  copyText(lines.join('\n'), event.currentTarget);
});

/* Subnetting */

const splitNetwork = $('#v6split-network');
const splitValue = $('#v6split-value');
const splitModes = $$('input[name="v6split-mode"]');
const PAGE = 64;
const LIMIT = 1024;
const COPY_LIMIT = 65536;
let splitResult = null;
let splitShown = { key: '', rows: PAGE };

const splitMode = () => splitModes.find((radio) => radio.checked).value;

function computeSplit() {
  const { address, prefix } = v6.parseCidr(splitNetwork.value, { requirePrefix: true });
  const base = v6.network(address, prefix);
  const raw = splitValue.value.trim();
  let newPrefix;
  let asked = null;
  if (splitMode() === 'prefix') {
    newPrefix = v6.parsePrefix(raw);
    if (newPrefix < prefix) throw localized(new v6.InputError(t("/{newPrefix} is shorter than the prefix's /{prefix}. Pick a length from /{prefix} to /128.", { newPrefix, prefix })));
  } else {
    const digits = raw.replace(/[,\s]/g, '');
    if (!/^\d+$/.test(digits) || BigInt(digits) < 1n) throw localized(new v6.InputError(t('Enter how many subnets you need')));
    asked = BigInt(digits);
    const bits = (asked - 1n).toString(2).length - (asked === 1n ? 1 : 0);
    newPrefix = prefix + bits;
    if (newPrefix > 128) throw localized(new v6.InputError(t("A /{prefix} can't be split into that many subnets", { prefix })));
  }
  return { address, base, prefix, newPrefix, asked, split: v6.split(base, prefix, newPrefix) };
}

function subnetIdText(prefix, newPrefix) {
  if (newPrefix === prefix) return '';
  const firstGroup = Math.floor(prefix / 16);
  const lastGroup = Math.floor((newPrefix - 1) / 16);
  const groups = firstGroup === lastGroup
    ? t('the {first} group', { first: ORDINAL[firstGroup] })
    : t('the {first} to {last} groups', { first: ORDINAL[firstGroup], last: ORDINAL[lastGroup] });
  let text = ` ${t('The subnet ID is bits {from} to {to}, in {groups}.', { from: prefix + 1, to: newPrefix, groups })}`;
  if (prefix % 4 === 0 && newPrefix % 4 === 0) {
    const digits = (newPrefix - prefix) / 4;
    const vars = { digits, from: mono('0'.repeat(digits)), to: mono('f'.repeat(digits)) };
    text += ` ${digits === 1 ? t("That's {digits} hex digit, counting from {from} to {to}.", vars) : t("That's {digits} hex digits, counting from {from} to {to}.", vars)}`;
  } else {
    text += ` ${t('The boundary falls inside a hex digit, so subnet IDs step by more than 1 in that digit.')}`;
  }
  return text;
}

function renderSplit() {
  $('#v6split-value-label').textContent = splitMode() === 'prefix' ? t('New prefix') : t('Subnets');
  save({ v6SplitNetwork: splitNetwork.value, v6SplitMode: splitMode(), v6SplitValue: splitValue.value });
  try {
    splitResult = computeSplit();
  } catch (error) {
    splitResult = null;
    showError($('#v6split-error'), error);
    $('#v6split-result').hidden = true;
    return;
  }
  showError($('#v6split-error'), null);
  $('#v6split-result').hidden = false;
  const { address, base, prefix, newPrefix, asked, split } = splitResult;
  const borrowed = newPrefix - prefix;
  let summary = '';
  if (address !== base) summary += `${t("{address} isn't the start of the prefix, so this uses {base}.", { address: mono(short(address)), base: mono(`${short(base)}/${prefix}`) })} `;
  summary += borrowed === 0
    ? t('Nothing to borrow: {prefix} stays one prefix.', { prefix: mono(`${short(base)}/${prefix}`) })
    : t('Borrowing {bits} gives {newPrefix}: <strong>{power} = {total} subnets</strong> of {size} addresses each.', { bits: plural(borrowed, t('bit'), t('bits')), newPrefix: mono(`/${newPrefix}`), power: pow(split.count), total: big(split.count), size: pow(v6.size(newPrefix)) });
  summary += subnetIdText(prefix, newPrefix);
  if (asked !== null && asked < split.count) summary += ` ${t('You asked for {asked}, so {spare} are spare.', { asked: big(asked), spare: big(split.count - asked) })}`;
  if (newPrefix > 64 && newPrefix < 127) summary += ` ${t('Prefixes longer than /64 stop SLAAC from working. Use /64 for LANs, /127 for point-to-point links.')}`;
  $('#v6split-summary').innerHTML = summary;

  const key = `${base}/${prefix}/${newPrefix}`;
  if (splitShown.key !== key) splitShown = { key, rows: PAGE };
  const shown = split.count < BigInt(splitShown.rows) ? Number(split.count) : splitShown.rows;
  $('#v6split-count').innerHTML = tally(BigInt(shown) < split.count ? t('Showing the first {shown} of {total} subnets', { shown: count(shown), total: big(split.count) }) : plural(split.count, t('subnet'), t('subnets')));
  let rows = '';
  for (let i = 0; i < shown; i++) {
    const s = split.at(i);
    rows += `<tr><td class="n">${i + 1}</td><td>${short(s.network)}/${newPrefix}</td><td>${short(s.network)}</td><td>${short(s.last)}</td></tr>`;
  }
  if (BigInt(shown) < split.count) rows += `<tr class="more"><td colspan="4">${moreRow(big(split.count - BigInt(shown)), shown < LIMIT, COPY_LIMIT)}</td></tr>`;
  $('#v6split-rows').innerHTML = rows;
}

$('#v6split-rows').addEventListener('click', (event) => {
  if (!event.target.closest('[data-more]')) return;
  splitShown.rows = Math.min(LIMIT, splitShown.rows * 4);
  renderSplit();
});

splitNetwork.addEventListener('input', renderSplit);
splitValue.addEventListener('input', renderSplit);
splitModes.forEach((radio) => radio.addEventListener('change', () => {
  splitValue.value = radio.value === 'prefix' ? '/64' : '16';
  renderSplit();
}));
$('[data-copy="v6split"]').addEventListener('click', (event) => {
  if (!splitResult) return;
  const { split, newPrefix } = splitResult;
  const lines = [['#', t('Prefix'), t('First address'), t('Last address')].join('\t')];
  const n = split.count < BigInt(COPY_LIMIT) ? Number(split.count) : COPY_LIMIT;
  for (let i = 0; i < n; i++) {
    const s = split.at(i);
    lines.push([i + 1, `${short(s.network)}/${newPrefix}`, short(s.network), short(s.last)].join('\t'));
  }
  copyText(lines.join('\n'), event.currentTarget);
});

/* Start */

export function init() {
  buildGrid();
  addressInput.value = saved.v6Address ?? '2001:db8:acad:10::5/64';
  prefixInput.value = saved.v6Prefix ?? '/64';
  macInput.value = saved.v6mac ?? '0001.4295.a1b2';
  if (readAddress() && !addressInput.value.includes('/')) {
    try { state.prefix = v6.parsePrefix(prefixInput.value); } catch { /* keep default */ }
  }
  render();
  splitNetwork.value = saved.v6SplitNetwork ?? '2001:db8:acad::/48';
  (splitModes.find((radio) => radio.value === saved.v6SplitMode) || splitModes[1]).checked = true;
  splitValue.value = saved.v6SplitValue ?? '/64';
  renderSplit();
  new ResizeObserver(() => positionGrid()).observe(grid);
  document.fonts?.ready.then(positionGrid);
}

export function show() {
  positionGrid();
}
