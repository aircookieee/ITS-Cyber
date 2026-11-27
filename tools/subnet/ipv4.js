// IPv4 arithmetic for the subnet tools. Addresses are unsigned 32-bit
// integers (always normalised with >>> 0); prefixes are 0–32.

export const MAX = 0xffffffff;

export class InputError extends Error {}

export function parseAddress(text) {
  const value = String(text).trim();
  if (!value) throw new InputError('Enter an address');
  const parts = value.split('.');
  if (parts.length !== 4) throw new InputError(`${value} needs four numbers separated by dots`);
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) throw new InputError(`${value} has a part that is not a number from 0 to 255`);
    const octet = Number(part);
    if (octet > 255) throw new InputError(`${part} is too large: each part goes from 0 to 255`);
    n = n * 256 + octet;
  }
  return n >>> 0;
}

export function format(n) {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function octets(n) {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}

export function toBinary(n) {
  return (n >>> 0).toString(2).padStart(32, '0');
}

export function maskOf(prefix) {
  return prefix === 0 ? 0 : (MAX << (32 - prefix)) >>> 0;
}

export function wildcardOf(prefix) {
  return ~maskOf(prefix) >>> 0;
}

// Returns the prefix length for a contiguous mask, or -1.
export function prefixOfMask(mask) {
  const inverted = ~mask >>> 0;
  if ((inverted & (inverted + 1)) !== 0) return -1;
  return 32 - Math.round(Math.log2(inverted + 1));
}

// Accepts "/26", "26", "255.255.255.192" or a wildcard such as "0.0.0.63".
export function parsePrefix(text) {
  const value = String(text).trim().replace(/^\//, '');
  if (!value) throw new InputError('Enter a prefix or mask');
  if (/^\d{1,2}$/.test(value)) {
    const prefix = Number(value);
    if (prefix > 32) throw new InputError(`/${prefix} is too long: prefixes go from /0 to /32`);
    return prefix;
  }
  let mask;
  try {
    mask = parseAddress(value);
  } catch {
    throw new InputError(`${value} is not a prefix (/24) or a mask (255.255.255.0)`);
  }
  const prefix = prefixOfMask(mask);
  if (prefix >= 0) return prefix;
  const fromWildcard = prefixOfMask(~mask >>> 0);
  if (fromWildcard >= 0) return fromWildcard;
  throw new InputError(`${value} is not a valid mask: its 1 bits must all come before its 0 bits`);
}

// "10.0.0.5/20", "10.0.0.5 255.255.240.0" or just "10.0.0.5".
export function parseCidr(text, { requirePrefix = false } = {}) {
  const value = String(text).trim();
  const match = value.match(/^([^\s/]+)\s*(?:\/\s*|\s+)(\S+)$/);
  if (!match) {
    if (requirePrefix) {
      if (!value) throw new InputError('Enter a network, for example 192.168.1.0/24');
      throw new InputError(`${value} needs a prefix, for example ${value}/24`);
    }
    return { address: parseAddress(value), prefix: null };
  }
  return { address: parseAddress(match[1]), prefix: parsePrefix(match[2]) };
}

export function size(prefix) {
  return 2 ** (32 - prefix);
}

export function usableHosts(prefix) {
  if (prefix === 32) return 1;
  if (prefix === 31) return 2;
  return size(prefix) - 2;
}

export function network(address, prefix) {
  return (address & maskOf(prefix)) >>> 0;
}

export function broadcast(address, prefix) {
  return (address | wildcardOf(prefix)) >>> 0;
}

export function describe(address, prefix) {
  const net = network(address, prefix);
  const bcast = broadcast(address, prefix);
  const total = size(prefix);
  let first = net + 1;
  let last = bcast - 1;
  if (prefix === 32) first = last = net;
  if (prefix === 31) { first = net; last = bcast; }
  return {
    address,
    prefix,
    mask: maskOf(prefix),
    wildcard: wildcardOf(prefix),
    network: net,
    broadcast: bcast,
    first: first >>> 0,
    last: last >>> 0,
    total,
    usable: usableHosts(prefix),
    previous: prefix === 0 || net === 0 ? null : (net - total) >>> 0,
    next: prefix === 0 || bcast === MAX ? null : (bcast + 1) >>> 0,
    isNetworkAddress: address === net && prefix < 31,
    isBroadcastAddress: address === bcast && prefix < 31,
  };
}

export function addressClass(address) {
  const first = address >>> 24;
  if (first < 128) return { name: 'A', prefix: 8 };
  if (first < 192) return { name: 'B', prefix: 16 };
  if (first < 224) return { name: 'C', prefix: 24 };
  if (first < 240) return { name: 'D', prefix: null };
  return { name: 'E', prefix: null };
}

const SPECIAL = [
  ['0.0.0.0/8', 'This network', 'RFC 791'],
  ['10.0.0.0/8', 'Private', 'RFC 1918'],
  ['100.64.0.0/10', 'Carrier-grade NAT', 'RFC 6598'],
  ['127.0.0.0/8', 'Loopback', 'RFC 1122'],
  ['169.254.0.0/16', 'Link-local (APIPA)', 'RFC 3927'],
  ['172.16.0.0/12', 'Private', 'RFC 1918'],
  ['192.0.0.0/24', 'IETF protocol assignments', 'RFC 6890'],
  ['192.0.2.0/24', 'Documentation (TEST-NET-1)', 'RFC 5737'],
  ['192.88.99.0/24', '6to4 relay anycast, deprecated', 'RFC 7526'],
  ['192.168.0.0/16', 'Private', 'RFC 1918'],
  ['198.18.0.0/15', 'Benchmarking', 'RFC 2544'],
  ['198.51.100.0/24', 'Documentation (TEST-NET-2)', 'RFC 5737'],
  ['203.0.113.0/24', 'Documentation (TEST-NET-3)', 'RFC 5737'],
  ['224.0.0.0/4', 'Multicast', 'RFC 5771'],
  ['255.255.255.255/32', 'Limited broadcast', 'RFC 919'],
  ['240.0.0.0/4', 'Reserved', 'RFC 1112'],
].map(([cidr, name, rfc]) => {
  const { address, prefix } = parseCidr(cidr);
  return { network: address, prefix, name, rfc, cidr };
});

export function addressType(address) {
  for (const range of SPECIAL) {
    if (network(address, range.prefix) === range.network) return range;
  }
  return { name: 'Public', rfc: null, cidr: null };
}

export function contains(net, prefix, address) {
  return network(address, prefix) === network(net, prefix);
}

// Smallest prefix whose usable hosts cover `hosts`.
export function prefixForHosts(hosts, { allow31 = false } = {}) {
  if (!Number.isInteger(hosts) || hosts < 1) throw new InputError('Hosts must be a whole number of at least 1');
  if (hosts === 1) return allow31 ? 31 : 30;
  if (hosts === 2 && allow31) return 31;
  const needed = hosts + 2;
  const bits = Math.ceil(Math.log2(needed));
  if (bits > 32) throw new InputError(`${hosts} hosts do not fit in IPv4`);
  return 32 - bits;
}

// Equal-size split of net/prefix into /newPrefix blocks.
export function split(net, prefix, newPrefix) {
  const base = network(net, prefix);
  const count = 2 ** (newPrefix - prefix);
  const step = size(newPrefix);
  return {
    count,
    at(i) {
      return describe((base + i * step) >>> 0, newPrefix);
    },
  };
}

// Largest-first allocation. requests: [{ name, hosts }].
export function vlsm(net, prefix, requests, { allow31 = false } = {}) {
  const base = network(net, prefix);
  const end = base + size(prefix);
  const sorted = requests
    .map((request, index) => ({ ...request, index, prefix: prefixForHosts(request.hosts, { allow31 }) }))
    .sort((a, b) => a.prefix - b.prefix || a.index - b.index);
  const needed = sorted.reduce((sum, request) => sum + size(request.prefix), 0);
  if (needed > size(prefix)) {
    let fit = prefix;
    while (fit > 0 && size(fit) < needed) fit--;
    return { ok: false, needed, available: size(prefix), suggestion: fit };
  }
  let cursor = base;
  const allocations = sorted.map((request) => {
    const block = describe(cursor >>> 0, request.prefix);
    cursor += size(request.prefix);
    return { ...request, ...block, spare: block.usable - request.hosts };
  });
  return { ok: true, needed, available: size(prefix), allocations, free: aggregateRange(cursor, end) };
}

// Covers the half-open range [start, end) with the fewest aligned blocks.
export function aggregateRange(start, end) {
  const blocks = [];
  let cursor = start;
  while (cursor < end) {
    let prefix = 32;
    while (prefix > 0) {
      const candidate = prefix - 1;
      const blockSize = size(candidate);
      if (cursor % blockSize !== 0 || cursor + blockSize > end) break;
      prefix = candidate;
    }
    blocks.push({ network: cursor >>> 0, prefix });
    cursor += size(prefix);
  }
  return blocks;
}

// networks: [{ network, prefix }]. Returns the single covering route and
// the exact minimal list of blocks.
export function summarize(networks) {
  if (!networks.length) return null;
  const ranges = networks
    .map(({ network: n, prefix }) => {
      const start = network(n, prefix);
      return [start, start + size(prefix)];
    })
    .sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const low = merged[0][0];
  const high = merged[merged.length - 1][1] - 1;
  let prefix = 32;
  while (prefix > 0 && network(low, prefix) !== network(high >>> 0, prefix)) prefix--;
  const covered = merged.reduce((sum, [start, end]) => sum + (end - start), 0);
  const route = { network: network(low, prefix), prefix };
  const gaps = [];
  let cursor = route.network;
  for (const [start, end] of merged) {
    if (start > cursor) gaps.push(...aggregateRange(cursor, start));
    cursor = end;
  }
  const routeEnd = route.network + size(prefix);
  if (cursor < routeEnd) gaps.push(...aggregateRange(cursor, routeEnd));
  return {
    route,
    exact: merged.flatMap(([start, end]) => aggregateRange(start, end)),
    covered,
    extra: size(prefix) - covered,
    gaps,
  };
}

// The "block size" walk-through used in class.
export function steps(address, prefix) {
  const info = describe(address, prefix);
  const mask = octets(info.mask);
  const ip = octets(address);
  const hostBits = 32 - prefix;
  const out = [];
  out.push({
    kind: 'bits',
    prefix,
    hostBits,
  });
  if (prefix === 32 || prefix === 0) {
    out.push({ kind: 'edge', prefix });
    return out;
  }
  const index = Math.floor(prefix / 8);
  const maskOctet = mask[index];
  const block = 256 - maskOctet;
  const value = ip[index];
  const start = Math.floor(value / block) * block;
  out.push({ kind: 'mask', mask: format(info.mask), index, maskOctet, full: index });
  out.push({ kind: 'block', block, index, maskOctet });
  out.push({ kind: 'range', index, value, start, end: start + block - 1, block });
  out.push({ kind: 'result', info });
  out.push({ kind: 'hosts', hostBits, usable: info.usable, prefix });
  return out;
}
