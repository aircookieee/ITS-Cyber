// Cisco IOS configuration builder for Packet Tracer routers and 2960 switches.
import * as ip from './ipv4.js';
import * as v6 from './ipv6.js';
import { $, $$, esc, saved, save, copyText } from './ui.js';

const DEFAULTS = {
  device: 'router',
  hostname: 'R1',
  enableSecret: 'class',
  consolePassword: 'cisco',
  vtyPassword: 'cisco',
  banner: 'Authorized access only',
  encrypt: true,
  noLookup: true,
  ssh: false,
  domain: 'its.local',
  sshUser: 'admin',
  sshSecret: 'cisco12345',
  interfaces: [
    { name: 'g0/0', desc: 'LAN', v4: '192.168.10.1/24', v6: '2001:db8:acad:10::1/64', ll: 'fe80::1', dhcp: true },
    { name: 's0/0/0', desc: 'Link to ISP', v4: '209.165.200.225/30', v6: '2001:db8:acad:ff::1/64', ll: 'fe80::1', dhcp: false },
  ],
  dns: '',
  routes: [
    { dest: '0.0.0.0/0', via: '209.165.200.226' },
    { dest: '::/0', via: '2001:db8:acad:ff::2' },
  ],
  ospf: false,
  ospf3: false,
  ospfPid: '1',
  ospfArea: '0',
  routerId: '',
  vlans: [
    { id: '10', name: 'Sales', ports: 'f0/1-10' },
    { id: '20', name: 'Office', ports: 'f0/11-20' },
    { id: '99', name: 'Management', ports: '' },
  ],
  trunk: 'g0/1',
  native: '99',
  unused: 'f0/21-24',
  mgmtVlan: '99',
  mgmtIp: '192.168.99.2/24',
  gateway: '192.168.99.1',
  wrap: true,
};

const LISTS = {
  interfaces: {
    container: '#ios-interfaces',
    blank: { name: '', desc: '', v4: '', v6: '', ll: '', dhcp: false },
    noun: 'interface',
    fields: [
      { key: 'name', label: 'Interface', placeholder: 'g0/0', mono: true },
      { key: 'desc', label: 'Description', placeholder: 'LAN' },
      { key: 'v4', label: 'IPv4 address', placeholder: '192.168.10.1/24', mono: true, wide: true },
      { key: 'v6', label: 'IPv6 address', placeholder: '2001:db8:acad:10::1/64', mono: true, wide: true },
      { key: 'll', label: 'Link-local', placeholder: 'fe80::1', mono: true },
    ],
    check: { key: 'dhcp', label: 'DHCP pool for this LAN' },
  },
  routes: {
    container: '#ios-routes',
    blank: { dest: '', via: '' },
    noun: 'route',
    fields: [
      { key: 'dest', label: 'Destination', placeholder: '0.0.0.0/0', mono: true, wide: true },
      { key: 'via', label: 'Next hop or exit interface', placeholder: '209.165.200.226', mono: true, wide: true },
    ],
  },
  vlans: {
    container: '#ios-vlans',
    blank: { id: '', name: '', ports: '' },
    noun: 'VLAN',
    fields: [
      { key: 'id', label: 'VLAN ID', placeholder: '10', mono: true },
      { key: 'name', label: 'Name', placeholder: 'Sales' },
      { key: 'ports', label: 'Access ports', placeholder: 'f0/1-10', mono: true, wide: true },
    ],
  },
};

const clone = (value) => JSON.parse(JSON.stringify(value));
let state = { ...clone(DEFAULTS), ...clone(saved.ios || {}) };
let getVlsm = () => null;
const view = $('#view-ios');

/* Names */

const IFACE = {
  g: 'GigabitEthernet', gi: 'GigabitEthernet', gig: 'GigabitEthernet', gigabitethernet: 'GigabitEthernet',
  f: 'FastEthernet', fa: 'FastEthernet', fas: 'FastEthernet', fastethernet: 'FastEthernet',
  s: 'Serial', se: 'Serial', ser: 'Serial', serial: 'Serial',
  e: 'Ethernet', eth: 'Ethernet', ethernet: 'Ethernet',
  lo: 'Loopback', loop: 'Loopback', loopback: 'Loopback',
  vl: 'Vlan', vlan: 'Vlan',
  te: 'TenGigabitEthernet', ten: 'TenGigabitEthernet', tengigabitethernet: 'TenGigabitEthernet',
  po: 'Port-channel', 'port-channel': 'Port-channel',
};

