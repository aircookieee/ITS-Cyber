// IPv6 arithmetic. Addresses are BigInt values from 0 to 2^128 − 1.

export class InputError extends Error {}

export const BITS = 128n;
export const MAX = (1n << 128n) - 1n;
const IID_MASK = (1n << 64n) - 1n;

function parseV4Tail(text, whole) {
  const parts = text.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) {
    throw new InputError(`${whole} ends in an invalid IPv4 address`);
  }
  const n = parts.reduce((acc, p) => acc * 256 + Number(p), 0);
  return [(n >>> 16) & 0xffff, n & 0xffff].map((h) => h.toString(16));
}

export function parseAddress(text) {
  let value = String(text).trim();
  if (!value) throw new InputError('Enter an IPv6 address');
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
  const zone = value.indexOf('%');
  if (zone >= 0) value = value.slice(0, zone);
  if (/[^0-9a-fA-F:.]/.test(value)) throw new InputError(`${value} has characters that are not hex digits or colons`);
  if ((value.match(/::/g) || []).length > 1) throw new InputError(`${value} uses :: more than once. It can only replace one run of zeros`);
  if (/:::/.test(value)) throw new InputError(`${value} has three colons in a row`);

  const toGroups = (part) => {
    if (part === '') return [];
    const groups = part.split(':');
    const last = groups[groups.length - 1];
    if (last.includes('.')) groups.splice(-1, 1, ...parseV4Tail(last, value));
    for (const g of groups) {
      if (g === '') throw new InputError(`${value} has an empty group. Use :: only once, for a run of zeros`);
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) throw new InputError(`${g} is not a valid group: each group is 1 to 4 hex digits`);
    }
    return groups;
  };

  let groups;
  if (value.includes('::')) {
    const [left, right] = value.split('::');
    const l = toGroups(left);
    const r = toGroups(right);
    if (l.length + r.length > 7) throw new InputError(`${value} already has 8 groups, so :: has nothing to stand for`);
    groups = [...l, ...Array(8 - l.length - r.length).fill('0'), ...r];
  } else {
    groups = toGroups(value);
    if (groups.length !== 8) throw new InputError(`${value} has ${groups.length} groups. A full address has 8; use :: to skip zeros`);
  }
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}

export function hextets(n) {
  const out = [];
  for (let i = 7; i >= 0; i--) out.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  return out;
}

export function expand(n) {
  return hextets(n).map((h) => h.toString(16).padStart(4, '0')).join(':');
}

export function toHex(n) {
  return n.toString(16).padStart(32, '0');
}

// RFC 5952 canonical text form.
export function compress(n) {
  const h = hextets(n);
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
    return `::ffff:${h[6] >> 8}.${h[6] & 255}.${h[7] >> 8}.${h[7] & 255}`;
  }
  let bestStart = -1;
  let bestLength = 0;
  for (let i = 0; i < 8;) {
    if (h[i] !== 0) { i++; continue; }
    let j = i;
    while (j < 8 && h[j] === 0) j++;
    if (j - i > bestLength) { bestStart = i; bestLength = j - i; }
    i = j;
  }
  const hex = h.map((x) => x.toString(16));
  if (bestLength < 2) return hex.join(':');
  const left = hex.slice(0, bestStart).join(':');
  const right = hex.slice(bestStart + bestLength).join(':');
  return `${left}::${right}`;
}

