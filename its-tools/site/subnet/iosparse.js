// Reads "show running-config" output back into a lab device, so an existing
// Packet Tracer device can be edited in the builder.
import * as ip from './ipv4.js';
import { blankDevice, BLANK_ROW, shortInterface, compactPorts, aclKind } from './iosgen.js';
import { matchesMd5 } from './md5crypt.js';

// Cisco type 7 "encryption" is a fixed XOR, so it can be read back.
const XLAT = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
export function decodeType7(hex) {
  if (!/^\d\d([0-9a-f]{2})+$/i.test(hex)) return null;
  const seed = Number(hex.slice(0, 2));
  let out = '';
  for (let i = 2, n = 0; i < hex.length; i += 2, n++) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ XLAT.charCodeAt((seed + n) % XLAT.length));
  }
  return out;
}

const IGNORED = [
  /^version /, /^no service /, /^service (timestamps|config)/, /^boot-/, /^ip cef/, /^no ipv6 cef/, /^ipv6 cef/,
  /^spanning-tree (extend|portfast|loopguard|backbonefast|uplinkfast)/, /^license /, /^ip classless/, /^ip flow-export/, /^ip http/, /^no ip http/, /^end$/,
  /^Building configuration/, /^Current configuration/, /^Last configuration/, /^control-plane/, /^cdp /,
  /^logging (console|buffered|monitor)/, /^no logging/, /^ip ssh (time-out|authentication-retries)/, /^no ip routing/,
  /^\S+[#>]/, /^interface Vlan1$/, /^clock /, /^memory-size/, /^redundancy/, /^ip subnet-zero/,
  /^no ip dhcp snooping information option/, /^vtp version/, /^ntp update-calendar/,
  /^no ip cef/, /^line aux /, /^ptp /, /^spanning-tree mode pvst$/,
];
// Interface lines the reader uses, or defaults that need nothing. Anything
// else under an interface is listed as left out.
const KNOWN_IN_INTERFACE = [
  /^(no )?shutdown$/, /^no ip address$/, /^ip address /, /^description /,
  /^(duplex|speed|mdix|negotiation|media-type|load-interval) /, /^no (cdp enable|mop enabled|keepalive|ip (redirects|unreachables|proxy-arp|route-cache))/,
  /^switchport\b/, /^no switchport$/, /^channel-group /, /^channel-protocol /, /^spanning-tree (portfast|bpduguard enable)/,
  /^ip nat (inside|outside)$/, /^ip helper-address /, /^ip access-group /,
  /^ipv6 address /i, /^ipv6 enable$/, /^ipv6 dhcp server /, /^ipv6 nd (managed|other)-config-flag$/,
  /^ipv6 ospf \d+ area /, /^ip ospf (\d+ area |network point-to-point$|priority )/, /^standby /,
  /^encapsulation dot1q /i, /^ip dhcp snooping (trust|limit rate)/, /^ip arp inspection trust/,
  /^clock rate \d+$/, /^tunnel (source \S+|destination \S+|mode (ipv6ip|gre ip))$/, /^ipv6 rip \S+ enable$/,
];
const LOG_LEVELS = ['emergencies', 'alerts', 'critical', 'errors', 'warnings', 'notifications', 'informational', 'debugging'];

function blocks(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const out = [];
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+$/, '');
    const trimmed = line.trim();
    if (!trimmed || trimmed === '!') { if (!/^\s/.test(line)) current = null; continue; }
    const banner = trimmed.match(/^banner (motd|login|exec) (\^C|\S)(.*)$/);
    if (banner) {
      const delimiter = banner[2];
      let body = banner[3];
      while (!body.includes(delimiter) && i + 1 < lines.length) body += `\n${lines[++i]}`;
      out.push({ head: `banner ${banner[1]}`, body: body.split(delimiter)[0].trim(), children: [] });
      current = null;
      continue;
    }
    if (/^\s/.test(line) && current) current.children.push(trimmed);
    else {
      current = { head: trimmed, children: [] };
      out.push(current);
    }
  }
  return out;
}

const maskPrefix = (mask) => ip.prefixOfMask(ip.parseAddress(mask));