export function expandInterface(text) {
  const match = String(text).trim().match(/^([a-z-]+)\s*(\d[\d/.:]*)$/i);
  if (!match) return null;
  const full = IFACE[match[1].toLowerCase()];
  return full ? `${full}${match[2]}` : null;
}

// "f0/1-10, f0/15" -> "FastEthernet0/1 - 10 , FastEthernet0/15"
export function expandRange(text) {
  const parts = String(text).split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  return parts.map((part) => {
    const match = part.match(/^(.+\/)(\d+)\s*-\s*(\d+)$/);
    if (match) {
      const start = expandInterface(`${match[1]}${match[2]}`);
      if (!start || Number(match[3]) < Number(match[2])) throw new Error(`${part} is not a valid port range`);
      return `${start} - ${match[3]}`;
    }
    const single = expandInterface(part);
    if (!single) throw new Error(`${part} is not a port name such as f0/1 or g0/1`);
    return single;
  }).join(' , ');
}

const poolName = (text) => text.trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'POOL';
const isNumberIn = (text, min, max) => /^\d+$/.test(String(text).trim()) && Number(text) >= min && Number(text) <= max;

/* Config */

function parseV4Host(text, where, warn) {
  try {
    const { address, prefix } = ip.parseCidr(text, { requirePrefix: true });
    const info = ip.describe(address, prefix);
    if (info.isNetworkAddress) {
      warn(`${where}: ${ip.format(address)} is the network address of ${ip.format(info.network)}/${prefix}. Use a host address such as ${ip.format(info.first)}.`);
      return null;
    }
    if (info.isBroadcastAddress) {
      warn(`${where}: ${ip.format(address)} is the broadcast address of ${ip.format(info.network)}/${prefix}. Use a host address such as ${ip.format(info.last)}.`);
      return null;
    }
    return info;
  } catch (error) {
    warn(`${where}: ${error.message}`);
    return null;
  }
}

function basics(L, s, isSwitch, warn) {
  const hostname = s.hostname.trim();
  if (hostname) {
    if (!/^[a-zA-Z][\w-]*$/.test(hostname)) warn('Hostname: start with a letter and use only letters, digits, - and _');
    else L.push(`hostname ${hostname}`);
  }
  if (s.noLookup) L.push('no ip domain-lookup');
  for (const [key, label] of [['enableSecret', 'Enable secret'], ['consolePassword', 'Console password'], ['vtyPassword', 'VTY password'], ['sshSecret', 'SSH user secret']]) {
    if (/\s/.test(s[key].trim())) warn(`${label}: spaces would become part of the password`);
  }
  if (s.enableSecret.trim()) L.push(`enable secret ${s.enableSecret.trim()}`);
  if (s.encrypt) L.push('service password-encryption');
  if (s.banner.trim()) {
    const delimiter = s.banner.includes('#') ? '$' : '#';
    L.push(`banner motd ${delimiter}${s.banner.trim()}${delimiter}`);
  }
  L.push('!');
  if (s.consolePassword.trim()) L.push('line console 0', ` password ${s.consolePassword.trim()}`, ' login', ' exit', '!');
  const vty = isSwitch ? '0 15' : '0 4';
  if (s.ssh) {
    if (!s.domain.trim()) warn('SSH: a domain name is needed to generate the RSA keys');
    if (!s.sshUser.trim() || !s.sshSecret.trim()) warn('SSH: set a username and secret, or nobody can log in');
    if (s.domain.trim()) L.push(`ip domain-name ${s.domain.trim()}`);
    if (s.sshUser.trim() && s.sshSecret.trim()) L.push(`username ${s.sshUser.trim()} secret ${s.sshSecret.trim()}`);
    L.push('crypto key generate rsa general-keys modulus 1024', 'ip ssh version 2', '!');
    L.push(`line vty ${vty}`, ' login local', ' transport input ssh', ' exit', '!');
  } else if (s.vtyPassword.trim()) {
    L.push(`line vty ${vty}`, ` password ${s.vtyPassword.trim()}`, ' login', ' exit', '!');
  }
}