export function parsePrefix(text) {
  const value = String(text).trim().replace(/^\//, '');
  if (!/^\d{1,3}$/.test(value)) throw new InputError('Enter a prefix length such as /64');
  const prefix = Number(value);
  if (prefix > 128) throw new InputError(`/${prefix} is too long: IPv6 prefixes go from /0 to /128`);
  return prefix;
}

export function parseCidr(text, { requirePrefix = false } = {}) {
  const value = String(text).trim();
  const slash = value.lastIndexOf('/');
  if (slash < 0) {
    if (requirePrefix) {
      if (!value) throw new InputError('Enter a prefix, for example 2001:db8:acad::/48');
      throw new InputError(`${value} needs a prefix length, for example ${value}/64`);
    }
    return { address: parseAddress(value), prefix: null };
  }
  return { address: parseAddress(value.slice(0, slash)), prefix: parsePrefix(value.slice(slash + 1)) };
}

export function maskOf(prefix) {
  return prefix === 0 ? 0n : (MAX << BigInt(128 - prefix)) & MAX;
}

export function size(prefix) {
  return 1n << BigInt(128 - prefix);
}

export function network(address, prefix) {
  return address & maskOf(prefix);
}

export function lastAddress(address, prefix) {
  return address | (~maskOf(prefix) & MAX);
}

export function describe(address, prefix) {
  const net = network(address, prefix);
  const last = lastAddress(address, prefix);
  const total = size(prefix);
  return {
    address,
    prefix,
    network: net,
    last,
    total,
    subnets64: prefix <= 64 ? 1n << BigInt(64 - prefix) : null,
    previous: prefix === 0 || net === 0n ? null : net - total,
    next: prefix === 0 || last === MAX ? null : last + 1n,
    interfaceId: address & IID_MASK,
  };
}

const RANGES = [
  ['::/128', 'Unspecified', 'RFC 4291', 'Used as a source before an address is assigned'],
  ['::1/128', 'Loopback', 'RFC 4291', 'The host itself, like 127.0.0.1'],
  ['::ffff:0:0/96', 'IPv4-mapped', 'RFC 4291', 'An IPv4 address seen by an IPv6 socket'],
  ['64:ff9b::/96', 'NAT64', 'RFC 6052', 'IPv4 addresses reached through a NAT64 gateway'],
  ['100::/64', 'Discard-only', 'RFC 6666', 'Traffic here is dropped'],
  ['2001::/32', 'Teredo', 'RFC 4380', 'IPv6 tunnelled over UDP/IPv4'],
  ['2001:db8::/32', 'Documentation', 'RFC 3849', 'For examples and labs, never routed on the internet'],
  ['2002::/16', '6to4', 'RFC 3056', 'Transition tunnels, mostly retired'],
  ['fc00::/7', 'Unique local (ULA)', 'RFC 4193', 'Private addressing, like 10.0.0.0/8 in IPv4'],
  ['fe80::/10', 'Link-local', 'RFC 4291', 'Only valid on one link. Every IPv6 interface has one'],
  ['ff00::/8', 'Multicast', 'RFC 4291', ''],
  ['2000::/3', 'Global unicast', 'RFC 4291', 'Public, routable on the internet'],
].map(([cidr, name, rfc, note]) => {
  const { address, prefix } = parseCidr(cidr);
  return { network: address, prefix, name, rfc, note, cidr };
});

const MULTICAST_SCOPE = { 1: 'interface-local', 2: 'link-local', 4: 'admin-local', 5: 'site-local', 8: 'organization-local', 14: 'global' };
const WELL_KNOWN_MULTICAST = {
  'ff02::1': 'all nodes on the link',
  'ff02::2': 'all routers on the link',
  'ff02::5': 'all OSPFv3 routers',
  'ff02::6': 'OSPFv3 designated routers',
  'ff02::9': 'all RIPng routers',
  'ff02::a': 'all EIGRP routers',
  'ff02::1:2': 'all DHCPv6 agents',
};

export function addressType(address) {
  // Longest prefix wins, so check the most specific ranges first.
  const sorted = [...RANGES].sort((a, b) => b.prefix - a.prefix);
  for (const range of sorted) {
    if (network(address, range.prefix) === range.network) {
      if (range.name === 'Multicast') {
        const scope = Number((address >> 112n) & 0xfn);
        const known = WELL_KNOWN_MULTICAST[compress(address)];
        const solicited = network(address, 104) === parseAddress('ff02::1:ff00:0');
        let note = `Scope: ${MULTICAST_SCOPE[scope] || `${scope}`}`;
        if (known) note = `${note}, ${known}`;
        if (solicited) note = `${note}, solicited-node address used by Neighbor Discovery`;
        return { ...range, note };
      }
      return range;
    }
  }
  return { name: 'Unassigned or reserved', rfc: null, note: '', cidr: null };
}

// "aa:bb:cc:dd:ee:ff", "aa-bb-cc-dd-ee-ff", "aabb.ccdd.eeff" (Cisco) or "aabbccddeeff".
export function parseMac(text) {
  const hex = String(text).trim().replace(/[:\-.\s]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(hex)) throw new InputError('A MAC address has 12 hex digits, like 00:1a:2b:3c:4d:5e or 001a.2b3c.4d5e');
  return hex.toLowerCase();
}

// Modified EUI-64 interface ID from a MAC: insert ff:fe in the middle, flip the U/L bit.
export function eui64(mac) {
  const hex = parseMac(mac);
  const first = parseInt(hex.slice(0, 2), 16);
  const flipped = (first ^ 0x02).toString(16).padStart(2, '0');
  const iid = `${flipped}${hex.slice(2, 6)}fffe${hex.slice(6)}`;
  return {
    mac: hex,
    inserted: `${hex.slice(0, 6)}fffe${hex.slice(6)}`,
    firstByte: hex.slice(0, 2),
    flippedByte: flipped,
    interfaceId: BigInt(`0x${iid}`),
  };
}

export function solicitedNode(address) {
  return parseAddress('ff02::1:ff00:0') | (address & 0xffffffn);
}

// ip6.arpa name for an address, or for the zone of a prefix that ends on a nibble.
export function reverseName(address, prefix = 128) {
  const nibbles = toHex(address).slice(0, Math.ceil(prefix / 4)).split('').reverse();
  return `${nibbles.join('.')}.ip6.arpa`;
}

export function split(net, prefix, newPrefix) {
  const base = network(net, prefix);
  const count = 1n << BigInt(newPrefix - prefix);
  const step = size(newPrefix);
  return {
    count,
    at(i) {
      return describe(base + BigInt(i) * step, newPrefix);
    },
  };
}

export function formatCount(n) {
  return BigInt(n).toLocaleString('en-US');
}

// 2^k when the count is a power of two, which every IPv6 block size is.
export function powerOfTwo(n) {
  const value = BigInt(n);
  if (value <= 0n || (value & (value - 1n)) !== 0n) return null;
  return value.toString(2).length - 1;
}
