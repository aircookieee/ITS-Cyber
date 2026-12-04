// Cisco IOS configuration for a Packet Tracer lab: routers, 2960 switches
// and Layer 3 switches (3560/3650). Pure functions, no DOM, so the
// generator, the lab checks and the running-config reader can be tested.
import * as ip from './ipv4.js';
import * as v6 from './ipv6.js';
import { matchesMd5 } from './md5crypt.js';
import { analyzeOther, otherPort, otherLinkNotes, checkHosts, hostVerify, cliFix, portFix } from './hosts.js';

// Every device type the lab holds. Only the first three get IOS commands;
// the others get the steps to follow in their Packet Tracer windows.
export const TYPES = {
  router: 'Router', switch: 'Switch', l3switch: 'Layer 3 switch',
  hub: 'Hub', ap: 'Access point', wrouter: 'Wireless router', firewall: 'Firewall', cloud: 'Cloud',
  pc: 'PC', laptop: 'Laptop', server: 'Server', printer: 'Printer', phone: 'IP phone', mobile: 'Tablet', other: 'Other device',
};
export const IOS_TYPES = ['router', 'switch', 'l3switch'];
export const isIos = (type) => IOS_TYPES.includes(type);
// The first hostname of each type: R1, S1, PC1...
export const NAME_PREFIX = {
  router: 'R', switch: 'S', l3switch: 'MLS', hub: 'Hub', ap: 'AP', wrouter: 'WR', firewall: 'FW', cloud: 'Cloud',
  pc: 'PC', laptop: 'Laptop', server: 'Server', printer: 'Printer', phone: 'Phone', mobile: 'Tablet', other: 'Device',
};

/* Passwords */

// A secret kept as Cisco writes it once hashed: "5 $1$salt$hash" (type 5, MD5).
const HASHED = /^5 (\$1\$[^$]{0,8}\$[./0-9A-Za-z]{22})$/;
export const isHashed = (value) => HASHED.test(String(value).trim());

/** The allowed passwords from a lab setting such as "cisco, class". Empty: no rule. */
export const passwordList = (text) => String(text ?? '').split(/[\s,]+/).filter(Boolean);

const hashChecks = new Map();
/** Whether a password, or a "5 $1$..." hash of one, is in the allowed list. */
export function passwordAllowed(value, allowed) {
  const hash = String(value).trim().match(HASHED)?.[1];
  if (!hash) return allowed.includes(String(value).trim());
  return allowed.some((candidate) => {
    const key = `${candidate}\n${hash}`;
    if (!hashChecks.has(key)) hashChecks.set(key, matchesMd5(hash, candidate));
    return hashChecks.get(key);
  });
}

let idCounter = 0;
export const newId = () => `d${Date.now().toString(36)}${(idCounter++).toString(36)}`;

export function blankDevice(type = 'router', hostname = `${NAME_PREFIX[type] || 'R'}1`) {
  return {
    id: newId(),
    type,
    // Where the device sits in the topology, or null to place it automatically.
    x: null,
    y: null,
    // Packet Tracer's own type and model, for devices read from a .pkt file.
    ptKind: '',
    ptModel: '',
    model: '3560',
    hostname,
    enableSecret: 'class',
    consolePassword: 'cisco',
    vtyPassword: 'cisco',
    banner: '',
    encrypt: true,
    noLookup: true,
    ssh: false,
    domain: 'its.local',
    sshUser: 'admin',
    sshSecret: 'cisco',
    users: [],
    interfaces: [],
    routes: [],
    ospf: false,
    ospf3: false,
    rip: false,
    eigrp: false,
    ripng: false,
    ripngName: 'RIPNG',
    ospfPid: '1',
    ospfArea: '0',
    eigrpAs: '1',
    routerId: '',
    passive: '',
    exclude: '',
    originate: false,
    dns: '',
    dns6: '',
    dhcpDomain: '',
    dhcpReserve: '10',
    natMode: 'none',
    natAcl: '1',
    natPoolName: 'PUBLIC',
    natPoolStart: '',
    natPoolEnd: '',
    natPoolPrefix: '/29',
    natOverload: true,
    forwards: [],
    acls: [],
    vlans: [],
    trunk: '',
    native: '',
    allowed: '',
    unused: '',
    channels: [],
    mgmtVlan: '1',
    mgmtIp: '',
    gateway: '',
    // Hardening
    execTimeout: '',
    minLength: '',
    loginBlock: false,
    logSync: false,
    // Switching
    nonegotiate: false,
    voiceVlan: '',
    voicePorts: '',
    vtpMode: '',
    vtpDomain: '',
    stpMode: '',
    stpRoot: '',
    stpSecondary: '',
    stpPriority: '',
    stpPriorityVlans: '',
    portfast: false,
    bpduguard: false,
    portSecurity: false,
    psPorts: '',
    psMax: '1',
    psSticky: true,
    psViolation: 'shutdown',
    snooping: false,
    snoopVlans: '',
    snoopTrust: '',
    snoopRate: '',
    dai: false,
    // HSRP and OSPF tuning
    hsrp: [],
    hsrpV2: false,
    ospfStyle: 'network',
    ospfP2p: '',
    ospfPriority: '',
    ospfPriorityOn: '',
    ospfRefBw: '',
    // Services
    ntpServer: '',
    syslogHost: '',
    syslogLevel: '',
    timestamps: false,
    snmpRo: '',
    snmpRw: '',
    lldp: false,
    noCdp: false,
    // PCs, laptops, servers, printers and tablets (gateway and dns above too)
    ipMode: 'static',
    ipv4: '',
    ip6Mode: 'off',
    ipv6: '',
    gateway6: '',
    srvPools: [],
    dnsRecords: [],
    // Wi-Fi: the network an access point offers, or the one a laptop joins
    ssid: '',
    wifiSecurity: 'wpa2',
    wifiKey: '',
    radiusServer: '',
    radiusSecret: '',
    eapUser: '',
    eapPassword: '',
    // Wireless router
    wanMode: 'dhcp',
    wanIp: '',
    lanIp: '192.168.0.1/24',
    lanDhcp: true,
    lanDhcpStart: '100',
    lanDhcpMax: '50',
  };
}

export const BLANK_ROW = {
  interfaces: { name: '', desc: '', v4: '', v6: '', ll: '', v6mode: 'slaac', nat: 'none', helper: '', dhcp: false, clock: '', tunSrc: '', tunDst: '', tunMode: 'gre' },
  routes: { dest: '', via: '', ad: '' },
  vlans: { id: '', name: '', ports: '' },
  channels: { id: '', ports: '', protocol: 'lacp-active', mode: 'trunk', vlan: '' },
  acls: { name: '', kind: 'extended', rules: '', apply: '' },
  forwards: { proto: 'tcp', local: '', localPort: '', global: '', globalPort: '' },
  hsrp: { iface: '', group: '1', vip: '', priority: '', preempt: true },
  users: { name: '', privilege: '', secret: '' },
  srvPools: { name: '', gateway: '', dns: '', start: '', max: '' },
  dnsRecords: { name: '', address: '' },
  // cable: '' draws the kind Packet Tracer would pick; a .pkt file names it.
  links: { a: '', ai: '', b: '', bi: '', cable: '' },
};
export const DEVICE_LISTS = ['interfaces', 'routes', 'vlans', 'channels', 'acls', 'forwards', 'hsrp', 'users', 'srvPools', 'dnsRecords'];

// Clock rates a Packet Tracer serial DCE port accepts, in bit/s.
export const CLOCK_RATES = [1200, 2400, 4800, 9600, 19200, 38400, 56000, 64000, 72000, 125000, 128000, 148000, 250000, 500000, 800000, 1000000, 1300000, 2000000, 4000000];

// Fills in fields added since a device was saved.
export function normalizeDevice(device) {
  const base = blankDevice(device.type in TYPES ? device.type : 'router', device.hostname ?? '');
  const out = { ...base, ...device };
  if (!(out.type in TYPES)) out.type = 'router';
  for (const kind of DEVICE_LISTS) {
    out[kind] = Array.isArray(out[kind]) ? out[kind].map((row) => ({ ...BLANK_ROW[kind], ...row })) : [];
  }
  return out;
}

export function defaultLab() {
  const r1 = blankDevice('router', 'R1');
  Object.assign(r1, {
    interfaces: [
      { ...BLANK_ROW.interfaces, name: 'g0/0.10', desc: 'Sales', v4: '192.168.10.1/24', v6: '2001:db8:acad:10::1/64', ll: 'fe80::1', nat: 'inside', dhcp: true },
      { ...BLANK_ROW.interfaces, name: 'g0/0.20', desc: 'Office', v4: '192.168.20.1/24', v6: '2001:db8:acad:20::1/64', ll: 'fe80::1', nat: 'inside', dhcp: true },
      { ...BLANK_ROW.interfaces, name: 'g0/0.99', desc: 'Management', v4: '192.168.99.1/24', nat: 'inside' },
      { ...BLANK_ROW.interfaces, name: 's0/0/0', desc: 'Link to ISP', v4: '209.165.200.225/30', v6: '2001:db8:acad:ff::1/64', ll: 'fe80::1', nat: 'outside' },
    ],
    routes: [
      { dest: '0.0.0.0/0', via: '209.165.200.226' },
      { dest: '::/0', via: '2001:db8:acad:ff::2' },
    ],
    dns: '8.8.8.8',
    natMode: 'interface',
    execTimeout: '5',
    logSync: true,
    acls: [{ name: 'ADMIN_ONLY', kind: 'standard', rules: 'remark Remote access from the management VLAN\npermit 192.168.99.0/24', apply: 'vty' }],
  });
  const s1 = blankDevice('switch', 'S1');
  Object.assign(s1, {
    vlans: [
      { id: '10', name: 'Sales', ports: 'f0/1-10' },
      { id: '20', name: 'Office', ports: 'f0/11-20' },
      { id: '99', name: 'Management', ports: '' },
      { id: '999', name: 'Native', ports: '' },
    ],
    trunk: 'g0/1',
    native: '999',
    unused: 'f0/21-24, g0/2',
    mgmtVlan: '99',
    mgmtIp: '192.168.99.2/24',
    gateway: '192.168.99.1',
    nonegotiate: true,
    stpMode: 'rapid-pvst',
    portfast: true,
    bpduguard: true,
    execTimeout: '5',
    logSync: true,
  });
  const pc1 = blankDevice('pc', 'PC1');
  pc1.ipMode = 'dhcp';
  return {
    devices: [r1, s1, pc1],
    selected: r1.id,
    links: [{ ...BLANK_ROW.links, a: r1.id, ai: 'g0/0', b: s1.id, bi: 'g0/1' }, { ...BLANK_ROW.links, a: s1.id, ai: 'f0/1', b: pc1.id, bi: 'f0' }],
    wrap: true,
  };
}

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
  tu: 'Tunnel', tun: 'Tunnel', tunnel: 'Tunnel',
};
const SHORT = {
  GigabitEthernet: 'g', FastEthernet: 'f', Serial: 's', Ethernet: 'e', Loopback: 'lo',
  Vlan: 'vlan ', TenGigabitEthernet: 'te', 'Port-channel': 'po', Tunnel: 'tunnel ',
};

export function expandInterface(text) {
  const match = String(text).trim().match(/^([a-z-]+?)\s*(\d[\d/.:]*)$/i);
  if (!match) return null;
  const full = IFACE[match[1].toLowerCase()];
  return full ? `${full}${match[2]}` : null;
}

export function shortInterface(full) {
  const match = String(full).match(/^([A-Za-z-]+)(\d.*)$/);
  if (!match) return full;
  const short = SHORT[match[1]];
  return short === undefined ? full : `${short}${match[2]}`;
}

const portKey = (full) => full.toLowerCase();

function splitRange(part) {
  const match = part.match(/^(.+\/)(\d+)\s*-\s*(?:\1)?(\d+)$/i) || part.match(/^(.+\/)(\d+)\s*-\s*\S+\/(\d+)$/i);
  if (!match) return null;
  return { prefix: match[1], start: Number(match[2]), end: Number(match[3]) };
}

// "f0/1-10, f0/15" -> "FastEthernet0/1 - 10 , FastEthernet0/15"
export function expandRange(text) {
  const parts = String(text).split(',').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  return parts.map((part) => {
    const range = splitRange(part);
    if (range) {
      const start = expandInterface(`${range.prefix}${range.start}`);
      if (!start || range.end < range.start) throw new Error(`${part} is not a valid port range`);
      return range.end === range.start ? start : `${start} - ${range.end}`;
    }
    const single = expandInterface(part);
    if (!single) throw new Error(`${part} is not a port name such as f0/1 or g0/1`);
    return single;
  }).join(' , ');
}

// "f0/1-3, g0/1" -> ['FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/3', 'GigabitEthernet0/1']
export function listPorts(text) {
  const out = [];
  for (const part of String(text).split(',').map((p) => p.trim()).filter(Boolean)) {
    const range = splitRange(part);
    if (range) {
      const start = expandInterface(`${range.prefix}${range.start}`);
      if (!start || range.end < range.start) throw new Error(`${part} is not a valid port range`);
      if (range.end - range.start > 96) throw new Error(`${part} is too long a range`);
      const base = start.slice(0, start.length - String(range.start).length);
      for (let n = range.start; n <= range.end; n++) out.push(`${base}${n}`);
    } else {
      const single = expandInterface(part);
      if (!single) throw new Error(`${part} is not a port name such as f0/1 or g0/1`);
      out.push(single);
    }
  }
  return out;
}

// ['FastEthernet0/1', 'FastEthernet0/2', 'FastEthernet0/5'] -> "f0/1-2, f0/5"
export function compactPorts(fulls) {
  const groups = [];
  for (const full of fulls) {
    const match = full.match(/^(.*\/)(\d+)$/);
    const last = groups[groups.length - 1];
    if (match && last && last.prefix === match[1] && Number(match[2]) === last.end + 1) last.end = Number(match[2]);
    else if (match) groups.push({ prefix: match[1], start: Number(match[2]), end: Number(match[2]) });
    else groups.push({ prefix: full, start: null, end: null });
  }
  return groups.map((g) => {
    if (g.start === null) return shortInterface(g.prefix);
    const first = shortInterface(`${g.prefix}${g.start}`);
    return g.end > g.start ? `${first}-${g.end}` : first;
  }).join(', ');
}

const poolName = (text) => text.trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase() || 'POOL';
const isNumberIn = (text, min, max) => /^\d+$/.test(String(text).trim()) && Number(text) >= min && Number(text) <= max;
const net4 = (info) => `${ip.format(info.network)}/${info.prefix}`;
const net6 = (item) => `${v6.compress(v6.network(item.address, item.prefix))}/${item.prefix}`;

/* Access lists */

const ACL_RANGES = { standard: [[1, 99], [1300, 1999]], extended: [[100, 199], [2000, 2699]] };
const PORT_NAMES = {
  www: 80, http: 80, https: 443, ftp: 21, 'ftp-data': 20, telnet: 23, ssh: 22, smtp: 25, domain: 53, dns: 53,
  pop3: 110, tftp: 69, bootps: 67, bootpc: 68, snmp: 161, ntp: 123, isakmp: 500,
};
const ICMP_TYPES = ['echo', 'echo-reply', 'unreachable', 'time-exceeded', 'redirect', 'traceroute', 'host-unreachable', 'net-unreachable'];
const PROTOCOLS = ['ip', 'tcp', 'udp', 'icmp', 'eigrp', 'ospf', 'gre', 'ahp', 'esp', 'pim'];
const IPV4_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

export function aclKind(name) {
  if (!/^\d+$/.test(name)) return null;
  const n = Number(name);
  for (const [kind, ranges] of Object.entries(ACL_RANGES)) {
    if (ranges.some(([lo, hi]) => n >= lo && n <= hi)) return kind;
  }
  return 'invalid';
}

