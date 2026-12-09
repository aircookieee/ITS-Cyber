// Configurations by topic: for each course topic, the commands to paste on
// each device, then the ones that check the result. The example network is
// the same throughout: VLAN 10 on 192.168.10.0/24, VLAN 20 on 192.168.20.0/24,
// R1 and R2 joined by 10.0.0.0/30, R1's Internet link 209.165.200.225/30.
import { $, $$, esc, saved, save, copyText, COPY_ICON } from './ui.js';
import { t } from './i18n.js';

// Each block: the device it goes on, its role there, and its lines. Lines
// starting with "!" are notes, translated on screen. `exec` blocks are typed
// at the # prompt; `gui` blocks are steps in a device's own window.
export const RECIPES = [
  {
    topic: 'Basic setup',
    blocks: [
      { dev: 'R1', role: 'Every router and switch', lines: [
        'hostname R1',
        'no ip domain-lookup',
        'enable secret class',
        'line console 0',
        ' password cisco',
        ' login',
        ' logging synchronous',
        ' exec-timeout 5 0',
        ' exit',
        'line vty 0 4',
        ' password cisco',
        ' login',
        ' exit',
        'service password-encryption',
        'banner motd #Authorized access only#',
      ] },
      { dev: 'S1', role: 'Switch management address', lines: [
        'interface vlan 1',
        ' ip address 192.168.1.2 255.255.255.0',
        ' no shutdown',
        ' exit',
        'ip default-gateway 192.168.1.1',
      ] },
    ],
    check: ['show running-config', 'show ip interface brief'],
  },
  {
    topic: 'SSH',
    blocks: [
      { dev: 'R1', lines: [
        'hostname R1',
        'ip domain-name its.local',
        'username admin secret cisco',
        'crypto key generate rsa general-keys modulus 1024',
        'ip ssh version 2',
        'line vty 0 4',
        ' transport input ssh',
        ' login local',
        ' exit',
      ] },
      { dev: 'PC1', role: 'Command Prompt', gui: true, lines: ['ssh -l admin 192.168.10.1'] },
    ],
    check: ['show ip ssh', 'show ssh'],
  },
  {
    topic: 'Save and reset',
    blocks: [
      { dev: 'R1', role: 'Save', exec: true, lines: ['copy running-config startup-config'] },
      { dev: 'S1', role: 'Start over', exec: true, lines: [
        'erase startup-config',
        '! On a switch, the VLANs too',
        'delete vlan.dat',
        'reload',
      ] },
    ],
    check: ['show startup-config'],
  },
  {
    topic: 'Interfaces',
    blocks: [
      { dev: 'R1', lines: [
        'interface g0/0',
        ' description LAN',
        ' ip address 192.168.10.1 255.255.255.0',
        ' no shutdown',
        ' exit',
        'interface s0/0/0',
        ' description Link to R2',
        ' ip address 10.0.0.1 255.255.255.252',
        '! Only on the DCE end of the serial cable',
        ' clock rate 64000',
        ' no shutdown',
        ' exit',
      ] },
    ],
    check: ['show ip interface brief', 'show interfaces s0/0/0', 'show controllers s0/0/0'],
  },
  {
    topic: 'VLANs and VTP',
    blocks: [
      { dev: 'S1', role: 'VTP server', lines: [
        'vtp mode server',
        'vtp domain ITS',
        'vlan 10',
        ' name Sales',
        'vlan 20',
        ' name Office',
        ' exit',
        'interface range f0/1 - 10',
        ' switchport mode access',
        ' switchport access vlan 10',
        ' exit',
        'interface range f0/11 - 20',
        ' switchport mode access',
        ' switchport access vlan 20',
        ' exit',
        'interface range g0/1 - 2',
        ' switchport mode trunk',
        ' exit',
      ] },
      { dev: 'S2, S3', role: 'VTP clients', lines: [
        'vtp mode client',
        'vtp domain ITS',
        'interface g0/1',
        ' switchport mode trunk',
        ' exit',
        '! Once show vlan brief lists VLAN 10 and 20',
        'interface range f0/1 - 10',
        ' switchport mode access',
        ' switchport access vlan 10',
        ' exit',
        'interface range f0/11 - 20',
        ' switchport mode access',
        ' switchport access vlan 20',
        ' exit',
      ] },
      { dev: 'S1, S2', role: 'Native VLAN, on both ends of the trunk', lines: [
        'vlan 99',
        ' name Native',
        ' exit',
        'interface g0/1',
        ' switchport trunk native vlan 99',
        ' switchport trunk allowed vlan 10,20,99',
        ' exit',
      ] },
    ],
    check: ['show vlan brief', 'show interfaces trunk', 'show vtp status'],
  },
  {
    topic: 'Inter-VLAN routing',
    blocks: [
      { dev: 'R1', role: 'Router on a stick', lines: [
        'interface g0/0',
        ' no shutdown',
        ' exit',
        'interface g0/0.10',
        ' encapsulation dot1Q 10',
        ' ip address 192.168.10.1 255.255.255.0',
        ' exit',
        'interface g0/0.20',
        ' encapsulation dot1Q 20',
        ' ip address 192.168.20.1 255.255.255.0',
        ' exit',
      ] },
      { dev: 'S1', role: 'Port to R1', lines: [
        'interface g0/1',
        ' switchport mode trunk',
        ' exit',
      ] },
      { dev: 'PC1', role: 'Desktop > IP Configuration', gui: true, lines: [
        'IP Address       192.168.10.10',
        'Subnet Mask      255.255.255.0',
        'Default Gateway  192.168.10.1',
      ] },
    ],
    check: ['show ip interface brief', 'show ip route', 'show interfaces trunk'],
  },
  {
    topic: 'Layer 3 switching',
    blocks: [
      { dev: 'DS1', role: '3560 or 3650 switch', lines: [
        'ip routing',
        'vlan 10',
        ' name Sales',
        'vlan 20',
        ' name Office',
        ' exit',
        'interface vlan 10',
        ' ip address 192.168.10.1 255.255.255.0',
        ' no shutdown',
        ' exit',
        'interface vlan 20',
        ' ip address 192.168.20.1 255.255.255.0',
        ' no shutdown',
        ' exit',
        '! Trunk to a 2960',
        'interface f0/24',
        ' switchport trunk encapsulation dot1q',
        ' switchport mode trunk',
        ' exit',
        '! Routed port to R1',
        'interface g0/1',
        ' no switchport',
        ' ip address 10.0.1.1 255.255.255.252',
        ' exit',
        'ip route 0.0.0.0 0.0.0.0 10.0.1.2',
      ] },
    ],
    check: ['show ip interface brief', 'show ip route', 'show interfaces trunk'],
  },
  {
    topic: 'EtherChannel',
    blocks: [
      { dev: 'S1, S2', role: 'LACP', lines: [
        'interface range f0/23 - 24',
        ' channel-group 1 mode active',
        ' exit',
        'interface port-channel 1',
        ' switchport mode trunk',
        ' exit',
      ] },
      { dev: 'S1, S2', role: 'PAgP', lines: [
        'interface range f0/23 - 24',
        '! desirable on one side, desirable or auto on the other',
        ' channel-group 1 mode desirable',
        ' exit',
        'interface port-channel 1',
        ' switchport mode trunk',
        ' exit',
      ] },
    ],
    check: ['show etherchannel summary', 'show interfaces trunk'],
  },
  {
    topic: 'Spanning tree',
    blocks: [
      { dev: 'S1', role: 'Root bridge', lines: [
        'spanning-tree mode rapid-pvst',
        'spanning-tree vlan 10,20 root primary',
      ] },
      { dev: 'S2', role: 'Backup root', lines: [
        'spanning-tree mode rapid-pvst',
        'spanning-tree vlan 10,20 root secondary',
      ] },
      { dev: 'S1, S2, S3', role: 'Ports with PCs', lines: [
        'interface range f0/1 - 20',
        ' spanning-tree portfast',
        ' spanning-tree bpduguard enable',
        ' exit',
      ] },
    ],
    check: ['show spanning-tree', 'show spanning-tree summary'],
  },
  {
    topic: 'Switch security',
    blocks: [
      { dev: 'S1', role: 'Port security', lines: [
        'interface range f0/1 - 20',
        ' switchport mode access',
        ' switchport port-security',
        ' switchport port-security maximum 2',
        ' switchport port-security mac-address sticky',
        ' switchport port-security violation restrict',
        ' exit',
        '! Unused ports',
        'interface range f0/21 - 24',
        ' shutdown',
        ' exit',
      ] },
      { dev: 'S1', role: 'DHCP snooping', lines: [
        'ip dhcp snooping',
        'ip dhcp snooping vlan 10,20',
        'no ip dhcp snooping information option',
        '! The uplink toward the DHCP server',
        'interface g0/1',
        ' ip dhcp snooping trust',
        ' exit',
      ] },
    ],
    check: ['show port-security', 'show port-security interface f0/1', 'show ip dhcp snooping'],
  },
  {
    topic: 'Static routing',
    blocks: [
      { dev: 'R1', lines: [
        'ip route 192.168.20.0 255.255.255.0 10.0.0.2',
        'ip route 0.0.0.0 0.0.0.0 209.165.200.226',
        '! Floating route: distance 10, used only if the one above goes down',
        'ip route 192.168.20.0 255.255.255.0 10.0.2.2 10',
      ] },
      { dev: 'R2', lines: ['ip route 0.0.0.0 0.0.0.0 10.0.0.1'] },
    ],
    check: ['show ip route', 'show ip route static'],
  },
  {
    topic: 'OSPF',
    blocks: [
      { dev: 'R1', lines: [
        'router ospf 1',
        ' router-id 1.1.1.1',
        ' network 192.168.10.0 0.0.0.255 area 0',
        ' network 10.0.0.0 0.0.0.3 area 0',
        ' passive-interface g0/0',
        '! Only on the router with the default route to the ISP',
        ' default-information originate',
        ' exit',
      ] },
      { dev: 'R2', lines: [
        'router ospf 1',
        ' router-id 2.2.2.2',
        ' network 192.168.20.0 0.0.0.255 area 0',
        ' network 10.0.0.0 0.0.0.3 area 0',
        ' passive-interface g0/0',
        ' exit',
      ] },
    ],
    check: ['show ip ospf neighbor', 'show ip route ospf', 'show ip protocols'],
  },
  {
    topic: 'EIGRP',
    blocks: [
      { dev: 'R1', lines: [
        'router eigrp 10',
        ' network 192.168.10.0 0.0.0.255',
        ' network 10.0.0.0 0.0.0.3',
        ' passive-interface g0/0',
        ' no auto-summary',
        '! Only on the router with the default route to the ISP',
        ' redistribute static',
        ' exit',
      ] },
      { dev: 'R2', lines: [
        'router eigrp 10',
        ' network 192.168.20.0 0.0.0.255',
        ' network 10.0.0.0 0.0.0.3',
        ' passive-interface g0/0',
        ' no auto-summary',
        ' exit',
      ] },
    ],
    check: ['show ip eigrp neighbors', 'show ip route eigrp', 'show ip protocols'],
  },
  {
    topic: 'RIP',
    blocks: [
      { dev: 'R1', lines: [
        'router rip',
        ' version 2',
        ' network 192.168.10.0',
        ' network 10.0.0.0',
        ' passive-interface g0/0',
        ' no auto-summary',
        '! Only on the router with the default route to the ISP',
        ' default-information originate',
        ' exit',
      ] },
      { dev: 'R2', lines: [
        'router rip',
        ' version 2',
        ' network 192.168.20.0',
        ' network 10.0.0.0',
        ' passive-interface g0/0',
        ' no auto-summary',
        ' exit',
      ] },
    ],
    check: ['show ip route rip', 'show ip protocols'],
  },
  {
    topic: 'DHCP',
    blocks: [
      { dev: 'R1', role: 'DHCP server', lines: [
        'ip dhcp excluded-address 192.168.10.1 192.168.10.10',
        'ip dhcp pool VLAN10',
        ' network 192.168.10.0 255.255.255.0',
        ' default-router 192.168.10.1',
        ' dns-server 8.8.8.8',
        ' exit',
      ] },
      { dev: 'R1', role: 'Relay to a DHCP server on another network', lines: [
        'interface g0/0.20',
        ' ip helper-address 192.168.10.100',
        ' exit',
      ] },
      { dev: 'PC1', role: 'Desktop > IP Configuration', gui: true, lines: ['DHCP'] },
    ],
    check: ['show ip dhcp binding', 'show ip dhcp pool'],
  },
  {
    topic: 'NAT',
    blocks: [
      { dev: 'R1', role: 'PAT on the Internet link', lines: [
        'access-list 1 permit 192.168.10.0 0.0.0.255',
        'ip nat inside source list 1 interface s0/0/1 overload',
        'interface g0/0',
        ' ip nat inside',
        ' exit',
        'interface s0/0/1',
        ' ip nat outside',
        ' exit',
      ] },
      { dev: 'R1', role: 'Port forwarding to a web server', lines: [
        'ip nat inside source static tcp 192.168.10.100 80 209.165.200.225 80',
      ] },
    ],
    check: ['show ip nat translations', 'show ip nat statistics'],
  },
  {
    topic: 'Access lists',
    blocks: [
      { dev: 'R1', role: 'Standard, close to the destination', lines: [
        'access-list 10 deny host 192.168.20.50',
        'access-list 10 permit any',
        'interface g0/0',
        ' ip access-group 10 out',
        ' exit',
      ] },
      { dev: 'R1', role: 'Extended, close to the source', lines: [
        'ip access-list extended WEB-ONLY',
        ' permit tcp 192.168.20.0 0.0.0.255 host 192.168.10.100 eq 80',
        ' deny ip 192.168.20.0 0.0.0.255 192.168.10.0 0.0.0.255',
        ' permit ip any any',
        ' exit',
        'interface g0/1',
        ' ip access-group WEB-ONLY in',
        ' exit',
      ] },
      { dev: 'R1', role: 'Who can log in remotely', lines: [
        'access-list 99 permit host 192.168.10.50',
        'line vty 0 4',
        ' access-class 99 in',
        ' exit',
      ] },
    ],
    check: ['show access-lists', 'show ip interface g0/1'],
  },
  {
    topic: 'IPv6',
    blocks: [
      { dev: 'R1', lines: [
        'ipv6 unicast-routing',
        'interface g0/0',
        ' ipv6 address 2001:db8:acad:10::1/64',
        ' ipv6 address fe80::1 link-local',
        ' no shutdown',
        ' exit',
        'interface s0/0/0',
        ' ipv6 address 2001:db8:acad:ff::1/64',
        ' ipv6 address fe80::1 link-local',
        ' exit',
        'ipv6 route ::/0 2001:db8:acad:ff::2',
      ] },
      { dev: 'R1', role: 'OSPFv3 instead of static routes', lines: [
        'ipv6 router ospf 1',
        ' router-id 1.1.1.1',
        ' exit',
        'interface g0/0',
        ' ipv6 ospf 1 area 0',
        ' exit',
        'interface s0/0/0',
        ' ipv6 ospf 1 area 0',
        ' exit',
      ] },
      { dev: 'PC1', role: 'Desktop > IP Configuration', gui: true, lines: ['IPv6 Configuration  Automatic'] },
    ],
    check: ['show ipv6 interface brief', 'show ipv6 route', 'show ipv6 ospf neighbor'],
  },
  {
    topic: 'IPv6 over IPv4 tunnel',
    blocks: [
      { dev: 'R1', role: 'Tunnel end', lines: [
        'ipv6 unicast-routing',
        'interface g0/0',
        ' ipv6 address 2001:db8:acad:3::1/64',
        ' ipv6 address fe80::1 link-local',
        ' no shutdown',
        ' exit',
        'interface s0/0/0',
        ' ip address 10.0.0.1 255.0.0.0',
        ' no shutdown',
        ' exit',
        '! The two tunnel ends must reach each other over IPv4 first',
        'ip route 192.168.0.0 255.255.255.0 10.0.0.2',
        'interface tunnel 0',
        ' ipv6 address 3001::1/64',
        ' tunnel source s0/0/0',
        ' tunnel destination 192.168.0.2',
        ' tunnel mode ipv6ip',
        ' exit',
        'ipv6 route 2001:db8:acad:4::/64 tunnel 0',
      ] },
      { dev: 'R2', role: 'IPv4 only, in the middle', lines: [
        'interface s0/0/0',
        ' ip address 10.0.0.2 255.0.0.0',
        ' no shutdown',
        ' exit',
        'interface s0/0/1',
        ' ip address 192.168.0.1 255.255.255.0',
        ' clock rate 64000',
        ' no shutdown',
        ' exit',
        '! No IPv6 here: it only sees IPv4 packets between 10.0.0.1 and 192.168.0.2',
      ] },
      { dev: 'R3', role: 'Other tunnel end', lines: [
        'ipv6 unicast-routing',
        'interface g0/0',
        ' ipv6 address 2001:db8:acad:4::1/64',
        ' ipv6 address fe80::1 link-local',
        ' no shutdown',
        ' exit',
        'interface s0/0/1',
        ' ip address 192.168.0.2 255.255.255.0',
        ' no shutdown',
        ' exit',
        'ip route 10.0.0.0 255.0.0.0 192.168.0.1',
        '! Source and destination are the reverse of R1',
        'interface tunnel 0',
        ' ipv6 address 3001::2/64',
        ' tunnel source s0/0/1',
        ' tunnel destination 10.0.0.1',
        ' tunnel mode ipv6ip',
        ' exit',
        'ipv6 route ::/0 tunnel 0',
      ] },
      { dev: 'R1, R3', role: 'OSPFv3 across the tunnel instead of static routes', lines: [
        'ipv6 router ospf 1',
        '! 3.3.3.3 on R3',
        ' router-id 1.1.1.1',
        ' exit',
        'interface tunnel 0',
        ' ipv6 ospf 1 area 0',
        ' exit',
        'interface g0/0',
        ' ipv6 ospf 1 area 0',
        ' exit',
      ] },
      { dev: 'PC2', role: 'Desktop > IP Configuration', gui: true, lines: [
        'IPv6 Address     2001:db8:acad:4::2/64',
        'Default Gateway  fe80::1',
      ] },
    ],
    check: ['show interfaces tunnel 0', 'show ipv6 interface brief', 'show ipv6 route', 'ping 192.168.0.2', 'ping 3001::2'],
  },
  {
    topic: 'HSRP',
    blocks: [
      { dev: 'R1', role: 'Active', lines: [
        'interface g0/0',
        ' ip address 192.168.10.2 255.255.255.0',
        ' standby 1 ip 192.168.10.1',
        ' standby 1 priority 110',
        ' standby 1 preempt',
        ' no shutdown',
        ' exit',
      ] },
      { dev: 'R2', role: 'Standby', lines: [
        'interface g0/0',
        ' ip address 192.168.10.3 255.255.255.0',
        ' standby 1 ip 192.168.10.1',
        ' no shutdown',
        ' exit',
      ] },
      { dev: 'PC1', role: 'Desktop > IP Configuration', gui: true, lines: ['Default Gateway  192.168.10.1'] },
    ],
    check: ['show standby brief', 'show standby'],
  },
  {
    topic: 'Network services',
    blocks: [
      { dev: 'R1', lines: [
        'ntp server 192.168.10.100',
        'service timestamps log datetime msec',
        'logging 192.168.10.100',
        'snmp-server community ITSro RO',
      ] },
      { dev: 'Server0', role: 'Services', gui: true, lines: ['NTP     On', 'SYSLOG  On'] },
    ],
    check: ['show ntp status', 'show clock', 'show logging'],
  },
];