function routerConfig(s, warn) {
  const L = [];
  basics(L, s, false, warn);
  const pid = s.ospfPid.trim() || '1';
  const area = s.ospfArea.trim() || '0';
  if ((s.ospf || s.ospf3) && !isNumberIn(pid, 1, 65535)) warn('OSPF: the process ID is a number from 1 to 65535');
  if ((s.ospf || s.ospf3) && !/^(\d+|\d+\.\d+\.\d+\.\d+)$/.test(area)) warn('OSPF: the area is a number such as 0');
  let routerId = s.routerId.trim();
  if (routerId) {
    try { ip.parseAddress(routerId); } catch { warn('OSPF: the router ID is written like an IPv4 address, such as 1.1.1.1'); routerId = ''; }
  }

  const ifaces = [];
  const seenNets = new Map();
  s.interfaces.forEach((entry, i) => {
    const label = entry.name.trim() || `Interface ${i + 1}`;
    const full = expandInterface(entry.name);
    if (!full) {
      warn(entry.name.trim() ? `${label}: not an interface name such as g0/0, f0/1, s0/0/0 or g0/0.10` : `Interface ${i + 1}: enter its name, such as g0/0`);
      return;
    }
    const item = { entry, full, label };
    if (entry.v4.trim()) {
      item.v4 = parseV4Host(entry.v4, label, warn);
      if (item.v4) {
        const key = `${item.v4.network}/${item.v4.prefix}`;
        if (seenNets.has(key)) warn(`${seenNets.get(key)} and ${label} are both in ${ip.format(item.v4.network)}/${item.v4.prefix}. Each router interface needs its own subnet.`);
        seenNets.set(key, label);
      }
    }
    if (entry.v6.trim()) {
      const match = entry.v6.trim().match(/^(.*?)\s+eui-?64$/i);
      try {
        const { address, prefix } = v6.parseCidr(match ? match[1] : entry.v6, { requirePrefix: true });
        if (match && prefix !== 64) warn(`${label}: EUI-64 needs a /64 prefix`);
        else if (!match && prefix === 64 && (address & ((1n << 64n) - 1n)) === 0n) warn(`${label}: ${v6.compress(address)} has an all-zero interface ID. Give the router a host part such as ::1, or add eui-64.`);
        item.v6 = { address: match ? v6.network(address, prefix) : address, prefix, eui: Boolean(match) };
      } catch (error) {
        warn(`${label}: ${error.message}`);
      }
    }
    if (entry.ll.trim()) {
      try {
        const ll = v6.parseAddress(entry.ll);
        if (v6.network(ll, 10) !== v6.parseAddress('fe80::')) warn(`${label}: a link-local address starts with fe80, for example fe80::1`);
        else item.ll = ll;
      } catch (error) {
        warn(`${label}: ${error.message}`);
      }
    }
    if (entry.dhcp && !entry.v4.trim()) warn(`${label}: a DHCP pool needs an IPv4 address on the interface`);
    ifaces.push(item);
  });

  const anyV6 = ifaces.some((i) => i.v6 || i.ll) || s.routes.some((r) => r.dest.includes(':'));
  if (anyV6) L.push('ipv6 unicast-routing', '!');

  if (s.ospf3) {
    if (!ifaces.some((i) => i.v6 || i.ll)) warn('OSPFv3: no interface has an IPv6 address');
    L.push(`ipv6 router ospf ${pid}`);
    if (routerId) L.push(` router-id ${routerId}`);
    else if (!ifaces.some((i) => i.v4)) warn('OSPFv3: set a router ID. Without any IPv4 address the router cannot pick one');
    L.push(' exit', '!');
  }

  const declared = new Set(ifaces.map((i) => i.full.toLowerCase()));
  const parents = new Set();
  for (const item of ifaces) {
    const { entry, full } = item;
    const sub = full.match(/^(.*)\.(\d+)$/);
    if (sub && !parents.has(sub[1])) {
      parents.add(sub[1]);
      if (!declared.has(sub[1].toLowerCase())) L.push(`interface ${sub[1]}`, ' no shutdown', ' exit', '!');
    }
    L.push(`interface ${full}`);
    if (sub) {
      if (!isNumberIn(sub[2], 1, 4094)) warn(`${item.label}: the subinterface number is used as the VLAN ID, from 1 to 4094`);
      L.push(` encapsulation dot1Q ${sub[2]}`);
    }
    if (entry.desc.trim()) L.push(` description ${entry.desc.trim()}`);
    if (item.v4) L.push(` ip address ${ip.format(item.v4.address)} ${ip.format(item.v4.mask)}`);
    if (item.v6) L.push(` ipv6 address ${v6.compress(item.v6.address)}/${item.v6.prefix}${item.v6.eui ? ' eui-64' : ''}`);
    if (item.ll) L.push(` ipv6 address ${v6.compress(item.ll)} link-local`);
    if (s.ospf3 && (item.v6 || item.ll)) L.push(` ipv6 ospf ${pid} area ${area}`);
    if (!sub) L.push(' no shutdown');
    L.push(' exit', '!');
  }

  let dns = '';
  if (s.dns.trim()) {
    try { dns = ip.format(ip.parseAddress(s.dns)); } catch (error) { warn(`DNS server: ${error.message}`); }
  }
  const pools = new Set();
  for (const item of ifaces) {
    if (!item.entry.dhcp || !item.v4) continue;
    if (item.v4.prefix > 30) { warn(`${item.label}: a /${item.v4.prefix} has no room for DHCP clients`); continue; }
    let name = poolName(item.entry.desc || item.entry.name);
    while (pools.has(name)) name += '_2';
    pools.add(name);
    L.push(`ip dhcp excluded-address ${ip.format(item.v4.address)}`);
    L.push(`ip dhcp pool ${name}`, ` network ${ip.format(item.v4.network)} ${ip.format(item.v4.mask)}`, ` default-router ${ip.format(item.v4.address)}`);
    if (dns) L.push(` dns-server ${dns}`);
    L.push(' exit', '!');
  }

  s.routes.forEach((route, i) => {
    const dest = route.dest.trim();
    const via = route.via.trim();
    if (!dest && !via) return;
    const where = `Route ${i + 1}`;
    if (!via) { warn(`${where}: add a next hop address or an exit interface`); return; }
    const isV6 = dest.includes(':');
    let hop = expandInterface(via);
    if (!hop) {
      try {
        hop = isV6 ? v6.compress(v6.parseAddress(via)) : ip.format(ip.parseAddress(via));
      } catch {
        warn(`${where}: ${via} is not an ${isV6 ? 'IPv6' : 'IPv4'} address or an interface name`);
        return;
      }
    }
    try {
      if (isV6) {
        const { address, prefix } = v6.parseCidr(dest, { requirePrefix: true });
        const net = v6.network(address, prefix);
        if (net !== address) warn(`${where}: ${dest} has host bits set; using ${v6.compress(net)}/${prefix}`);
        L.push(`ipv6 route ${v6.compress(net)}/${prefix} ${hop}`);
      } else {
        const { address, prefix } = ip.parseCidr(dest, { requirePrefix: true });
        const net = ip.network(address, prefix);
        if (net !== address) warn(`${where}: ${dest} has host bits set; using ${ip.format(net)}/${prefix}`);
        L.push(`ip route ${ip.format(net)} ${ip.format(ip.maskOf(prefix))} ${hop}`);
      }
    } catch (error) {
      warn(`${where}: ${error.message}`);
    }
  });
  if (L[L.length - 1] !== '!') L.push('!');

  if (s.ospf) {
    const v4 = ifaces.filter((i) => i.v4);
    if (!v4.length) warn('OSPF: no interface has an IPv4 address');
    L.push(`router ospf ${pid}`);
    if (routerId) L.push(` router-id ${routerId}`);
    for (const item of v4) L.push(` network ${ip.format(item.v4.network)} ${ip.format(item.v4.wildcard)} area ${area}`);
    L.push(' exit', '!');
  }
  return L;
}

