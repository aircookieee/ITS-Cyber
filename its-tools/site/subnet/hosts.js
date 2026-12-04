// The Packet Tracer devices that aren't set up with IOS commands: PCs,
// laptops, servers, printers, tablets, IP phones, hubs, access points,
// wireless routers, firewalls and clouds. Each gets the steps to follow in
// its own Packet Tracer windows instead of a configuration, plus the checks
// that tie it to the rest of the lab. Pure functions, no DOM.
import * as ip from './ipv4.js';
import * as v6 from './ipv6.js';

/** Devices with an IP configuration of their own. */
export const HOST_TYPES = ['pc', 'laptop', 'server', 'printer', 'mobile'];
/** Devices that join a Wi-Fi network, and the ones that offer one. */
export const WIFI_CLIENTS = ['laptop', 'mobile'];
export const WIFI_SOURCES = ['ap', 'wrouter'];
// Devices that pass frames on as they are: a hub repeats them, an access
// point bridges Wi-Fi to its cable, an IP phone has a small switch for the PC
// behind it.
const RELAYS = ['hub', 'ap', 'phone'];

const SECURITY = { open: 'Disabled', wep: 'WEP', wpa2: 'WPA2-PSK', wpa2e: 'WPA2' };
const row = (label, value) => `${label.padEnd(22)}${value}`;

/*
 * Fixes for the lab checks: what to type or set on one device. cli is false
 * for settings made in a device's own windows (PCs, servers, wireless).
 */
export const cliFix = (info, ...lines) => ({ id: info.id, name: info.hostname, cli: true, lines: lines.flat() });
export const portFix = (info, port, ...lines) => cliFix(info, `interface ${port.label}`, ...lines.flat().map((line) => ` ${line}`), ' exit');
export const guiFix = (info, ...lines) => ({ id: info.id, name: info.hostname, cli: false, lines: lines.flat() });
const net4 = (d) => `${ip.format(d.network)}/${d.prefix}`;

function parseHost4(text, label, warn) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  try {
    const { address, prefix } = ip.parseCidr(value);
    if (prefix === null) { warn(`${label}: add the prefix or mask, such as ${value}/24`); return null; }
    const d = ip.describe(address, prefix);
    if (d.isNetworkAddress) { warn(`${label}: ${ip.format(address)} is the network address of ${net4(d)}. Use a host address.`); return null; }
    if (d.isBroadcastAddress) { warn(`${label}: ${ip.format(address)} is the broadcast address of ${net4(d)}. Use a host address.`); return null; }
    return d;
  } catch (error) {
    warn(`${label}: ${error.message}`);
    return null;
  }
}

function parseAddress4(text, label, warn) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  try { return ip.parseAddress(value); } catch (error) { warn(`${label}: ${error.message}`); return null; }
}

function parseAddress6(text, label, warn) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  try { return v6.parseAddress(value); } catch (error) { warn(`${label}: ${error.message}`); return null; }
}

/**
 * The Wi-Fi settings of a client or an access point, checked. WPA2
 * Enterprise (wpa2e) logs each user in through a RADIUS server: the access
 * point names the server and its shared secret, the client a user and password.
 */
function wifiOf(d, warn, source) {
  const ssid = String(d.ssid ?? '').trim();
  if (!ssid) return null;
  const security = d.wifiSecurity in SECURITY ? d.wifiSecurity : 'wpa2';
  const key = String(d.wifiKey ?? '').trim();
  if (ssid.length > 32) warn('SSID: at most 32 characters');
  if (security === 'wpa2' && (key.length < 8 || key.length > 63)) warn('Wi-Fi password: WPA2 needs 8 to 63 characters');
  if (security === 'wep' && !/^[0-9a-f]{10}$/i.test(key)) warn('Wi-Fi password: a WEP key is 10 hexadecimal digits, such as 0123456789');
  const out = { ssid, security, key: ['wpa2', 'wep'].includes(security) ? key : '' };
  if (security === 'wpa2e') {
    if (source) {
      out.radius = parseAddress4(d.radiusServer, 'RADIUS server', warn);
      out.secret = String(d.radiusSecret ?? '').trim();
      if (out.radius === null && !String(d.radiusServer ?? '').trim()) warn('RADIUS server: enter the address of the server that checks the users');
      if (!out.secret) warn('RADIUS secret: enter the key shared with the RADIUS server');
    } else {
      out.user = String(d.eapUser ?? '').trim();
      out.password = String(d.eapPassword ?? '').trim();
      if (!out.user || !out.password) warn('Wi-Fi user: WPA2 Enterprise logs in with a user ID and password from the RADIUS server');
    }
  }
  return out;
}

