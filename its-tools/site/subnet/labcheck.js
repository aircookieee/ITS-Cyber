// The whole-lab check, run on demand after opening a Packet Tracer file: every
// warning and cable problem in one report, a routing check across all the
// routers, and the commands (or Packet Tracer settings) that fix each one.

import * as ip from './ipv4.js';
import { cliFix } from './hosts.js';

const ROUTING = ['router', 'l3switch'];
const OPAQUE = ['cloud', 'firewall', 'other'];
const key4 = (v4) => `${v4.network}/${v4.prefix}`;
const net4 = (v4) => `${ip.format(v4.network)}/${v4.prefix}`;
const portKey = (full) => String(full).toLowerCase();

function parseDest(dest) {
  try {
    const { address, prefix } = ip.parseCidr(dest, { requirePrefix: true });
    return { network: ip.network(address, prefix), prefix };
  } catch {
    return null;
  }
}
const covers = (route, v4) => route.prefix <= v4.prefix && ip.contains(route.network, route.prefix, v4.network);

/**
 * Routers and Layer 3 switches with no route to a network on another router.
 * Routes come from connected networks, static routes, and what the routing
 * protocols carry between routers that share a network with routing on (and
 * not passive) on both sides. Networks behind NAT on a router only need routes
 * on its inside. Returns id -> [{ text, fix }].
 */
