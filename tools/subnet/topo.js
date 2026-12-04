// The lab drawn as a logical topology, the way Packet Tracer's logical view
// shows it: each device with its icon and name, each cable with its kind,
// its port names and a light at each end. Devices can be dragged around and
// cabled by dragging from one to another. Positions are kept on the devices.
import { esc } from './ui.js';
import { t, tm } from './i18n.js';
import { TYPES, describePort, expandInterface, listPorts, isIos } from './iosgen.js';
import { HOST_TYPES, WIFI_CLIENTS, WIFI_SOURCES } from './hosts.js';

const NS = 'http://www.w3.org/2000/svg';

/* Icons, drawn around (0, 0) in a box about 48 by 40 */

const ROUTER_TOP = '<ellipse cx="0" cy="-5" rx="19" ry="7"/><path d="M-19 -5v10a19 7 0 0 0 38 0v-10"/>';
const ROUTER_ARROWS = '<path class="mark" d="M-11 -8l6 2.4M11 -2l-6 -2.4M-3 -11l2.5 3M3 1l-2.5 -3"/><path class="mark" d="M-8.6 -5.2l2.6 -0.8l-1.4 -2.2M8.6 -4.8l-2.6 0.8l1.4 2.2"/>';
const SWITCH_BOX = '<rect x="-21" y="-10" width="42" height="20" rx="4"/>';
const SWITCH_ARROWS = '<path class="mark" d="M-12 -4h22M6 -7l4 3-4 3M12 4h-22M-6 1l-4 3 4 3"/>';
const ICONS = {
  router: `${ROUTER_TOP}${ROUTER_ARROWS}`,
  switch: `${SWITCH_BOX}${SWITCH_ARROWS}`,
  l3switch: `<rect x="-21" y="-13" width="42" height="26" rx="4"/>${SWITCH_ARROWS}<path class="mark" d="M-21 -13l5 -5h32l5 5"/>`,
  hub: '<rect x="-21" y="-8" width="42" height="16" rx="4"/><path class="mark" d="M-13 0h26M-10 -3v6M-3.3 -3v6M3.3 -3v6M10 -3v6"/>',
  ap: '<rect x="-14" y="2" width="28" height="11" rx="3"/><path class="mark" d="M0 2v-7"/><path class="mark" d="M-6 -9a8 8 0 0 1 12 0M-10.5 -13.5a14 14 0 0 1 21 0"/><circle class="mark" cx="-7" cy="7.5" r="1"/>',
  wrouter: `<g transform="translate(0 4)">${ROUTER_TOP}${ROUTER_ARROWS}</g><path class="mark" d="M-14 -4v-12M14 -4v-12"/>`,
  firewall: '<rect x="-19" y="-14" width="38" height="28" rx="2"/><path class="mark" d="M-19 -4.7h38M-19 4.7h38M-6 -14v9.3M8 -14v9.3M-13 -4.7v9.4M1 -4.7v9.4M14 -4.7v9.4M-6 4.7v9.3M8 4.7v9.3"/>',
  cloud: '<path d="M-14 11a9 9 0 0 1-1-17.9a12 12 0 0 1 22.5-3.5a9.5 9.5 0 0 1 8 21.4z"/>',
  pc: '<rect x="-16" y="-15" width="32" height="21" rx="2.5"/><path class="mark" d="M-4 6l-2 6h12l-2-6M-10 13h20"/>',
  laptop: '<rect x="-14" y="-13" width="28" height="18" rx="2"/><path d="M-19 5h38l-3 6h-32z"/>',
  server: '<rect x="-10" y="-17" width="20" height="34" rx="2.5"/><path class="mark" d="M-5 -10h10M-5 -5h10M-5 0h10"/><circle class="mark" cx="0" cy="10" r="1.6"/>',
  printer: '<path d="M-10 -6v-10h20v10"/><rect x="-17" y="-6" width="34" height="15" rx="2.5"/><path d="M-10 4h20v11h-20z"/>',
  phone: '<rect x="-15" y="-5" width="30" height="18" rx="3"/><path d="M-13 -5c0-9 26-9 26 0" /><path class="mark" d="M-8 2h4M-8 7h4M2 2h4M2 7h4"/>',
  mobile: '<rect x="-12" y="-16" width="24" height="32" rx="3.5"/><circle class="mark" cx="0" cy="11.5" r="1.4"/>',
  other: '<rect x="-16" y="-16" width="32" height="32" rx="6"/><path class="mark" d="M-4.5 -5a4.5 4.5 0 1 1 6.5 4c-1.5 0.8-2 1.5-2 3.5M0 7v0.5"/>',
};