function wifiRows(wifi, L) {
  L.push(row('SSID', wifi.ssid), row('Authentication', SECURITY[wifi.security]));
  if (wifi.security === 'wpa2') L.push(row('PSK Pass Phrase', wifi.key), row('Encryption Type', 'AES'));
  if (wifi.security === 'wep') L.push(row('WEP Key', wifi.key));
  if (wifi.security === 'wpa2e') {
    if (wifi.radius !== undefined) {
      if (wifi.radius !== null) L.push(row('IP Address', ip.format(wifi.radius)));
      L.push(row('Shared Secret', wifi.secret));
    } else L.push(row('User ID', wifi.user), row('Password', wifi.password));
    L.push(row('Encryption Type', 'AES'));
  }
}

/**
 * Builds a device that isn't set up with IOS commands. Returns the same
 * summary analyze() makes for a router, so the lab checks treat both alike.
 */
export function analyzeOther(d) {
  const warnings = [];
  const warn = (text) => warnings.push(text);
  const L = [];
  const type = d.type;
  const info = {
    id: d.id,
    hostname: d.hostname.trim() || '(no name)',
    type,
    other: true,
    ports: new Map(),
    addresses: [],
    vlans: new Set(),
    pools: [],
    pools6: [],
    helpers: [],
    routes: [],
    features: new Set(),
    protocols: {},
    passive: new Set(),
    excluded: new Set(),
    hsrp: [],
    tunnels: [],
    ifaces: [],
    passwords: [],
    acls: [],
    aclApplied: [],
    nat: null,
    mgmt: null,
    gateway: null,
    native: '1',
    allowed: '',
    dhcp: false,
    v4: null,
    v6: null,
    gateway6: null,
    dns: null,
    wifi: null,
    records: [],
    lan: null,
    wan: null,
  };
  if (!d.hostname.trim()) warn('Name: give the device a name, such as PC1');

  if (HOST_TYPES.includes(type)) {
    const wireless = type === 'mobile' || (type === 'laptop' && String(d.ssid ?? '').trim());
    const nic = wireless ? 'Wireless0' : 'FastEthernet0';
    info.nic = nic;
    if (WIFI_CLIENTS.includes(type)) {
      info.wifi = wifiOf(d, warn);
      if (type === 'mobile' && !info.wifi) warn('SSID: a tablet only connects over Wi-Fi. Enter the network name of an access point or wireless router.');
    }

    // IPv4
    info.dhcp = d.ipMode === 'dhcp';
    if (!info.dhcp) {
      info.v4 = parseHost4(d.ipv4, 'IPv4 address', warn);
      if (!String(d.ipv4 ?? '').trim() && d.ip6Mode !== 'static' && d.ip6Mode !== 'auto') warn('IPv4 address: enter one such as 192.168.10.10/24, or choose DHCP');
      info.gateway = parseAddress4(d.gateway, 'Default gateway', warn);
      if (info.v4 && info.gateway !== null) {
        if (info.gateway === info.v4.address) warn('Default gateway: it is the device\'s own address. Use the router\'s address on this network.');
        else if (!ip.contains(info.v4.network, info.v4.prefix, info.gateway)) warn(`Default gateway: ${ip.format(info.gateway)} isn't in ${net4(info.v4)}, so the device can't reach it`);
      }
      info.dns = parseAddress4(d.dns, 'DNS server', warn);
      if (info.v4) info.addresses.push({ iface: nic, full: nic, info: info.v4 });
    }
    // IPv6
    const mode6 = ['auto', 'static'].includes(d.ip6Mode) ? d.ip6Mode : 'off';
    if (mode6 === 'static') {
      const text = String(d.ipv6 ?? '').trim();
      if (!text) warn('IPv6 address: enter one such as 2001:db8:acad:10::10/64, or choose Automatic');
      else {
        try {
          const { address, prefix } = v6.parseCidr(text, { requirePrefix: true });
          info.v6 = { address, prefix };
        } catch (error) { warn(`IPv6 address: ${error.message}`); }
      }
      info.gateway6 = parseAddress6(d.gateway6, 'IPv6 gateway', warn);
      if (text && info.gateway6 === null) warn('IPv6 gateway: enter the router\'s link-local address, such as fe80::1');
    }

    const printer = type === 'printer';
    if (type === 'laptop' && info.wifi) {
      L.push('! Physical: turn the laptop off, drag its Ethernet card out, put in the WPC300N wireless card and turn it on again');
    }
    if (info.wifi) {
      L.push(`! Config > ${nic}`);
      wifiRows(info.wifi, L);
      L.push('!');
    }
    if (printer) {
      L.push('! Config > Settings');
      L.push(row('Gateway/DNS', info.dhcp ? 'DHCP' : 'Static'));
      if (!info.dhcp) {
        if (info.gateway !== null) L.push(row('Default Gateway', ip.format(info.gateway)));
        if (info.dns !== null) L.push(row('DNS Server', ip.format(info.dns)));
      }
      L.push('!', `! Config > ${nic}`);
    } else {
      L.push('! Desktop > IP Configuration');
    }
    L.push(row(printer ? 'IP Configuration' : 'IPv4 Configuration', info.dhcp ? 'DHCP' : 'Static'));
    if (!info.dhcp) {
      if (info.v4) L.push(row('IPv4 Address', ip.format(info.v4.address)), row('Subnet Mask', ip.format(info.v4.mask)));
      if (!printer && info.gateway !== null) L.push(row('Default Gateway', ip.format(info.gateway)));
      if (!printer && info.dns !== null) L.push(row('DNS Server', ip.format(info.dns)));
    } else {
      L.push('! Wait for "DHCP request successful" and the address it leased');
    }
    if (mode6 !== 'off') {
      L.push('!', row('IPv6 Configuration', mode6 === 'auto' ? 'Automatic' : 'Static'));
      if (mode6 === 'static') {
        if (info.v6) L.push(row('IPv6 Address', `${v6.compress(info.v6.address)} / ${info.v6.prefix}`));
        if (info.gateway6 !== null) L.push(row('IPv6 Gateway', v6.compress(info.gateway6)));
      } else {
        L.push('! The address comes from the router\'s RA (SLAAC), or from DHCPv6 if the router says so');
      }
      const dns6 = String(d.dns6 ?? '').trim();
      if (dns6 && !printer) {
        const value = parseAddress6(dns6, 'IPv6 DNS server', warn);
        if (value !== null) L.push(row('IPv6 DNS Server', v6.compress(value)));
      }
    }
    if (info.v6) info.features.add('ipv6');

    // Server services
    if (type === 'server') {
      const pools = (d.srvPools || []).filter((p) => Object.values(p).some((v) => String(v).trim()));
      if (pools.length) {
        L.push('!', '! Services > DHCP', row('Interface', nic), row('Service', 'On'));
        const names = new Set();
        for (const [i, p] of pools.entries()) {
          const label = `DHCP pool ${p.name.trim() || i + 1}`;
          const name = p.name.trim() || (i === 0 ? 'serverPool' : `pool${i + 1}`);
          if (names.has(name.toLowerCase())) warn(`${label}: two pools can't share a name`);
          names.add(name.toLowerCase());
          const start = parseHost4(p.start, `${label}, first address`, warn);
          if (!String(p.start).trim()) warn(`${label}: enter the first address to lease, such as 192.168.10.100/24`);
          const gw = parseAddress4(p.gateway, `${label}, default gateway`, warn);
          const dns = parseAddress4(p.dns, `${label}, DNS server`, warn);
          const max = String(p.max).trim() ? Number(p.max) : 50;
          if (!Number.isInteger(max) || max < 1) warn(`${label}: the number of users is a whole number from 1`);
          if (start) {
            if (gw !== null && !ip.contains(start.network, start.prefix, gw)) warn(`${label}: the gateway ${ip.format(gw)} isn't in ${net4(start)}`);
            if (Number.isInteger(max) && start.address + max - 1 > start.last) warn(`${label}: ${max} users from ${ip.format(start.address)} run past the end of ${net4(start)}`);
            info.pools.push({ name, network: start.network, prefix: start.prefix, iface: 'DHCP', server: true, gateway: gw });
          }
          L.push('!', row('Pool Name', name));
          if (gw !== null) L.push(row('Default Gateway', ip.format(gw)));
          if (dns !== null) L.push(row('DNS Server', ip.format(dns)));
          if (start) L.push(row('Start IP Address', ip.format(start.address)), row('Subnet Mask', ip.format(start.mask)));
          L.push(row('Maximum Users', String(Number.isInteger(max) ? max : 50)));
          L.push(i === 0 && name === 'serverPool' ? '! Press Save to change the pool that is already there' : '! Press Add');
        }
        info.features.add('dhcp');
      }
      const records = (d.dnsRecords || []).filter((r) => r.name.trim() || r.address.trim());
      if (records.length) {
        L.push('!', '! Services > DNS', row('DNS Service', 'On'));
        for (const r of records) {
          const name = r.name.trim();
          if (!name) { warn('DNS record: give each record a name, such as www.its.local'); continue; }
          const address = parseAddress4(r.address, `DNS record ${name}`, warn);
          if (address === null) { if (!r.address.trim()) warn(`DNS record ${name}: enter the address it points to`); continue; }
          info.records.push({ name, address });
          L.push(row('Name', name), row('Type', 'A Record'), row('Address', ip.format(address)), '! Press Add');
        }
        if (info.records.length) info.features.add('dns');
      }
    }
  } else if (type === 'ap') {
    info.wifi = wifiOf(d, warn, true);
    L.push('! Config > Port 1');
    if (info.wifi) wifiRows(info.wifi, L);
    else L.push('! Leave the SSID as Default, or enter one under Wi-Fi so laptops can join it');
  } else if (type === 'wrouter') {
    info.wifi = wifiOf(d, warn, true);
    const dhcpWan = d.wanMode !== 'static';
    L.push('! GUI > Setup > Basic Setup', row('Internet Connection', dhcpWan ? 'Automatic Configuration - DHCP' : 'Static IP'));
    if (!dhcpWan) {
      info.wan = parseHost4(d.wanIp, 'Internet address', warn);
      if (!String(d.wanIp ?? '').trim()) warn('Internet address: enter the address the ISP gave you, such as 209.165.200.226/30, or choose DHCP');
      info.gateway = parseAddress4(d.gateway, 'Internet gateway', warn);
      info.dns = parseAddress4(d.dns, 'DNS server', warn);
      if (info.wan && info.gateway !== null && !ip.contains(info.wan.network, info.wan.prefix, info.gateway)) warn(`Internet gateway: ${ip.format(info.gateway)} isn't in ${net4(info.wan)}`);
      if (info.wan) {
        info.addresses.push({ iface: 'Internet', full: 'Internet', info: info.wan });
        L.push(row('Internet IP Address', ip.format(info.wan.address)), row('Subnet Mask', ip.format(info.wan.mask)));
      }
      if (info.gateway !== null) L.push(row('Default Gateway', ip.format(info.gateway)));
      if (info.dns !== null) L.push(row('DNS 1', ip.format(info.dns)));
    }
    info.lan = parseHost4(d.lanIp || '192.168.0.1/24', 'Router address', warn);
    if (info.lan) {
      info.addresses.push({ iface: 'LAN', full: 'LAN', info: info.lan });
      L.push(row('Router IP Address', ip.format(info.lan.address)), row('Subnet Mask', ip.format(info.lan.mask)));
      if (info.wan && info.wan.network === info.lan.network) warn('Router address: the LAN and the Internet side are in the same subnet. Pick another LAN subnet.');
    }
    L.push(row('DHCP Server', d.lanDhcp ? 'Enabled' : 'Disabled'));
    if (d.lanDhcp && info.lan) {
      const startText = String(d.lanDhcpStart ?? '').trim() || '100';
      const max = String(d.lanDhcpMax ?? '').trim() ? Number(d.lanDhcpMax) : 50;
      const startN = Number(startText);
      const start = (info.lan.network + startN) >>> 0;
      if (!/^\d+$/.test(startText) || start <= info.lan.network || start > info.lan.last) warn(`DHCP start: a host number inside ${net4(info.lan)}, such as 100`);
      else {
        if (!Number.isInteger(max) || max < 1) warn('DHCP users: a whole number from 1');
        else if (start + max - 1 > info.lan.last) warn(`DHCP users: ${max} users from ${ip.format(start)} run past the end of ${net4(info.lan)}`);
        if (info.lan.address >= start && info.lan.address < start + max) warn(`DHCP start: the range includes the router's own address ${ip.format(info.lan.address)}`);
        L.push(row('Start IP Address', ip.format(start)), row('Maximum Users', String(max)));
      }
      info.pools.push({ name: 'LAN', network: info.lan.network, prefix: info.lan.prefix, iface: 'LAN' });
      info.features.add('dhcp');
    }
    L.push('! Press Save Settings');
    if (info.wifi) {
      L.push('!', '! GUI > Wireless > Basic Wireless Settings', row('Network Name (SSID)', info.wifi.ssid), '! Press Save Settings');
      L.push('!', '! GUI > Wireless > Wireless Security', row('Security Mode', { open: 'Disabled', wep: 'WEP', wpa2: 'WPA2 Personal', wpa2e: 'WPA2 Enterprise' }[info.wifi.security]));
      if (info.wifi.security === 'wpa2') L.push(row('Encryption', 'AES'), row('Passphrase', info.wifi.key));
      if (info.wifi.security === 'wep') L.push(row('Key 1', info.wifi.key));
      if (info.wifi.security === 'wpa2e') {
        L.push(row('Encryption', 'AES'));
        if (info.wifi.radius !== null) L.push(row('RADIUS Server', ip.format(info.wifi.radius)));
        L.push(row('Shared Secret', info.wifi.secret));
      }
      L.push('! Press Save Settings');
    }
  } else if (type === 'phone') {
    L.push('! Physical: plug the power adapter into the phone');
    L.push('! The phone gets its address over DHCP, in the voice VLAN of the switch port it is on');
  } else if (type === 'hub') {
    L.push('! Nothing to set up: a hub repeats every frame out of every other port');
  } else if (type === 'cloud') {
    L.push('! Config: match each Ethernet port to its DSL, cable or Frame Relay connection there');
  } else if (type === 'firewall') {
    L.push('! The ASA has its own commands, which the lab builder doesn\'t write. It stays in the topology with its cables.');
  } else {
    L.push('! The lab builder has no settings for this device. It stays in the topology with its cables.');
  }

  info.lines = L;
  info.warnings = warnings;
  return info;
}

