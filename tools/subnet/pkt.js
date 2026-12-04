// Reads Cisco Packet Tracer .pkt files (Packet Tracer 7 and later) in the
// browser. A .pkt file is zlib-compressed XML, scrambled with byte
// reversals and XOR masks and encrypted with Twofish in EAX mode under a key
// that is the same in every copy of Packet Tracer. Nothing leaves the page.

/* ---------- Twofish (encryption only: EAX needs nothing else) ---------- */

const Q_TABLES = [
  [ // q0
    [0x8, 0x1, 0x7, 0xD, 0x6, 0xF, 0x3, 0x2, 0x0, 0xB, 0x5, 0x9, 0xE, 0xC, 0xA, 0x4],
    [0xE, 0xC, 0xB, 0x8, 0x1, 0x2, 0x3, 0x5, 0xF, 0x4, 0xA, 0x6, 0x7, 0x0, 0x9, 0xD],
    [0xB, 0xA, 0x5, 0xE, 0x6, 0xD, 0x9, 0x0, 0xC, 0x8, 0xF, 0x3, 0x2, 0x4, 0x7, 0x1],
    [0xD, 0x7, 0xF, 0x4, 0x1, 0x2, 0x6, 0xE, 0x9, 0xB, 0x3, 0x0, 0x8, 0x5, 0xC, 0xA],
  ],
  [ // q1
    [0x2, 0x8, 0xB, 0xD, 0xF, 0x7, 0x6, 0xE, 0x3, 0x1, 0x9, 0x4, 0x0, 0xA, 0xC, 0x5],
    [0x1, 0xE, 0x2, 0xB, 0x4, 0xC, 0x3, 0x7, 0x6, 0xD, 0xA, 0x5, 0xF, 0x9, 0x0, 0x8],
    [0x4, 0xC, 0x7, 0x5, 0x1, 0x6, 0x9, 0xA, 0x0, 0xE, 0xD, 0x8, 0x2, 0xB, 0x3, 0xF],
    [0xB, 0x9, 0x5, 0x1, 0xC, 0x3, 0xD, 0xE, 0x6, 0x4, 0x7, 0xF, 0x2, 0x0, 0x8, 0xA],
  ],
];

const ror4 = (x) => ((x >> 1) | (x << 3)) & 0xF;

function qPermutation([t0, t1, t2, t3]) {
  const out = new Uint8Array(256);
  for (let x = 0; x < 256; x++) {
    let a = x >> 4;
    let b = x & 0xF;
    [a, b] = [a ^ b, (a ^ ror4(b) ^ (a << 3)) & 0xF];
    [a, b] = [t0[a], t1[b]];
    [a, b] = [a ^ b, (a ^ ror4(b) ^ (a << 3)) & 0xF];
    out[x] = (t3[b] << 4) | t2[a];
  }
  return out;
}

const Q0 = qPermutation(Q_TABLES[0]);
const Q1 = qPermutation(Q_TABLES[1]);

function gfMul(a, b, poly) {
  let result = 0;
  while (b) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 0x100) a ^= poly;
    b >>= 1;
  }
  return result;
}

const MDS = [
  [0x01, 0xEF, 0x5B, 0x5B],
  [0x5B, 0xEF, 0xEF, 0x01],
  [0xEF, 0x5B, 0x01, 0xEF],
  [0xEF, 0x01, 0xEF, 0x5B],
];

const RS = [
  [0x01, 0xA4, 0x55, 0x87, 0x5A, 0x58, 0xDB, 0x9E],
  [0xA4, 0x56, 0x82, 0xF3, 0x1E, 0xC6, 0x68, 0xE5],
  [0x02, 0xA1, 0xFC, 0xC1, 0x47, 0xAE, 0x3D, 0x19],
  [0xA4, 0x55, 0x87, 0x5A, 0x58, 0xDB, 0x9E, 0x03],
];