function switchConfig(s, warn) {
  const L = [];
  basics(L, s, true, warn);
  const ids = new Set();
  s.vlans.forEach((vlan, i) => {
    const id = vlan.id.trim();
    if (!id) { if (vlan.name.trim() || vlan.ports.trim()) warn(`VLAN ${i + 1}: enter its ID`); return; }
    if (!isNumberIn(id, 1, 4094)) { warn(`VLAN ${id}: IDs go from 1 to 4094`); return; }
    if (Number(id) >= 1002 && Number(id) <= 1005) { warn(`VLAN ${id}: 1002 to 1005 are reserved`); return; }
    ids.add(id);
    if (id === '1') return;
    L.push(`vlan ${id}`);
    if (vlan.name.trim()) L.push(` name ${vlan.name.trim().replace(/\s+/g, '_')}`);
    L.push(' exit');
  });
  if (ids.size) L.push('!');
  for (const vlan of s.vlans) {
    const id = vlan.id.trim();
    if (!ids.has(id) || !vlan.ports.trim()) continue;
    try {
      L.push(`interface range ${expandRange(vlan.ports)}`, ' switchport mode access', ` switchport access vlan ${id}`, ' exit', '!');
    } catch (error) {
      warn(`VLAN ${id}: ${error.message}`);
    }
  }
  const native = s.native.trim();
  if (s.trunk.trim()) {
    try {
      L.push(`interface range ${expandRange(s.trunk)}`, ' switchport mode trunk');
      if (native && native !== '1') {
        if (!isNumberIn(native, 1, 4094)) warn('Native VLAN: IDs go from 1 to 4094');
        else {
          if (!ids.has(native)) warn(`Native VLAN ${native} isn't in the VLAN list`);
          L.push(` switchport trunk native vlan ${native}`);
        }
      }
      L.push(' exit', '!');
    } catch (error) {
      warn(`Trunk ports: ${error.message}`);
    }
  }
  if (s.unused.trim()) {
    try {
      L.push(`interface range ${expandRange(s.unused)}`, ' shutdown', ' exit', '!');
    } catch (error) {
      warn(`Unused ports: ${error.message}`);
    }
  }
  const mgmtVlan = s.mgmtVlan.trim() || '1';
  if (s.mgmtIp.trim()) {
    const info = parseV4Host(s.mgmtIp, 'Switch address', warn);
    if (!isNumberIn(mgmtVlan, 1, 4094)) warn('Management VLAN: IDs go from 1 to 4094');
    else if (info) {
      if (mgmtVlan !== '1' && !ids.has(mgmtVlan)) warn(`Management VLAN ${mgmtVlan} isn't in the VLAN list. Add it, or the VLAN interface stays down.`);
      L.push(`interface vlan ${mgmtVlan}`, ` ip address ${ip.format(info.address)} ${ip.format(info.mask)}`, ' no shutdown', ' exit', '!');
      if (s.gateway.trim()) {
        try {
          const gw = ip.parseAddress(s.gateway);
          if (!ip.contains(info.network, info.prefix, gw)) warn(`Default gateway ${ip.format(gw)} is outside ${ip.format(info.network)}/${info.prefix}, so the switch can't reach it`);
          L.push(`ip default-gateway ${ip.format(gw)}`, '!');
        } catch (error) {
          warn(`Default gateway: ${error.message}`);
        }
      }
    }
  }
  return L;
}