/** A port of a device analyzeOther() built, as the lab checks describe ports. */
export function otherPort(info, name, short) {
  const label = short(name);
  if (HOST_TYPES.includes(info.type)) return { role: 'end', name, label, v4: info.v4, dhcp: info.dhcp };
  if (info.type === 'wrouter') return /internet|wan/i.test(name) ? { role: 'end', name, label, v4: info.wan } : { role: 'lan', name, label, v4: info.lan };
  if (RELAYS.includes(info.type)) return { role: 'relay', name, label };
  return { role: 'opaque', name, label };
}

/**
 * Notes for a link with a device analyzeOther() built on at least one end.
 * Returns true when it handled the link.
 */
export function otherLinkNotes(A, a, B, b, good, bad, idle, end) {
  if (!A.other && !B.other) return false;
  const pair = (role) => (a.role === role ? [A, a, B, b] : b.role === role ? [B, b, A, a] : null);
  const sameNet = (x, y) => x.network === y.network && x.prefix === y.prefix;
  const host = pair('end');
  if (host) {
    const [H, h, O, o] = host;
    if (['trunk'].includes(o.role) || (o.role === 'channel' && o.chMode !== 'access')) {
      bad(`${end(O, o)} is a trunk, but ${H.hostname} sends untagged frames. Make it an access port in ${H.hostname}'s VLAN.`,
        portFix(O, o, 'switchport mode access'));
    } else if (o.role === 'channel') {
      bad(`${end(O, o)} is in an EtherChannel, which is meant for links between switches`, portFix(O, o, 'no channel-group'));
    } else if (o.role === 'access') {
      good(`${H.hostname} is in VLAN ${o.vlan || '1'}${o.implicit ? ', the default' : ''}`);
      if (o.voice && H.type !== 'phone') good(`Voice VLAN ${o.voice} on the same port, for an IP phone`);
    } else if (o.role === 'parent' || (o.role === 'routed' && o.subs)) {
      bad(`${end(O, o)} has subinterfaces, which need a trunk to a switch. Cable ${H.hostname} to a switch port instead.`);
    } else if (o.role === 'routed' || o.role === 'lan' || o.role === 'end') {
      if (h.v4 && o.v4) {
        if (!sameNet(h.v4, o.v4)) bad(`${end(H, h)} is in ${net4(h.v4)} but ${end(O, o)} is in ${net4(o.v4)}`);
        else if (h.v4.address === o.v4.address) bad(`Both ends use ${ip.format(h.v4.address)}`);
        else good(`IPv4 ${net4(h.v4)}`);
      } else if (h.dhcp && o.v4) good(`${H.hostname} asks for an address in ${net4(o.v4)} over DHCP`);
      else idle('Nothing to compare on this link yet');
    } else idle('Nothing to compare on this link yet');
    return true;
  }
  const lan = pair('lan') || pair('relay');
  if (lan) {
    const [W, w, O, o] = lan;
    if (w.role === 'lan' && o.role === 'routed' && o.v4 && w.v4 && sameNet(o.v4, w.v4)) bad(`${end(O, o)} is cabled to a LAN port of ${W.hostname}. The router's Internet port goes there.`);
    else if (o.role === 'trunk' || (o.role === 'channel' && o.chMode !== 'access')) bad(`${end(O, o)} is a trunk, but ${W.hostname} doesn't tag frames. Make it an access port.`, portFix(O, o, 'switchport mode access'));
    else if (o.role === 'access') good(`${W.hostname} joins VLAN ${o.vlan || '1'}${o.implicit ? ', the default' : ''}`);
    else idle('Nothing to compare on this link yet');
    return true;
  }
  idle('Nothing to compare on this link yet');
  return true;
}