// Which way a copper port faces decides the cable Packet Tracer picks:
// alike ends take a crossover cable, unlike ends a straight-through one.
const SWITCHLIKE = ['switch', 'l3switch', 'hub'];
const CABLES = {
  straight: 'Copper straight-through',
  cross: 'Copper crossover',
  serial: 'Serial',
  fiber: 'Fiber',
  console: 'Console',
  coax: 'Coaxial',
  phone: 'Phone',
};

/** The cable a link uses: its own choice, or the one Packet Tracer picks. */
export function cableOf(link, A, B) {
  if (link.cable && link.cable in CABLES) return link.cable;
  const serial = (name) => /^Serial/.test(expandInterface(name) || '');
  if (serial(link.ai) || serial(link.bi)) return 'serial';
  const side = (d, port) => (SWITCHLIKE.includes(d.type) || (d.type === 'wrouter' && !/internet|wan/i.test(port)) ? 'dce' : 'dte');
  return side(A, link.ai) === side(B, link.bi) ? 'cross' : 'straight';
}

/* Placing devices */

const RANK = { cloud: 0, firewall: 0, router: 1, wrouter: 1, l3switch: 2, switch: 3, hub: 3, ap: 3 };
const rankOf = (d) => RANK[d.type] ?? 4;

function neighbors(lab) {
  const out = new Map(lab.devices.map((d) => [d.id, []]));
  for (const l of lab.links) {
    if (out.has(l.a) && out.has(l.b) && l.a !== l.b) { out.get(l.a).push(l.b); out.get(l.b).push(l.a); }
  }
  for (const c of lab.devices) {
    if (!WIFI_CLIENTS.includes(c.type) || !c.ssid.trim()) continue;
    for (const s of lab.devices) {
      if (WIFI_SOURCES.includes(s.type) && s.ssid.trim() === c.ssid.trim()) { out.get(c.id).push(s.id); out.get(s.id).push(c.id); }
    }
  }
  return out;
}

/** Places every device in rows: clouds and firewalls, routers, switches, then hosts. */
export function arrange(lab) {
  const near = neighbors(lab);
  const ranks = [...new Set(lab.devices.map(rankOf))].sort((a, b) => a - b);
  const rows = ranks.map((r) => lab.devices.filter((d) => rankOf(d) === r));
  const slot = new Map();
  const setSlots = () => rows.forEach((row) => row.forEach((d, i) => slot.set(d.id, i - (row.length - 1) / 2)));
  setSlots();
  // A few passes that pull each device under the ones it is cabled to.
  for (let pass = 0; pass < 4; pass++) {
    for (const row of pass % 2 ? [...rows].reverse() : rows) {
      const key = new Map(row.map((d) => {
        const ns = near.get(d.id).filter((id) => slot.has(id) && rankOf(lab.devices.find((x) => x.id === id)) !== rankOf(d));
        return [d.id, ns.length ? ns.reduce((sum, id) => sum + slot.get(id), 0) / ns.length : slot.get(d.id)];
      }));
      row.sort((a, b) => key.get(a.id) - key.get(b.id));
    }
    setSlots();
  }
  rows.forEach((row, r) => row.forEach((d) => {
    d.x = Math.round(slot.get(d.id) * (r === rows.length - 1 && row.length > 6 ? 96 : 140));
    d.y = r * 130;
  }));
}