const rol = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
const ror = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;
const byteOf = (word, i) => (word >>> (8 * i)) & 0xFF;
const wordAt = (bytes, i) => (bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)) >>> 0;

/** The byte substitution of the h function for a 128-bit key (two key words). */
function hBytes(x, l0, l1) {
  return [
    Q1[Q0[Q0[x[0]] ^ byteOf(l1, 0)] ^ byteOf(l0, 0)],
    Q0[Q0[Q1[x[1]] ^ byteOf(l1, 1)] ^ byteOf(l0, 1)],
    Q1[Q1[Q0[x[2]] ^ byteOf(l1, 2)] ^ byteOf(l0, 2)],
    Q0[Q1[Q1[x[3]] ^ byteOf(l1, 3)] ^ byteOf(l0, 3)],
  ];
}

function mdsMultiply(y) {
  let z = 0;
  for (let row = 0; row < 4; row++) {
    let value = 0;
    for (let col = 0; col < 4; col++) value ^= gfMul(MDS[row][col], y[col], 0x169);
    z |= value << (8 * row);
  }
  return z >>> 0;
}

/** Builds a Twofish block encryptor for a 16-byte key. */
export function twofish(key) {
  const me = [wordAt(key, 0), wordAt(key, 8)];
  const mo = [wordAt(key, 4), wordAt(key, 12)];
  const s = [0, 1].map((i) => {
    let word = 0;
    for (let row = 0; row < 4; row++) {
      let value = 0;
      for (let col = 0; col < 8; col++) value ^= gfMul(RS[row][col], key[8 * i + col], 0x14D);
      word |= value << (8 * row);
    }
    return word >>> 0;
  });

  const h = (n, l0, l1) => mdsMultiply(hBytes([n, n, n, n], l0, l1));
  const k = new Uint32Array(40);
  for (let i = 0; i < 20; i++) {
    const a = h(2 * i, me[0], me[1]);
    const b = rol(h(2 * i + 1, mo[0], mo[1]), 8);
    k[2 * i] = (a + b) >>> 0;
    k[2 * i + 1] = rol((a + 2 * b) >>> 0, 9);
  }

  // g(X) = h(X, (S1, S0)); split into one lookup table per input byte.
  const g = [0, 1, 2, 3].map((position) => {
    const table = new Uint32Array(256);
    for (let value = 0; value < 256; value++) {
      const x = [0, 0, 0, 0];
      x[position] = value;
      const y = hBytes(x, s[1], s[0]);
      const only = [0, 0, 0, 0];
      only[position] = y[position];
      table[value] = mdsMultiply(only);
    }
    return table;
  });
  const [g0, g1, g2, g3] = g;

  // The hot loop: plain int32 locals, two rounds per pass so the halves never
  // swap, and no allocation per block. All arithmetic wraps with `| 0`.
  return function encryptBlock(input, output = new Uint8Array(16)) {
    let r0 = wordAt(input, 0) ^ k[0];
    let r1 = wordAt(input, 4) ^ k[1];
    let r2 = wordAt(input, 8) ^ k[2];
    let r3 = wordAt(input, 12) ^ k[3];
    for (let i = 8; i < 40; i += 4) {
      let t0 = g0[r0 & 0xFF] ^ g1[(r0 >>> 8) & 0xFF] ^ g2[(r0 >>> 16) & 0xFF] ^ g3[r0 >>> 24];
      let t1 = g0[r1 >>> 24] ^ g1[r1 & 0xFF] ^ g2[(r1 >>> 8) & 0xFF] ^ g3[(r1 >>> 16) & 0xFF];
      r2 ^= (t0 + t1 + k[i]) | 0;
      r2 = (r2 >>> 1) | (r2 << 31);
      r3 = ((r3 << 1) | (r3 >>> 31)) ^ ((t0 + 2 * t1 + k[i + 1]) | 0);

      t0 = g0[r2 & 0xFF] ^ g1[(r2 >>> 8) & 0xFF] ^ g2[(r2 >>> 16) & 0xFF] ^ g3[r2 >>> 24];
      t1 = g0[r3 >>> 24] ^ g1[r3 & 0xFF] ^ g2[(r3 >>> 8) & 0xFF] ^ g3[(r3 >>> 16) & 0xFF];
      r0 ^= (t0 + t1 + k[i + 2]) | 0;
      r0 = (r0 >>> 1) | (r0 << 31);
      r1 = ((r1 << 1) | (r1 >>> 31)) ^ ((t0 + 2 * t1 + k[i + 3]) | 0);
    }
    putWord(output, 0, r2 ^ k[4]);
    putWord(output, 4, r3 ^ k[5]);
    putWord(output, 8, r0 ^ k[6]);
    putWord(output, 12, r1 ^ k[7]);
    return output;
  };
}