export function routingProblems(infos) {
  const out = new Map();
  const say = (info, text, fix = []) => {
    if (!out.has(info.id)) out.set(info.id, []);
    out.get(info.id).push({ text, fix: fix.length ? fix : undefined });
  };
  const routers = infos.filter((info) => ROUTING.includes(info.type) && !info.other);
  if (routers.length < 2) return out;

  // Connected networks, and which routers sit on each one.
  const own = new Map();
  const where = new Map();
  for (const r of routers) {
    const mine = new Map();
    for (const item of r.ifaces || []) {
      if (!item.v4) continue;
      const key = key4(item.v4);
      if (mine.has(key)) continue;
      mine.set(key, item);
      if (!where.has(key)) where.set(key, []);
      where.get(key).push({ info: r, item });
    }
    own.set(r.id, mine);
  }
  // Routers that share a network are neighbors.
  const near = new Map(routers.map((r) => [r.id, []]));
  for (const [key, list] of where) {
    for (const x of list) for (const y of list) if (x.info !== y.info) near.get(x.info.id).push({ peer: y.info, key, item: y.item });
  }

  // What each router learns from the routing protocols.
  const learned = new Map(routers.map((r) => [r.id, { keys: new Set(), routes: [], fallback: false }]));
  const statics = (r) => (r.routes || []).filter((route) => !route.v6).map((route) => ({ ...route, net: parseDest(route.dest) })).filter((route) => route.net);
  for (const proto of ['ospf', 'eigrp', 'rip']) {
    const members = routers.filter((r) => r.protocols[proto]);
    const parent = new Map(members.map((r) => [r.id, r.id]));
    const find = (id) => (parent.get(id) === id ? id : find(parent.get(id)));
    for (const list of where.values()) {
      const speakers = list.filter(({ info, item }) => info.protocols[proto] && item.routing && !info.passive.has(portKey(item.full)));
      for (const x of speakers) {
        for (const y of speakers) {
          if (x.info === y.info || (proto === 'eigrp' && x.info.eigrpAs !== y.info.eigrpAs)) continue;
          parent.set(find(x.info.id), find(y.info.id));
        }
      }
    }
    const groups = new Map();
    for (const r of members) {
      const root = find(r.id);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(r);
    }
    for (const group of groups.values()) {
      const keys = new Set();
      const routes = [];
      let fallback = false;
      for (const r of group) {
        for (const item of r.ifaces || []) if (item.v4 && item.routing) keys.add(key4(item.v4));
        if (r.originate) {
          fallback = true;
          if (proto === 'eigrp') routes.push(...statics(r).map((route) => route.net));
        }
      }
      for (const r of group) {
        const mine = learned.get(r.id);
        for (const key of keys) mine.keys.add(key);
        mine.routes.push(...routes);
        // A default route shared by another router in the group; not one's own.
        if (fallback) mine.fallback ||= group.some((o) => o !== r && o.originate);
      }
    }
  }

  // NAT: the inside networks of a router are hidden from the routers beyond it.
  const hidden = [];
  for (const g of routers) {
    if (!g.nat?.inside.length) continue;
    const keys = new Set((g.ifaces || []).filter((item) => item.v4 && g.nat.inside.includes(item.label)).map((item) => key4(item.v4)));
    const inside = new Set();
    const queue = routers.filter((r) => r !== g && [...keys].some((key) => own.get(r.id).has(key)));
    while (queue.length) {
      const r = queue.shift();
      if (inside.has(r.id)) continue;
      inside.add(r.id);
      for (const { peer } of near.get(r.id)) if (peer !== g && !inside.has(peer.id)) queue.push(peer);
    }
    hidden.push({ g, keys, inside });
  }

  // The first router on the way from r to a network, and its address on the shared network.
  const nextHop = (r, key) => {
    const seen = new Set([r.id]);
    const queue = near.get(r.id).map((step) => ({ ...step, first: step }));
    while (queue.length) {
      const { peer, first } = queue.shift();
      if (own.get(peer.id).has(key)) return first;
      if (seen.has(peer.id)) continue;
      seen.add(peer.id);
      for (const step of near.get(peer.id)) if (!seen.has(step.peer.id)) queue.push({ ...step, first });
    }
    return null;
  };

  const owners = new Set(infos.flatMap((info) => (info.addresses || []).map((a) => a.info.address)));
  for (const info of infos) for (const h of info.hsrp || []) owners.add(h.vip);
  const opaque = infos.some((info) => OPAQUE.includes(info.type));

  for (const r of routers) {
    const mine = own.get(r.id);
    const know = learned.get(r.id);
    const routes = statics(r);
    const hasDefault = know.fallback || routes.some((route) => route.isDefault);
    const missing = [];
    for (const [key, list] of where) {
      if (mine.has(key)) continue;
      const v4 = list[0].item.v4;
      if (hidden.some(({ g, keys, inside }) => g !== r && keys.has(key) && !inside.has(r.id))) continue;
      if (hasDefault || know.keys.has(key) || know.routes.some((route) => covers(route, v4)) || routes.some((route) => covers(route.net, v4))) continue;
      // No path of routers to it at all: a cable or an address is wrong, and the cable checks say which.
      if (!nextHop(r, key)) continue;
      missing.push({ key, v4, owner: list[0] });
    }
    if (missing.length) {
      const fixes = [];
      const lines = [];
      const exits = near.get(r.id).filter((step, i, all) => all.findIndex((s) => s.peer === step.peer) === i);
      for (const m of missing) {
        // A neighbor on the same routing protocol that leaves the network out.
        const shared = ['ospf', 'eigrp', 'rip'].find((p) => r.protocols[p] && m.owner.info.protocols[p]);
        if (shared && !m.owner.item.routing) {
          const o = m.owner.info;
          const wild = ip.format(ip.wildcardOf(m.v4.prefix));
          const fix = shared === 'ospf' ? cliFix(o, `router ospf ${o.ospfPid}`, ` network ${ip.format(m.v4.network)} ${wild} area ${o.ospfArea}`, ' exit')
            : shared === 'eigrp' ? cliFix(o, `router eigrp ${o.eigrpAs}`, ` network ${ip.format(m.v4.network)} ${wild}`, ' exit')
              : cliFix(o, 'router rip', ' version 2', ` network ${ip.format(ip.network(m.v4.network, ip.addressClass(m.v4.network).prefix || m.v4.prefix))}`, ' exit');
          if (!fixes.some((f) => f.id === fix.id && f.lines.join() === fix.lines.join())) fixes.push(fix);
          continue;
        }
        const hop = nextHop(r, m.key);
        const address = hop && own.get(hop.peer.id).get(hop.key)?.v4.address;
        if (address !== undefined && address !== null) lines.push(`ip route ${ip.format(m.v4.network)} ${ip.format(ip.maskOf(m.v4.prefix))} ${ip.format(address)}`);
      }
      // A router with one way out (a stub) only needs a default route.
      if (lines.length > 1 && exits.length === 1) {
        const hop = exits[0];
        lines.splice(0, lines.length, `ip route 0.0.0.0 0.0.0.0 ${ip.format(own.get(hop.peer.id).get(hop.key).v4.address)}`);
      }
      if (lines.length) fixes.unshift(cliFix(r, lines));
      const shown = missing.slice(0, 6).map((m) => `${net4(m.v4)} (${m.owner.info.hostname} ${m.owner.item.label})`);
      const more = missing.length > 6 ? ` and ${missing.length - 6} more` : '';
      say(r, `Routing: no route to ${shown.join(', ')}${more}, so packets for those networks are dropped`, fixes);
    }
    // Static routes through an address no device has.
    if (!opaque) {
      for (const route of routes) {
        if (route.viaAddress === null || route.viaAddress === undefined || owners.has(route.viaAddress)) continue;
        if (![...mine.values()].some((item) => ip.contains(item.v4.network, item.v4.prefix, route.viaAddress))) continue;
        say(r, `Static route ${route.dest}: no device in this lab has the next hop ${ip.format(route.viaAddress)}, so the route goes nowhere`);
      }
    }
  }
  return out;
}