/** Gives devices added since the last drawing a place next to their neighbors. */
function placeMissing(lab) {
  const missing = lab.devices.filter((d) => !Number.isFinite(d.x) || !Number.isFinite(d.y));
  if (!missing.length) return;
  if (missing.length === lab.devices.length) { arrange(lab); return; }
  const near = neighbors(lab);
  const placed = lab.devices.filter((d) => !missing.includes(d));
  const taken = (x, y) => lab.devices.some((d) => Number.isFinite(d.x) && Math.abs(d.x - x) < 70 && Math.abs(d.y - y) < 70);
  for (const d of missing) {
    const anchor = near.get(d.id).map((id) => lab.devices.find((x) => x.id === id)).find((x) => Number.isFinite(x.x));
    let x;
    let y;
    if (anchor) {
      x = anchor.x;
      y = anchor.y + (rankOf(d) >= rankOf(anchor) ? 130 : -130);
    } else {
      x = Math.max(...placed.map((p) => p.x)) + 140;
      y = Math.min(...placed.map((p) => p.y));
    }
    for (let step = 0; taken(x, y) && step < 40; step++) x += 80;
    d.x = x;
    d.y = y;
    placed.push(d);
  }
}

/* Ports */

/** A free port on `device` for a new cable to `peer`, as Packet Tracer would name it. */
export function freePort(lab, device, peer) {
  const used = new Set(lab.links.flatMap((l) => [l.a === device.id && l.ai, l.b === device.id && l.bi]).filter(Boolean).map((n) => (expandInterface(n) || n).toLowerCase()));
  const free = (names) => names.find((n) => !used.has((expandInterface(n) || n).toLowerCase()));
  const range = (prefix, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
  const safe = (text) => { try { return listPorts(text); } catch { return []; } };
  const short = (full) => full.replace(/^GigabitEthernet/, 'g').replace(/^FastEthernet/, 'f').replace(/^Serial/, 's');
  const toHost = HOST_TYPES.includes(peer.type) || ['phone', 'ap'].includes(peer.type);
  switch (device.type) {
    case 'router': {
      const own = device.interfaces.map((i) => (expandInterface(i.name) || '').replace(/\.\d+$/, ''))
        .filter((n) => /^(Gigabit|Fast)?Ethernet|^Serial/.test(n)).map(short);
      const serial = peer.type === 'router' || peer.type === 'cloud';
      return free([...new Set(own)].filter((n) => serial || !n.startsWith('s'))) || free(['g0/0', 'g0/1', 'g0/2', ...(serial ? ['s0/0/0', 's0/0/1', 's0/1/0', 's0/1/1'] : [])]) || '';
    }
    case 'switch':
    case 'l3switch': {
      const big = device.type === 'l3switch' && device.model === '3650';
      const access = big ? range('g1/0/', 1, 24) : range('f0/', 1, 24);
      const uplinks = big ? range('g1/1/', 1, 4) : range('g0/', 1, 2);
      if (toHost) return free([...device.vlans.flatMap((v) => safe(v.ports)).map(short), ...access]) || free(uplinks) || '';
      const trunks = [...safe(device.trunk), ...device.channels.flatMap((c) => safe(c.ports))].map(short);
      const routed = device.interfaces.map((i) => expandInterface(i.name) || '').filter((n) => /Ethernet/.test(n)).map(short);
      return free([...trunks, ...routed, ...uplinks]) || free([...access].reverse()) || '';
    }
    case 'pc': case 'laptop': case 'server': case 'printer': return free(['f0']) || '';
    case 'hub': return free(range('Port ', 0, 7)) || '';
    case 'ap': return free(['Port 0']) || '';
    case 'wrouter': return (isIos(peer.type) && peer.type !== 'switch') || peer.type === 'cloud' ? free(['Internet', ...range('Ethernet ', 1, 4)]) || '' : free(range('Ethernet ', 1, 4)) || '';
    case 'phone': return free(SWITCHLIKE.includes(peer.type) ? ['Switch', 'PC'] : ['PC', 'Switch']) || '';
    case 'firewall': return free(range('g1/', 1, 8)) || '';
    case 'cloud': return free(range('Ethernet', 6, 9)) || '';
    default: return free(range('Port ', 0, 7)) || '';
  }
}

/* Drawing */

const svgEl = (name, attrs = {}) => {
  const el = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// Link lights: green when the port is up and the checks pass, amber when the
// checks found a mismatch, red when the port is off or not set up.
function lightOf(info, name) {
  if (!info || !name.trim()) return 'idle';
  const port = describePort(info, name);
  if (port.error || ['missing', 'unused', 'svi', 'tunnel'].includes(port.role)) return 'down';
  return 'up';
}

export function createTopology({ root, onSelect, onOpen, onConnect, onMoved, onLink }) {
  const svg = svgEl('svg', { class: 'topo-svg', role: 'group', 'aria-label': t('Logical topology') });
  const layers = { links: svgEl('g'), wifi: svgEl('g'), labels: svgEl('g'), nodes: svgEl('g'), ghost: svgEl('line', { class: 'topo-ghost', hidden: '' }) };
  svg.append(layers.wifi, layers.links, layers.labels, layers.nodes, layers.ghost);
  root.append(svg);
  let state = null;
  let mode = 'move';
  let selectedLink = null;
  let gesture = null;

  const point = (event) => {
    const p = svg.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  };

  function fit(lab) {
    const xs = lab.devices.map((d) => d.x);
    const ys = lab.devices.map((d) => d.y);
    let [x0, x1, y0, y1] = [Math.min(...xs) - 70, Math.max(...xs) + 70, Math.min(...ys) - 56, Math.max(...ys) + 66];
    const minW = 620;
    const minH = 340;
    if (x1 - x0 < minW) { const c = (x0 + x1) / 2; x0 = c - minW / 2; x1 = c + minW / 2; }
    if (y1 - y0 < minH) { const c = (y0 + y1) / 2; y0 = c - minH / 2; y1 = c + minH / 2; }
    svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  }

  function linkPath(p, q, cable) {
    if (cable !== 'serial') return `M${p.x} ${p.y}L${q.x} ${q.y}`;
    // A serial cable is drawn with a lightning bolt in the middle.
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / len, dy / len];
    const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
    const a = { x: mx - ux * 9 + uy * 7, y: my - uy * 9 - ux * 7 };
    const b = { x: mx + ux * 9 - uy * 7, y: my + uy * 9 + ux * 7 };
    return `M${p.x} ${p.y}L${a.x} ${a.y}L${b.x} ${b.y}L${q.x} ${q.y}`;
  }

  const along = (p, q, distance) => {
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const f = Math.min(distance / len, 0.45);
    return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f };
  };

  function draw() {
    const { lab, infos, checks, problems } = state;
    placeMissing(lab);
    if (!gesture) fit(lab);
    const byId = new Map(lab.devices.map((d) => [d.id, d]));
    const infoById = new Map(infos.map((i) => [i.id, i]));
    const labels = lab.portLabels !== false;

    // Wi-Fi: each client with the SSID of an access point or wireless router.
    let wifi = '';
    for (const c of lab.devices) {
      if (!WIFI_CLIENTS.includes(c.type) || !c.ssid.trim()) continue;
      for (const s of lab.devices) {
        if (!WIFI_SOURCES.includes(s.type) || s.ssid.trim() !== c.ssid.trim()) continue;
        wifi += `<line class="topo-wifi" x1="${s.x}" y1="${s.y}" x2="${c.x}" y2="${c.y}"><title>${esc(`${c.hostname} ⟶ ${s.hostname}: Wi-Fi ${c.ssid.trim()}`)}</title></line>`;
      }
    }
    layers.wifi.innerHTML = wifi;

    let links = '';
    let tags = '';
    lab.links.forEach((link, i) => {
      const A = byId.get(link.a);
      const B = byId.get(link.b);
      if (!A || !B || A === B) return;
      const cable = cableOf(link, A, B);
      const notes = checks.links[i]?.notes || [];
      const bad = notes.some((n) => n.level === 'bad');
      const light = (d, name) => {
        const own = lightOf(infoById.get(d.id), name);
        return own === 'up' && bad ? 'warn' : own;
      };
      const pa = { x: A.x, y: A.y };
      const pb = { x: B.x, y: B.y };
      const la = along(pa, pb, 34);
      const lb = along(pb, pa, 34);
      const title = `${A.hostname} ${link.ai || '?'} ⟷ ${B.hostname} ${link.bi || '?'} · ${tm(CABLES[cable])}${notes.length ? `\n${notes.map((n) => tm(n.text)).join('\n')}` : ''}`;
      links += `<g class="topo-link cable-${cable}${i === selectedLink ? ' selected' : ''}" data-link="${i}">
        <title>${esc(title)}</title>
        <path class="topo-hit" d="M${pa.x} ${pa.y}L${pb.x} ${pb.y}"/>
        <path class="topo-line" d="${linkPath(pa, pb, cable)}"/>
        <circle class="topo-light ${light(A, link.ai)}" cx="${la.x}" cy="${la.y}" r="4"/>
        <circle class="topo-light ${light(B, link.bi)}" cx="${lb.x}" cy="${lb.y}" r="4"/>
      </g>`;
      if (labels) {
        // Port names sit beside the cable near their end, above it when the
        // cable runs sideways, so the two names of a short cable don't meet.
        const len = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
        let [nx, ny] = [-(pb.y - pa.y) / len, (pb.x - pa.x) / len];
        if (ny > 0 || (ny === 0 && nx > 0)) [nx, ny] = [-nx, -ny];
        const sideways = Math.abs(nx) > 0.7;
        for (const [p, q, name] of [[pa, pb, link.ai], [pb, pa, link.bi]]) {
          if (!name.trim()) continue;
          const at = along(p, q, Math.min(52, len * 0.3));
          const x = at.x + nx * (sideways ? 8 : 10);
          tags += `<text class="topo-port" x="${x}" y="${at.y + ny * 10 + 4}" text-anchor="${sideways ? (nx < 0 ? 'end' : 'start') : 'middle'}">${esc(name.trim())}</text>`;
        }
      }
    });
    layers.links.innerHTML = links;
    layers.labels.innerHTML = tags;

    layers.nodes.innerHTML = lab.devices.map((d) => {
      const count = problems.get(d.id) || 0;
      const name = d.hostname.trim() || t('(no name)');
      const kind = isIos(d.type) || ['hub', 'ap', 'wrouter', 'firewall', 'cloud'].includes(d.type) ? 'net' : 'end';
      return `<g class="topo-node ${kind}${d.id === lab.selected ? ' selected' : ''}" data-id="${d.id}" transform="translate(${d.x} ${d.y})" tabindex="0" role="button" aria-label="${esc(`${name}, ${tm(TYPES[d.type] || d.type)}${count ? `, ${count > 1 ? t('{n} warnings', { n: count }) : t('{n} warning', { n: count })}` : ''}`)}">
        <rect class="topo-pad" x="-34" y="-28" width="68" height="56" rx="12"/>
        <g class="topo-icon">${ICONS[d.type] || ICONS.other}</g>
        <text class="topo-name" y="44">${esc(name)}</text>
        ${count ? `<g class="topo-warn" transform="translate(26 -22)"><circle r="8.5"/><text y="3.6">${count > 9 ? '9+' : count}</text></g>` : ''}
      </g>`;
    }).join('');
  }

  function moveNode(id, x, y) {
    const d = state.lab.devices.find((dev) => dev.id === id);
    d.x = Math.round(x);
    d.y = Math.round(y);
    const node = layers.nodes.querySelector(`[data-id="${id}"]`);
    node?.setAttribute('transform', `translate(${d.x} ${d.y})`);
  }

  svg.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const node = event.target.closest('.topo-node');
    const link = event.target.closest('.topo-link');
    if (!node) {
      if (link) { selectedLink = Number(link.dataset.link); onLink(selectedLink); draw(); }
      else if (selectedLink !== null) { selectedLink = null; onLink(null); draw(); }
      return;
    }
    const id = node.dataset.id;
    const d = state.lab.devices.find((dev) => dev.id === id);
    const p = point(event);
    gesture = { id, start: p, offset: { x: p.x - d.x, y: p.y - d.y }, moved: false, connect: mode === 'connect' || event.shiftKey };
    svg.setPointerCapture(event.pointerId);
    if (gesture.connect) {
      const g = layers.ghost;
      g.removeAttribute('hidden');
      for (const [k, v] of Object.entries({ x1: d.x, y1: d.y, x2: p.x, y2: p.y })) g.setAttribute(k, v);
    }
  });
  svg.addEventListener('pointermove', (event) => {
    if (!gesture) return;
    const p = point(event);
    if (!gesture.moved && Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) < 4) return;
    gesture.moved = true;
    if (gesture.connect) {
      layers.ghost.setAttribute('x2', p.x);
      layers.ghost.setAttribute('y2', p.y);
      const over = document.elementFromPoint(event.clientX, event.clientY)?.closest('.topo-node');
      for (const n of layers.nodes.querySelectorAll('.target')) n.classList.remove('target');
      if (over && over.dataset.id !== gesture.id) over.classList.add('target');
      return;
    }
    svg.classList.add('dragging');
    moveNode(gesture.id, p.x - gesture.offset.x, p.y - gesture.offset.y);
    // Cables follow the device while it moves; the rest waits for the drop.
    state.lab.links.forEach((l, i) => {
      if (l.a !== gesture.id && l.b !== gesture.id) return;
      const A = state.lab.devices.find((x) => x.id === l.a);
      const B = state.lab.devices.find((x) => x.id === l.b);
      const g = layers.links.querySelector(`[data-link="${i}"]`);
      if (!g || !A || !B) return;
      g.querySelector('.topo-line').setAttribute('d', linkPath(A, B, cableOf(l, A, B)));
      g.querySelector('.topo-hit').setAttribute('d', `M${A.x} ${A.y}L${B.x} ${B.y}`);
      const [la, lb] = [along(A, B, 34), along(B, A, 34)];
      const lights = g.querySelectorAll('.topo-light');
      lights[0].setAttribute('cx', la.x); lights[0].setAttribute('cy', la.y);
      lights[1].setAttribute('cx', lb.x); lights[1].setAttribute('cy', lb.y);
    });
    layers.labels.innerHTML = '';
    layers.wifi.innerHTML = '';
  });
  const finish = (event) => {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    svg.classList.remove('dragging');
    layers.ghost.setAttribute('hidden', '');
    if (g.connect) {
      const over = g.moved && document.elementFromPoint(event.clientX, event.clientY)?.closest('.topo-node');
      if (over && over.dataset.id !== g.id) {
        const index = onConnect(g.id, over.dataset.id);
        selectedLink = index;
        onLink(index);
        return;
      }
      if (!g.moved) onSelect(g.id);
      else draw();
      return;
    }
    if (g.moved) onMoved();
    else onSelect(g.id);
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);
  svg.addEventListener('dblclick', (event) => {
    const node = event.target.closest('.topo-node');
    if (node) onOpen(node.dataset.id);
  });
  svg.addEventListener('keydown', (event) => {
    const node = event.target.closest('.topo-node');
    if (!node) return;
    const id = node.dataset.id;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.key === 'Enter' && state.lab.selected === id) onOpen(id);
      else onSelect(id);
      return;
    }
    const step = event.shiftKey ? 40 : 10;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    event.preventDefault();
    const d = state.lab.devices.find((dev) => dev.id === id);
    moveNode(id, d.x + move[0], d.y + move[1]);
    onMoved();
    layers.nodes.querySelector(`[data-id="${id}"]`)?.focus();
  });

  return {
    render(next) {
      state = next;
      if (selectedLink !== null && !state.lab.links[selectedLink]) { selectedLink = null; onLink(null); }
      const focused = root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      draw();
      if (focused) layers.nodes.querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
    },
    setMode(next) {
      mode = next;
      svg.classList.toggle('connecting', mode === 'connect');
    },
    selectLink(index) {
      selectedLink = index;
      if (state) draw();
    },
    get selectedLink() { return selectedLink; },
  };
}

export { CABLES };
