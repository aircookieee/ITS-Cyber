// MD5-crypt ($1$salt$hash), the scheme behind Cisco "type 5" secrets such as
// "enable secret 5 $1$mERr$...". A hash can't be reversed, but a guess can be
// checked by hashing it with the same salt.

function md5(bytes) {
  const K = new Int32Array(64);
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const length = bytes.length;
  const padded = new Uint8Array(((length + 8) >> 6) * 64 + 64);
  padded.set(bytes);
  padded[length] = 0x80;
  const bits = length * 8;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bits >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bits / 2 ** 32), true);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89 | 0;
  let c0 = 0x98badcfe | 0;
  let d0 = 0x10325476;
  const M = new Int32Array(16);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getInt32(offset + 4 * i, true);
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f;
      let g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) & 15; }
      else { f = c ^ (b | ~d); g = (7 * i) & 15; }
      const s = S[(i >> 4) * 4 + (i & 3)];
      const sum = (a + f + K[i] + M[g]) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + ((sum << s) | (sum >>> (32 - s)))) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }
  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((word, i) => outView.setInt32(4 * i, word, true));
  return out;
}

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** The "$1$salt$hash" string for a password and a salt of up to 8 characters. */
export function md5crypt(password, salt) {
  const encoder = new TextEncoder();
  const pw = encoder.encode(password);
  const saltText = salt.split('$')[0].slice(0, 8);
  const sl = encoder.encode(saltText);
  const alt = md5(join(pw, sl, pw));
  const parts = [pw, encoder.encode('$1$'), sl];
  for (let left = pw.length; left > 0; left -= 16) parts.push(alt.subarray(0, Math.min(16, left)));
  for (let i = pw.length; i; i >>= 1) parts.push(i & 1 ? new Uint8Array(1) : pw.subarray(0, 1));
  let final = md5(join(...parts));
  for (let i = 0; i < 1000; i++) {
    const round = [i & 1 ? pw : final];
    if (i % 3) round.push(sl);
    if (i % 7) round.push(pw);
    round.push(i & 1 ? final : pw);
    final = md5(join(...round));
  }
  let text = '';
  const put = (value, count) => { for (let n = 0; n < count; n++, value >>= 6) text += ITOA64[value & 0x3f]; };
  for (const [x, y, z] of [[0, 6, 12], [1, 7, 13], [2, 8, 14], [3, 9, 15], [4, 10, 5]]) put((final[x] << 16) | (final[y] << 8) | final[z], 4);
  put(final[11], 2);
  return `$1$${saltText}$${text}`;
}

/** Whether a "$1$salt$hash" string is the MD5-crypt of the password. */
export function matchesMd5(hash, password) {
  const m = /^\$1\$([^$]{0,8})\$[./0-9A-Za-z]{22}$/.exec(hash);
  return Boolean(m) && md5crypt(password, m[1]) === hash;
}