function addressSpec(tokens, i, note) {
  const t = tokens[i];
  if (!t) throw new Error('an address is missing. Use any, host 192.168.10.5 or a network such as 192.168.10.0/24');
  const fromNet = (address, prefix, next) => {
    if (prefix === 0) return { text: 'any', next, any: true };
    if (prefix === 32) return { text: `host ${ip.format(address)}`, next, network: address, prefix };
    const net = ip.network(address, prefix);
    if (net !== address) note(`${ip.format(address)} has host bits set for /${prefix}, so the rule matches ${ip.format(net)}/${prefix}`);
    return { text: `${ip.format(net)} ${ip.format(ip.wildcardOf(prefix))}`, next, network: net, prefix };
  };
  if (t === 'any') return { text: 'any', next: i + 1, any: true };
  if (t === 'host') return fromNet(ip.parseAddress(tokens[i + 1] ?? ''), 32, i + 2);
  const slash = t.match(/^([\d.]+)\/(\d{1,2})$/);
  if (slash) return fromNet(ip.parseAddress(slash[1]), ip.parsePrefix(slash[2]), i + 1);
  if (IPV4_RE.test(t)) {
    const address = ip.parseAddress(t);
    const next = tokens[i + 1];
    if (next && IPV4_RE.test(next)) {
      const wild = ip.parseAddress(next);
      const prefix = ip.prefixOfMask(~wild >>> 0);
      if (prefix >= 0) return fromNet(address, prefix, i + 2);
      const asMask = ip.prefixOfMask(wild);
      if (asMask >= 0) {
        note(`${next} is a subnet mask, but ACLs take a wildcard mask: using ${ip.format(ip.wildcardOf(asMask))}`);
        return fromNet(address, asMask, i + 2);
      }
      return { text: `${ip.format(address)} ${ip.format(wild)}`, next: i + 2 };
    }
    return fromNet(address, 32, i + 1);
  }
  throw new Error(`${t} is not an address. Use any, host 192.168.10.5, 192.168.10.0/24 or 192.168.10.0 0.0.0.255`);
}

function portSpec(tokens, i) {
  const op = tokens[i];
  if (!['eq', 'neq', 'gt', 'lt', 'range'].includes(op)) return { text: '', next: i };
  const count = op === 'range' ? 2 : 1;
  const values = tokens.slice(i + 1, i + 1 + count);
  if (values.length < count) throw new Error(`${op} needs ${count === 2 ? 'two port numbers' : 'a port number'}`);
  const ports = values.map((v) => {
    if (/^\d+$/.test(v) && Number(v) <= 65535) return v;
    if (PORT_NAMES[v] !== undefined) return String(PORT_NAMES[v]);
    throw new Error(`${v} is not a port number or a known name such as www or ssh`);
  });
  return { text: `${op} ${ports.join(' ')}`, next: i + 1 + count };
}

// One ACL rule in friendly syntax -> IOS syntax.
export function parseAclRule(line, kind, note = () => {}) {
  const tokens = line.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (/^\d+$/.test(tokens[0])) tokens.shift();
  const action = tokens[0];
  if (action === 'remark') return { text: `remark ${line.trim().replace(/^(\d+\s+)?remark\s*/i, '')}`, remark: true };
  if (action !== 'permit' && action !== 'deny') throw new Error('start each rule with permit, deny or remark');
  if (kind === 'standard') {
    const src = addressSpec(tokens, 1, note);
    const rest = tokens.slice(src.next);
    if (rest.length && !(rest.length === 1 && rest[0] === 'log')) {
      throw new Error(`standard ACLs only match the source address. "${rest.join(' ')}" needs an extended ACL`);
    }
    return { text: `${action} ${src.text}${rest.length ? ' log' : ''}`, action, src };
  }
  let proto = tokens[1];
  if (!proto) throw new Error('add a protocol: ip, tcp, udp or icmp');
  if (!PROTOCOLS.includes(proto) && !isNumberIn(proto, 0, 255)) {
    if (IPV4_RE.test(proto) || proto === 'any' || proto === 'host' || proto.includes('/')) throw new Error('extended rules start with a protocol: permit ip, permit tcp, deny icmp...');
    throw new Error(`${proto} is not a protocol. Use ip, tcp, udp or icmp`);
  }
  const ported = proto === 'tcp' || proto === 'udp';
  const src = addressSpec(tokens, 2, note);
  let i = src.next;
  let srcPort = { text: '', next: i };
  if (ported) { srcPort = portSpec(tokens, i); i = srcPort.next; }
  const dst = addressSpec(tokens, i, note);
  i = dst.next;
  let dstPort = { text: '', next: i };
  if (ported) { dstPort = portSpec(tokens, i); i = dstPort.next; }
  const extra = [];
  for (; i < tokens.length; i++) {
    const t = tokens[i];
    if (proto === 'icmp' && ICMP_TYPES.includes(t) && !extra.length) extra.push(t);
    else if (t === 'established' && proto === 'tcp') extra.push(t);
    else if (t === 'log') extra.push(t);
    else if (!ported && ['eq', 'gt', 'lt', 'neq', 'range'].includes(t)) throw new Error(`ports only apply to tcp or udp, not ${proto}`);
    else throw new Error(`"${t}" isn't understood here`);
  }
  const text = [action, proto, src.text, srcPort.text, dst.text, dstPort.text, ...extra].filter(Boolean).join(' ');
  return { text, action, proto, src, dst, dstPort: dstPort.text };
}

/* Shared parsing */

function parseV4Host(text, where, warn) {
  try {
    const { address, prefix } = ip.parseCidr(text, { requirePrefix: true });
    const info = ip.describe(address, prefix);
    if (info.isNetworkAddress) {
      warn(`${where}: ${ip.format(address)} is the network address of ${net4(info)}. Use a host address such as ${ip.format(info.first)}.`);
      return null;
    }
    if (info.isBroadcastAddress) {
      warn(`${where}: ${ip.format(address)} is the broadcast address of ${net4(info)}. Use a host address such as ${ip.format(info.last)}.`);
      return null;
    }
    return info;
  } catch (error) {
    warn(`${where}: ${error.message}`);
    return null;
  }
}

function portSet(text, where, warn) {
  if (!String(text).trim()) return [];
  try { return listPorts(text); } catch (error) { warn(`${where}: ${error.message}`); return []; }
}

/* The generator */

const CHANNEL_MODES = {
  'lacp-active': ['active', 'LACP'],
  'lacp-passive': ['passive', 'LACP'],
  'pagp-desirable': ['desirable', 'PAgP'],
  'pagp-auto': ['auto', 'PAgP'],
  on: ['on', 'static'],
};