const WRAP_START = ['enable', 'configure terminal'];
const WRAP_END = ['end', 'write memory'];

// The lines as pasted: notes translated, and with enable ... write memory around them when asked.
function blockLines(block, wrap) {
  const lines = block.lines.map((line) => (line.startsWith('! ') ? `! ${t(line.slice(2))}` : line));
  return wrap && !block.exec && !block.gui ? [...WRAP_START, ...lines, ...WRAP_END] : lines;
}

const codeHtml = (lines) => lines.map((line) => (line.startsWith('!') ? `<span class="c">${esc(line)}</span>` : esc(line))).join('\n');

export function init() {
  const picker = $('#topics-picker');
  const out = $('#topics-out');
  const wrapBox = $('#topics-wrap');
  let current = RECIPES.some((r) => r.topic === saved.topicsPick) ? saved.topicsPick : RECIPES[0].topic;
  wrapBox.checked = Boolean(saved.topicsWrap);

  picker.innerHTML = RECIPES.map((r) => `<button type="button" class="topic-chip" data-topic="${esc(r.topic)}">${esc(t(r.topic))}</button>`).join('');

  const draw = () => {
    const recipe = RECIPES.find((r) => r.topic === current);
    for (const button of $$('.topic-chip', picker)) button.setAttribute('aria-pressed', String(button.dataset.topic === current));
    const head = (b, i) => `<div class="check-fix-head"><span class="topic-dev"><strong>${esc(b.dev)}</strong>${b.role ? ` <span>${esc(t(b.role))}</span>` : ''}</span>${
      b.gui ? '' : `<button class="button small" type="button" data-copy-block="${i}">${COPY_ICON}<span>${esc(t('Copy'))}</span></button>`}</div>`;
    out.innerHTML = `
      <h3 class="section-title">${esc(t(recipe.topic))}</h3>
      ${recipe.blocks.map((b, i) => `<div class="check-fix-block${b.gui ? ' gui' : ''}">${head(b, i)}<pre class="code">${codeHtml(blockLines(b, wrapBox.checked))}</pre></div>`).join('')}
      <div class="check-fix-block"><div class="check-fix-head"><span class="topic-dev"><strong>${esc(t('Check'))}</strong> <span>${esc(t('at the # prompt'))}</span></span></div><pre class="code">${codeHtml(recipe.check)}</pre></div>`;
  };

  picker.addEventListener('click', (event) => {
    const button = event.target.closest('.topic-chip');
    if (!button) return;
    current = button.dataset.topic;
    save({ topicsPick: current });
    draw();
  });
  wrapBox.addEventListener('change', () => {
    save({ topicsWrap: wrapBox.checked });
    draw();
  });
  out.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy-block]');
    if (!button) return;
    const block = RECIPES.find((r) => r.topic === current).blocks[Number(button.dataset.copyBlock)];
    copyText(blockLines(block, wrapBox.checked).join('\n'), button);
  });
  draw();
}