function putWord(bytes, i, word) {
  bytes[i] = word;
  bytes[i + 1] = word >>> 8;
  bytes[i + 2] = word >>> 16;
  bytes[i + 3] = word >>> 24;
}

/* ---------- EAX decryption (the tag is not checked: zlib will notice) ---------- */

function eaxDecrypt(encrypt, nonce, data) {
  // N' = OMAC_K(0 || N), a two-block CMAC: E(E(0) ^ N ^ K1).
  const l = encrypt(new Uint8Array(16));
  const k1 = new Uint8Array(16);
  for (let i = 0; i < 16; i++) k1[i] = ((l[i] << 1) | (i < 15 ? l[i + 1] >> 7 : 0)) & 0xFF;
  if (l[0] & 0x80) k1[15] ^= 0x87;
  const block = new Uint8Array(16);
  for (let i = 0; i < 16; i++) block[i] = l[i] ^ nonce[i] ^ k1[i];
  const counter = encrypt(block);

  const out = new Uint8Array(data.length);
  const stream = new Uint8Array(16);
  for (let offset = 0; offset < data.length; offset += 16) {
    encrypt(counter, stream);
    const end = Math.min(16, data.length - offset);
    for (let i = 0; i < end; i++) out[offset + i] = data[offset + i] ^ stream[i];
    for (let i = 15; i >= 0; i--) if (++counter[i] & 0xFF) break; else counter[i] = 0;
  }
  return out;
}

/* ---------- The .pkt container ---------- */

const PKT_KEY = new Uint8Array(16).fill(137);
const PKT_IV = new Uint8Array(16).fill(16);
let pktCipher = null;

/** Turns the bytes of a .pkt or .pka file into its XML text. */
export async function decodePkt(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const length = bytes.length;
  if (length < 40) throw new Error('This file is too short to be a Packet Tracer file.');

  // Stage 1: read the file backwards through a position-based XOR mask.
  const unmasked = new Uint8Array(length);
  for (let i = 0; i < length; i++) unmasked[i] = bytes[length - 1 - i] ^ ((length - i * length) & 0xFF);

  // Stage 2: Twofish/EAX; the last 16 bytes are the authentication tag.
  pktCipher ||= twofish(PKT_KEY);
  const plain = eaxDecrypt(pktCipher, PKT_IV, unmasked.subarray(0, length - 16));

  // Stage 3: a second mask that counts down from the length.
  for (let i = 0; i < plain.length; i++) plain[i] ^= (plain.length - i) & 0xFF;

  // Stage 4: a 4-byte big-endian size, then a zlib stream (Qt's qCompress).
  const zlib = plain.subarray(4);
  if ((zlib[0] & 0x0F) !== 8 || ((zlib[0] << 8) | zlib[1]) % 31 !== 0) {
    throw new Error('This does not look like a Packet Tracer 7 or later .pkt file.');
  }
  const stream = new Blob([zlib]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(stream).text();
}

/* ---------- Reading the network out of the XML ---------- */

// Most of a saved lab is simulator state (MAC tables, PC apps, workspace
// layout, command logs). Building a DOM for all of it costs far more than
// decrypting it, so this scans the text for the few elements it needs.

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescapeXml = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name) => {
  if (name[0] !== '#') return ENTITIES[name] ?? whole;
  return String.fromCodePoint(name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1)));
});