/**
 * What a host's frames reach without crossing a router: the gateway
 * interfaces on its network, the DHCP servers there and the VLAN it is in.
 * `links` lists every cable with a port description on each end.
 */
function segmentOf(start, links, infos) {
  const adj = new Map();
  const join = (x, xp, y, yp) => {
    if (!adj.has(x.id)) adj.set(x.id, []);
    adj.get(x.id).push({ port: xp, peer: y, peerPort: yp });
  };
  // A switch port left at its defaults (dynamic auto) turns into a trunk when
  // the other end is one: DTP negotiates it, in Packet Tracer as on a 2960.
  const trunkish = (p) => p.role === 'trunk' || (p.role === 'channel' && p.chMode !== 'access');
  const dtp = (port, info, other) => (port.implicit && ['switch', 'l3switch'].includes(info.type) && trunkish(other) ? { ...port, role: 'trunk' } : port);
  for (const { A, a: a0, B, b: b0 } of links) {
    const a = dtp(a0, A, b0);
    const b = dtp(b0, B, a0);
    join(A, a, B, b);
    join(B, b, A, a);
  }
  // Wi-Fi clients join every access point or wireless router with their SSID.
  for (const c of infos) {
    if (!WIFI_CLIENTS.includes(c.type) || !c.wifi) continue;
    for (const s of infos) {
      if (!WIFI_SOURCES.includes(s.type) || s.wifi?.ssid !== c.wifi.ssid) continue;
      const wl = { role: s.type === 'wrouter' ? 'lan' : 'relay', name: 'Wireless', label: 'Wi-Fi', v4: s.lan };
      join(c, { role: 'end', name: 'Wireless0', label: 'Wireless0', v4: c.v4, dhcp: c.dhcp }, s, wl);
      join(s, wl, c, { role: 'end', name: 'Wireless0', label: 'Wireless0', v4: c.v4, dhcp: c.dhcp });
    }
  }
  const out = { linked: (adj.get(start.id) || []).length > 0, gateways: [], servers: [], vlan: null };
  const seen = new Set();
  const queue = (adj.get(start.id) || []).map((e) => ({ info: e.peer, port: e.peerPort, vlan: null, tagged: false }));
  // A wireless router's LAN is a gateway too, but one often used only as an
  // access point; a real router on the same network comes first.
  const addGateway = (info, label, v4, vip, weak = false) => {
    if (v4 && !out.gateways.some((g) => g.info === info && g.label === label)) out.gateways.push({ info, label, v4, vip, weak });
  };
  const trunkOf = (p) => p.role === 'trunk' || (p.role === 'channel' && p.chMode !== 'access');
  while (queue.length) {
    const { info, port, vlan, tagged } = queue.shift();
    if (info === start) continue;
    if (info.other) {
      if (port.role === 'lan') addGateway(info, 'LAN', info.lan, undefined, true);
      if (port.role === 'end' && info.pools.length) out.servers.push(info);
      // Hubs, access points and phones pass frames on; so do the LAN ports
      // and Wi-Fi of a wireless router, among themselves.
      if (!['relay', 'lan'].includes(port.role) || tagged) continue;
      const key = `${info.id}|-`;
      if (seen.has(key)) continue;
      seen.add(key);
      for (const e of adj.get(info.id) || []) {
        if (e.port !== port && e.port.role === port.role) queue.push({ info: e.peer, port: e.peerPort, vlan: null, tagged: false });
      }
      continue;
    }
    // A router or a Layer 3 switch port with an address.
    if (port.role === 'routed' && !port.subs) { if (!tagged) addGateway(info, port.label, port.v4, port.vip); continue; }
    if (port.role === 'parent' || (port.role === 'routed' && port.subs)) {
      const sub = tagged && port.subs.find((s) => s.vlan === vlan);
      if (sub) addGateway(info, sub.label, sub.v4, (info.hsrp || []).find((h) => h.iface === sub.label)?.vip);
      continue;
    }
    if (!['access', 'trunk', 'channel'].includes(port.role)) continue;
    let here;
    if (trunkOf(port)) here = tagged ? vlan : info.native;
    else if (tagged) continue;
    else here = port.vlan || '1';
    out.vlan ??= here;
    const key = `${info.id}|${here}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (info.type === 'l3switch') {
      const svi = info.ports.get(`vlan${here}`);
      if (svi?.v4) addGateway(info, svi.label, svi.v4, svi.vip);
    }
    for (const e of adj.get(info.id) || []) {
      const p = e.port;
      if (p === port || p.name === port.name) continue;
      if (trunkOf(p)) {
        const allowed = info.allowed ? expandVlans(info.allowed) : null;
        if (allowed && !allowed.has(Number(here))) continue;
        queue.push({ info: e.peer, port: e.peerPort, vlan: here, tagged: here !== info.native });
      } else if (['access', 'channel'].includes(p.role) && (p.vlan || '1') === here) {
        queue.push({ info: e.peer, port: e.peerPort, vlan: null, tagged: false });
      }
    }
  }
  return out;
}

function expandVlans(text) {
  const out = new Set();
  for (const part of text.replace(/\s+/g, '').split(',')) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return null;
    for (let v = Number(m[1]); v <= Number(m[2] || m[1]) && v - Number(m[1]) < 4096; v++) out.add(v);
  }
  return out;
}

/**
 * Lab-wide checks for hosts: their address and gateway against the router
 * on their network, DHCP, DNS and Wi-Fi. `links` as in segmentOf().
 */
export function checkHosts(infos, links, owners, note) {
  const fmt = ip.format;
  const sameNet = (x, y) => x.network === y.network && x.prefix === y.prefix;
  const hasRouter = infos.some((i) => ['router', 'l3switch', 'wrouter'].includes(i.type));
  for (const info of infos) {
    if (!HOST_TYPES.includes(info.type)) continue;
    const say = (text, ...fix) => note(info.id, text, ...fix);
    const ipConfig = (...lines) => guiFix(info, '! Desktop > IP Configuration', ...lines);
    const seg = segmentOf(info, links, infos);
    if (!seg.linked) {
      say(info.wifi ? `Wi-Fi: no access point or wireless router in this lab broadcasts ${info.wifi.ssid}` : 'Not cabled yet. Add a link in Cabling, or drag one in the topology.');
      continue;
    }
    const where = seg.vlan ? ` (VLAN ${seg.vlan})` : '';
    const name = (g) => `${g.info.hostname} ${g.label}`;
    if (info.v4) {
      const strong = (list) => [...list].sort((x, y) => Number(x.weak) - Number(y.weak));
      const matches = strong(seg.gateways.filter((g) => sameNet(g.v4, info.v4)));
      const match = matches[0];
      if (seg.gateways.length && !match) {
        const g = strong(seg.gateways)[0];
        say(`IPv4 address: ${fmt(info.v4.address)}/${info.v4.prefix} isn't in ${net4(g.v4)}, the subnet of ${name(g)} on this network${where}`);
      } else if (match && !matches.some((g) => info.gateway === g.v4.address || info.gateway === g.vip)) {
        const want = match.vip ?? match.v4.address;
        const fix = ipConfig(row('Default Gateway', fmt(want)));
        if (info.gateway === null) say(`Default gateway: none set, so only its own subnet is reachable. Use ${fmt(want)} (${name(match)}).`, fix);
        else say(`Default gateway: ${fmt(info.gateway)} isn't the router on this network. Use ${fmt(want)} (${name(match)}).`, fix);
      } else if (!match && info.gateway !== null && hasRouter) {
        const owner = owners.get(info.gateway);
        if (owner && owner.info !== info) say(`Default gateway: ${fmt(info.gateway)} is on ${owner.info.hostname} ${owner.iface}, which this device can't reach without a router`);
      }
    }
    if (info.dhcp) {
      const servesNet = (net) => seg.servers.some((s) => s.pools.some((p) => sameNet(p, net)));
      if (seg.gateways.length) {
        const ok = seg.gateways.some((g) => g.info.pools.some((p) => sameNet(p, g.v4))
          || servesNet(g.v4)
          || g.info.helpers.some((h) => h.iface === g.label && owners.get(h.address)?.info.pools.some((p) => sameNet(p, g.v4))));
        if (!ok) {
          const g = seg.gateways[0];
          say(`DHCP: nothing leases addresses in ${net4(g.v4)}${where}. Tick DHCP on ${name(g)}, or relay it to a server with a pool for it.`, dhcpFix(g, seg.vlan));
        }
      } else if (!seg.servers.length) {
        say(`DHCP: nothing on this network${where} leases addresses. Add a router with a DHCP pool, or a server running DHCP.`);
      }
    }
    if (info.dns !== null) {
      const owner = owners.get(info.dns);
      if (owner && owner.info.type === 'server' && !owner.info.records.length) say(`DNS server: ${owner.info.hostname} has no DNS records, so names don't resolve`);
      else if (owner && !owner.info.other) say(`DNS server: ${fmt(info.dns)} is ${owner.info.hostname} ${owner.iface}, a router. Use the server that answers DNS.`);
    }
    if (info.wifi) {
      const sources = infos.filter((s) => WIFI_SOURCES.includes(s.type) && s.wifi?.ssid === info.wifi.ssid);
      const match = sources.find((s) => s.wifi.security === info.wifi.security && s.wifi.key === info.wifi.key);
      const radius = match?.wifi.security === 'wpa2e' && match.wifi.radius !== null && infos.find((o) => o.addresses.some((a) => a.info.address === match.wifi.radius));
      if (match?.wifi.security === 'wpa2e' && match.wifi.radius !== null && !radius) say(`Wi-Fi: ${match.hostname}'s RADIUS server ${fmt(match.wifi.radius)} isn't in this lab`);
      if (sources.length && !match) {
        const s = sources[0];
        const fix = guiFix(info, '! Config > Wireless0', row('SSID', s.wifi.ssid), row('Authentication', SECURITY[s.wifi.security]),
          s.wifi.security === 'wpa2' ? row('PSK Pass Phrase', s.wifi.key) : s.wifi.security === 'wep' ? row('WEP Key', s.wifi.key) : []);
        say(s.wifi.security !== info.wifi.security
          ? `Wi-Fi: ${s.hostname} uses ${SECURITY[s.wifi.security]} but this device uses ${SECURITY[info.wifi.security]}`
          : `Wi-Fi: the password differs from ${s.hostname}'s`, fix);
      }
    }
  }
}