function readPassword(tokens, label, notes, { guesses = [], keepHash = false } = {}) {
  // tokens after "password" or "secret": ["7", "0822455D0A16"] or ["cisco"] or ["5", "$1$..."]
  if (tokens.length >= 2 && tokens[0] === '7') {
    const plain = decodeType7(tokens[1]);
    if (plain !== null) return plain;
  }
  // A type 5 (MD5) hash can't be reversed, but the usual lab passwords can be tried.
  if (tokens.length >= 2 && tokens[0] === '5' && /^\$1\$/.test(tokens[1])) {
    const found = guesses.find((guess) => matchesMd5(tokens[1], guess));
    if (found !== undefined) return found;
    if (keepHash) {
      notes.push(guesses.length
        ? `${label} is stored as a hash of a password other than ${guesses.join(' or ')}, so it was kept as that hash.`
        : `${label} is stored as a hash, so it was kept as that hash.`);
      return `5 ${tokens[1]}`;
    }
  }
  if (tokens.length >= 2 && /^(5|8|9)$/.test(tokens[0])) {
    notes.push(`${label} is stored as a one-way hash, so it can't be read back. Enter it again.`);
    return '';
  }
  return tokens.join(' ');
}

/**
 * Reads a running-config into a lab device. `type` ('router', 'switch' or
 * 'l3switch') skips guessing the device type, when the caller knows it.
 * `passwords` are tried against type 5 (MD5) hashes to read them back.
 */