// Builds one device. Returns the config lines, warnings and a summary of
// ports and addresses that the lab checks and verify commands use.
export function analyze(d) {
  if (d.type in TYPES && !isIos(d.type)) return analyzeOther(d);
  const warnings = [];
  const warn = (text) => warnings.push(text);
  const L = [];
  const type = d.type in TYPES ? d.type : 'router';
  const isRouter = type === 'router';
  const isSwitch = type === 'switch';
  const isL3 = type === 'l3switch';
  const is3560 = isL3 && d.model !== '3650';
  const info = {
    id: d.id,
    hostname: d.hostname.trim() || '(no name)',
    type,
    ports: new Map(),
    addresses: [],
    vlans: new Set(['1']),
    pools: [],
    pools6: [],
    helpers: [],
    routes: [],
    features: new Set(),
    protocols: { ospf: d.ospf && !isSwitch, ospf3: d.ospf3 && !isSwitch, rip: d.rip && !isSwitch, eigrp: d.eigrp && !isSwitch, ripng: d.ripng && !isSwitch },
    ospfArea: (d.ospfArea || '0').trim() || '0',
    eigrpAs: (d.eigrpAs || '1').trim() || '1',
    passive: new Set(),
    excluded: new Set(),
    nat: null,
    mgmt: null,
    gateway: null,
    native: (d.native || '').trim() || '1',
    allowed: (d.allowed || '').trim(),
    ssh: d.ssh,
    sshUser: d.sshUser.trim(),
    aclApplied: [],
    acls: [],
  };
  const setPort = (full, data) => {
    const key = portKey(full);
    const previous = info.ports.get(key);
    if (previous && previous.role !== data.role && !(previous.role === 'routed' && data.role === 'parent')) {
      const what = (role) => ({ channel: 'an EtherChannel member', unused: 'an unused port', access: 'an access port', trunk: 'a trunk port', routed: 'a routed port', svi: 'a VLAN interface' })[role] || `a ${role} port`;
      warn(`${shortInterface(full)} is set up twice, as ${what(previous.role)} and as ${what(data.role)}`);
    }
    info.ports.set(key, { ...(previous || {}), ...data, name: full });
  };

  /* Hostname, passwords, lines */
  const hostname = d.hostname.trim();
  if (hostname) {
    if (!/^[a-zA-Z][\w-]*$/.test(hostname)) warn('Hostname: start with a letter and use only letters, digits, - and _');
    else L.push(`hostname ${hostname}`);
  } else warn('Hostname: give the device a name, such as R1 or S1');
  if (d.noLookup) L.push('no ip domain-lookup');
  let minLength = 0;
  if (d.minLength.trim()) {
    if (!isNumberIn(d.minLength, 1, 16)) warn('Minimum password length: a number from 1 to 16');
    else {
      minLength = Number(d.minLength.trim());
      // Before the passwords, or IOS keeps the ones set earlier without checking them.
      L.push(`security passwords min-length ${minLength}`);
    }
  }
  const secrets = [['enableSecret', 'Enable secret'], ['consolePassword', 'Console password'], ['vtyPassword', 'VTY password'], ['sshSecret', 'SSH user secret']];
  // The login passwords the config sets, for the lab's allowed-passwords rule.
  // Only these: RADIUS and TACACS+ keys and Wi-Fi passphrases are shared with
  // a server or the clients, so they're left out of the rule on purpose.
  info.passwords = [];
  for (const [key, label] of secrets) {
    const value = d[key].trim();
    const used = key === 'sshSecret' ? d.ssh : key === 'vtyPassword' ? !d.ssh : true;
    if (value && used) info.passwords.push({ label, value });
    if (isHashed(value)) {
      if (key !== 'enableSecret' && key !== 'sshSecret') warn(`${label}: a type 5 hash only works as a secret. Type the password itself.`);
      continue;
    }
    if (/\s/.test(value)) warn(`${label}: spaces would become part of the password`);
    if (minLength && value && used && value.length < minLength) warn(`${label}: it is shorter than the ${minLength}-character minimum, so IOS rejects it`);
  }
  if (d.enableSecret.trim()) L.push(`enable secret ${d.enableSecret.trim()}`);
  if (d.encrypt) L.push('service password-encryption');
  if (d.banner.trim()) {
    const delimiter = d.banner.includes('#') ? '$' : '#';
    L.push(`banner motd ${delimiter}${d.banner.trim()}${delimiter}`);
  }
  if (d.loginBlock) {
    L.push('login block-for 120 attempts 3 within 60');
    info.features.add('loginblock');
  }
  let execTimeout = '';
  if (d.execTimeout.trim()) {
    if (!isNumberIn(d.execTimeout, 0, 35791)) warn('Idle timeout: minutes, such as 5. 0 never logs out.');
    else execTimeout = d.execTimeout.trim();
  }
  L.push('!');
  if (isL3) L.push('ip routing', '!');

  /* Services: NTP, syslog, SNMP, CDP and LLDP */
  const serviceLines = [];
  const hostAddress = (text, label) => {
    try { return ip.format(ip.parseAddress(text)); } catch (error) { warn(`${label}: ${error.message}`); return null; }
  };
  if (d.ntpServer.trim()) {
    const server = hostAddress(d.ntpServer, 'NTP server');
    if (server) { serviceLines.push(`ntp server ${server}`); info.ntp = server; info.features.add('ntp'); }
  }
  if (d.timestamps) serviceLines.push('service timestamps log datetime msec');
  if (d.syslogHost.trim()) {
    const server = hostAddress(d.syslogHost, 'Syslog server');
    if (server) {
      serviceLines.push(`logging ${server}`);
      if (d.syslogLevel) serviceLines.push(`logging trap ${d.syslogLevel}`);
      info.syslog = server;
      info.features.add('syslog');
    }
  } else if (d.syslogLevel) warn('Syslog: the level only applies once there is a syslog server');
  for (const [key, mode] of [['snmpRo', 'ro'], ['snmpRw', 'rw']]) {
    const community = d[key].trim();
    if (!community) continue;
    if (!/^[\w-]+$/.test(community)) { warn(`SNMP: the ${mode.toUpperCase()} community uses letters, digits, - and _`); continue; }
    if (/^(public|private)$/i.test(community)) warn(`SNMP: ${community} is the first name anyone tries. Fine for a lab, not for a real network.`);
    serviceLines.push(`snmp-server community ${community} ${mode.toUpperCase()}`);
    info.features.add('snmp');
  }
  if (d.noCdp) serviceLines.push('no cdp run');
  if (d.lldp) { serviceLines.push('lldp run'); info.features.add('lldp'); }
  if (!d.noCdp) info.features.add('cdp');
  if (serviceLines.length) L.push(...serviceLines, '!');

  /* Access lists: parsed first, because interfaces and VTY lines refer to them. */
  const aclApply = new Map();
  const vtyAcls = [];
  const aclLines = [];
  const aclNames = new Set();
  if (!isSwitch) {
    d.acls.forEach((acl, index) => {
      const name = acl.name.trim();
      const where = name ? `ACL ${name}` : `ACL ${index + 1}`;
      if (!name) { if (acl.rules.trim()) warn(`${where}: give it a number or a name`); return; }
      const numbered = /^\d+$/.test(name);
      const kind = acl.kind === 'standard' ? 'standard' : 'extended';
      if (numbered) {
        const actual = aclKind(name);
        if (actual === 'invalid') { warn(`${where}: standard ACLs are numbered 1-99 or 1300-1999, extended 100-199 or 2000-2699`); return; }
        if (actual !== kind) { warn(`${where}: ${name} is a ${actual} ACL number. Use ${kind === 'standard' ? '1-99' : '100-199'} for ${kind} ACLs, or a name`); return; }
      } else if (!/^[A-Za-z][\w-]*$/.test(name)) {
        warn(`${where}: names start with a letter and use only letters, digits, - and _`);
        return;
      }
      if (aclNames.has(name.toLowerCase())) { warn(`${where}: two ACLs share this name`); return; }
      aclNames.add(name.toLowerCase());
      const rules = [];
      let permits = 0;
      acl.rules.split('\n').forEach((raw, lineIndex) => {
        if (!raw.trim()) return;
        try {
          const rule = parseAclRule(raw, kind, (text) => warn(`${where}, line ${lineIndex + 1}: ${text}`));
          if (rule.action === 'permit') permits++;
          rules.push(rule);
        } catch (error) {
          warn(`${where}, line ${lineIndex + 1}: ${error.message}`);
        }
      });
      if (!rules.some((r) => !r.remark)) { warn(`${where}: add at least one permit or deny rule`); return; }
      if (!permits) warn(`${where}: every ACL ends with an invisible "deny any", so with only deny rules it blocks everything. End with ${kind === 'standard' ? 'permit any' : 'permit ip any any'}.`);
      if (numbered) for (const rule of rules) aclLines.push(`access-list ${name} ${rule.text}`);
      else aclLines.push(`ip access-list ${kind} ${name}`, ...rules.map((r) => ` ${r.text}`), ' exit');
      aclLines.push('!');
      info.acls.push({ name, kind, rules });
      info.features.add('acl');
      for (const target of acl.apply.split(',').map((t) => t.trim()).filter(Boolean)) {
        const parts = target.split(/\s+/);
        if (/^vty$/i.test(parts[0])) {
          if (parts[1] && !/^in$/i.test(parts[1])) warn(`${where}: VTY lines only filter incoming sessions, so use "vty" or "vty in"`);
          vtyAcls.push(name);
          continue;
        }
        const full = expandInterface(parts[0]);
        const dir = (parts[1] || '').toLowerCase();
        if (!full || !['in', 'out'].includes(dir) || parts.length > 2) {
          warn(`${where}: "${target}" should be an interface and a direction, such as g0/0 in, or vty`);
          continue;
        }
        const key = portKey(full);
        const list = aclApply.get(key) || [];
        if (list.some((entry) => entry.dir === dir)) warn(`${where}: ${shortInterface(full)} already has an ACL ${dir}bound. An interface takes one ACL per direction.`);
        list.push({ name, dir, full });
        aclApply.set(key, list);
      }
    });
  }

  /* Local user accounts */
  const userNames = new Set(d.ssh && d.sshUser.trim() ? [d.sshUser.trim().toLowerCase()] : []);
  info.users = [];
  d.users.forEach((row, i) => {
    const name = row.name.trim();
    const secret = row.secret.trim();
    const privilege = row.privilege.trim();
    if (!name && !secret) return;
    const where = `User ${name || i + 1}`;
    if (!name || /\s/.test(name)) { warn(`${where}: the username is one word with no spaces`); return; }
    if (!secret) { warn(`${where}: give the user a secret, or nobody can log in with it`); return; }
    if (!isHashed(secret) && /\s/.test(secret)) warn(`${where}: spaces would become part of the secret`);
    if (!isHashed(secret) && minLength && secret.length < minLength) warn(`${where}: the secret is shorter than the ${minLength}-character minimum, so IOS rejects it`);
    if (privilege && !isNumberIn(privilege, 0, 15)) { warn(`${where}: privilege goes from 0 to 15 (1 if left empty, 15 starts in privileged EXEC)`); return; }
    if (userNames.has(name.toLowerCase())) { warn(`${where}: this username is already set${d.ssh && name.toLowerCase() === d.sshUser.trim().toLowerCase() ? ' as the SSH user' : ''}`); return; }
    userNames.add(name.toLowerCase());
    L.push(`username ${name}${privilege ? ` privilege ${privilege}` : ''} secret ${secret}`);
    info.passwords.push({ label: `User ${name}`, value: secret });
    info.users.push({ name, privilege: Number(privilege || 1) });
    info.features.add('users');
  });
  if (info.users.length) L.push('!');

  /* Console and VTY lines */
  const lineExtras = execTimeout ? [` exec-timeout ${execTimeout} 0`] : [];
  const consoleLines = [];
  if (d.consolePassword.trim()) consoleLines.push(` password ${d.consolePassword.trim()}`, ' login');
  consoleLines.push(...lineExtras);
  if (d.logSync) consoleLines.push(' logging synchronous');
  if (consoleLines.length) L.push('line console 0', ...consoleLines, ' exit', '!');
  const vty = isRouter ? '0 4' : '0 15';
  const vtyLines = [];
  if (vtyAcls.length > 1) warn(`VTY lines: only one ACL can filter them, but ${vtyAcls.join(' and ')} both say vty`);
  if (d.ssh) {
    if (!d.domain.trim()) warn('SSH: a domain name is needed to generate the RSA keys');
    if ((!d.sshUser.trim() || !d.sshSecret.trim()) && !info.users.length) warn('SSH: set a username and secret, or add a local user, or nobody can log in');
    if (!hostname) warn('SSH: the RSA keys need a hostname other than the default');
    if (d.domain.trim()) L.push(`ip domain-name ${d.domain.trim()}`);
    if (d.sshUser.trim() && d.sshSecret.trim()) L.push(`username ${d.sshUser.trim()} secret ${d.sshSecret.trim()}`);
    L.push('crypto key generate rsa general-keys modulus 1024', 'ip ssh version 2', '!');
    vtyLines.push(' login local', ' transport input ssh');
    info.features.add('ssh');
  } else if (d.vtyPassword.trim()) {
    vtyLines.push(` password ${d.vtyPassword.trim()}`, ' login');
  }
  if (vtyAcls.length) vtyLines.push(` access-class ${vtyAcls[0]} in`);
  if (vtyLines.length) vtyLines.push(...lineExtras);
  if (vtyLines.length) L.push(`line vty ${vty}`, ...vtyLines, ' exit', '!');

  /* VTP, then VLANs */
  const vlanIds = [];
  if (!isRouter && (d.vtpMode || d.vtpDomain.trim())) {
    const domain = d.vtpDomain.trim();
    if (domain && !/^\S{1,32}$/.test(domain)) warn('VTP domain: up to 32 characters, no spaces');
    else if (domain) L.push(`vtp domain ${domain}`);
    if (d.vtpMode) L.push(`vtp mode ${d.vtpMode}`);
    if (d.vtpMode === 'client' && d.vlans.some((v) => v.id.trim() && v.id.trim() !== '1')) warn('VTP client: the switch can\'t create VLANs, so the vlan commands below fail. It learns them from the VTP server.');
    if (d.vtpMode && d.vtpMode !== 'transparent' && !domain) warn('VTP: set a domain name, or server and client switches never share VLANs');
    L.push('!');
    info.vtp = { mode: d.vtpMode || 'server', domain };
    info.features.add('vtp');
  }
  if (!isRouter) {
    d.vlans.forEach((vlan, i) => {
      const id = vlan.id.trim();
      if (!id) { if (vlan.name.trim() || vlan.ports.trim()) warn(`VLAN ${i + 1}: enter its ID`); return; }
      if (!isNumberIn(id, 1, 4094)) { warn(`VLAN ${id}: IDs go from 1 to 4094`); return; }
      if (Number(id) >= 1002 && Number(id) <= 1005) { warn(`VLAN ${id}: 1002 to 1005 are reserved`); return; }
      if (vlanIds.includes(id)) { warn(`VLAN ${id} is in the list twice`); return; }
      vlanIds.push(id);
      info.vlans.add(id);
      if (id === '1') return;
      L.push(`vlan ${id}`);
      if (vlan.name.trim()) L.push(` name ${vlan.name.trim().replace(/\s+/g, '_')}`);
      L.push(' exit');
    });
    if (vlanIds.length) { L.push('!'); info.features.add('vlan'); }
  }

  /* Spanning tree, DHCP snooping and ARP inspection (global part) */
  const accessVlans = isRouter ? [] : d.vlans.filter((v) => vlanIds.includes(v.id.trim()) && v.ports.trim()).map((v) => v.id.trim());
  info.stp = { mode: d.stpMode || 'pvst', root: new Set(), secondary: new Set(), priority: new Map() };
  let snoopVlans = [];
  if (!isRouter) {
    const vlanList = (text, label) => {
      const clean = String(text).replace(/\s+/g, '');
      if (!clean) return [];
      const set = expandVlanList(clean);
      if (!set || [...set].some((v) => v < 1 || v > 4094)) { warn(`${label}: write VLANs as 10,20 or 10-20`); return null; }
      const missing = [...set].filter((v) => !info.vlans.has(String(v)));
      if (missing.length && missing.length <= 8) warn(`${label}: VLAN ${missing.join(', ')} ${missing.length > 1 ? 'aren\'t' : 'isn\'t'} in the VLAN list`);
      return [...set];
    };
    const stpLines = [];
    if (d.stpMode) stpLines.push(`spanning-tree mode ${d.stpMode}`);
    const root = vlanList(d.stpRoot, 'Root bridge');
    const secondary = vlanList(d.stpSecondary, 'Backup root bridge');
    if (root?.length) { stpLines.push(`spanning-tree vlan ${d.stpRoot.replace(/\s+/g, '')} root primary`); root.forEach((v) => info.stp.root.add(String(v))); }
    if (secondary?.length) { stpLines.push(`spanning-tree vlan ${d.stpSecondary.replace(/\s+/g, '')} root secondary`); secondary.forEach((v) => info.stp.secondary.add(String(v))); }
    const both = (root || []).filter((v) => (secondary || []).includes(v));
    if (both.length) warn(`Spanning tree: VLAN ${both.join(', ')} is set as both root and backup root. Pick one per switch.`);
    const priorityText = d.stpPriority.trim();
    if (priorityText || d.stpPriorityVlans.trim()) {
      const vlans = vlanList(d.stpPriorityVlans || '1', 'Bridge priority VLANs');
      if (!isNumberIn(priorityText, 0, 61440) || Number(priorityText) % 4096) warn('Bridge priority: a multiple of 4096 from 0 to 61440, such as 4096 or 24576');
      else if (vlans?.length) {
        stpLines.push(`spanning-tree vlan ${(d.stpPriorityVlans.trim() || '1').replace(/\s+/g, '')} priority ${priorityText}`);
        vlans.forEach((v) => info.stp.priority.set(String(v), Number(priorityText)));
        const clash = vlans.filter((v) => root?.includes(v) || secondary?.includes(v));
        if (clash.length) warn(`Spanning tree: VLAN ${clash.join(', ')} has both a priority and root primary/secondary. The last command entered wins.`);
      }
    }
    if (stpLines.length) { L.push(...stpLines, '!'); info.features.add('stp'); }

    if (d.snooping || d.dai) {
      if (d.dai && !d.snooping) warn('ARP inspection checks ARP replies against the DHCP snooping table, so turn on DHCP snooping too');
      const list = d.snoopVlans.trim() ? vlanList(d.snoopVlans, 'DHCP snooping VLANs') : accessVlans.map(Number);
      snoopVlans = list || [];
      if (!snoopVlans.length) warn('DHCP snooping: no VLANs to protect. Give some VLANs access ports, or list the VLANs.');
      const text = d.snoopVlans.trim() ? d.snoopVlans.replace(/\s+/g, '') : accessVlans.join(',');
      if (d.snooping && snoopVlans.length) {
        L.push('ip dhcp snooping', `ip dhcp snooping vlan ${text}`, 'no ip dhcp snooping information option');
        info.features.add('snooping');
      }
      if (d.dai && snoopVlans.length) { L.push(`ip arp inspection vlan ${text}`); info.features.add('dai'); }
      L.push('!');
      info.snoopVlans = snoopVlans.map(String);
    }
  }

  if (aclLines.length) L.push(...aclLines);

  /* Routed interfaces (routers and Layer 3 switches) */
  const ifaces = [];
  const seenNets = new Map();
  const anyIpv6Route = d.routes.some((r) => r.dest.includes(':'));
  if (!isSwitch) {
    d.interfaces.forEach((entry, i) => {
      const label = entry.name.trim() || `Interface ${i + 1}`;
      const full = expandInterface(entry.name);
      if (!full) {
        warn(entry.name.trim() ? `${label}: not an interface name such as g0/0, s0/0/0, g0/0.10 or vlan 10` : `Interface ${i + 1}: enter its name, such as g0/0`);
        return;
      }
      const item = { entry, full, label: shortInterface(full) };
      item.sub = full.match(/^(.*)\.(\d+)$/);
      item.svi = /^Vlan\d+$/.test(full);
      if (isRouter && item.svi) warn(`${item.label}: VLAN interfaces belong on switches. On a router, use a subinterface such as g0/0.10`);
      if (isL3 && item.sub) warn(`${item.label}: Layer 3 switches use VLAN interfaces (vlan 10) instead of subinterfaces`);
      if (ifaces.some((other) => other.full === full)) { warn(`${item.label} is in the list twice`); return; }
      const v4text = entry.v4.trim();
      if (/^dhcp$/i.test(v4text)) item.dhcpClient = true;
      else if (v4text) {
        item.v4 = parseV4Host(v4text, item.label, warn);
        if (item.v4) {
          const key = net4(item.v4);
          if (seenNets.has(key)) warn(`${seenNets.get(key)} and ${item.label} are both in ${key}. Each interface needs its own subnet.`);
          seenNets.set(key, item.label);
          info.addresses.push({ iface: item.label, full, info: item.v4 });
        }
      }
      const v6text = entry.v6.trim();
      if (/^autoconfig$/i.test(v6text)) item.v6auto = 'autoconfig';
      else if (/^dhcp$/i.test(v6text)) item.v6auto = 'dhcp';
      else if (v6text) {
        const match = v6text.match(/^(.*?)\s+eui-?64$/i);
        try {
          const { address, prefix } = v6.parseCidr(match ? match[1] : v6text, { requirePrefix: true });
          if (match && prefix !== 64) warn(`${item.label}: EUI-64 needs a /64 prefix`);
          else if (!match && prefix === 64 && (address & ((1n << 64n) - 1n)) === 0n) warn(`${item.label}: ${v6.compress(address)} has an all-zero interface ID. Give the interface a host part such as ::1, or add eui-64.`);
          item.v6 = { address: match ? v6.network(address, prefix) : address, prefix, eui: Boolean(match) };
        } catch (error) {
          warn(`${item.label}: ${error.message}`);
        }
      }
      if (entry.ll.trim()) {
        try {
          const ll = v6.parseAddress(entry.ll);
          if (v6.network(ll, 10) !== v6.parseAddress('fe80::')) warn(`${item.label}: a link-local address starts with fe80, for example fe80::1`);
          else item.ll = ll;
        } catch (error) {
          warn(`${item.label}: ${error.message}`);
        }
      }
      if (entry.clock.trim()) {
        const rate = Number(entry.clock.trim());
        if (!/^Serial/.test(full)) warn(`${item.label}: only serial interfaces take a clock rate`);
        else if (!CLOCK_RATES.includes(rate)) warn(`${item.label}: the clock rate is in bit/s, one of ${CLOCK_RATES.filter((r) => r >= 9600).join(', ')}`);
        else item.clock = rate;
      }
      if (/^Tunnel/.test(full)) {
        item.tunnel = { mode: entry.tunMode === 'ipv6ip' ? 'ipv6ip' : 'gre' };
        if (!isRouter) warn(`${item.label}: tunnel interfaces need a router`);
        const src = entry.tunSrc.trim();
        if (!src) warn(`${item.label}: set the tunnel source, the interface or address the tunnel starts from`);
        else if (expandInterface(src)) item.tunnel.srcIface = expandInterface(src);
        else {
          try { item.tunnel.srcAddress = ip.parseAddress(src); } catch { warn(`${item.label}: the tunnel source is an interface such as s0/0/0, or an IPv4 address`); }
        }
        const dst = entry.tunDst.trim();
        if (!dst) warn(`${item.label}: set the tunnel destination, the far router's public IPv4 address`);
        else {
          try { item.tunnel.dst = ip.parseAddress(dst); } catch (error) { warn(`${item.label}, tunnel destination: ${error.message}`); }
        }
        if (item.tunnel.mode === 'ipv6ip' && (item.v4 || item.dhcpClient)) warn(`${item.label}: an IPv6-over-IPv4 tunnel carries only IPv6. Remove its IPv4 address, or use GRE.`);
        if (!item.v4 && !item.v6 && !item.ll) warn(`${item.label}: give the tunnel an address inside it${item.tunnel.mode === 'ipv6ip' ? ', an IPv6 address such as 2001:db8:ffff::1/64' : ', such as 172.16.255.1/30'}`);
      }
      if (entry.dhcp && !item.v4) warn(`${item.label}: a DHCP pool needs a fixed IPv4 address on the interface`);
      if (entry.helper.trim()) {
        try {
          item.helper = ip.parseAddress(entry.helper);
          info.helpers.push({ iface: item.label, address: item.helper });
          if (entry.dhcp) warn(`${item.label}: it has both a DHCP pool and a relay. Pick one: the pool hands out addresses here, the relay forwards requests to another server.`);
        } catch (error) {
          warn(`${item.label}, DHCP relay: ${error.message}`);
        }
      }
      ifaces.push(item);
    });
  }
  // A tunnel source given as an interface takes that interface's IPv4 address.
  info.tunnels = [];
  for (const item of ifaces.filter((i) => i.tunnel)) {
    const t = item.tunnel;
    if (t.srcIface) {
      const source = ifaces.find((i) => i.full === t.srcIface);
      if (t.srcIface === item.full) warn(`${item.label}: a tunnel can't start from itself. Use the interface that faces the far router.`);
      else if (!source) warn(`${item.label}: the tunnel source ${shortInterface(t.srcIface)} isn't in the interface list`);
      else if (!source.v4) warn(`${item.label}: the tunnel source ${source.label} has no IPv4 address, so the tunnel stays down`);
      else t.srcAddress = source.v4.address;
    } else if (t.srcAddress !== undefined && !ifaces.some((i) => i.v4?.address === t.srcAddress)) {
      warn(`${item.label}: no interface here has the tunnel source address ${ip.format(t.srcAddress)}`);
    }
    if (t.dst !== undefined && t.dst === t.srcAddress) warn(`${item.label}: the tunnel destination is this router's own source address`);
    info.tunnels.push({ label: item.label, full: item.full, mode: t.mode, src: t.srcAddress, dst: t.dst, v4: item.v4, v6: item.v6 });
    info.features.add('tunnel');
  }
  const anyV6 = ifaces.some((i) => i.v6 || i.ll || i.v6auto) || anyIpv6Route;
  if (anyV6 && !isSwitch) {
    L.push('ipv6 unicast-routing', '!');
    info.features.add('ipv6');
  }

  // Routing protocol scope, needed while writing interfaces (OSPFv3 is configured per interface).
  info.excluded = new Set(portSet(d.exclude, 'Interfaces left out of routing', warn).map(portKey));
  const passiveFulls = portSet(d.passive, 'Passive interfaces', warn);
  info.passive = new Set(passiveFulls.map(portKey));
  const pid = (d.ospfPid || '1').trim() || '1';
  info.ospfPid = pid;
  const area = info.ospfArea;
  const anyOspf = info.protocols.ospf || info.protocols.ospf3;
  if (anyOspf && !isNumberIn(pid, 1, 65535)) warn('OSPF: the process ID is a number from 1 to 65535');
  if (anyOspf && !/^(\d+|\d+\.\d+\.\d+\.\d+)$/.test(area)) warn('OSPF: the area is a number such as 0');
  let routerId = d.routerId.trim();
  if (routerId) {
    try { ip.parseAddress(routerId); } catch { warn('Router ID: write it like an IPv4 address, such as 1.1.1.1'); routerId = ''; }
  }
  info.routerId = routerId;

  if (info.protocols.ospf3) {
    if (!ifaces.some((i) => i.v6 || i.ll)) warn('OSPFv3: no interface has an IPv6 address');
    L.push(`ipv6 router ospf ${pid}`);
    if (routerId) L.push(` router-id ${routerId}`);
    else if (!ifaces.some((i) => i.v4)) warn('OSPFv3: set a router ID. Without any IPv4 address the router cannot pick one');
    for (const full of passiveFulls) L.push(` passive-interface ${full}`);
    if (d.originate) {
      if (d.routes.some((r) => /^::\/0$/.test(r.dest.trim()))) L.push(' default-information originate');
    }
    L.push(' exit', '!');
    info.features.add('ospf3');
  }

  // RIPng: a named process, then "ipv6 rip NAME enable" on each IPv6 interface.
  const ripngName = (d.ripngName || '').trim() || 'RIPNG';
  if (info.protocols.ripng) {
    if (!/^[\w-]+$/.test(ripngName)) warn('RIPng: the process name is one word, such as RIPNG');
    else {
      if (!ifaces.some((i) => i.v6 || i.ll)) warn('RIPng: no interface has an IPv6 address');
      L.push(`ipv6 router rip ${ripngName}`, ' exit', '!');
      info.ripngName = ripngName;
      info.features.add('ripng');
    }
  }

  /* OSPF interface settings and HSRP, written inside each interface */
  const inRouting = (item) => !info.excluded.has(portKey(item.full)) && !(item.sub && info.excluded.has(portKey(item.sub[1])));
  const ospfByInterface = info.protocols.ospf && d.ospfStyle === 'interface';
  const p2p = new Set(anyOspf ? portSet(d.ospfP2p, 'Point-to-point links', warn).map(portKey) : []);
  let ospfPriority = null;
  let priorityOn = null;
  if (anyOspf && d.ospfPriority.trim()) {
    if (!isNumberIn(d.ospfPriority, 0, 255)) warn('OSPF priority: a number from 0 (never DR) to 255');
    else {
      ospfPriority = d.ospfPriority.trim();
      priorityOn = d.ospfPriorityOn.trim() ? new Set(portSet(d.ospfPriorityOn, 'OSPF priority interfaces', warn).map(portKey)) : null;
    }
  }
  for (const key of [...p2p, ...(priorityOn || [])]) {
    if (!ifaces.some((i) => portKey(i.full) === key)) warn(`OSPF: ${shortInterface(expandInterface(key) || key)} isn't in the interface list`);
  }
  const hsrpBy = new Map();
  info.hsrp = [];
  if (!isSwitch) {
    const version = d.hsrpV2 ? 2 : 1;
    d.hsrp.forEach((row, i) => {
      if (!row.iface.trim() && !row.vip.trim()) return;
      const full = expandInterface(row.iface);
      const where = `HSRP ${i + 1}`;
      const item = full && ifaces.find((it) => it.full === full);
      if (!item) { warn(`${where}: ${row.iface.trim() || '(blank)'} isn't in the interface list`); return; }
      if (!item.v4) { warn(`${where}: ${item.label} needs a fixed IPv4 address`); return; }
      const group = row.group.trim() || '0';
      if (!isNumberIn(group, 0, version === 2 ? 4095 : 255)) { warn(`${where}: the group number goes from 0 to ${version === 2 ? 4095 : 255}${version === 1 ? ' (4095 with version 2)' : ''}`); return; }
      let vip;
      try { vip = ip.parseAddress(row.vip); } catch (error) { warn(`${where}: the virtual address: ${error.message}`); return; }
      if (!ip.contains(item.v4.network, item.v4.prefix, vip)) { warn(`${where}: ${ip.format(vip)} isn't in ${item.label}'s subnet ${net4(item.v4)}`); return; }
      if (vip === item.v4.address) { warn(`${where}: the virtual address must differ from ${item.label}'s own address`); return; }
      if (vip === item.v4.network || vip === item.v4.broadcast) { warn(`${where}: ${ip.format(vip)} is the network or broadcast address`); return; }
      const priority = row.priority.trim();
      if (priority && !isNumberIn(priority, 0, 255)) { warn(`${where}: priority goes from 0 to 255 (100 if left empty)`); return; }
      const lines = [` standby ${group} ip ${ip.format(vip)}`];
      if (priority) lines.push(` standby ${group} priority ${priority}`);
      if (row.preempt) lines.push(` standby ${group} preempt`);
      const list = hsrpBy.get(item.full) || [];
      if (list.some((h) => h.group === group)) { warn(`${where}: ${item.label} has group ${group} twice`); return; }
      list.push({ group, lines });
      hsrpBy.set(item.full, list);
      const entry = { iface: item.label, full: item.full, group, vip, priority: Number(priority || 100), preempt: row.preempt, network: item.v4.network, prefix: item.v4.prefix, own: item.v4.address };
      info.hsrp.push(entry);
      item.vip = vip;
      info.features.add('hsrp');
    });
  }

  /* NAT roles, needed while writing interfaces */
  const natOn = isRouter && (d.natMode !== 'none' || d.forwards.some((f) => f.local.trim()));
  const declared = new Set(ifaces.map((i) => portKey(i.full)));
  const parents = new Map();
  const pools6 = [];
  for (const item of ifaces) {
    const { entry, full } = item;
    if (item.sub) {
      const parentKey = portKey(item.sub[1]);
      if (!parents.has(parentKey)) {
        parents.set(parentKey, []);
        if (!declared.has(parentKey)) L.push(`interface ${item.sub[1]}`, ' no shutdown', ' exit', '!');
      }
      parents.get(parentKey).push({ vlan: item.sub[2], v4: item.v4, label: item.label });
      if (!isNumberIn(item.sub[2], 1, 4094)) warn(`${item.label}: the subinterface number is used as the VLAN ID, from 1 to 4094`);
    }
    L.push(`interface ${full}`);
    if (item.sub) L.push(` encapsulation dot1Q ${item.sub[2]}`);
    if (entry.desc.trim()) L.push(` description ${entry.desc.trim()}`);
    const routed = isL3 && !item.svi && !/^(Loopback|Port-channel)/.test(full);
    if (routed) L.push(' no switchport');
    if (item.svi && isL3 && !info.vlans.has(full.slice(4))) warn(`${item.label}: VLAN ${full.slice(4)} isn't in the VLAN list, so the interface stays down`);
    if (item.v4) L.push(` ip address ${ip.format(item.v4.address)} ${ip.format(item.v4.mask)}`);
    if (item.dhcpClient) L.push(' ip address dhcp');
    if (item.clock) L.push(` clock rate ${item.clock}`);
    if (item.helper !== undefined) L.push(` ip helper-address ${ip.format(item.helper)}`);
    if (hsrpBy.has(full)) {
      if (d.hsrpV2) L.push(' standby version 2');
      for (const h of hsrpBy.get(full)) L.push(...h.lines);
    }
    if (anyOspf && (item.v4 || item.v6 || item.ll)) {
      if (p2p.has(portKey(full))) { L.push(' ip ospf network point-to-point'); item.ospfNet = 'point-to-point'; }
      if (ospfPriority !== null && (priorityOn ? priorityOn.has(portKey(full)) : inRouting(item))) { L.push(` ip ospf priority ${ospfPriority}`); item.ospfPriority = Number(ospfPriority); }
    }
    if (ospfByInterface && item.v4 && inRouting(item)) L.push(` ip ospf ${pid} area ${area}`);
    if (isRouter && entry.nat !== 'none' && natOn) L.push(` ip nat ${entry.nat}`);
    for (const apply of aclApply.get(portKey(full)) || []) {
      L.push(` ip access-group ${apply.name} ${apply.dir}`);
      info.aclApplied.push(apply);
    }
    aclApply.delete(portKey(full));
    if (item.v6) L.push(` ipv6 address ${v6.compress(item.v6.address)}/${item.v6.prefix}${item.v6.eui ? ' eui-64' : ''}`);
    if (item.v6auto) L.push(` ipv6 address ${item.v6auto}`);
    if (item.ll) L.push(` ipv6 address ${v6.compress(item.ll)} link-local`);
    if (item.v6 && entry.v6mode !== 'slaac') {
      const stateful = entry.v6mode === 'stateful';
      if (item.v6.prefix !== 64) warn(`${item.label}: SLAAC and DHCPv6 clients expect a /64 prefix`);
      let name = `${poolName(entry.desc || entry.name)}_V6`;
      while (pools6.some((p) => p.name === name)) name += '_2';
      pools6.push({ name, stateful, item });
      L.push(stateful ? ' ipv6 nd managed-config-flag' : ' ipv6 nd other-config-flag');
      if (stateful) L.push(' ipv6 nd prefix default no-autoconfig');
      L.push(` ipv6 dhcp server ${name}`);
    }
    if (info.protocols.ospf3 && (item.v6 || item.ll) && !info.excluded.has(portKey(full))) L.push(` ipv6 ospf ${pid} area ${area}`);
    if (info.ripngName && (item.v6 || item.ll) && !info.excluded.has(portKey(full))) {
      L.push(` ipv6 rip ${info.ripngName} enable`);
      item.ripng = true;
    }
    if (item.tunnel) {
      const t = item.tunnel;
      if (t.srcIface) L.push(` tunnel source ${t.srcIface}`);
      else if (t.srcAddress !== undefined) L.push(` tunnel source ${ip.format(t.srcAddress)}`);
      if (t.dst !== undefined) L.push(` tunnel destination ${ip.format(t.dst)}`);
      if (t.mode === 'ipv6ip') L.push(' tunnel mode ipv6ip');
    }
    if (!item.sub) L.push(' no shutdown');
    L.push(' exit', '!');
    if (item.sub) continue;
    setPort(full, { role: item.svi ? 'svi' : item.tunnel ? 'tunnel' : 'routed', v4: item.v4, v6: item.v6, label: item.label, nat: entry.nat, ospfNet: item.ospfNet, ospfPriority: item.ospfPriority, vip: item.vip, ripng: item.ripng, clock: item.clock });
  }
  for (const [key, subs] of parents) {
    const existing = info.ports.get(key);
    const full = existing?.name || ifaces.find((i) => i.sub && portKey(i.sub[1]) === key).sub[1];
    setPort(full, { role: existing ? 'routed' : 'parent', subs, label: shortInterface(full) });
    info.features.add('subinterfaces');
  }
  // ACLs applied to interfaces that aren't in the list.
  for (const list of aclApply.values()) {
    const full = list[0].full;
    L.push(`interface ${full}`, ...list.map((a) => ` ip access-group ${a.name} ${a.dir}`), ' exit', '!');
    info.aclApplied.push(...list);
    if (isRouter) warn(`${shortInterface(full)}: an ACL is applied here but the interface isn't in the list, so it has no address and stays shut down`);
  }
  info.ifaces = ifaces;

  /* Switch ports */
  if (!isRouter) {
    // Voice VLAN, port security, PortFast, BPDU guard and the DHCP rate limit
    // go on access ports. With no port list they go on every access port.
    let voice = '';
    if (d.voiceVlan.trim()) {
      const id = d.voiceVlan.trim();
      if (!isNumberIn(id, 1, 4094)) warn('Voice VLAN: IDs go from 1 to 4094');
      else {
        if (!info.vlans.has(id)) warn(`Voice VLAN ${id} isn't in the VLAN list`);
        voice = id;
      }
    }
    const psLines = [];
    if (d.portSecurity) {
      const max = (d.psMax || '').trim() || '1';
      if (!isNumberIn(max, 1, 132)) warn('Port security: the MAC address limit goes from 1 to 132');
      psLines.push(' switchport port-security');
      if (isNumberIn(max, 2, 132)) psLines.push(` switchport port-security maximum ${max}`);
      if (d.psSticky) psLines.push(' switchport port-security mac-address sticky');
      const violation = ['restrict', 'protect'].includes(d.psViolation) ? d.psViolation : 'shutdown';
      if (violation !== 'shutdown') psLines.push(` switchport port-security violation ${violation}`);
      info.portSecurity = { max: Number(max) || 1, sticky: d.psSticky, violation };
      if (voice && (Number(max) || 1) < 2) warn('Port security: a phone and its PC are two MAC addresses on one port. Allow at least 2, or the port shuts down when both talk.');
    }
    let rateLine = '';
    if (d.snooping && d.snoopRate.trim()) {
      if (!isNumberIn(d.snoopRate, 1, 2048)) warn('DHCP snooping rate: packets per second, such as 10');
      else rateLine = ` ip dhcp snooping limit rate ${d.snoopRate.trim()}`;
    }
    const everyAccess = [];
    if (voice && !d.voicePorts.trim()) everyAccess.push(` switchport voice vlan ${voice}`);
    if (psLines.length && !d.psPorts.trim()) everyAccess.push(...psLines);
    if (d.portfast) everyAccess.push(' spanning-tree portfast');
    if (d.bpduguard) everyAccess.push(' spanning-tree bpduguard enable');
    if (rateLine) everyAccess.push(rateLine);
    const accessFlags = {
      voice: voice && !d.voicePorts.trim() ? voice : undefined,
      secure: psLines.length > 0 && !d.psPorts.trim(),
      portfast: d.portfast,
      bpduguard: d.bpduguard,
    };
    for (const vlan of d.vlans) {
      const id = vlan.id.trim();
      if (!vlanIds.includes(id) || !vlan.ports.trim()) continue;
      try {
        L.push(`interface range ${expandRange(vlan.ports)}`, ' switchport mode access', ` switchport access vlan ${id}`, ...everyAccess, ' exit', '!');
        for (const port of listPorts(vlan.ports)) setPort(port, { role: 'access', vlan: id, ...accessFlags });
      } catch (error) {
        warn(`VLAN ${id}: ${error.message}`);
      }
    }
    // Settings for a list of access ports only.
    const onAccessPorts = (text, label, lines, flags) => {
      const ports = portSet(text, label, warn);
      const ok = ports.filter((p) => info.ports.get(portKey(p))?.role === 'access');
      const other = ports.filter((p) => !ok.includes(p));
      if (other.length) warn(`${label}: ${compactPorts(other)} ${other.length > 1 ? 'aren\'t access ports' : 'isn\'t an access port'}. Give ${other.length > 1 ? 'them' : 'it'} a VLAN first.`);
      if (!ok.length) return;
      L.push(`interface range ${expandRange(compactPorts(ok))}`, ...lines, ' exit', '!');
      for (const port of ok) setPort(port, { ...info.ports.get(portKey(port)), ...flags });
    };
    if (voice && d.voicePorts.trim()) onAccessPorts(d.voicePorts, 'Phone ports', [` switchport voice vlan ${voice}`], { voice });
    if (psLines.length && d.psPorts.trim()) onAccessPorts(d.psPorts, 'Port security ports', psLines, { secure: true });
    if (voice) info.features.add('voice');
    if (psLines.length) info.features.add('portsec');
    if (d.portfast || d.bpduguard) info.features.add('portfast');

    const native = (d.native || '').trim();
    const trunkLines = [];
    if (is3560) trunkLines.push(' switchport trunk encapsulation dot1q');
    trunkLines.push(' switchport mode trunk');
    if (native && native !== '1') {
      if (!isNumberIn(native, 1, 4094)) warn('Native VLAN: IDs go from 1 to 4094');
      else {
        if (!info.vlans.has(native)) warn(`Native VLAN ${native} isn't in the VLAN list`);
        trunkLines.push(` switchport trunk native vlan ${native}`);
      }
    }
    if (info.allowed) {
      if (!/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(info.allowed.replace(/\s+/g, ''))) warn('Allowed VLANs: write them as 10,20,99 or 10-20');
      else trunkLines.push(` switchport trunk allowed vlan ${info.allowed.replace(/\s+/g, '')}`);
    }
    if (d.nonegotiate) { trunkLines.push(' switchport nonegotiate'); info.features.add('nonegotiate'); }
    // Uplinks are trusted: the DHCP server and the gateway sit behind them.
    const trustLines = [];
    if (info.features.has('snooping')) trustLines.push(' ip dhcp snooping trust');
    if (info.features.has('dai')) trustLines.push(' ip arp inspection trust');
    trunkLines.push(...trustLines);
    if (d.snoopTrust.trim() && trustLines.length) {
      const ports = portSet(d.snoopTrust, 'Trusted ports', warn);
      if (ports.length) {
        try {
          L.push(`interface range ${expandRange(compactPorts(ports))}`, ...trustLines, ' exit', '!');
          for (const port of ports) { const key = portKey(port); if (info.ports.has(key)) info.ports.get(key).trusted = true; }
        } catch (error) { warn(`Trusted ports: ${error.message}`); }
      }
    }
    if (d.trunk.trim()) {
      try {
        L.push(`interface range ${expandRange(d.trunk)}`, ...trunkLines, ' exit', '!');
        for (const port of listPorts(d.trunk)) setPort(port, { role: 'trunk', trusted: trustLines.length > 0, nonegotiate: d.nonegotiate });
        info.features.add('trunk');
      } catch (error) {
        warn(`Trunk ports: ${error.message}`);
      }
    }

    /* EtherChannel */
    const channelIds = new Set();
    d.channels.forEach((channel, i) => {
      const id = channel.id.trim();
      const where = id ? `EtherChannel ${id}` : `EtherChannel ${i + 1}`;
      if (!id && !channel.ports.trim()) return;
      if (!isNumberIn(id, 1, isSwitch ? 6 : 48)) { warn(`${where}: the channel number goes from 1 to ${isSwitch ? 6 : 48}`); return; }
      if (channelIds.has(id)) { warn(`${where} is in the list twice`); return; }
      channelIds.add(id);
      let ports;
      try { ports = listPorts(channel.ports); } catch (error) { warn(`${where}: ${error.message}`); return; }
      if (ports.length < 2) warn(`${where}: bundle at least two ports`);
      if (ports.length > 8) warn(`${where}: a channel takes up to 8 active ports`);
      const [mode, protocol] = CHANNEL_MODES[channel.protocol] || CHANNEL_MODES['lacp-active'];
      L.push(`interface range ${expandRange(channel.ports)}`, ' shutdown', ` channel-group ${id} mode ${mode}`, ' no shutdown', ' exit', '!');
      L.push(`interface Port-channel${id}`);
      if (channel.mode === 'access') {
        const vlan = channel.vlan.trim() || '1';
        if (!info.vlans.has(vlan)) warn(`${where}: VLAN ${vlan} isn't in the VLAN list`);
        L.push(' switchport mode access', ` switchport access vlan ${vlan}`);
      } else {
        L.push(...trunkLines);
      }
      L.push(' exit', '!');
      for (const port of ports) setPort(port, { role: 'channel', channel: id, mode, protocol, chMode: channel.mode, vlan: channel.vlan.trim() || '1' });
      info.features.add('etherchannel');
    });

    if (d.unused.trim()) {
      try {
        L.push(`interface range ${expandRange(d.unused)}`, ' shutdown', ' exit', '!');
        for (const port of listPorts(d.unused)) setPort(port, { role: 'unused' });
      } catch (error) {
        warn(`Unused ports: ${error.message}`);
      }
    }
  }

  /* 2960 management address */
  if (isSwitch) {
    const mgmtVlan = (d.mgmtVlan || '').trim() || '1';
    if (d.mgmtIp.trim()) {
      const address = parseV4Host(d.mgmtIp, 'Switch address', warn);
      if (!isNumberIn(mgmtVlan, 1, 4094)) warn('Management VLAN: IDs go from 1 to 4094');
      else if (address) {
        if (!info.vlans.has(mgmtVlan)) warn(`Management VLAN ${mgmtVlan} isn't in the VLAN list. Add it, or the VLAN interface stays down.`);
        L.push(`interface vlan ${mgmtVlan}`, ` ip address ${ip.format(address.address)} ${ip.format(address.mask)}`, ' no shutdown', ' exit', '!');
        info.mgmt = { vlan: mgmtVlan, v4: address };
        info.addresses.push({ iface: `vlan ${mgmtVlan}`, full: `Vlan${mgmtVlan}`, info: address });
        if (d.gateway.trim()) {
          try {
            const gw = ip.parseAddress(d.gateway);
            if (!ip.contains(address.network, address.prefix, gw)) warn(`Default gateway ${ip.format(gw)} is outside ${net4(address)}, so the switch can't reach it`);
            else if (gw === address.address) warn('Default gateway: that is the switch\'s own address. Use the router\'s address on this VLAN');
            L.push(`ip default-gateway ${ip.format(gw)}`, '!');
            info.gateway = gw;
          } catch (error) {
            warn(`Default gateway: ${error.message}`);
          }
        }
      }
    } else if (d.gateway.trim()) warn('Default gateway: the switch also needs its own address to use one');
  }

  /* DHCP pools */
  if (!isSwitch) {
    let dns = '';
    if (d.dns.trim()) {
      try { dns = ip.format(ip.parseAddress(d.dns)); } catch (error) { warn(`DNS server: ${error.message}`); }
    }
    const domainName = d.dhcpDomain.trim();
    const reserveText = (d.dhcpReserve || '').trim() || '0';
    let reserve = 0;
    if (!isNumberIn(reserveText, 0, 1000)) warn('DHCP: the number of reserved addresses is a whole number, such as 10');
    else reserve = Number(reserveText);
    const names = new Set();
    for (const item of ifaces) {
      if (!item.entry.dhcp || !item.v4) continue;
      if (item.v4.prefix > 30) { warn(`${item.label}: a /${item.v4.prefix} has no room for DHCP clients`); continue; }
      let name = poolName(item.entry.desc || item.entry.name);
      while (names.has(name)) name += '_2';
      names.add(name);
      const { first, last, address, network, mask } = item.v4;
      const end = Math.min(first + reserve - 1, last);
      if (reserve > 0) {
        L.push(end > first ? `ip dhcp excluded-address ${ip.format(first)} ${ip.format(end)}` : `ip dhcp excluded-address ${ip.format(first)}`);
        if (reserve >= item.v4.usable) warn(`${item.label}: reserving ${reserve} addresses leaves none for DHCP clients in a /${item.v4.prefix}`);
      }
      if (reserve === 0 || address < first || address > end) L.push(`ip dhcp excluded-address ${ip.format(address)}`);
      // With HSRP, hosts use the virtual address so the gateway survives a router failing.
      L.push(`ip dhcp pool ${name}`, ` network ${ip.format(network)} ${ip.format(mask)}`, ` default-router ${ip.format(item.vip ?? address)}`);
      if (dns) L.push(` dns-server ${dns}`);
      if (domainName) L.push(` domain-name ${domainName}`);
      L.push(' exit', '!');
      info.pools.push({ name, network, prefix: item.v4.prefix, iface: item.label });
      info.features.add('dhcp');
    }
    let dns6 = '';
    if (d.dns6.trim()) {
      try { dns6 = v6.compress(v6.parseAddress(d.dns6)); } catch (error) { warn(`IPv6 DNS server: ${error.message}`); }
    }
    for (const pool of pools6) {
      L.push(`ipv6 dhcp pool ${pool.name}`);
      if (pool.stateful) L.push(` address prefix ${net6(pool.item.v6)}`);
      if (dns6) L.push(` dns-server ${dns6}`);
      if (domainName) L.push(` domain-name ${domainName}`);
      L.push(' exit', '!');
      if (!pool.stateful && !dns6 && !domainName) warn(`${pool.item.label}: stateless DHCPv6 only hands out a DNS server and domain name. Fill in at least one in the DHCP section.`);
      info.pools6.push({ name: pool.name, stateful: pool.stateful, iface: pool.item.label });
      info.features.add(pool.stateful ? 'dhcpv6-stateful' : 'dhcpv6-stateless');
    }
  }
  if (info.helpers.length) info.features.add('relay');

  /* NAT */
  if (natOn) {
    const inside = ifaces.filter((i) => i.entry.nat === 'inside');
    const outside = ifaces.filter((i) => i.entry.nat === 'outside');
    info.nat = { inside: inside.map((i) => i.label), outside: outside.map((i) => i.label), mode: d.natMode, forwards: [] };
    info.features.add('nat');
    if (!outside.length) warn('NAT: mark the interface facing the internet as NAT outside');
    if (outside.length > 1) warn('NAT: more than one interface is NAT outside. Usually only the one facing the ISP is.');
    const out = outside[0];
    if (d.natMode !== 'none') {
      if (!inside.length) warn('NAT: mark the LAN interfaces as NAT inside');
      let acl = d.natAcl.trim() || '1';
      const defined = info.acls.find((a) => a.name.toLowerCase() === acl.toLowerCase());
      if (!defined) {
        const numbered = /^\d+$/.test(acl);
        if (numbered && aclKind(acl) !== 'standard') { warn(`NAT: ACL ${acl} should be a standard ACL number (1-99)`); acl = '1'; }
        const nets = inside.filter((i) => i.v4);
        if (numbered || aclKind(acl) === 'standard') {
          for (const i of nets) L.push(`access-list ${acl} permit ${ip.format(i.v4.network)} ${ip.format(i.v4.wildcard)}`);
        } else {
          L.push(`ip access-list standard ${acl}`, ...nets.map((i) => ` permit ${ip.format(i.v4.network)} ${ip.format(i.v4.wildcard)}`), ' exit');
        }
        info.nat.acl = { name: acl, generated: true, networks: nets.map((i) => net4(i.v4)) };
      } else {
        if (defined.kind !== 'standard') warn(`NAT: ACL ${defined.name} is extended. NAT works with either, but a standard ACL listing the inside networks is simpler.`);
        info.nat.acl = { name: defined.name, generated: false };
      }
      if (d.natMode === 'pool') {
        const name = poolName(d.natPoolName || 'PUBLIC');
        try {
          const start = ip.parseAddress(d.natPoolStart);
          const end = ip.parseAddress(d.natPoolEnd || d.natPoolStart);
          const prefix = ip.parsePrefix(d.natPoolPrefix || '/29');
          if (end < start) warn('NAT pool: the last address comes before the first');
          if (ip.network(start, prefix) !== ip.network(end, prefix)) warn(`NAT pool: ${ip.format(start)} and ${ip.format(end)} are not in the same /${prefix}`);
          L.push(`ip nat pool ${name} ${ip.format(start)} ${ip.format(end)} netmask ${ip.format(ip.maskOf(prefix))}`);
          L.push(`ip nat inside source list ${acl} pool ${name}${d.natOverload ? ' overload' : ''}`);
          info.nat.pool = { name, start, end, size: end - start + 1 };
        } catch (error) {
          warn(`NAT pool: ${error.message.replace(/^Enter an address$/, 'enter the first and last public addresses')}`);
        }
      } else if (out) {
        L.push(`ip nat inside source list ${acl} interface ${out.full} overload`);
      }
    }
    d.forwards.forEach((fwd, i) => {
      if (!fwd.local.trim()) return;
      const where = `Port forward ${i + 1}`;
      let local;
      try { local = ip.parseAddress(fwd.local); } catch (error) { warn(`${where}: ${error.message}`); return; }
      if (inside.length && !inside.some((iface) => iface.v4 && ip.contains(iface.v4.network, iface.v4.prefix, local))) {
        warn(`${where}: ${ip.format(local)} isn't in any NAT inside subnet`);
      }
      let global = null;
      if (fwd.global.trim()) {
        try { global = ip.parseAddress(fwd.global); } catch (error) { warn(`${where}: ${error.message}`); return; }
      } else if (out?.v4) global = out.v4.address;
      else if (out?.dhcpClient && fwd.proto !== 'static') global = 'interface';
      if (global === null) { warn(`${where}: add the public address, or give the NAT outside interface a fixed IPv4 address`); return; }
      if (fwd.proto === 'static') {
        if (out?.v4 && global === out.v4.address) { warn(`${where}: one-to-one NAT needs its own public address. The outside interface's address is used by PAT.`); return; }
        L.push(`ip nat inside source static ${ip.format(local)} ${ip.format(global)}`);
        info.nat.forwards.push({ text: `${ip.format(global)} → ${ip.format(local)}` });
        return;
      }
      const lp = fwd.localPort.trim();
      const gp = fwd.globalPort.trim() || lp;
      if (!isNumberIn(lp, 1, 65535) || !isNumberIn(gp, 1, 65535)) { warn(`${where}: ports go from 1 to 65535`); return; }
      const outsideText = global === 'interface' ? `interface ${out.full}` : ip.format(global);
      L.push(`ip nat inside source static ${fwd.proto} ${ip.format(local)} ${lp} ${outsideText} ${gp}`);
      info.nat.forwards.push({ text: `${fwd.proto} ${global === 'interface' ? out.label : ip.format(global)}:${gp} → ${ip.format(local)}:${lp}`, proto: fwd.proto });
    });
    if (L[L.length - 1] !== '!') L.push('!');
  } else if (isRouter && ifaces.some((i) => i.entry.nat !== 'none')) {
    warn('NAT: interfaces are marked inside or outside, but no NAT is set up in the NAT section');
  }

  /* Static routes */
  if (!isSwitch) {
    d.routes.forEach((route, i) => {
      const dest = route.dest.trim();
      const via = route.via.trim();
      if (!dest && !via) return;
      const where = `Route ${i + 1}`;
      if (!via) { warn(`${where}: add a next hop address or an exit interface`); return; }
      if (!dest) { warn(`${where}: add the destination network, such as 0.0.0.0/0`); return; }
      const isV6 = dest.includes(':');
      const ad = String(route.ad ?? '').trim();
      if (ad && !isNumberIn(ad, 1, 255)) { warn(`${where}: the administrative distance goes from 1 to 255`); return; }
      const adText = ad ? ` ${ad}` : '';
      let hop = expandInterface(via);
      let hopAddress = null;
      if (!hop) {
        try {
          hopAddress = isV6 ? v6.parseAddress(via) : ip.parseAddress(via);
          hop = isV6 ? v6.compress(hopAddress) : ip.format(hopAddress);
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
          if (hopAddress !== null && v6.network(hopAddress, 10) !== v6.parseAddress('fe80::')
            && !ifaces.some((it) => it.v6 && v6.network(hopAddress, it.v6.prefix) === v6.network(it.v6.address, it.v6.prefix))) {
            warn(`${where}: next hop ${hop} isn't in a subnet of any interface here`);
          }
          L.push(`ipv6 route ${v6.compress(net)}/${prefix} ${hop}${adText}`);
          info.routes.push({ v6: true, dest: `${v6.compress(net)}/${prefix}`, via: hop, viaAddress: hopAddress, isDefault: prefix === 0, ad: Number(ad || 1) });
        } else {
          const { address, prefix } = ip.parseCidr(dest, { requirePrefix: true });
          const net = ip.network(address, prefix);
          if (net !== address) warn(`${where}: ${dest} has host bits set; using ${ip.format(net)}/${prefix}`);
          if (hopAddress !== null && !ifaces.some((it) => it.v4 && ip.contains(it.v4.network, it.v4.prefix, hopAddress))) {
            warn(`${where}: next hop ${hop} isn't in a subnet of any interface here, so the route can't be used`);
          }
          L.push(`ip route ${ip.format(net)} ${ip.format(ip.maskOf(prefix))} ${hop}${adText}`);
          info.routes.push({ v6: false, dest: `${ip.format(net)}/${prefix}`, via: hop, viaAddress: hopAddress, isDefault: prefix === 0, ad: Number(ad || 1) });
        }
        info.features.add('static');
      } catch (error) {
        warn(`${where}: ${error.message}`);
      }
    });
    if (L[L.length - 1] !== '!') L.push('!');
  }

  /* Dynamic routing */
  if (!isSwitch) {
    const known = new Set([...ifaces.map((i) => portKey(i.full)), ...info.ports.keys()]);
    for (const full of passiveFulls) if (!known.has(portKey(full))) warn(`Passive interfaces: ${shortInterface(full)} isn't one of this device's interfaces`);
    const passiveNames = passiveFulls;
    const advertised = ifaces.filter((i) => i.v4 && !info.excluded.has(portKey(i.full)) && !(i.sub && info.excluded.has(portKey(i.sub[1]))));
    const hasDefault4 = info.routes.some((r) => !r.v6 && r.isDefault);
    const anyDynamic = info.protocols.ospf || info.protocols.rip || info.protocols.eigrp;
    info.originate = Boolean(d.originate && hasDefault4);
    if (d.originate && (anyDynamic || info.protocols.ospf3) && !hasDefault4 && !info.routes.some((r) => r.v6 && r.isDefault)) {
      warn('Share the default route: add a static default route (0.0.0.0/0) first');
    }
    if (anyDynamic && !advertised.length) warn('Routing: no interface with an IPv4 address is left to advertise');
    if (info.protocols.ospf) {
      L.push(`router ospf ${pid}`);
      if (routerId) L.push(` router-id ${routerId}`);
      if (!ospfByInterface) for (const item of advertised) L.push(` network ${ip.format(item.v4.network)} ${ip.format(item.v4.wildcard)} area ${area}`);
      if (d.ospfRefBw.trim()) {
        if (!isNumberIn(d.ospfRefBw, 1, 4294967)) warn('OSPF reference bandwidth: in Mbit/s, such as 1000 so a gigabit link costs 1');
        else L.push(` auto-cost reference-bandwidth ${d.ospfRefBw.trim()}`);
      }
      for (const name of passiveNames) L.push(` passive-interface ${name}`);
      if (d.originate && hasDefault4) L.push(' default-information originate');
      L.push(' exit', '!');
      info.features.add('ospf');
    }
    if (info.protocols.eigrp) {
      const as = info.eigrpAs;
      if (!isNumberIn(as, 1, 65535)) warn('EIGRP: the autonomous system number goes from 1 to 65535');
      L.push(`router eigrp ${as}`);
      if (routerId) L.push(` eigrp router-id ${routerId}`);
      for (const item of advertised) L.push(` network ${ip.format(item.v4.network)} ${ip.format(item.v4.wildcard)}`);
      for (const name of passiveNames) L.push(` passive-interface ${name}`);
      if (d.originate && hasDefault4) L.push(' redistribute static');
      L.push(' no auto-summary', ' exit', '!');
      info.features.add('eigrp');
    }
    if (info.protocols.rip) {
      L.push('router rip', ' version 2');
      const classful = [];
      for (const item of advertised) {
        const cls = ip.addressClass(item.v4.address);
        const net = cls.prefix ? ip.format(ip.network(item.v4.address, cls.prefix)) : ip.format(item.v4.network);
        if (!classful.includes(net)) classful.push(net);
      }
      for (const net of classful) L.push(` network ${net}`);
      const leftOut = ifaces.filter((i) => i.v4 && !advertised.includes(i));
      for (const item of leftOut) {
        const cls = ip.addressClass(item.v4.address);
        if (cls.prefix && classful.includes(ip.format(ip.network(item.v4.address, cls.prefix)))) {
          warn(`RIP: ${item.label} is left out of routing, but RIP network statements are classful, so it is still included through ${classful.find((n) => n === ip.format(ip.network(item.v4.address, cls.prefix)))}. Make it passive instead.`);
        }
      }
      for (const name of passiveNames) L.push(` passive-interface ${name}`);
      if (d.originate && hasDefault4) L.push(' default-information originate');
      L.push(' no auto-summary', ' exit', '!');
      info.features.add('rip');
    }
    for (const item of advertised) {
      const key = portKey(item.sub ? item.sub[1] : item.full);
      item.routing = true;
      const port = info.ports.get(key);
      if (port && !item.sub) port.routing = true;
    }
  }

  info.lines = L;
  info.warnings = warnings;
  return info;
}