export function buildConfig(s = state) {
  const warnings = [];
  const warn = (text) => warnings.push(text);
  let lines = s.device === 'switch' ? switchConfig(s, warn) : routerConfig(s, warn);
  lines = lines.filter((line, i) => !(line === '!' && lines[i - 1] === '!'));
  while (lines[lines.length - 1] === '!') lines.pop();
  if (s.wrap) lines = ['enable', 'configure terminal', ...lines, 'end', 'write memory'];
  return { text: lines.join('\n'), warnings };
}

/* Form */

function renderList(kind, focusIndex = -1) {
  const spec = LISTS[kind];
  const items = state[kind];
  $(spec.container).innerHTML = items.map((item, i) => `
    <div class="list-card">
      ${spec.fields.map((f) => `
        <div class="field${f.wide ? ' w2' : ''}">
          <label for="ios-${kind}-${i}-${f.key}">${f.label}</label>
          <input class="input${f.mono ? ' mono' : ''}" id="ios-${kind}-${i}-${f.key}" data-list="${kind}" data-index="${i}" data-field="${f.key}" value="${esc(item[f.key] ?? '')}" placeholder="${esc(f.placeholder)}" spellcheck="false">
        </div>`).join('')}
      ${spec.check ? `<label class="check w2"><input type="checkbox" data-list="${kind}" data-index="${i}" data-field="${spec.check.key}"${item[spec.check.key] ? ' checked' : ''}><span>${spec.check.label}</span></label>` : ''}
      <button class="button icon remove" type="button" data-remove="${kind}" data-index="${i}" aria-label="Remove ${spec.noun} ${i + 1}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>`).join('') || `<p class="hint empty-list">No ${spec.noun}s yet</p>`;
  if (focusIndex >= 0) $(`[data-list="${kind}"][data-index="${focusIndex}"]`, view)?.focus();
}