// A DHCP pool for a gateway's network, on that router (or ticked on a wireless router).
function dhcpFix(g, vlan) {
  if (g.info.other) return guiFix(g.info, '! GUI > Setup > Basic Setup', row('DHCP Server', 'Enabled'));
  const gw = ip.format(g.vip ?? g.v4.address);
  return cliFix(g.info,
    `ip dhcp excluded-address ${gw}`,
    `ip dhcp pool ${vlan ? `VLAN${vlan}` : `LAN-${ip.format(g.v4.network)}`}`,
    ` network ${ip.format(g.v4.network)} ${ip.format(ip.maskOf(g.v4.prefix))}`,
    ` default-router ${gw}`,
    ' exit');
}

/** The commands to try from a host's Command Prompt. */
export function hostVerify(info, infos) {
  const groups = [];
  const add = (title, items) => groups.push({ title, items });
  const fmt = ip.format;
  if (!HOST_TYPES.includes(info.type)) {
    if (info.type === 'wrouter' && info.lan) add('From a PC behind it', [{ cmd: `ping ${fmt(info.lan.address)}`, look: 'The wireless router\'s LAN address answers. Open it in the PC\'s Web Browser to reach its settings (admin/admin).' }]);
    add('In the topology', [{ cmd: '', look: info.wifi ? 'Laptops with the same SSID and password show a dashed line to it once they join.' : 'Green lights on both ends of a cable mean the link is up. Red means a port is off or not set up.' }]);
    return groups;
  }
  if (info.type === 'printer') {
    add('In the topology', [{ cmd: '', look: 'Ping the printer from a PC on the same network.' }]);
    return groups;
  }
  const items = [{ cmd: 'ipconfig /all', look: info.dhcp
    ? 'The address, mask, gateway and DNS server leased over DHCP. 169.254.x.x means no DHCP server answered.'
    : info.v4 ? `Address ${fmt(info.v4.address)}, mask ${fmt(info.v4.mask)}, gateway ${info.gateway !== null ? fmt(info.gateway) : 'none'}, DNS server ${info.dns !== null ? fmt(info.dns) : 'none'}.`
      : 'The IPv6 address you set, and no IPv4 address.' }];
  if (info.dhcp) items.push({ cmd: 'ipconfig /renew', look: 'Asks for a new lease, after fixing the DHCP server or the relay.' });
  if (info.features.has('ipv6') || info.gateway6 !== null) items.push({ cmd: 'ipv6config /all', look: 'The IPv6 address, its link-local address (FE80::...) and the IPv6 gateway.' });
  add('Addresses', items);
  const pings = [];
  if (info.gateway !== null) pings.push({ cmd: `ping ${fmt(info.gateway)}`, look: 'The default gateway answers: the cable, the switch port and the VLAN are right. The first reply can time out while ARP resolves.' });
  if (info.gateway6 !== null) pings.push({ cmd: `ping ${v6.compress(info.gateway6)}`, look: 'The IPv6 gateway answers.' });
  if (info.dns !== null) pings.push({ cmd: `ping ${fmt(info.dns)}`, look: 'The DNS server answers.' });
  const far = infos.find((o) => o !== info && o.other && o.v4 && (!info.v4 || o.v4.network !== info.v4.network));
  if (far) pings.push({ cmd: `tracert ${fmt(far.v4.address)}`, look: `${far.hostname}, on another network. Each line is a router on the way; * * * means the route stops there.` });
  if (pings.length) add('Reachability', pings);
  const server = info.dns !== null && infos.find((o) => o.records?.length && o.addresses.some((a) => a.info.address === info.dns));
  if (server) add('Names', [{ cmd: `nslookup ${server.records[0].name}`, look: `${server.hostname} answers with ${fmt(server.records[0].address)}. Then open http://${server.records[0].name} in the Web Browser.` }]);
  return groups;
}

/** Packet Tracer's own name for a port the lab builder shortened. */
export function ptPortName(type, name) {
  return HOST_TYPES.includes(type) && /^f(a|ast)?\s*0$/i.test(name.trim()) ? 'FastEthernet0' : name;
}