export function render(info, { wrap = true } = {}) {
  if (info.other) return info.lines.join('\n');
  let lines = info.lines.filter((line, i, all) => !(line === '!' && (all[i - 1] === '!' || i === 0)));
  while (lines[lines.length - 1] === '!') lines.pop();
  if (wrap) lines = ['enable', 'configure terminal', ...lines, 'end', 'write memory'];
  return lines.join('\n');
}

export function buildConfig(device, options) {
  const info = analyze(device);
  return { text: render(info, options), warnings: info.warnings, info };
}

/* Lab checks */

const portLabel = (name) => {
  const full = expandInterface(name);
  return full ? shortInterface(full) : String(name).trim();
};

/** One end of a cable: the port's role (routed, access, trunk...) and settings. */
export function describePort(info, name) {
  if (info.other) return otherPort(info, String(name).trim(), portLabel);
  const full = expandInterface(name);
  if (!full) return { error: `${name || '(blank)'} is not an interface name` };
  const port = info.ports.get(portKey(full));
  if (port) return { ...port, name: full, label: shortInterface(full) };
  if (info.type === 'router') return { role: 'missing', name: full, label: shortInterface(full) };
  // Switch ports that aren't configured stay in VLAN 1 as dynamic access ports.
  return { role: 'access', vlan: '1', name: full, label: shortInterface(full), implicit: true };
}