/** The text of the first <tag> in xml[from, to), or null. */
function firstText(xml, tag, from = 0, to = xml.length) {
  const open = xml.indexOf(`<${tag}`, from);
  if (open < 0 || open >= to) return null;
  const start = xml.indexOf('>', open) + 1;
  if (xml[start - 2] === '/') return '';
  const end = xml.indexOf(`</${tag}>`, start);
  return end < 0 || end > to ? null : unescapeXml(xml.slice(start, end));
}

function section(xml, tag, from = 0) {
  const open = xml.indexOf(`<${tag}>`, from);
  if (open < 0) return null;
  const end = xml.indexOf(`</${tag}>`, open);
  return end < 0 ? null : { start: open + tag.length + 2, end };
}

const KINDS = {
  router: 'router', switch: 'switch', multilayerswitch: 'l3switch',
  pc: 'pc', laptop: 'laptop', server: 'server', printer: 'printer', ipphone: 'phone',
  tablet: 'mobile', tabletpc: 'mobile', pda: 'mobile', smartphone: 'mobile',
  hub: 'hub', repeater: 'hub', accesspoint: 'ap',
  wirelessrouter: 'wrouter', wirelessrouternewgeneration: 'wrouter', homerouter: 'wrouter', homegateway: 'wrouter',
  asa: 'firewall', cloud: 'cloud',
};

/**
 * The lab builder type for a Packet Tracer device type: 'other' for the ones
 * it only shows in the topology, '' for the power distribution device that
 * every lab holds.
 */
export function builderType(kind) {
  const k = kind.toLowerCase().replace(/[\s_-]/g, '');
  if (k === 'powerdistributiondevice') return '';
  return KINDS[k] || 'other';
}

/* ---------- PCs, servers and wireless devices ---------- */

const tag = (body, name) => {
  const m = body.match(new RegExp(`<${name}>([^<]*)</${name}>`));
  return m ? unescapeXml(m[1]).trim() : '';
};
const real = (address) => (address && address !== '0.0.0.0' ? address : '');
const prefixOf = (mask) => {
  const parts = mask.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !(n >= 0 && n <= 255))) return null;
  const bits = parts.reduce((n, part) => n * 256 + part, 0).toString(2).padStart(32, '0');
  return /^1*0*$/.test(bits) ? bits.indexOf('0') < 0 ? 32 : bits.indexOf('0') : null;
};
const cidr = (address, mask) => {
  const prefix = prefixOf(mask);
  return real(address) && prefix !== null ? `${address}/${prefix}` : real(address);
};
// Packet Tracer numbers the Wi-Fi security modes: 0 and 1 are open, 5 and
// up log users in through RADIUS (WPA2 Enterprise).
const security = (auth) => {
  const n = Number(auth);
  return n >= 5 ? 'wpa2e' : n >= 3 ? 'wpa2' : n === 2 ? 'wep' : 'open';
};

/**
 * The settings of a device the lab builder sets up without IOS commands,
 * read from its <DEVICE> element, as fields of a lab builder device.
 */