export function parseRunningConfig(text, { type: knownType, passwords = ['cisco', 'class'] } = {}) {
  const all = blocks(text);
  const notes = [];
  // Type 5 hashes are checked against these; an enable or user secret that
  // matches none is kept as the hash, so the config still rebuilds the same.
  const guesses = passwords.filter(Boolean);
  const secret = { guesses, keepHash: true };
  const password = { guesses };
  if (!all.length) throw new Error('Paste the output of show running-config');
  const heads = all.map((b) => b.head);
  const ifaceBlocks = all.filter((b) => /^interface /.test(b.head));
  if (!ifaceBlocks.length && !heads.some((h) => /^hostname /.test(h))) {
    throw new Error('This doesn\'t look like a running-config: no hostname or interface lines');
  }
  const hasSwitchport = ifaceBlocks.some((b) => b.children.some((c) => /^switchport/.test(c)));
  const switchNames = ifaceBlocks.some((b) => /^interface (FastEthernet0\/\d+|GigabitEthernet1\/0\/\d+)$/.test(b.head)) && ifaceBlocks.length > 8;
  let type = 'router';
  if (heads.includes('ip routing')) type = 'l3switch';
  else if (hasSwitchport || switchNames || heads.some((h) => /^ip default-gateway/.test(h))) type = 'switch';
  if (['router', 'switch', 'l3switch'].includes(knownType)) type = knownType;
  const device = blankDevice(type, '');
  Object.assign(device, {
    enableSecret: '', consolePassword: '', vtyPassword: '', banner: '', encrypt: false, noLookup: false,
    domain: '', sshUser: '', sshSecret: '', dhcpReserve: '0', natMode: 'none', mgmtVlan: '1', model: ifaceBlocks.some((b) => /GigabitEthernet1\/0\//.test(b.head)) ? '3650' : '3560',
  });

  const access = new Map();
  const trunk = [];
  const unused = [];
  const channels = new Map();
  const aclApply = [];
  const aclRules = new Map();
  const v6Pools = new Map();
  const v4Pools = [];
  const excluded = [];
  const routing = { ospfNets: [], eigrpNets: [], ripNets: [] };
  let natAcl = null;
  const unknown = new Set();
  const users = [];
  const ripngOn = new Set();
  const portFlags = new Map();
  const flag = (full, key, value = true) => { const f = portFlags.get(full) || {}; f[key] = value; portFlags.set(full, f); };
  const stpPriorities = [];
  const ospf = { p2p: [], priority: new Map(), byInterface: false };
  const isL2Port = (name) => type !== 'router' && /^(FastEthernet|GigabitEthernet|TenGigabitEthernet)/.test(name);

  for (const block of all) {
    const { head, children } = block;
    const t = head.split(/\s+/);
    if (t[0] === 'hostname') device.hostname = t[1] || '';
    else if (head === 'no ip domain-lookup' || head === 'no ip domain lookup') device.noLookup = true;
    else if (head === 'service password-encryption') device.encrypt = true;
    else if (/^enable secret/.test(head)) device.enableSecret = readPassword(t.slice(2), 'The enable secret', notes, secret);
    else if (/^enable password/.test(head) && !device.enableSecret) device.enableSecret = readPassword(t.slice(2), 'The enable password', notes, password);
    else if (head.startsWith('banner motd')) device.banner = block.body;
    else if (/^ip domain[- ]name /.test(head)) device.domain = t[2];
    else if (t[0] === 'username') {
      const at = t.findIndex((x) => x === 'secret' || x === 'password');
      const privilege = t.includes('privilege') ? t[t.indexOf('privilege') + 1] : '';
      users.push({
        name: t[1],
        privilege: privilege === '1' ? '' : privilege,
        secret: at > 0 ? readPassword(t.slice(at + 1), `${t[1]}'s secret`, notes, t[at] === 'secret' ? secret : password) : '',
      });
    } else if (t[0] === 'ipv6' && t[1] === 'router' && t[2] === 'rip') {
      device.ripng = true;
      device.ripngName = t[3] || 'RIPNG';
    } else if (/^crypto key/.test(head) || /^ip ssh version/.test(head)) { /* implied by SSH */ }
    else if (/^security passwords min-length \d+/.test(head)) device.minLength = t[3];
    else if (/^login block-for /.test(head)) device.loginBlock = true;
    else if (/^service timestamps log/.test(head)) device.timestamps = true;
    else if (t[0] === 'ntp' && t[1] === 'server' && t[2]) device.ntpServer = t[2];
    else if (t[0] === 'logging' && t[1] === 'trap') device.syslogLevel = LOG_LEVELS[Number(t[2])] || t[2] || '';
    else if (t[0] === 'logging' && (t[1] === 'host' ? /^\d/.test(t[2] || '') : /^\d/.test(t[1] || ''))) device.syslogHost = t[1] === 'host' ? t[2] : t[1];
    else if (t[0] === 'snmp-server' && t[1] === 'community' && t[2]) device[(t[3] || 'ro').toLowerCase() === 'rw' ? 'snmpRw' : 'snmpRo'] = t[2];
    else if (head === 'no cdp run') device.noCdp = true;
    else if (head === 'lldp run') device.lldp = true;
    else if (t[0] === 'vtp' && t[1] === 'mode') device.vtpMode = ['server', 'client', 'transparent'].includes(t[2]) ? (t[2] === 'server' ? '' : t[2]) : '';
    else if (t[0] === 'vtp' && t[1] === 'domain') device.vtpDomain = t[2] || '';
    else if (t[0] === 'spanning-tree' && t[1] === 'mode') device.stpMode = t[2] === 'rapid-pvst' ? 'rapid-pvst' : '';
    else if (t[0] === 'spanning-tree' && t[1] === 'vlan') {
      if (t[3] === 'root') device[t[4] === 'secondary' ? 'stpSecondary' : 'stpRoot'] = t[2];
      else if (t[3] === 'priority') stpPriorities.push({ vlans: t[2], value: Number(t[4]) });
    } else if (head === 'ip dhcp snooping') device.snooping = true;
    else if (/^ip dhcp snooping vlan /.test(head)) device.snoopVlans = t[4];
    else if (/^ip arp inspection vlan /.test(head)) { device.dai = true; if (!device.snoopVlans) device.snoopVlans = t[4]; }
    else if (/^line con/.test(head)) {
      for (const c of children) {
        if (c.startsWith('password ')) device.consolePassword = readPassword(c.split(/\s+/).slice(1), 'The console password', notes, password);
        readLineExtras(c);
      }
    } else if (/^line vty/.test(head)) {
      for (const c of children) {
        readLineExtras(c);
        if (c.startsWith('password ')) device.vtyPassword = readPassword(c.split(/\s+/).slice(1), 'The VTY password', notes, password);
        if (/^transport input ssh/.test(c)) device.ssh = true;
        const cls = c.match(/^access-class (\S+) in/);
        if (cls) aclApply.push({ name: cls[1], target: 'vty' });
      }
    } else if (t[0] === 'vlan' && /^\d+$/.test(t[1] || '')) {
      const name = children.find((c) => c.startsWith('name '));
      device.vlans.push({ ...BLANK_ROW.vlans, id: t[1], name: name ? name.slice(5) : '' });
    } else if (t[0] === 'interface') readInterface(block);
    else if (/^ip default-gateway/.test(head)) device.gateway = t[2];
    else if (/^ip dhcp excluded-address/.test(head)) excluded.push({ start: ip.parseAddress(t[3]), end: ip.parseAddress(t[4] || t[3]) });
    else if (/^ip dhcp pool/.test(head)) {
      const pool = { name: t[3] };
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'network' && ct[2]) pool.network = { network: ip.parseAddress(ct[1]), prefix: maskPrefix(ct[2]) };
        if (ct[0] === 'dns-server') device.dns = ct[1];
        if (ct[0] === 'domain-name') device.dhcpDomain = ct[1];
      }
      v4Pools.push(pool);
    } else if (/^ipv6 dhcp pool/.test(head)) {
      const pool = { name: t[3], stateful: false };
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'address' && ct[1] === 'prefix') pool.stateful = true;
        if (ct[0] === 'dns-server') device.dns6 = ct[1];
        if (ct[0] === 'domain-name') device.dhcpDomain = ct[1];
      }
      v6Pools.set(pool.name, pool);
    } else if (/^ip route /.test(head)) {
      try {
        const prefix = maskPrefix(t[3]);
        device.routes.push({ ...BLANK_ROW.routes, dest: `${t[2]}/${prefix}`, via: /^\d/.test(t[4]) ? t[4] : shortInterface(t[4]), ad: /^\d+$/.test(t[5] || '') ? t[5] : '' });
      } catch { unknown.add(head); }
    } else if (/^ipv6 route /.test(head)) {
      device.routes.push({ ...BLANK_ROW.routes, dest: t[2].toLowerCase(), via: /^[A-Z]/.test(t[3]) ? shortInterface(t[3]) : t[3].toLowerCase(), ad: /^\d+$/.test(t[4] || '') ? t[4] : '' });
    } else if (head === 'ipv6 unicast-routing' || head === 'ip routing') { /* set from interfaces */ }
    else if (/^router ospf/.test(head)) {
      device.ospf = true;
      device.ospfPid = t[2];
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'router-id') device.routerId = ct[1];
        if (ct[0] === 'network') { routing.ospfNets.push({ network: ip.parseAddress(ct[1]), wildcard: ip.parseAddress(ct[2]) }); device.ospfArea = ct[4] ?? '0'; }
        if (ct[0] === 'passive-interface') addPassive(ct[1]);
        if (c.startsWith('default-information originate')) device.originate = true;
        if (ct[0] === 'auto-cost' && ct[1] === 'reference-bandwidth') device.ospfRefBw = ct[2];
      }
    } else if (/^ipv6 router ospf/.test(head)) {
      device.ospf3 = true;
      device.ospfPid = t[3];
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'router-id') device.routerId = ct[1];
        if (ct[0] === 'passive-interface') addPassive(ct[1]);
      }
    } else if (/^router rip/.test(head)) {
      device.rip = true;
      // Packet Tracer leaves auto-summary on unless the block says otherwise.
      device.ripAutoSummary = !children.includes('no auto-summary');
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'network') routing.ripNets.push(ip.parseAddress(ct[1]));
        if (ct[0] === 'passive-interface') addPassive(ct[1]);
        if (c.startsWith('default-information originate')) device.originate = true;
        if (c === 'version 1' || (ct[0] === 'version' && ct[1] !== '2')) notes.push('RIP was version 1. The builder writes version 2.');
      }
    } else if (/^router eigrp/.test(head)) {
      device.eigrp = true;
      device.eigrpAs = t[2];
      for (const c of children) {
        const ct = c.split(/\s+/);
        if (ct[0] === 'network') routing.eigrpNets.push({ network: ip.parseAddress(ct[1]), wildcard: ct[2] ? ip.parseAddress(ct[2]) : null });
        if (ct[0] === 'passive-interface') addPassive(ct[1]);
        if (c === 'eigrp router-id' || ct[1] === 'router-id') device.routerId = ct[2] || device.routerId;
        if (c.startsWith('redistribute static')) device.originate = true;
      }
    } else if (/^ip nat pool /.test(head)) {
      device.natPoolName = t[3];
      device.natPoolStart = t[4];
      device.natPoolEnd = t[5];
      device.natPoolPrefix = t[6] === 'netmask' ? `/${maskPrefix(t[7])}` : `/${t[7]}`;
    } else if (/^ip nat inside source list /.test(head)) {
      natAcl = t[5];
      device.natAcl = t[5];
      device.natMode = t[6] === 'pool' ? 'pool' : 'interface';
      device.natOverload = t.includes('overload');
    } else if (/^ip nat inside source static /.test(head)) {
      if (t[5] === 'tcp' || t[5] === 'udp') {
        device.forwards.push({ ...BLANK_ROW.forwards, proto: t[5], local: t[6], localPort: t[7], global: t[8] === 'interface' ? '' : t[8], globalPort: t[8] === 'interface' ? t[10] : t[9] });
      } else {
        device.forwards.push({ ...BLANK_ROW.forwards, proto: 'static', local: t[5], global: t[6] });
      }
    } else if (/^access-list \d+ /.test(head)) {
      const rule = head.replace(/^access-list \d+\s+/, '');
      if (!aclRules.has(t[1])) aclRules.set(t[1], { kind: aclKind(t[1]) === 'standard' ? 'standard' : 'extended', rules: [] });
      aclRules.get(t[1]).rules.push(rule);
    } else if (/^ip access-list (standard|extended) /.test(head)) {
      aclRules.set(t[3], { kind: t[2], rules: children.map((c) => c.replace(/^\d+\s+/, '')) });
    } else if (!IGNORED.some((re) => re.test(head))) unknown.add(head.length > 60 ? `${head.slice(0, 57)}…` : head);
  }

  function readLineExtras(c) {
    const timeout = c.match(/^exec-timeout (\d+)/);
    if (timeout) device.execTimeout = timeout[1];
    if (c === 'logging synchronous') device.logSync = true;
  }

  function addPassive(name) {
    const short = shortInterface(name);
    const list = device.passive ? device.passive.split(/,\s*/) : [];
    if (!list.includes(short)) list.push(short);
    device.passive = list.join(', ');
  }

  function readInterface({ head, children }) {
    const full = head.slice('interface '.length).trim();
    const has = (re) => children.some((c) => re.test(c));
    const get = (re) => children.map((c) => c.match(re)).find(Boolean);
    const shutdown = children.includes('shutdown');
    const tunnel = /^Tunnel\d+$/.test(full);
    for (const c of children) {
      // Packet Tracer lists the default 1476-byte MTU on every tunnel.
      if (tunnel && c === 'mtu 1476') continue;
      if (!KNOWN_IN_INTERFACE.some((re) => re.test(c))) unknown.add(`${shortInterface(full)}: ${c.length > 50 ? `${c.slice(0, 47)}…` : c}`);
    }
    if (/^Port-channel\d+$/.test(full)) {
      const id = full.slice('Port-channel'.length);
      const ch = channels.get(id) || { ...BLANK_ROW.channels, id, ports: [] };
      if (has(/^switchport mode access/) || get(/^switchport access vlan (\d+)/)) { ch.mode = 'access'; ch.vlan = get(/^switchport access vlan (\d+)/)?.[1] || '1'; }
      else readTrunkSettings(children);
      channels.set(id, ch);
      return;
    }
    const group = get(/^channel-group (\d+) mode (\S+)/);
    if (group && type !== 'router') {
      const ch = channels.get(group[1]) || { ...BLANK_ROW.channels, id: group[1], ports: [] };
      ch.ports.push(full);
      ch.protocol = { active: 'lacp-active', passive: 'lacp-passive', desirable: 'pagp-desirable', auto: 'pagp-auto', on: 'on' }[group[2]] || 'lacp-active';
      channels.set(group[1], ch);
      if (has(/^switchport mode trunk/)) readTrunkSettings(children);
      return;
    }
    if (isL2Port(full) && has(/^ip dhcp snooping trust/) && !has(/^switchport mode trunk/)) flag(full, 'trusted');
    const routed = type === 'router' || /^(Vlan|Loopback)/.test(full) || has(/^no switchport/);
    if (!routed && isL2Port(full)) {
      if (has(/^switchport mode trunk/)) { trunk.push(full); readTrunkSettings(children); return; }
      const vlan = get(/^switchport access vlan (\d+)/)?.[1];
      if (vlan) {
        if (!access.has(vlan)) access.set(vlan, []);
        access.get(vlan).push(full);
        if (has(/^spanning-tree portfast$/) || has(/^spanning-tree portfast edge$/)) flag(full, 'portfast');
        if (has(/^spanning-tree bpduguard enable/)) flag(full, 'bpduguard');
        if (has(/^switchport port-security$/)) {
          flag(full, 'secure');
          const max = get(/^switchport port-security maximum (\d+)/);
          if (max) device.psMax = max[1];
          device.psSticky = has(/^switchport port-security mac-address sticky$/);
          const violation = get(/^switchport port-security violation (\S+)/);
          device.psViolation = violation ? violation[1] : 'shutdown';
        }
        const voice = get(/^switchport voice vlan (\d+)/);
        if (voice) flag(full, 'voice', voice[1]);
        const rate = get(/^ip dhcp snooping limit rate (\d+)/);
        if (rate) device.snoopRate = rate[1];
        if (has(/^ip dhcp snooping trust/)) flag(full, 'trusted');
        return;
      }
      if (shutdown) unused.push(full);
      return;
    }
    const v4 = get(/^ip address (\S+) (\S+)$/);
    const v4dhcp = has(/^ip address dhcp/);
    if (type === 'switch' && /^Vlan\d+$/.test(full)) {
      if (v4) {
        device.mgmtVlan = full.slice(4);
        device.mgmtIp = `${v4[1]}/${maskPrefix(v4[2])}`;
      }
      return;
    }
    const v6s = children.map((c) => c.match(/^ipv6 address (\S+?)(?:\s+(eui-64|link-local))?$/i)).filter(Boolean);
    const desc = get(/^description (.+)$/)?.[1] || '';
    const sub = /\.\d+$/.test(full);
    if (!v4 && !v4dhcp && !v6s.length && !desc && !sub && !tunnel) return;
    const row = { ...BLANK_ROW.interfaces, name: shortInterface(full), desc };
    const clock = get(/^clock rate (\d+)$/);
    if (clock) row.clock = clock[1];
    if (tunnel) {
      row.tunSrc = shortInterface(get(/^tunnel source (\S+)$/)?.[1] || '');
      row.tunDst = get(/^tunnel destination (\S+)$/)?.[1] || '';
      row.tunMode = has(/^tunnel mode ipv6ip$/) ? 'ipv6ip' : 'gre';
    }
    const ripng = get(/^ipv6 rip (\S+) enable$/);
    if (ripng) {
      device.ripng = true;
      device.ripngName = ripng[1];
      ripngOn.add(row.name);
    }
    if (v4) row.v4 = `${v4[1]}/${maskPrefix(v4[2])}`;
    if (v4dhcp) row.v4 = 'dhcp';
    for (const m of v6s) {
      if (m[1].toLowerCase() === 'autoconfig' || m[1].toLowerCase() === 'dhcp') row.v6 = m[1].toLowerCase();
      else if (m[2]?.toLowerCase() === 'link-local') row.ll = m[1].toLowerCase();
      else row.v6 = `${m[1].toLowerCase()}${m[2] ? ' eui-64' : ''}`;
    }
    const nat = get(/^ip nat (inside|outside)/);
    if (nat) row.nat = nat[1];
    const helper = get(/^ip helper-address (\S+)/);
    if (helper) row.helper = helper[1];
    for (const c of children) {
      const group = c.match(/^ip access-group (\S+) (in|out)/);
      if (group) aclApply.push({ name: group[1], target: `${shortInterface(full)} ${group[2]}` });
    }
    const server = get(/^ipv6 dhcp server (\S+)/);
    if (server) row.v6pool = server[1];
    if (has(/^ipv6 nd managed-config-flag/)) row.v6mode = 'stateful';
    else if (has(/^ipv6 nd other-config-flag/)) row.v6mode = 'stateless';
    const ospf3 = get(/^ipv6 ospf (\d+) area (\S+)/);
    if (ospf3) device.ospfArea = ospf3[2];
    const ospfIf = get(/^ip ospf (\d+) area (\S+)/);
    if (ospfIf) {
      device.ospf = true;
      device.ospfPid = ospfIf[1];
      device.ospfArea = ospfIf[2];
      ospf.byInterface = true;
      if (v4) ospf.covered = [...(ospf.covered || []), row.name];
    }
    if (has(/^ip ospf network point-to-point/)) ospf.p2p.push(row.name);
    const priority = get(/^ip ospf priority (\d+)/);
    if (priority) ospf.priority.set(row.name, priority[1]);
    if (has(/^standby version 2/)) device.hsrpV2 = true;
    const standby = new Map();
    for (const c of children) {
      const m = c.match(/^standby (?:(\d+) )?(ip|priority|preempt)\s*(\S*)/);
      if (!m) continue;
      const group = m[1] ?? '0';
      const h = standby.get(group) || { ...BLANK_ROW.hsrp, iface: row.name, group, preempt: false };
      if (m[2] === 'ip') h.vip = m[3];
      if (m[2] === 'priority') h.priority = m[3] === '100' ? '' : m[3];
      if (m[2] === 'preempt') h.preempt = true;
      standby.set(group, h);
    }
    device.hsrp.push(...standby.values());
    device.interfaces.push(row);
  }

  function readTrunkSettings(children) {
    const native = children.map((c) => c.match(/^switchport trunk native vlan (\d+)/)).find(Boolean);
    if (native) device.native = native[1];
    const allowed = children.map((c) => c.match(/^switchport trunk allowed vlan (\S+)/)).find(Boolean);
    if (allowed) device.allowed = allowed[1];
    if (children.includes('switchport nonegotiate')) device.nonegotiate = true;
  }

  /* Put the pieces together. */
  const accessPorts = [...access.values()].flat();
  for (const vlan of device.vlans) {
    if (access.has(vlan.id)) { vlan.ports = compactPorts(access.get(vlan.id)); access.delete(vlan.id); }
  }
  for (const [id, ports] of access) device.vlans.push({ ...BLANK_ROW.vlans, id, ports: compactPorts(ports) });
  device.vlans.sort((a, b) => Number(a.id) - Number(b.id));
  // Access port settings: the builder puts them on every access port, or on a list.
  const flagged = (key) => accessPorts.filter((p) => portFlags.get(p)?.[key]);
  const allOrList = (key) => {
    const ports = flagged(key);
    return { any: ports.length > 0, list: ports.length === accessPorts.length ? '' : compactPorts(ports) };
  };
  for (const key of ['portfast', 'bpduguard']) {
    const { any, list } = allOrList(key);
    device[key] = any;
    if (any && list) notes.push(`${key === 'portfast' ? 'PortFast' : 'BPDU guard'} was on ${list} only. The builder puts it on every access port.`);
  }
  const secure = allOrList('secure');
  device.portSecurity = secure.any;
  device.psPorts = secure.list;
  const voices = flagged('voice');
  if (voices.length) {
    device.voiceVlan = portFlags.get(voices[0]).voice;
    device.voicePorts = voices.length === accessPorts.length ? '' : compactPorts(voices);
  }
  const trusted = [...portFlags].filter(([, f]) => f.trusted).map(([p]) => p);
  device.snoopTrust = compactPorts(trusted);
  if (stpPriorities.length) {
    for (const { vlans, value } of stpPriorities) {
      if (value === 24576 && !device.stpRoot) device.stpRoot = vlans;
      else if (value === 28672 && !device.stpSecondary) device.stpSecondary = vlans;
      else if (!device.stpPriority) { device.stpPriority = String(value); device.stpPriorityVlans = vlans; }
      else notes.push(`Spanning tree priority ${value} for VLAN ${vlans} was left out: the builder takes one priority setting.`);
    }
  }
  if (ospf.byInterface) device.ospfStyle = 'interface';
  device.ospfP2p = ospf.p2p.join(', ');
  if (ospf.priority.size) {
    const values = [...new Set(ospf.priority.values())];
    device.ospfPriority = values[0];
    device.ospfPriorityOn = [...ospf.priority].filter(([, v]) => v === values[0]).map(([n]) => n).join(', ');
    if (values.length > 1) notes.push(`OSPF priorities differ between interfaces. The builder keeps priority ${values[0]} on ${device.ospfPriorityOn}.`);
  }
  device.trunk = compactPorts(trunk);
  device.unused = compactPorts(unused);
  device.channels = [...channels.values()].map((ch) => ({ ...ch, ports: compactPorts(ch.ports) }));

  // DHCP pools mark the interface whose subnet they serve.
  for (const pool of v4Pools) {
    if (!pool.network) continue;
    const row = device.interfaces.find((r) => {
      if (!r.v4 || r.v4 === 'dhcp') return false;
      const { address, prefix } = ip.parseCidr(r.v4);
      return prefix === pool.network.prefix && ip.network(address, prefix) === pool.network.network;
    });
    if (row) {
      row.dhcp = true;
      const { address, prefix } = ip.parseCidr(row.v4);
      const first = ip.network(address, prefix) + 1;
      const range = excluded.find((e) => e.start === first);
      if (range) device.dhcpReserve = String(Math.max(Number(device.dhcpReserve), range.end - range.start + 1));
    } else notes.push(`DHCP pool ${pool.name} serves a subnet that isn't on any interface here, so it was left out.`);
  }
  for (const row of device.interfaces) {
    if (row.v6pool && !v6Pools.has(row.v6pool)) row.v6mode = 'slaac';
    if (row.v6pool && v6Pools.get(row.v6pool)?.stateful) row.v6mode = 'stateful';
    delete row.v6pool;
  }

  // Network statements that don't cover an interface mean it was left out on purpose.
  const v4Rows = device.interfaces.filter((r) => r.v4 && r.v4 !== 'dhcp').map((r) => ({ r, ...ip.parseCidr(r.v4) }));
  const coveredBy = (nets, row) => nets.some(({ network, wildcard }) => ((row.address & ~(wildcard ?? 0)) >>> 0) === network);
  const leftOut = new Set();
  if (device.ospf && ospf.byInterface) for (const row of v4Rows) { if (!(ospf.covered || []).includes(row.r.name)) leftOut.add(row.r.name); }
  else if (device.ospf) for (const row of v4Rows) if (!coveredBy(routing.ospfNets, row)) leftOut.add(row.r.name);
  if (device.eigrp) {
    for (const row of v4Rows) {
      const nets = routing.eigrpNets.map((n) => ({ network: n.network, wildcard: n.wildcard ?? ip.wildcardOf(ip.addressClass(n.network).prefix ?? 32) }));
      if (!coveredBy(nets, row)) leftOut.add(row.r.name);
    }
  }
  if (device.rip) {
    for (const row of v4Rows) {
      const cls = ip.addressClass(row.address).prefix ?? 32;
      if (!routing.ripNets.includes(ip.network(row.address, cls))) leftOut.add(row.r.name);
    }
  }
  // RIPng is enabled per interface: an IPv6-only interface without it was left out.
  if (device.ripng) {
    const v4Protocol = device.ospf || device.eigrp || device.rip;
    for (const row of device.interfaces) {
      if ((row.v6 || row.ll) && !ripngOn.has(row.name) && !(row.v4 && v4Protocol && !leftOut.has(row.name))) leftOut.add(row.name);
    }
  }
  device.exclude = [...leftOut].join(', ');

  // With SSH on, the first plain user is the SSH login; the rest are extra accounts.
  const sshIndex = device.ssh ? users.findIndex((u) => !u.privilege) : -1;
  if (sshIndex >= 0) {
    device.sshUser = users[sshIndex].name;
    device.sshSecret = users[sshIndex].secret;
    users.splice(sshIndex, 1);
  }
  device.users = users;

  // ACLs: drop the one NAT generated from the inside networks, keep the rest.
  const insideNets = v4Rows.filter((row) => row.r.nat === 'inside').map((row) => `${ip.format(ip.network(row.address, row.prefix))} ${ip.format(ip.wildcardOf(row.prefix))}`);
  for (const [name, acl] of aclRules) {
    const plain = acl.rules.filter((r) => !/^remark/.test(r));
    if (name === natAcl && plain.every((r) => insideNets.includes(r.replace(/^permit\s+/, ''))) && plain.length === insideNets.length) continue;
    device.acls.push({
      ...BLANK_ROW.acls,
      name,
      kind: acl.kind,
      rules: acl.rules.join('\n'),
      apply: aclApply.filter((a) => a.name === name).map((a) => a.target).join(', '),
    });
  }
  if (natAcl && !aclRules.has(natAcl)) notes.push(`NAT refers to ACL ${natAcl}, which isn't in the pasted config. The builder will list the inside networks in it.`);

  // Forwards on the outside interface's own address are written without it, so they follow the interface.
  const outside = device.interfaces.find((r) => r.nat === 'outside' && r.v4 && r.v4 !== 'dhcp');
  if (outside) {
    const own = outside.v4.split('/')[0];
    for (const fwd of device.forwards) if (fwd.global === own && fwd.proto !== 'static') fwd.global = '';
  }
  if (device.natMode === 'none' && device.forwards.length === 0) for (const row of device.interfaces) row.nat = 'none';

  if (!device.hostname) notes.push('No hostname found; give the device a name.');
  if (unknown.size) notes.push(`Not covered by the builder, so left out: ${[...unknown].slice(0, 6).join('; ')}${unknown.size > 6 ? ` and ${unknown.size - 6} more` : ''}.`);
  return { device, notes };
}