const CHANNEL_OK = {
  LACP: { active: ['active', 'passive'], passive: ['active'] },
  PAgP: { desirable: ['desirable', 'auto'], auto: ['desirable'] },
  static: { on: ['on'] },
};

function protocolsOn(info, port) {
  if (!port.routing) return [];
  const out = [];
  if (info.protocols.ospf) out.push(`OSPF area ${info.ospfArea}`);
  if (info.protocols.eigrp) out.push(`EIGRP ${info.eigrpAs}`);
  if (info.protocols.rip) out.push('RIPv2');
  return out;
}

// The command that enters a routing protocol's configuration.
const routerCommand = (info, name) => (name === 'OSPF' ? `router ospf ${info.ospfPid}` : name === 'EIGRP' ? `router eigrp ${info.eigrpAs}` : 'router rip');

// Advertising a port's network in a routing protocol, as the neighbor does.
function advertiseFix(info, port, name, peer) {
  if (!port.v4) return [];
  const net = ip.format(port.v4.network);
  const wild = ip.format(ip.wildcardOf(port.v4.prefix));
  if (name === 'OSPF') return [cliFix(info, `router ospf ${info.ospfPid}`, ` network ${net} ${wild} area ${peer.ospfArea}`, ' exit')];
  if (name === 'EIGRP') return [cliFix(info, `router eigrp ${peer.eigrpAs}`, ` network ${net} ${wild}`, ' no auto-summary', ' exit')];
  const cls = ip.addressClass(port.v4.address);
  return [cliFix(info, 'router rip', ' version 2', ` network ${cls.prefix ? ip.format(ip.network(port.v4.address, cls.prefix)) : net}`, ' no auto-summary', ' exit')];
}

