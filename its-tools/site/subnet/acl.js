// ACL builder: write the lines of a standard or extended access list, read in
// plain words what each one does, and try a packet against it. The parsing and
// matching are exported for tests/acl.test.html; init() wires up the page.
import { $, esc, saved, save, copyText, COPY_ICON } from './ui.js';
import { t, tm } from './i18n.js';
import { parseAddress, format, prefixOfMask, MAX } from './ipv4.js';

class AclError extends Error {}

const PORT_NAMES = {
  20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP server', 68: 'DHCP client',
  69: 'TFTP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 143: 'IMAP', 161: 'SNMP', 443: 'HTTPS', 514: 'Syslog',
};
const PORT_WORDS = {
  www: 80, http: 80, https: 443, ssh: 22, telnet: 23, ftp: 21, 'ftp-data': 20, smtp: 25, domain: 53, dns: 53,
  bootps: 67, bootpc: 68, tftp: 69, pop3: 110, ntp: 123, imap: 143, snmp: 161, syslog: 514,
};
const UDP_ONLY = new Set([67, 68, 69, 123, 161, 514]);
const TCP_ONLY = new Set([20, 21, 22, 23, 25, 80, 110, 143, 443]);
const ICMP_TYPES = { echo: 8, 'echo-reply': 0, unreachable: 3, 'time-exceeded': 11 };
const ICMP_TEXT = {
  echo: 'pings (echo requests)', 'echo-reply': 'ping replies (echo replies)',
  unreachable: 'unreachable messages', 'time-exceeded': 'time exceeded messages',
};