/**
 * Everything the checks found, grouped by device and by cable, with the fixes
 * gathered per device. `checks` is checkLab's result.
 */
export function reviewLab(lab, infos, checks) {
  const routing = routingProblems(infos);
  const cabled = new Set(lab.links.flatMap((link) => [link.a, link.b]));
  const byId = new Map(lab.devices.map((d) => [d.id, d]));
  const devices = infos.map((info) => {
    const items = [
      ...info.warnings.map((text) => ({ text })),
      ...checks.devices.get(info.id).map((text) => ({ text, fix: checks.fixes?.get(`${info.id}|${text}`) })),
      ...(routing.get(info.id) || []),
    ];
    // Read from the opened file: the builder's own config always turns it off.
    if (info.protocols?.rip && byId.get(info.id)?.ripAutoSummary) {
      items.push({
        level: 'warn',
        text: 'RIP: auto-summary is on, so subnets are advertised as their whole classful network and routes to a network split across routers can go missing',
        fix: [cliFix(info, 'router rip', ' version 2', ' no auto-summary', ' exit')],
      });
    }
    if (!info.other && lab.devices.length > 1 && !cabled.has(info.id)) items.push({ text: 'Not cabled yet. Add a link in Cabling, or drag one in the topology.' });
    return { info, items };
  }).filter((group) => group.items.length);
  const links = lab.links.map((link, index) => ({
    link,
    index,
    items: (checks.links[index]?.notes || []).filter((n) => n.level === 'bad').map((n) => ({ text: n.text, fix: n.fix })),
  })).filter((group) => group.items.length);
  const general = checks.general.map((text) => ({ text }));

  // The fixes, device by device, in lab order, each block once.
  const blocks = new Map();
  for (const item of [...devices.flatMap((g) => g.items), ...links.flatMap((g) => g.items)]) {
    for (const fix of item.fix || []) {
      if (!blocks.has(fix.id)) blocks.set(fix.id, { id: fix.id, name: fix.name, cli: fix.cli, blocks: [] });
      const entry = blocks.get(fix.id);
      if (!entry.blocks.some((lines) => lines.join('\n') === fix.lines.join('\n'))) entry.blocks.push(fix.lines);
    }
  }
  const order = new Map(lab.devices.map((d, i) => [d.id, i]));
  const fixes = [...blocks.values()].sort((x, y) => order.get(x.id) - order.get(y.id))
    .map(({ blocks: list, ...rest }) => ({ ...rest, lines: list.flat() }));
  const count = devices.reduce((n, g) => n + g.items.length, 0) + links.reduce((n, g) => n + g.items.length, 0) + general.length;
  return { devices, links, general, fixes, count };
}