export function otherSettings(body, type) {
  const out = {};
  if (['pc', 'laptop', 'server', 'printer', 'mobile'].includes(type)) {
    const ports = (body.match(/<PORT>[\s\S]*?<\/PORT>/g) || []).filter((p) => !/<TYPE>eBluetooth</.test(p));
    const nic = ports.find((p) => real(tag(p, 'IP')) || tag(p, 'PORT_DHCP_ENABLE') === 'true') || ports[0] || '';
    out.ipMode = tag(nic, 'PORT_DHCP_ENABLE') === 'true' ? 'dhcp' : 'static';
    out.ipv4 = out.ipMode === 'static' ? cidr(tag(nic, 'IP'), tag(nic, 'SUBNET')) : '';
    out.gateway = real(tag(body, 'GATEWAY'));
    out.dns = real(body.match(/<DNS_CLIENT>\s*<SERVER_IP>([^<]*)</)?.[1]?.trim() || '');
    const v6 = nic.match(/<IPV6_ADDRESS>\s*<ADDRESS>([^<]+)<\/ADDRESS>\s*<PREFIX>(\d+)<\/PREFIX>/);
    if (tag(nic, 'IPV6_ADDRESS_AUTOCONFIG') === 'true' || tag(nic, 'IPV6_PORT_DHCP_ENABLED') === 'true') out.ip6Mode = 'auto';
    else if (v6) {
      out.ip6Mode = 'static';
      out.ipv6 = `${v6[1].toLowerCase()}/${v6[2]}`;
      out.gateway6 = tag(nic, 'IPV6_PORT_GATEWAY').toLowerCase();
    }
    if (/<TYPE>eHostWireless/.test(nic)) {
      const profile = body.match(/<CURRENT_PROFILE>([\s\S]*?)<\/CURRENT_PROFILE>/)?.[1] || '';
      out.ssid = tag(profile, 'SSID');
      out.wifiSecurity = security(tag(profile, 'AUTHEN_TYPE'));
      out.wifiKey = out.wifiSecurity === 'wep' ? tag(profile, 'WEP_KEY') : out.wifiSecurity === 'wpa2' ? tag(profile, 'WPA_PSK') || tag(profile, 'PASSPHRASE') : '';
      if (out.wifiSecurity === 'wpa2e') {
        out.eapUser = tag(profile, 'WPA_EAP_USERID');
        out.eapPassword = tag(profile, 'WPA_EAP_PASSWORD');
      }
    }
    if (type === 'server') {
      const service = body.match(/<DHCP_SERVER>\s*<ENABLED>1<\/ENABLED>([\s\S]*?)<\/POOLS>/)?.[1] || '';
      out.srvPools = (service.match(/<POOL>[\s\S]*?<\/POOL>/g) || []).map((pool) => ({
        name: tag(pool, 'NAME'),
        gateway: real(tag(pool, 'DEFAULT_ROUTER')),
        dns: real(tag(pool, 'DNS_SERVER')),
        start: cidr(tag(pool, 'START_IP'), tag(pool, 'MASK')),
        max: tag(pool, 'MAX_USERS'),
      }));
    }
  }
  if (type === 'ap' || type === 'wrouter') {
    const wifi = body.match(/<WIRELESS_SERVER>([\s\S]*?)<\/WIRELESS_SERVER>/)?.[1] || '';
    out.ssid = tag(wifi, 'SSID');
    out.wifiSecurity = security(tag(wifi, 'AUTHEN_TYPE'));
    out.wifiKey = out.wifiSecurity === 'wep' ? tag(wifi, 'KEY') : out.wifiSecurity === 'wpa2' ? tag(wifi, 'KEY') || tag(wifi, 'PASSWORD') : '';
    if (out.wifiSecurity === 'wpa2e') {
      out.radiusServer = real(tag(wifi, 'USERID'));
      out.radiusSecret = tag(wifi, 'PASSWORD');
    }
  }
  if (type === 'wrouter') {
    out.wanMode = tag(body, 'INTERNET_CONNECTION_TYPE') === '1' ? 'static' : 'dhcp';
    if (out.wanMode === 'static') {
      out.wanIp = cidr(tag(body, 'INTERNET_IP_ADDRESS'), tag(body, 'INTERNET_SUBNET_MASK'));
      out.gateway = real(tag(body, 'DEFAULT_GATEWAY'));
    }
    out.lanIp = cidr(tag(body, 'LAN_IP_ADDRESS'), tag(body, 'LAN_SUBNET_MASK')) || '192.168.0.1/24';
    out.lanDhcp = !/<DHCP_SERVER>\s*<ENABLED>0</.test(body);
    out.lanDhcpStart = tag(body, 'START_IP') || '100';
    out.lanDhcpMax = tag(body, 'MAX_USERS') || '50';
  }
  return out;
}