const tidy = (text) => String(text ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const address = (text) => {
  try {
    return parseAddress(text);
  } catch (error) {
    throw new AclError(tm(error.message));
  }
};

/** "any", "host 10.0.0.1", "10.0.0.1", "192.168.10.0/24", "192.168.10.0 0.0.0.255" or with a subnet mask. */
export function parseMatch(text) {
  const value = tidy(text);
  if (!value) throw new AclError(t('Enter an address, a network or any'));
  if (value === 'any') return { addr: 0, wild: MAX, notes: [] };
  const host = /^host (\S+)$/.exec(value);
  if (host) return { addr: address(host[1]), wild: 0, notes: [] };
  const m = /^([^\s/]+)\s*(?:\/\s*(\d+)|\s(\S+))?$/.exec(value);
  if (!m) throw new AclError(t('{value} is not an address, a network or any', { value: String(text).trim() }));
  const given = address(m[1]);
  const notes = [];
  let wild = 0;
  if (m[2] !== undefined) {
    const prefix = Number(m[2]);
    if (prefix > 32) throw new AclError(t('/{prefix} is too long: prefixes go from /0 to /32', { prefix }));
    wild = prefix === 32 ? 0 : MAX >>> prefix;
  } else if (m[3] !== undefined) {
    const second = address(m[3]);
    const asMask = prefixOfMask(second);
    if (second >>> 24 === 255 && asMask > 0 && asMask < 32) {
      wild = ~second >>> 0;
      notes.push(t('{mask} is a subnet mask. ACLs take a wildcard, so this uses {wild}.', { mask: format(second), wild: format(wild) }));
    } else {
      wild = second;
    }
  }
  const addr = (given & ~wild) >>> 0;
  if (addr !== given && wild !== MAX) notes.push(t('{given} is not where the range starts, so IOS saves {net}.', { given: format(given), net: format(addr) }));
  return { addr, wild, notes };
}

const matchText = (m) => (m.wild === MAX ? 'any' : m.wild === 0 ? `host ${format(m.addr)}` : `${format(m.addr)} ${format(m.wild)}`);

function describeMatch(m) {
  if (m.wild === MAX) return t('any address');
  if (m.wild === 0) return t('host {ip}', { ip: format(m.addr) });
  const prefix = prefixOfMask(~m.wild >>> 0);
  if (prefix < 0) return t('{ip} with wildcard {wild}', { ip: format(m.addr), wild: format(m.wild) });
  return t('{net}/{prefix} ({first} to {last})', { net: format(m.addr), prefix, first: format(m.addr), last: format((m.addr | m.wild) >>> 0) });
}

function portNumber(word) {
  if (/^\d+$/.test(word)) {
    const n = Number(word);
    if (n > 65535) throw new AclError(t('{port} is too large: ports go from 0 to 65535', { port: word }));
    return n;
  }
  if (word in PORT_WORDS) return PORT_WORDS[word];
  throw new AclError(t('{port} is not a port: use a number or a name such as www', { port: word }));
}

/** "80", "www", "eq 80", "gt 1023", "lt 1024", "neq 23", "range 20 21" or "20-21". Empty means any port. */
export function parsePort(text) {
  const value = tidy(text);
  if (!value || value === 'any') return null;
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(value) || /^range (\S+) (\S+)$/.exec(value);
  if (range) {
    const [a, b] = [portNumber(range[1]), portNumber(range[2])].sort((x, y) => x - y);
    return { op: 'range', a, b, ranges: [[a, b]] };
  }
  const op = /^(eq|gt|lt|neq) (\S+)$/.exec(value);
  const kind = op ? op[1] : 'eq';
  const a = portNumber(op ? op[2] : value);
  const ranges = { eq: [[a, a]], gt: [[a + 1, 65535]], lt: [[0, a - 1]], neq: [[0, a - 1], [a + 1, 65535]] }[kind].filter(([lo, hi]) => lo <= hi);
  return { op: kind, a, ranges };
}

/** "echo", "echo-reply", "unreachable", "time-exceeded" or their numbers. Empty means any ICMP. */
export function parseIcmp(text) {
  const value = tidy(text).replace(/^ping$/, 'echo');
  if (!value || value === 'any') return null;
  if (value in ICMP_TYPES) return value;
  const named = Object.keys(ICMP_TYPES).find((k) => String(ICMP_TYPES[k]) === value);
  if (named) return named;
  throw new AclError(t('{value} is not an ICMP type: use echo, echo-reply, unreachable or time-exceeded', { value: String(text).trim() }));
}

// Only the names with words in them get translated; HTTP is HTTP in Italian too.
const service = (n) => (PORT_NAMES[n].includes(' ') ? t(PORT_NAMES[n]) : PORT_NAMES[n]);
const portLabel = (n) => (PORT_NAMES[n] ? `${n} (${service(n)})` : String(n));
const portIos = (p) => (p.op === 'range' ? `range ${p.a} ${p.b}` : `${p.op} ${p.a}`);
function describePort(p) {
  if (p.op === 'eq') return t('port {port}', { port: portLabel(p.a) });
  if (p.op === 'gt') return t('ports above {port}', { port: p.a });
  if (p.op === 'lt') return t('ports below {port}', { port: p.a });
  if (p.op === 'neq') return t('any port except {port}', { port: portLabel(p.a) });
  return t('ports {a} to {b}', { a: p.a, b: p.b });
}

const PROTOS = ['ip', 'tcp', 'udp', 'icmp'];

/** One row of the table → its IOS line and its meaning, or an error. */
export function compileRule(rule, extended) {
  const action = rule.action === 'deny' ? 'deny' : 'permit';
  const notes = [];
  const src = parseMatch(rule.src);
  notes.push(...src.notes);
  if (!extended) {
    return {
      action, src, notes,
      line: `${action} ${matchText(src)}`,
      text: t(action === 'permit' ? 'Permits packets from {src}.' : 'Denies packets from {src}.', { src: describeMatch(src) }),
    };
  }
  const proto = PROTOS.includes(rule.proto) ? rule.proto : 'ip';
  const dst = parseMatch(rule.dst);
  notes.push(...dst.notes.filter((n) => !notes.includes(n)));
  let ports = null;
  let icmp = null;
  let tail = '';
  let what;
  let portText = '';
  if (proto === 'tcp' || proto === 'udp') {
    const port = parsePort(rule.port);
    const name = proto.toUpperCase();
    if (port) {
      ports = port.ranges;
      tail = ` ${portIos(port)}`;
      what = t('{proto} traffic', { proto: name });
      portText = describePort(port);
      if (port.op === 'eq' && proto === 'tcp' && UDP_ONLY.has(port.a)) notes.push(t('{service} uses UDP, not TCP.', { service: service(port.a) }));
      if (port.op === 'eq' && proto === 'udp' && TCP_ONLY.has(port.a)) notes.push(t('{service} uses TCP, not UDP.', { service: service(port.a) }));
    } else {
      what = t('{proto} traffic', { proto: name });
    }
  } else if (proto === 'icmp') {
    icmp = parseIcmp(rule.port);
    tail = icmp ? ` ${icmp}` : '';
    what = icmp ? t(ICMP_TEXT[icmp]) : t('{proto} traffic', { proto: 'ICMP' });
  } else {
    if (tidy(rule.port)) notes.push(t('Ports only go with TCP or UDP, so the port is left out.'));
    what = t('all IP traffic');
  }
  return {
    action, proto, src, dst, ports, icmp, notes,
    line: `${action} ${proto} ${matchText(src)} ${matchText(dst)}${tail}`,
    text: portText
      ? t(action === 'permit' ? 'Permits {what} from {src} to {dst}, {ports}.' : 'Denies {what} from {src} to {dst}, {ports}.', { what, src: describeMatch(src), dst: describeMatch(dst), ports: portText })
      : t(action === 'permit' ? 'Permits {what} from {src} to {dst}.' : 'Denies {what} from {src} to {dst}.', { what, src: describeMatch(src), dst: describeMatch(dst) }),
  };
}

const inside = (m, ip) => ((ip ^ m.addr) & ~m.wild) === 0;
const covers = (a, b) => (b.wild & ~a.wild) === 0 && ((a.addr ^ b.addr) & ~a.wild) === 0;
const portsCover = (a, b) => !a || (b !== null && b.every(([lo, hi]) => a.some(([x, y]) => x <= lo && hi <= y)));

/** True when every packet line b matches is already matched by line a. */
function shadows(a, b, extended) {
  if (!covers(a.src, b.src)) return false;
  if (!extended) return true;
  return covers(a.dst, b.dst) && (a.proto === 'ip' || a.proto === b.proto)
    && (a.proto === 'ip' || portsCover(a.ports, b.ports)) && (a.icmp === null || a.icmp === b.icmp);
}

/** Does this line match the packet { src, dst, proto, port, icmp }? */
export function hits(line, packet, extended) {
  if (!inside(line.src, packet.src)) return false;
  if (!extended) return true;
  if (!inside(line.dst, packet.dst)) return false;
  if (line.proto !== 'ip' && line.proto !== packet.proto) return false;
  if (line.ports && !(packet.port !== null && line.ports.some(([lo, hi]) => packet.port >= lo && packet.port <= hi))) return false;
  if (line.icmp && line.icmp !== packet.icmp) return false;
  return true;
}

function checkName(name, extended) {
  const value = String(name ?? '').trim();
  if (!value) throw new AclError(t('Enter a number or a name'));
  if (/^\d+$/.test(value)) {
    const n = Number(value);
    const ok = extended ? (n >= 100 && n <= 199) || (n >= 2000 && n <= 2699) : (n >= 1 && n <= 99) || (n >= 1300 && n <= 1999);
    if (!ok) throw new AclError(t(extended ? 'Extended ACLs use numbers 100 to 199 or 2000 to 2699' : 'Standard ACLs use numbers 1 to 99 or 1300 to 1999'));
    return { numbered: true, id: value };
  }
  if (/\s/.test(value)) throw new AclError(t('A name cannot contain spaces'));
  if (!/^[A-Za-z]/.test(value)) throw new AclError(t('A name starts with a letter'));
  return { numbered: false, id: value };
}

/**
 * The whole list: its commands, one entry per row (with its meaning, notes or
 * error), and warnings about the list as a whole.
 */
export function buildAcl(state) {
  const extended = state.type === 'extended';
  let name;
  try {
    name = checkName(state.name, extended);
  } catch (error) {
    return { error: error.message, rows: [], warnings: [], config: [] };
  }
  const rows = state.rules.map((rule, i) => {
    const n = i + 1;
    if (!tidy(rule.src) && (!extended || (!tidy(rule.dst) || tidy(rule.dst) === 'any') && !tidy(rule.port))) return { n, blank: true };
    try {
      return { n, ...compileRule(rule, extended) };
    } catch (error) {
      if (!(error instanceof AclError)) throw error;
      return { n, error: error.message };
    }
  });
  const good = rows.filter((r) => r.line);
  for (const [i, row] of good.entries()) {
    const earlier = good.slice(0, i).find((a) => shadows(a, row, extended));
    if (!earlier) continue;
    const key = earlier.action !== row.action
      ? (earlier.action === 'permit' ? 'Never used: line {n} matches all of this traffic first and permits it.' : 'Never used: line {n} matches all of this traffic first and denies it.')
      : 'Never used: line {n} already matches all of this traffic.';
    row.notes.unshift(t(key, { n: earlier.n }));
    row.dead = true;
  }

  const warnings = [];
  if (good.length && !good.some((r) => r.action === 'permit')) warnings.push(t('No line permits anything, so this ACL blocks all traffic where it is applied.'));

  const kind = extended ? 'extended' : 'standard';
  const config = [];
  if (state.replace) config.push(name.numbered ? `no access-list ${name.id}` : `no ip access-list ${kind} ${name.id}`);
  if (name.numbered) config.push(...good.map((r) => `access-list ${name.id} ${r.line}`));
  else config.push(`ip access-list ${kind} ${name.id}`, ...good.map((r) => ` ${r.line}`), ' exit');

  let applyError = '';
  if (state.apply === 'vty') {
    config.push('line vty 0 4', ` access-class ${name.id} in`, ' exit');
  } else if (state.apply === 'if') {
    const iface = String(state.iface ?? '').trim();
    if (iface) config.push(`interface ${iface}`, ` ip access-group ${name.id} ${state.dir === 'in' ? 'in' : 'out'}`, ' exit');
    else applyError = t('Enter the interface, for example g0/0');
  }
  return { name, extended, rows, good, warnings, config, applyError };
}

/** Which line decides for this packet: { n, action } or { n: 0, action: 'deny' } for the hidden deny. */
export function decide(acl, packet) {
  const line = acl.good.find((r) => hits(r, packet, acl.extended));
  return line ? { n: line.n, action: line.action } : { n: 0, action: 'deny' };
}

/* The page */

const DEFAULT = {
  type: 'standard', name: '10',
  rules: [
    { action: 'deny', proto: 'ip', src: 'host 192.168.20.50', dst: 'any', port: '' },
    { action: 'permit', proto: 'ip', src: 'any', dst: 'any', port: '' },
  ],
  apply: 'if', iface: 'g0/0', dir: 'out', replace: false, wrap: false,
  test: { src: '192.168.20.50', dst: '192.168.10.100', proto: 'tcp', port: '80' },
};

function load() {
  const s = saved.acl;
  if (!s || typeof s !== 'object' || !Array.isArray(s.rules)) return structuredClone(DEFAULT);
  return { ...structuredClone(DEFAULT), ...s, test: { ...DEFAULT.test, ...s.test } };
}

const option = (value, label, current) => `<option value="${value}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
const CODE = (lines) => lines.map((l) => (l.startsWith('!') ? `<span class="c">${esc(l)}</span>` : esc(l))).join('\n');

export function init() {
  const view = $('#view-acl');
  if (!view) return;
  const state = load();
  const table = $('#acl-table');
  const body = $('#acl-rows');
  const nameInput = $('#acl-name');
  const applySelect = $('#acl-apply');
  const ifaceInput = $('#acl-iface');
  const wrapBox = $('#acl-wrap');
  const replaceBox = $('#acl-replace');
  const errorBox = $('#acl-error');
  const code = $('#acl-code');
  const explain = $('#acl-explain');
  const warnBox = $('#acl-warnings');
  const where = $('#acl-where');
  const testOut = $('#acl-test-out');
  let lines = [];

  const portHint = (proto) => (proto === 'icmp' ? 'echo' : proto === 'ip' ? '' : '80, www, range 20 21');

  function renderRows(focus) {
    body.innerHTML = state.rules.map((r, i) => {
      const n = i + 1;
      return `<tr>
        <td class="n">${n}</td>
        <td><select class="input" data-row="${i}" data-field="action" aria-label="${esc(t('Line {n}: permit or deny', { n }))}">${option('permit', 'permit', r.action)}${option('deny', 'deny', r.action)}</select></td>
        <td class="ext"><select class="input" data-row="${i}" data-field="proto" aria-label="${esc(t('Line {n}: protocol', { n }))}">${PROTOS.map((p) => option(p, p, r.proto)).join('')}</select></td>
        <td><input class="input mono" data-row="${i}" data-field="src" value="${esc(r.src)}" aria-label="${esc(t('Line {n}: source', { n }))}" placeholder="192.168.10.0/24" autocomplete="off" spellcheck="false"></td>
        <td class="ext"><input class="input mono" data-row="${i}" data-field="dst" value="${esc(r.dst)}" aria-label="${esc(t('Line {n}: destination', { n }))}" placeholder="any" autocomplete="off" spellcheck="false"></td>
        <td class="ext"><input class="input mono" data-row="${i}" data-field="port" value="${esc(r.proto === 'ip' ? '' : r.port)}" aria-label="${esc(t('Line {n}: destination port or ICMP type', { n }))}" placeholder="${esc(portHint(r.proto))}" ${r.proto === 'ip' ? 'disabled' : ''} autocomplete="off" spellcheck="false"></td>
        <td class="acl-row-tools">
          <button class="button icon" type="button" data-move="${i}" aria-label="${esc(t('Move line {n} up', { n }))}" title="${esc(t('Move up'))}" ${i === 0 ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
          <button class="button icon remove" type="button" data-remove="${i}" aria-label="${esc(t('Remove line {n}', { n }))}" ${state.rules.length === 1 ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </td>
      </tr>`;
    }).join('');
    if (focus) $(`[data-row="${focus.row}"][data-field="${focus.field}"]`, body)?.focus();
  }

  function renderTest(acl) {
    const ext = state.type === 'extended';
    const test = state.test;
    $('#acl-test-port-label').textContent = test.proto === 'icmp' ? t('ICMP type') : t('Destination port');
    $('#acl-test-port').placeholder = test.proto === 'icmp' ? 'echo' : '80';
    if (!acl || !acl.good) { testOut.textContent = ''; return; }
    try {
      const packet = { src: address(test.src), dst: 0, proto: 'tcp', port: null, icmp: null };
      if (ext) {
        packet.dst = address(test.dst);
        packet.proto = ['tcp', 'udp', 'icmp'].includes(test.proto) ? test.proto : 'tcp';
        if (packet.proto === 'icmp') packet.icmp = parseIcmp(test.port);
        else if (tidy(test.port)) packet.port = portNumber(tidy(test.port));
      }
      const result = decide(acl, packet);
      testOut.dataset.verdict = result.action;
      testOut.textContent = result.n
        ? t(result.action === 'permit' ? 'Line {n} matches: permitted.' : 'Line {n} matches: denied.', { n: result.n })
        : t('No line matches: denied by the hidden deny at the end.');
    } catch (error) {
      if (!(error instanceof AclError)) throw error;
      testOut.dataset.verdict = 'error';
      testOut.textContent = error.message;
    }
  }

  function render() {
    const ext = state.type === 'extended';
    table.dataset.type = state.type;
    view.dataset.type = state.type;
    ifaceInput.closest('.field').hidden = state.apply !== 'if';
    $('#acl-dir').hidden = state.apply !== 'if';
    const acl = buildAcl(state);
    const message = acl.error || acl.applyError;
    errorBox.hidden = !message;
    errorBox.textContent = message || '';
    $('#acl-result').hidden = Boolean(acl.error);
    if (acl.error) { renderTest(null); save({ acl: state }); return; }

    lines = state.wrap ? ['enable', 'configure terminal', ...acl.config, 'end', 'write memory'] : acl.config;
    code.innerHTML = CODE(lines);

    const items = acl.rows.filter((r) => !r.blank).map((r) => {
      if (r.error) return `<li value="${r.n}" class="bad"><span>${esc(r.error)}</span></li>`;
      const notes = r.notes.map((note) => `<span class="acl-note">${esc(note)}</span>`).join('');
      return `<li value="${r.n}"${r.dead ? ' class="dead"' : ''}><code>${esc(r.line)}</code><span>${esc(r.text)}</span>${notes}</li>`;
    });
    items.push(`<li class="acl-implicit"><code>deny ${ext ? 'ip any any' : 'any'}</code><span>${esc(t('Anything no line matched is denied. IOS adds this line on its own and does not show it.'))}</span></li>`);
    explain.innerHTML = items.join('');
    warnBox.hidden = !acl.warnings.length;
    warnBox.innerHTML = acl.warnings.map((w) => `<li>${esc(w)}</li>`).join('');

    const iface = String(state.iface ?? '').trim();
    const applied = state.apply === 'vty'
      ? t('Checked when someone opens a Telnet or SSH session to this device.')
      : state.apply === 'if' && iface
        ? t(state.dir === 'in' ? 'Checked on packets coming in on {iface}, before the router routes them.' : 'Checked on packets going out of {iface}. Packets the router sends itself are not checked.', { iface })
        : t('Not applied yet: an ACL does nothing until it is on an interface or the VTY lines.');
    const placement = ext
      ? t('Extended ACLs check source, destination and port, so put them close to the source, inbound, to drop traffic early.')
      : t('Standard ACLs only check the source, so put them close to the destination, or they block more than you want.');
    where.innerHTML = `<li>${esc(applied)}</li><li>${esc(placement)}</li><li>${esc(t('One ACL per interface, per direction. Applying another replaces it.'))}</li>`;
    renderTest(acl);
    save({ acl: state });
  }

  // Form values in from the saved state.
  for (const radio of view.querySelectorAll('input[name="acl-type"]')) radio.checked = radio.value === state.type;
  for (const radio of view.querySelectorAll('input[name="acl-dir"]')) radio.checked = radio.value === state.dir;
  nameInput.value = state.name;
  applySelect.value = state.apply;
  ifaceInput.value = state.iface;
  wrapBox.checked = Boolean(state.wrap);
  replaceBox.checked = Boolean(state.replace);
  $('#acl-test-src').value = state.test.src;
  $('#acl-test-dst').value = state.test.dst;
  $('#acl-test-proto').value = state.test.proto;
  $('#acl-test-port').value = state.test.port;

  view.addEventListener('change', (event) => {
    const el = event.target;
    if (el.name === 'acl-type') {
      state.type = el.value;
      // Swap the example number for one in the new type's range.
      if (/^\d+$/.test(state.name.trim()) && checkNameSafe(state.name, el.value === 'extended')) state.name = el.value === 'extended' ? '100' : '10';
      nameInput.value = state.name;
      renderRows();
    } else if (el.name === 'acl-dir') state.dir = el.value;
    else if (el === applySelect) state.apply = el.value;
    else if (el === wrapBox) state.wrap = el.checked;
    else if (el === replaceBox) state.replace = el.checked;
    else if (el.id === 'acl-test-proto') state.test.proto = el.value;
    else if (el.dataset.row !== undefined && el.tagName === 'SELECT') {
      const rule = state.rules[Number(el.dataset.row)];
      rule[el.dataset.field] = el.value;
      if (el.dataset.field === 'proto') {
        rule.port = '';
        renderRows({ row: el.dataset.row, field: 'proto' });
      }
    } else return;
    render();
  });
  view.addEventListener('input', (event) => {
    const el = event.target;
    if (el === nameInput) state.name = el.value;
    else if (el === ifaceInput) state.iface = el.value;
    else if (el.id.startsWith('acl-test-') && el.tagName === 'INPUT') state.test[el.id.slice(9)] = el.value;
    else if (el.dataset.row !== undefined && el.tagName === 'INPUT') state.rules[Number(el.dataset.row)][el.dataset.field] = el.value;
    else return;
    render();
  });
  body.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove]');
    const move = event.target.closest('[data-move]');
    if (remove) {
      const i = Number(remove.dataset.remove);
      state.rules.splice(i, 1);
      renderRows({ row: Math.min(i, state.rules.length - 1), field: 'src' });
    } else if (move) {
      const i = Number(move.dataset.move);
      [state.rules[i - 1], state.rules[i]] = [state.rules[i], state.rules[i - 1]];
      renderRows({ row: i - 1, field: 'src' });
    } else return;
    render();
  });
  $('#acl-add').addEventListener('click', () => {
    const last = state.rules[state.rules.length - 1];
    state.rules.push({ action: 'deny', proto: last?.proto ?? 'ip', src: '', dst: 'any', port: '' });
    renderRows({ row: state.rules.length - 1, field: 'src' });
    render();
  });
  $('#acl-copy').addEventListener('click', (event) => copyText(lines.join('\n'), event.currentTarget));
  $('#acl-copy').insertAdjacentHTML('afterbegin', COPY_ICON);
  $('#acl-reset').addEventListener('click', () => {
    Object.assign(state, structuredClone(DEFAULT));
    save({ acl: state });
    location.reload();
  });

  renderRows();
  render();
}

// True when name is a number outside the other type's range (so it was a default worth swapping).
function checkNameSafe(name, extended) {
  try {
    checkName(name, extended);
    return false;
  } catch {
    return true;
  }
}