// Returns per-link notes, extra warnings per device and lab-wide notes. A note
// can carry fixes (see cliFix in hosts.js): on a link note as note.fix, for a
// device note in fixes under "id|text".
export function checkLab(lab, infos) {
  const byId = new Map(infos.map((info) => [info.id, info]));
  const deviceNotes = new Map(infos.map((info) => [info.id, []]));
  const fixes = new Map();
  const noteFor = (id, text, ...fix) => {
    deviceNotes.get(id).push(text);
    if (fix.length) fixes.set(`${id}|${text}`, fix.flat());
  };
  const general = [];
  const used = new Map();
  const cabled = [];
  const links = lab.links.map((link) => {
    const notes = [];
    const bad = (text, ...fix) => notes.push(fix.flat().length ? { level: 'bad', text, fix: fix.flat() } : { level: 'bad', text });
    const good = (text) => notes.push({ level: 'ok', text });
    const idle = (text) => notes.push({ level: 'idle', text });
    const A = byId.get(link.a);
    const B = byId.get(link.b);
    if (!A || !B) return { notes: [{ level: 'idle', text: 'Pick a device and an interface on each end' }] };
    if (!link.ai.trim() || !link.bi.trim()) return { notes: [{ level: 'idle', text: 'Enter the interface on each end' }] };
    if (A === B) return { notes: [{ level: 'bad', text: 'Both ends are on the same device' }] };
    const a = describePort(A, link.ai);
    const b = describePort(B, link.bi);
    if (a.error || b.error) return { notes: [{ level: 'bad', text: a.error || b.error }] };
    for (const [info, port] of [[A, a], [B, b]]) {
      const key = `${info.id}|${portKey(port.name)}`;
      if (used.has(key)) bad(`${info.hostname} ${port.label} is already used by another link`);
      used.set(key, true);
    }
    const end = (info, port) => `${info.hostname} ${port.label}`;
    for (const [info, port] of [[A, a], [B, b]]) {
      if (port.role === 'missing') bad(`${end(info, port)} isn't configured, so it stays shut down`, portFix(info, port, 'no shutdown'));
      if (port.role === 'unused') bad(`${end(info, port)} is in the unused ports, so it is shut down`, portFix(info, port, 'no shutdown'));
      if (port.role === 'svi') bad(`${port.label} is a VLAN interface, not a port you can plug a cable into`);
      if (port.role === 'tunnel') bad(`${port.label} is a tunnel, not a port you can plug a cable into. Cable the interface it runs over.`);
    }
    if (notes.length) return { notes };
    cabled.push({ A, a, B, b });
    if (otherLinkNotes(A, a, B, b, good, bad, idle, end)) return { notes };

    const l3 = (p) => p.role === 'routed';
    const l2 = (p) => ['access', 'trunk', 'channel'].includes(p.role);
    const isTrunk = (info, p) => p.role === 'trunk' || (p.role === 'channel' && p.chMode !== 'access');
    const vlanOf = (p) => (p.role === 'channel' ? p.vlan : p.vlan) || '1';

    if (l3(a) && l3(b)) {
      if (a.v4 && b.v4) {
        if (a.v4.network !== b.v4.network || a.v4.prefix !== b.v4.prefix) bad(`${end(A, a)} is in ${net4(a.v4)} but ${end(B, b)} is in ${net4(b.v4)}`);
        else if (a.v4.address === b.v4.address) bad(`Both ends use ${ip.format(a.v4.address)}`);
        else good(`IPv4 ${net4(a.v4)}`);
      } else if (a.v4 || b.v4) bad(`Only ${a.v4 ? end(A, a) : end(B, b)} has an IPv4 address`);
      if (a.v6 && b.v6) {
        const sameNet = a.v6.prefix === b.v6.prefix && v6.network(a.v6.address, a.v6.prefix) === v6.network(b.v6.address, b.v6.prefix);
        if (!sameNet) bad(`${end(A, a)} is in ${net6(a.v6)} but ${end(B, b)} is in ${net6(b.v6)}`);
        else if (a.v6.address === b.v6.address && !a.v6.eui) bad(`Both ends use ${v6.compress(a.v6.address)}`);
        else good(`IPv6 ${net6(a.v6)}`);
      }
      const pa = protocolsOn(A, a);
      const pb = protocolsOn(B, b);
      for (const proto of new Set([...pa, ...pb])) {
        const name = proto.split(' ')[0];
        const otherA = pa.find((p) => p.startsWith(name));
        const otherB = pb.find((p) => p.startsWith(name));
        if (otherA && otherB && otherA !== otherB) bad(`${end(A, a)} runs ${otherA} but ${end(B, b)} runs ${otherB}. They won't become neighbors.`);
        else if (!otherA || !otherB) {
          const [L, l, P] = otherA ? [B, b, A] : [A, a, B];
          bad(`${name} runs on ${otherA ? end(A, a) : end(B, b)} but not on ${otherA ? end(B, b) : end(A, a)}`, advertiseFix(L, l, name, P));
        } else {
          const passiveEnd = [[A, a], [B, b]].find(([info, port]) => info.passive.has(portKey(port.name)));
          if (passiveEnd) {
            const [P, p] = passiveEnd;
            bad(`${end(...passiveEnd)} is passive, so no ${name} neighbor forms on this link`, cliFix(P, routerCommand(P, name), ` no passive-interface ${p.label}`, ' exit'));
          }
          else good(`${otherA} on both ends`);
        }
      }
      if (pa.some((p) => p.startsWith('OSPF')) && pb.some((p) => p.startsWith('OSPF'))) {
        const typeOf = (port) => port.ospfNet || (/^Serial/.test(port.name) ? 'point-to-point' : 'broadcast');
        if (typeOf(a) !== typeOf(b)) bad(`OSPF network type: ${end(A, a)} is ${typeOf(a)} but ${end(B, b)} is ${typeOf(b)}. They can reach FULL but routes go missing. Use the same type on both ends.`, portFix(B, b, `ip ospf network ${typeOf(a)}`));
        else if (typeOf(a) === 'broadcast' && a.ospfPriority === 0 && b.ospfPriority === 0) bad('OSPF priority is 0 on both ends, so neither can be the DR and no adjacency forms', portFix(A, a, 'ip ospf priority 1'));
        else if (typeOf(a) === 'point-to-point' && a.ospfNet) good('OSPF point-to-point: no DR election on this link');
      }
      if (A.nat && B.nat && a.nat === 'outside' && b.nat === 'outside') good('NAT outside on both ends');
      if (/^Serial/.test(a.name) && /^Serial/.test(b.name)) {
        if (!a.clock && !b.clock) {
          const [D, dp] = link.dce === link.b ? [B, b] : [A, a];
          bad('Serial link: set a clock rate on the DCE end, the one with the clock icon on the cable in Packet Tracer. Without it the link stays down.', portFix(D, dp, 'clock rate 64000'));
        } else if (a.clock && b.clock) bad('Serial link: both ends have a clock rate. Only the DCE end takes one.', portFix(B, b, 'no clock rate'));
        else good(`Clock rate ${(a.clock || b.clock).toLocaleString('en-US')} bit/s from ${a.clock ? end(A, a) : end(B, b)}`);
      }
      if ((a.ripng || b.ripng) && (a.v6 || b.v6)) {
        if (a.ripng && b.ripng) good('RIPng on both ends');
        else bad(`RIPng runs on ${a.ripng ? end(A, a) : end(B, b)} but not on ${a.ripng ? end(B, b) : end(A, a)}`);
      }
    } else if ((a.role === 'parent' || l3(a)) && l2(b) || (b.role === 'parent' || l3(b)) && l2(a)) {
      const [R, r, S, s] = l2(b) ? [A, a, B, b] : [B, b, A, a];
      if (r.subs) {
        if (!isTrunk(S, s)) bad(`${end(R, r)} has subinterfaces, so ${end(S, s)} must be a trunk${s.implicit ? '. Add it to the trunk ports' : ''}`, portFix(S, s, 'switchport mode trunk'));
        else {
          const missing = r.subs.filter((sub) => !S.vlans.has(sub.vlan)).map((sub) => sub.vlan);
          if (missing.length) bad(`${S.hostname} has no VLAN ${missing.join(', ')}. Add ${missing.length > 1 ? 'them' : 'it'} to its VLAN list.`, cliFix(S, missing.flatMap((v) => [`vlan ${v}`, ' exit'])));
          if (S.native !== '1' && r.subs.some((sub) => sub.vlan === S.native)) bad(`VLAN ${S.native} is ${S.hostname}'s native VLAN, so it crosses the trunk untagged and never reaches ${R.hostname} ${r.label}.${S.native}. Use an unused VLAN as native.`);
          else if (S.native === '1' && r.subs.some((sub) => sub.vlan === '1')) bad(`VLAN 1 is untagged on the trunk. Use another VLAN for ${r.label}.1`);
          if (S.allowed) {
            const allowed = expandVlanList(S.allowed);
            const blocked = r.subs.filter((sub) => allowed && !allowed.has(Number(sub.vlan))).map((sub) => sub.vlan);
            if (blocked.length) bad(`${S.hostname}'s trunk doesn't allow VLAN ${blocked.join(', ')}`, portFix(S, s, `switchport trunk allowed vlan add ${blocked.join(',')}`));
          }
          if (!missing.length) good(`Router on a stick: VLAN ${r.subs.map((sub) => sub.vlan).join(', ')} on a trunk`);
        }
      } else if (isTrunk(S, s)) {
        bad(`${end(S, s)} is a trunk, but ${end(R, r)} has no subinterfaces. Make it an access port, or add subinterfaces such as ${r.label}.10.`, portFix(S, s, 'switchport mode access'));
      } else {
        const vlan = vlanOf(s);
        if (r.v4 && S.mgmt?.vlan === vlan && !ip.contains(r.v4.network, r.v4.prefix, S.mgmt.v4.address)) {
          bad(`${S.hostname}'s management address ${ip.format(S.mgmt.v4.address)} isn't in ${R.hostname} ${r.label}'s subnet ${net4(r.v4)}`);
        } else good(`${R.hostname} ${r.label} is the gateway for VLAN ${vlan} on ${S.hostname}`);
      }
      if (S.features.has('snooping') && (R.pools.length || R.helpers.length) && !s.trusted && !isTrunk(S, s)) {
        bad(`${S.hostname} runs DHCP snooping and ${end(S, s)} isn't trusted, so the DHCP replies from ${R.hostname} are dropped. Add it to the trusted ports.`, portFix(S, s, 'ip dhcp snooping trust'));
      }
      if (s.bpduguard || s.secure) bad(`${end(S, s)} faces a router, but has ${s.bpduguard ? 'BPDU guard' : 'port security'}. That's meant for ports with PCs on them.`, portFix(S, s, s.bpduguard ? 'no spanning-tree bpduguard enable' : 'no switchport port-security'));
    } else if (l2(a) && l2(b)) {
      if (a.role === 'channel' || b.role === 'channel') {
        if (a.role !== 'channel' || b.role !== 'channel') {
          const [ci, cp, oi, op] = a.role === 'channel' ? [A, a, B, b] : [B, b, A, a];
          const mode = CHANNEL_OK[cp.protocol]?.[cp.mode]?.[0];
          bad(`${end(ci, cp)} is in EtherChannel ${cp.channel} but ${end(oi, op)} isn't in a channel`, mode ? portFix(oi, op, `channel-group ${cp.channel} mode ${mode}`) : []);
        } else if (a.protocol !== b.protocol) {
          const mode = CHANNEL_OK[a.protocol]?.[a.mode]?.[0];
          bad(`${end(A, a)} uses ${a.protocol} but ${end(B, b)} uses ${b.protocol}. Both ends need the same protocol.`, mode ? portFix(B, b, `channel-group ${b.channel} mode ${mode}`) : []);
        } else if (!CHANNEL_OK[a.protocol][a.mode]?.includes(b.mode)) {
          bad(`${a.mode} on both ends: neither side starts the negotiation, so the channel stays down. Make one end ${a.protocol === 'LACP' ? 'active' : 'desirable'}.`,
            portFix(A, a, `channel-group ${a.channel} mode ${a.protocol === 'LACP' ? 'active' : 'desirable'}`));
        } else if (a.chMode !== b.chMode) {
          bad(`Port-channel${a.channel} on ${A.hostname} is ${a.chMode} but Port-channel${b.channel} on ${B.hostname} is ${b.chMode}`,
            cliFix(B, `interface port-channel ${b.channel}`, ` switchport mode ${a.chMode}`, ' exit'));
        } else good(`EtherChannel ${a.protocol} ${a.mode}/${b.mode}`);
      }
      const ta = isTrunk(A, a);
      const tb = isTrunk(B, b);
      if (ta && tb) {
        if (A.native !== B.native) bad(`Native VLAN mismatch: ${A.hostname} uses ${A.native}, ${B.hostname} uses ${B.native}`, portFix(B, b, `switchport trunk native vlan ${A.native}`));
        else if (!notes.some((n) => n.level === 'bad')) good(`Trunk, native VLAN ${A.native}`);
      } else if (ta !== tb) {
        const [ti, tp, oi, op] = ta ? [A, a, B, b] : [B, b, A, a];
        const fix = portFix(oi, op, 'switchport mode trunk', ti.native !== '1' ? `switchport trunk native vlan ${ti.native}` : []);
        if (op.implicit) bad(`${end(ti, tp)} is a trunk. Add ${end(oi, op)} to ${oi.hostname}'s trunk ports too.`, fix);
        else bad(`${end(ti, tp)} is a trunk but ${end(oi, op)} is an access port`, fix);
      } else if (vlanOf(a) !== vlanOf(b)) {
        bad(`${end(A, a)} is in VLAN ${vlanOf(a)} but ${end(B, b)} is in VLAN ${vlanOf(b)}. The two VLANs get merged.`, portFix(B, b, `switchport access vlan ${vlanOf(a)}`));
      } else if (!notes.length) good(`Access link in VLAN ${vlanOf(a)}`);
      for (const [info, port, other] of [[A, a, B], [B, b, A]]) {
        if (port.role !== 'access') continue;
        if (port.bpduguard) bad(`${end(info, port)} has BPDU guard, so it shuts down as soon as ${other.hostname} sends BPDUs. Keep BPDU guard to ports with PCs.`, portFix(info, port, 'no spanning-tree bpduguard enable'));
        else if (port.portfast) bad(`${end(info, port)} has PortFast, which skips the loop check. It's meant for ports with PCs, not links to another switch.`, portFix(info, port, 'no spanning-tree portfast'));
        if (port.secure) bad(`${end(info, port)} has port security, but every host behind ${other.hostname} shows up on it and goes over the MAC limit`, portFix(info, port, 'no switchport port-security'));
      }
    } else {
      notes.push({ level: 'idle', text: 'Nothing to compare on this link yet' });
    }
    return { notes };
  });

  // Lab-wide: names and addresses.
  const names = new Map();
  for (const info of infos) {
    const key = info.hostname.toLowerCase();
    if (names.has(key)) general.push(`Two devices are named ${info.hostname}`);
    names.set(key, info);
  }
  const owners = new Map();
  for (const info of infos) {
    for (const entry of info.addresses) {
      const key = entry.info.address;
      const prev = owners.get(key);
      if (prev && prev.info !== info) {
        const text = `${ip.format(key)} is used on both ${prev.info.hostname} ${prev.iface} and ${info.hostname} ${entry.iface}`;
        deviceNotes.get(info.id).push(text);
        deviceNotes.get(prev.info.id).push(text);
      }
      owners.set(key, { info, iface: entry.iface });
    }
  }
  // HSRP: routers in one group share its virtual address.
  const vips = new Map();
  const groups = new Map();
  for (const info of infos) {
    for (const h of info.hsrp || []) {
      vips.set(h.vip, { info, h });
      const key = `${h.network}/${h.prefix}|${h.group}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ info, h });
    }
  }
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const addresses = new Set(members.map((m) => m.h.vip));
    const label = `HSRP group ${members[0].h.group} in ${ip.format(members[0].h.network)}/${members[0].h.prefix}`;
    if (addresses.size > 1) general.push(`${label}: ${members.map((m) => `${m.info.hostname} uses ${ip.format(m.h.vip)}`).join(', ')}. Every router in a group needs the same virtual address.`);
    const top = Math.max(...members.map((m) => m.h.priority));
    const leaders = members.filter((m) => m.h.priority === top);
    if (leaders.length === 1 && !leaders[0].h.preempt && members.length > 1) general.push(`${label}: ${leaders[0].info.hostname} has the highest priority but no preempt, so it only becomes active if it boots first or the other router fails`);
  }
  // Spanning tree: one root per VLAN.
  const roots = new Map();
  for (const info of infos) for (const vlan of info.stp?.root || []) roots.set(vlan, [...(roots.get(vlan) || []), info.hostname]);
  for (const [vlan, names] of roots) if (names.length > 1) general.push(`VLAN ${vlan}: ${names.join(' and ')} are both set as root primary. Make one of them root secondary.`);

  // The lab's password rule, such as a class where every password is cisco or class.
  const allowed = passwordList(lab.allowedPasswords);
  if (allowed.length) {
    const names = allowed.length > 1 ? `${allowed.slice(0, -1).join(', ')} or ${allowed.at(-1)}` : allowed[0];
    for (const info of infos) {
      for (const { label, value } of info.passwords || []) {
        if (passwordAllowed(value, allowed)) continue;
        deviceNotes.get(info.id).push(isHashed(value)
          ? `${label}: the stored hash isn't ${names}. Set it again with an allowed password.`
          : `${label}: "${value}" isn't an allowed password. Use ${names}.`);
      }
    }
  }

  // Tunnels: the far router owns the destination and has a tunnel pointing back.
  for (const info of infos) {
    for (const t of info.tunnels || []) {
      const owner = t.dst !== undefined && owners.get(t.dst);
      if (!owner || owner.info === info) continue;
      const peer = (owner.info.tunnels || []).find((u) => u.dst === t.src && t.src !== undefined);
      const note = (text) => deviceNotes.get(info.id).push(`${t.label}: ${text}`);
      if (!peer) { note(`${owner.info.hostname} owns ${ip.format(t.dst)} but has no tunnel back to ${t.src !== undefined ? ip.format(t.src) : 'this router'}`); continue; }
      if (peer.mode !== t.mode) note(`this end is ${t.mode === 'gre' ? 'GRE' : 'IPv6 over IPv4'} but ${owner.info.hostname} ${peer.label} is ${peer.mode === 'gre' ? 'GRE' : 'IPv6 over IPv4'}. Use the same mode on both ends.`);
      if (t.v4 && peer.v4 && t.v4.network !== peer.v4.network) note(`the inside addresses ${net4(t.v4)} and ${owner.info.hostname}'s ${net4(peer.v4)} are in different subnets`);
      if (t.v6 && peer.v6 && v6.network(t.v6.address, t.v6.prefix) !== v6.network(peer.v6.address, peer.v6.prefix)) note(`the inside addresses ${net6(t.v6)} and ${owner.info.hostname}'s ${net6(peer.v6)} are in different subnets`);
    }
  }

  const hasL3 = infos.some((info) => ['router', 'l3switch', 'wrouter'].includes(info.type));
  for (const info of infos) {
    if (info.gateway !== null && info.gateway !== undefined && hasL3) {
      const owner = owners.get(info.gateway);
      if (!owner && !vips.has(info.gateway)) deviceNotes.get(info.id).push(`Default gateway ${ip.format(info.gateway)} isn't configured on any device in this lab`);
      const standby = owner && (owner.info.hsrp || []).find((h) => h.own === info.gateway);
      if (standby) deviceNotes.get(info.id).push(`Default gateway: ${owner.info.hostname} runs HSRP here. Use the virtual address ${ip.format(standby.vip)} so the gateway survives a router failing.`);
    }
    for (const helper of info.helpers) {
      const owner = owners.get(helper.address);
      if (owner && !owner.info.pools.length) deviceNotes.get(info.id).push(`${helper.iface}: the relay points at ${owner.info.hostname}, which has no DHCP pools`);
      if (owner && owner.info.pools.length) {
        const own = info.ifaces.find((i) => i.label === helper.iface);
        if (own?.v4 && !owner.info.pools.some((p) => p.network === own.v4.network && p.prefix === own.v4.prefix)) {
          deviceNotes.get(info.id).push(`${helper.iface}: ${owner.info.hostname} has no DHCP pool for ${net4(own.v4)}`);
        }
      }
    }
  }
  checkHosts(infos, cabled, owners, noteFor);
  return { links, devices: deviceNotes, general, fixes };
}