/**
 * Lists the devices and cables of a decoded lab:
 * { version, devices: [{ ref, name, kind, model, config, x, y, settings }], links: [{ from, fromPort, to, toPort, cable, dce }] }.
 * `x` and `y` place the device in the logical view; `settings` holds the IP
 * and Wi-Fi settings of PCs, servers and wireless devices.
 * `dce` is the ref of the device at the DCE end of a serial cable.
 * `config` is the running-config text, or '' for devices that have none (PCs, servers).
 */
export function readPktXml(xml) {
  const version = firstText(xml, 'VERSION') || '';
  const network = section(xml, 'NETWORK');
  if (!network) throw new Error('This Packet Tracer file has no network in it.');
  const devices = [];
  const list = section(xml, 'DEVICES', network.start);
  for (let at = list ? xml.indexOf('<DEVICE>', list.start) : -1; at >= 0 && at < list.end;) {
    const end = xml.indexOf('</DEVICE>', at);
    const typeOpen = xml.indexOf('<TYPE', at);
    const typeTag = xml.slice(typeOpen, xml.indexOf('>', typeOpen));
    const config = section(xml, 'RUNNINGCONFIG', at);
    const lines = [];
    if (config && config.end < end) {
      const body = xml.slice(config.start, config.end);
      const re = /<LINE>([^<]*)<\/LINE>|<LINE\/>/g;
      for (let m; (m = re.exec(body));) lines.push(unescapeXml(m[1] ?? ''));
    }
    const kind = firstText(xml, 'TYPE', at, end) || '';
    const body = xml.slice(at, end);
    const place = body.match(/<LOGICAL>\s*<X>([^<]*)<\/X>\s*<Y>([^<]*)<\/Y>/);
    const type = builderType(kind);
    devices.push({
      ref: firstText(xml, 'SAVE_REF_ID', at, end) || '',
      name: firstText(xml, 'NAME', at, end) || '',
      kind,
      model: unescapeXml(typeTag.match(/model="([^"]*)"/)?.[1] || ''),
      config: lines.join('\n'),
      x: place ? Number(place[1]) : null,
      y: place ? Number(place[2]) : null,
      settings: ['router', 'switch', 'l3switch', ''].includes(type) ? {} : otherSettings(body, type),
    });
    at = xml.indexOf('<DEVICE>', end);
  }

  const links = [];
  const cables = section(xml, 'LINKS', network.start);
  for (let at = cables ? xml.indexOf('<LINK>', cables.start) : -1; at >= 0 && at < cables.end;) {
    const end = xml.indexOf('</LINK>', at);
    const body = xml.slice(at, end);
    const ports = [...body.matchAll(/<PORT>([^<]*)<\/PORT>/g)].map((m) => unescapeXml(m[1]));
    const cableTypes = [...body.matchAll(/<TYPE>([^<]*)<\/TYPE>/g)].map((m) => m[1]);
    links.push({
      from: firstText(body, 'FROM') || '',
      fromPort: ports[0] || '',
      to: firstText(body, 'TO') || '',
      toPort: ports[1] || '',
      // Copper and fiber name the cable inside <CABLE>; serial links only on <LINK>.
      cable: cableTypes[cableTypes.length - 1] || '',
      dce: firstText(body, 'DCEDEV') || '',
    });
    at = xml.indexOf('<LINK>', end);
  }
  return { version, devices, links };
}

/** Decodes a .pkt file and lists its devices and cables. */
export async function readPkt(input) {
  return readPktXml(await decodePkt(input));
}