function writeInputs() {
  for (const input of $$('[data-key]', view)) {
    const key = input.dataset.key;
    if (input.type === 'checkbox') input.checked = Boolean(state[key]);
    else if (input.type === 'radio') input.checked = input.value === state[key];
    else input.value = state[key] ?? '';
  }
}

function syncVisibility() {
  for (const el of $$('[data-device]', view)) el.hidden = el.dataset.device !== state.device;
  for (const el of $$('[data-when]', view)) el.hidden = !el.dataset.when.split('|').some((key) => state[key]);
}

function output() {
  const { text, warnings } = buildConfig();
  $('#ios-code').innerHTML = text.split('\n')
    .map((line) => (line.startsWith('!') ? `<span class="c">${esc(line)}</span>` : esc(line)))
    .join('\n');
  const list = $('#ios-warnings');
  list.hidden = !warnings.length;
  list.innerHTML = warnings.map((w) => `<li>${esc(w)}</li>`).join('');
  save({ ios: state });
}

view.addEventListener('input', (event) => {
  const { list, index, field, key } = event.target.dataset;
  if (list) state[list][Number(index)][field] = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
  else if (key) {
    if (event.target.type === 'radio' && !event.target.checked) return;
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    if (key === 'device' && value !== state.device) {
      if (state.hostname === 'R1' && value === 'switch') state.hostname = 'S1';
      if (state.hostname === 'S1' && value === 'router') state.hostname = 'R1';
      state.device = value;
      writeInputs();
    } else state[key] = value;
    syncVisibility();
  } else return;
  output();
});
view.addEventListener('click', (event) => {
  const add = event.target.closest('[data-add]');
  const remove = event.target.closest('[data-remove]');
  if (add) {
    const kind = add.dataset.add;
    state[kind].push(clone(LISTS[kind].blank));
    renderList(kind, state[kind].length - 1);
    output();
  } else if (remove) {
    const kind = remove.dataset.remove;
    const index = Number(remove.dataset.index);
    state[kind].splice(index, 1);
    renderList(kind, Math.min(index, state[kind].length - 1));
    output();
  }
});

$('#ios-import').addEventListener('click', () => {
  const allocations = getVlsm();
  if (!allocations) {
    setImportMessage('The VLSM view has no valid result to import yet.');
    return;
  }
  importFromVlsm(allocations);
});

$('[data-copy="ios"]').addEventListener('click', (event) => copyText(buildConfig().text, event.currentTarget));

function setImportMessage(text) {
  const node = $('#ios-import-msg');
  node.textContent = text;
}

export function importFromVlsm(allocations) {
  state.device = 'router';
  if (state.hostname === 'S1') state.hostname = 'R1';
  state.interfaces = allocations.map((a) => ({
    name: a.iface || '',
    desc: a.name,
    v4: `${ip.format(a.first)}/${a.prefix}`,
    v6: '',
    ll: '',
    dhcp: a.prefix <= 29,
  }));
  writeInputs();
  syncVisibility();
  renderList('interfaces');
  output();
  const missing = allocations.filter((a) => !a.iface).length;
  setImportMessage(`Imported ${allocations.length} subnets from VLSM, each with its first host as the gateway.${missing ? ` Add interface names for ${missing} of them.` : ''}`);
}

export function init({ vlsmAllocations } = {}) {
  if (vlsmAllocations) getVlsm = vlsmAllocations;
  for (const kind of Object.keys(LISTS)) if (!Array.isArray(state[kind])) state[kind] = clone(DEFAULTS[kind]);
  writeInputs();
  syncVisibility();
  for (const kind of Object.keys(LISTS)) renderList(kind);
  output();
}