function expandVlanList(text) {
  const out = new Set();
  for (const part of text.replace(/\s+/g, '').split(',')) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return null;
    const lo = Number(m[1]);
    const hi = Number(m[2] || m[1]);
    for (let v = lo; v <= hi && v - lo < 4096; v++) out.add(v);
  }
  return out;
}

/* Verification commands */

export function verifyCommands(info, lab, infos) {
  if (info.other) return hostVerify(info, infos);
  const groups = [];
  const add = (title, items) => groups.push({ title, items });
  const byId = new Map(infos.map((i) => [i.id, i]));
  const peers = [];
  for (const link of lab.links) {
    const [self, other, selfIf, otherIf] = link.a === info.id ? [link.a, link.b, link.ai, link.bi] : link.b === info.id ? [link.b, link.a, link.bi, link.ai] : [];
    if (!self || !byId.get(other)) continue;
    const peer = byId.get(other);
    const local = describePort(info, selfIf);
    const remote = describePort(peer, otherIf);
    peers.push({ peer, local, remote });
  }

  const isSwitch = info.type === 'switch';
  add('Interfaces', [
    { cmd: 'show ip interface brief', look: isSwitch
      ? `Ports with a cable show up/up. ${info.mgmt ? `Vlan${info.mgmt.vlan} shows ${ip.format(info.mgmt.v4.address)} and up/up once a port in VLAN ${info.mgmt.vlan} or a trunk is connected.` : ''}`
      : 'Each interface you configured shows its address and up/up. "administratively down" means no shutdown is missing; down/down means no cable or the other end is off.' },
    ...(info.features.has('ipv6') ? [{ cmd: 'show ipv6 interface brief', look: 'Each interface lists its link-local address (FE80::...) and its global address, with [up/up].' }] : []),
  ]);

  if (info.features.has('vlan') || info.features.has('trunk')) {
    const items = [{ cmd: 'show vlan brief', look: `VLANs ${[...info.vlans].filter((v) => v !== '1').join(', ') || '1'} are listed by name with their access ports. Trunk ports don't appear here.` }];
    if (info.features.has('trunk') || info.features.has('etherchannel')) items.push({ cmd: 'show interfaces trunk', look: `Trunk ports show mode on, status trunking and native VLAN ${info.native}. "VLANs allowed and active" should include every VLAN in use.` });
    add('VLANs and trunks', items);
  }
  if (info.features.has('etherchannel')) {
    add('EtherChannel', [
      { cmd: 'show etherchannel summary', look: 'Each Port-channel shows (SU) on a Layer 3 switch or (SU)/(SD) depending on use, with its member ports flagged (P). (D) or (I) on members means the ends did not agree: check modes and that both sides have the same trunk settings.' },
      { cmd: 'show interfaces trunk', look: 'The trunk is listed as Po1 (or your channel number), not as the individual ports.' },
    ]);
  }

  const pingItems = [];
  for (const { peer, local, remote } of peers) {
    if (local.v4 && remote.v4) pingItems.push({ cmd: `ping ${ip.format(remote.v4.address)}`, look: `${peer.hostname} ${remote.label} on the link from ${local.label}. Five ! means it answers; the first dot can be an ARP request timing out.` });
    if (local.v6 && remote.v6 && !remote.v6.eui) pingItems.push({ cmd: `ping ${v6.compress(remote.v6.address)}`, look: `${peer.hostname} ${remote.label} over IPv6.` });
  }
  if (isSwitch && info.gateway !== null && info.gateway !== undefined) pingItems.push({ cmd: `ping ${ip.format(info.gateway)}`, look: 'The default gateway. If this fails, check the management VLAN reaches the router over the trunk.' });
  for (const route of info.routes) {
    if (route.viaAddress !== null && route.viaAddress !== undefined && !route.v6) pingItems.push({ cmd: `ping ${route.via}`, look: `Next hop for ${route.dest}.` });
  }
  if (pingItems.length) add('Reachability', dedupe(pingItems));

  if (!isSwitch) {
    const routeItems = [];
    const remote = [];
    for (const other of infos) {
      if (other === info || other.type === 'switch' || other.other) continue;
      for (const entry of other.addresses) {
        const net = net4(entry.info);
        if (!info.addresses.some((own) => net4(own.info) === net) && !remote.includes(net)) remote.push(net);
      }
    }
    const codes = [];
    if (info.features.has('static')) codes.push('S for static routes');
    if (info.features.has('ospf')) codes.push('O for OSPF');
    if (info.features.has('eigrp')) codes.push('D for EIGRP');
    if (info.features.has('rip')) codes.push('R for RIP');
    routeItems.push({ cmd: 'show ip route', look: `C and L lines for each connected subnet${codes.length ? `, ${codes.join(', ')}` : ''}.${remote.length ? ` Networks on other devices: ${remote.slice(0, 8).join(', ')}${remote.length > 8 ? '…' : ''}.` : ''}${info.routes.some((r) => r.isDefault && !r.v6) ? ' "Gateway of last resort" is set by the default route.' : ''}` });
    if (info.features.has('ipv6')) routeItems.push({ cmd: 'show ipv6 route', look: `C and L entries for each IPv6 interface${info.features.has('ospf3') ? ', O for OSPFv3 routes' : ''}${info.features.has('ripng') ? ', R for RIPng routes' : ''}${info.routes.some((r) => r.v6) ? ', S for static ones' : ''}.` });
    add('Routing table', routeItems);
  }

  const neighbors = (proto) => peers.filter(({ peer, local, remote }) => local.routing && remote.routing && peer.protocols[proto]).map(({ peer, remote }) => `${peer.hostname}${peer.routerId ? ` (${peer.routerId})` : ''} on ${remote.label}`);
  if (info.features.has('ospf')) {
    const list = neighbors('ospf');
    add('OSPF', [
      { cmd: 'show ip ospf neighbor', look: `${list.length ? `Expect ${list.join(', ')}. ` : ''}Each neighbor reaches FULL (FULL/DR or FULL/BDR on Ethernet, FULL/- on serial). Stuck in INIT or EXSTART: check areas, subnets and hello timers.` },
      { cmd: 'show ip protocols', look: `Router ID${info.routerId ? ` ${info.routerId}` : ''}, the networks being advertised and any passive interfaces.` },
    ]);
  }
  if (info.features.has('ospf3')) {
    add('OSPFv3', [
      { cmd: 'show ipv6 ospf neighbor', look: 'Each IPv6 neighbor reaches FULL. The neighbor ID is the other router\'s router ID.' },
      { cmd: 'show ipv6 ospf interface brief', look: 'The interfaces running OSPFv3 and their area.' },
    ]);
  }
  if (info.features.has('ripng')) {
    const on = (info.ifaces || []).filter((i) => i.ripng).map((i) => i.label);
    add('RIPng', [
      { cmd: 'show ipv6 protocols', look: `IPv6 Routing Protocol is "rip ${info.ripngName}", with ${on.length ? on.join(', ') : 'its interfaces'} listed.` },
      { cmd: 'show ipv6 rip', look: `Process ${info.ripngName}, sending updates every 30 seconds on port 521.` },
      { cmd: 'show ipv6 route rip', look: 'R entries for the IPv6 networks of the other RIPng routers. None after a minute: check that the neighbor enables RIPng on the shared link.' },
    ]);
  }
  if (info.tunnels?.length) {
    const t = info.tunnels[0];
    add('Tunnel', [
      { cmd: `show interfaces ${t.label.replace(' ', '')}`, look: `"${t.full} is up, line protocol is up" and "Tunnel source ${t.src !== undefined ? ip.format(t.src) : '…'}, destination ${t.dst !== undefined ? ip.format(t.dst) : '…'}", with the protocol ${t.mode === 'ipv6ip' ? 'IPv6/IP' : 'GRE/IP'}. Line protocol down: the destination isn't reachable over IPv4 yet.` },
      { cmd: t.v6 ? `ping ipv6 ${v6.compress(t.v6.address)}` : 'show ip interface brief', look: t.v6 ? 'Ping this end\'s tunnel address from the router at the other end: replies mean IPv6 crosses the IPv4 network.' : `${t.label} is up/up with its inside address.` },
    ]);
  }
  const serials = (info.ifaces || []).filter((i) => i.clock);
  if (serials.length) {
    add('Serial clock', serials.slice(0, 2).map((i) => ({ cmd: `show controllers ${i.label.replace(/^s/, 'serial ')}`, look: `"DCE V.35, clock rate ${i.clock}". If it says DTE, the clock rate belongs on the router at the other end of the cable.` })));
  }
  if (info.users?.length) {
    add('Local users', [{ cmd: 'show running-config | include username', look: `${info.users.map((u) => `${u.name}${u.privilege !== 1 ? ` at privilege ${u.privilege}` : ''}`).join(', ')}, with the secrets hashed. A user at privilege 15 lands straight at the # prompt.` }]);
  }
  if (info.features.has('eigrp')) {
    const list = neighbors('eigrp');
    add('EIGRP', [
      { cmd: 'show ip eigrp neighbors', look: `${list.length ? `Expect ${list.join(', ')}. ` : ''}Each neighbor's address and interface. No neighbors: check the AS number (${info.eigrpAs}) matches on both routers.` },
      { cmd: 'show ip protocols', look: 'EIGRP with the AS number, the networks and "Automatic Summarization: disabled".' },
    ]);
  }
  if (info.features.has('rip')) {
    add('RIPv2', [
      { cmd: 'show ip protocols', look: 'RIP sending and receiving version 2, the classful networks and passive interfaces.' },
      { cmd: 'show ip route rip', look: 'R routes for the networks the other routers advertise, with [120/hops].' },
    ]);
  }
  if (info.features.has('dhcp')) {
    add('DHCP', [
      { cmd: 'show ip dhcp pool', look: `Pools ${info.pools.map((p) => p.name).join(', ')} with their address range and how many are leased.` },
      { cmd: 'show ip dhcp binding', look: 'One line per PC that got an address. On each PC, go to Desktop, IP Configuration and pick DHCP first.' },
    ]);
  }
  if (info.features.has('relay')) {
    add('DHCP relay', [
      { cmd: `show ip interface ${info.helpers[0].iface}`, look: `"Helper address is ${ip.format(info.helpers[0].address)}". PCs in that subnet should get addresses from the remote pool.` },
    ]);
  }
  if (info.features.has('dhcpv6-stateless') || info.features.has('dhcpv6-stateful')) {
    const items = [{ cmd: 'show ipv6 dhcp pool', look: 'Each pool with its DNS server and domain name, and for stateful pools the address prefix.' }];
    if (info.features.has('dhcpv6-stateful')) items.push({ cmd: 'show ipv6 dhcp binding', look: 'One entry per PC that leased an IPv6 address.' });
    items.push({ cmd: 'show ipv6 interface', look: `${info.features.has('dhcpv6-stateful') ? '"Hosts use DHCP to obtain routable addresses" on stateful interfaces' : ''}${info.features.has('dhcpv6-stateful') && info.features.has('dhcpv6-stateless') ? '; ' : ''}${info.features.has('dhcpv6-stateless') ? '"Hosts use DHCP to obtain other configuration" on stateless ones' : ''}. On PCs, set IPv6 Configuration to Automatic.` });
    add('DHCPv6', items);
  }
  if (info.features.has('nat')) {
    add('NAT', [
      { cmd: 'show ip nat translations', look: `${info.nat.forwards.length ? `Static entries are always there: ${info.nat.forwards.map((f) => f.text).join(', ')}. ` : ''}Dynamic entries only appear after traffic: ping an outside address from an inside PC first. Inside local is the PC, inside global is the public address.` },
      { cmd: 'show ip nat statistics', look: `Outside interfaces: ${info.nat.outside.join(', ') || 'none'}. Inside: ${info.nat.inside.join(', ') || 'none'}. Hits go up as packets are translated.` },
    ]);
  }
  if (info.features.has('acl')) {
    const items = [{ cmd: 'show access-lists', look: `${info.acls.map((a) => a.name).join(', ')} with their rules. The (N matches) counters show which line caught the traffic. Test both what should pass and what should be blocked.` }];
    for (const applied of info.aclApplied.slice(0, 3)) {
      items.push({ cmd: `show ip interface ${shortInterface(applied.full)}`, look: `"${applied.dir === 'in' ? 'Inbound' : 'Outgoing'} access list is ${applied.name}".` });
    }
    add('Access lists', items);
  }
  if (info.features.has('ssh')) {
    const address = info.mgmt?.v4.address ?? info.addresses[0]?.info.address;
    add('SSH', [
      { cmd: 'show ip ssh', look: '"SSH Enabled - version 2.0".' },
      { cmd: `ssh -l ${info.sshUser || 'admin'} ${address !== undefined ? ip.format(address) : '<address>'}`, look: 'Run this from a PC\'s Command Prompt, not on the device. You log in with the SSH username and secret.' },
    ]);
  }
  if (info.features.has('stp') || info.features.has('portfast')) {
    const items = [];
    const firstVlan = [...info.vlans].find((v) => v !== '1') || '1';
    const rootVlans = [...(info.stp?.root || [])];
    items.push({ cmd: `show spanning-tree vlan ${rootVlans[0] || firstVlan}`, look: `${info.stp?.mode === 'rapid-pvst' ? 'Spanning tree enabled protocol rstp. ' : ''}${rootVlans.length ? '"This bridge is the root" for that VLAN, and every port is Desg (designated) FWD.' : 'The Root ID shows which switch won the election. Ports are Root, Desg or Altn (blocking).'}` });
    if (info.features.has('portfast')) items.push({ cmd: 'show spanning-tree summary', look: `${info.stp?.mode === 'rapid-pvst' ? 'Switch is in rapid-pvst mode. ' : ''}PortFast and BPDU guard are configured per port, so "Portfast Default" stays disabled.` });
    if (info.features.has('portfast')) {
      const access = [...info.ports.values()].find((p) => p.role === 'access' && (p.portfast || p.bpduguard));
      if (access) items.push({ cmd: `show running-config interface ${shortInterface(access.name)}`, look: `${access.portfast ? 'spanning-tree portfast' : ''}${access.portfast && access.bpduguard ? ' and ' : ''}${access.bpduguard ? 'spanning-tree bpduguard enable' : ''} are listed. A port shut down by BPDU guard shows err-disabled in show interfaces status.` });
    }
    add('Spanning tree', items);
  }
  if (info.features.has('vtp')) add('VTP', [{ cmd: 'show vtp status', look: `VTP Operating Mode: ${info.vtp.mode[0].toUpperCase()}${info.vtp.mode.slice(1)}${info.vtp.domain ? `, domain ${info.vtp.domain}` : ''}. Server and client switches in one domain show the same configuration revision.` }]);
  if (info.features.has('voice')) {
    const port = [...info.ports.values()].find((p) => p.voice);
    if (port) add('Voice VLAN', [{ cmd: `show interfaces ${shortInterface(port.name)} switchport`, look: `Access Mode VLAN: ${port.vlan}, Voice VLAN: ${port.voice}.` }]);
  }
  if (info.features.has('portsec')) {
    const port = [...info.ports.values()].find((p) => p.secure);
    add('Port security', [
      { cmd: 'show port-security', look: `Each secured port with its maximum (${info.portSecurity.max}), how many addresses it has learned and the action: ${info.portSecurity.violation[0].toUpperCase()}${info.portSecurity.violation.slice(1)}.` },
      ...(port ? [{ cmd: `show port-security interface ${shortInterface(port.name)}`, look: 'Port Security: Enabled, Port Status: Secure-up. Secure-shutdown means a violation shut it: shutdown, then no shutdown the port to bring it back.' }] : []),
      ...(info.portSecurity.sticky ? [{ cmd: 'show port-security address', look: 'The MAC address of each PC that sent traffic, learned as SecureSticky. Ping from the PCs first.' }] : []),
    ]);
  }
  if (info.features.has('snooping')) {
    add('DHCP snooping', [
      { cmd: 'show ip dhcp snooping', look: `Switch DHCP snooping is enabled, on VLAN ${info.snoopVlans.join(', ')}. Trusted ports show yes: they must include the uplinks toward the DHCP server.` },
      { cmd: 'show ip dhcp snooping binding', look: 'One line per PC that got its address over DHCP after snooping was turned on. Renew a PC\'s address to fill it.' },
    ]);
  }
  if (info.features.has('dai')) add('ARP inspection', [{ cmd: 'show ip arp inspection', look: `VLAN ${info.snoopVlans.join(', ')} enabled and active. Dropped counts go up for ARP replies that don't match the DHCP snooping table.` }]);
  if (info.features.has('hsrp')) {
    add('HSRP', [
      { cmd: 'show standby brief', look: `${info.hsrp.map((h) => `${h.iface} group ${h.group}: virtual IP ${ip.format(h.vip)}, priority ${h.priority}${h.preempt ? ' P' : ''}`).join('; ')}. One router is Active, the other Standby. Shut the active interface and the standby takes over within about 10 seconds.` },
    ]);
  }
  if (info.features.has('ospf') && info.ifaces.some((i) => i.ospfNet || i.ospfPriority !== undefined)) {
    const item = info.ifaces.find((i) => i.ospfNet || i.ospfPriority !== undefined);
    add('OSPF interfaces', [{ cmd: `show ip ospf interface ${item.label}`, look: `${item.ospfNet ? 'Network Type POINT_TO_POINT, with no DR or BDR.' : `Priority ${item.ospfPriority}${item.ospfPriority === 0 ? ', so the state is DROTHER' : ''}.`}` }]);
  }
  if (info.routes.some((r) => r.ad > 1)) {
    const floating = info.routes.find((r) => r.ad > 1);
    add('Floating static route', [{ cmd: floating.v6 ? 'show ipv6 route static' : 'show ip route static', look: `The route to ${floating.dest} through ${floating.via} only appears, as [${floating.ad}/0], when the main route is gone. Shut the main link to test it.` }]);
  }
  const services = [];
  if (info.features.has('ntp')) services.push({ cmd: 'show ntp associations', look: `${info.ntp} with a * in front once the clock is synchronized. It can take a minute.` }, { cmd: 'show clock', look: 'The time and date from the NTP server.' });
  if (info.features.has('syslog')) services.push({ cmd: 'show logging', look: `Logging to ${info.syslog}. Shut and re-enable an interface, then look for the message on the syslog server.` });
  if (info.features.has('snmp')) services.push({ cmd: 'show running-config | include snmp', look: 'The snmp-server community lines with RO or RW.' });
  if (info.features.has('cdp')) services.push({ cmd: 'show cdp neighbors', look: `${peers.length ? `${peers.map(({ peer }) => peer.hostname).join(', ')}, ` : ''}each with the local and remote interface.` });
  if (info.features.has('lldp')) services.push({ cmd: 'show lldp neighbors', look: 'The same neighbors as CDP. Both ends must run lldp run.' });
  if (info.features.has('loginblock')) services.push({ cmd: 'show login', look: 'Login blocking is set to 120 seconds after 3 failed attempts within 60 seconds.' });
  if (services.length) add('Services', services);
  add('Saving', [{ cmd: 'show startup-config', look: 'After write memory (or copy running-config startup-config), the saved configuration matches the running one.' }]);
  return groups;
}

function dedupe(items) {
  const seen = new Set();
  return items.filter((item) => (seen.has(item.cmd) ? false : seen.add(item.cmd)));
}
