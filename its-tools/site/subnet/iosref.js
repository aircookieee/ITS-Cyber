// Searchable IOS command reference.
import { $, esc, tally } from './ui.js';
import { t, lang } from './i18n.js';

export const MODES = {
  user: { prompt: 'R1>', name: t('User EXEC') },
  exec: { prompt: 'R1#', name: t('Privileged EXEC') },
  config: { prompt: 'R1(config)#', name: t('Global configuration') },
  if: { prompt: 'R1(config-if)#', name: t('Interface') },
  range: { prompt: 'S1(config-if-range)#', name: t('Interface range') },
  subif: { prompt: 'R1(config-subif)#', name: t('Subinterface') },
  line: { prompt: 'R1(config-line)#', name: t('Line') },
  vlan: { prompt: 'S1(config-vlan)#', name: t('VLAN') },
  router: { prompt: 'R1(config-router)#', name: t('Routing protocol') },
  rtr6: { prompt: 'R1(config-rtr)#', name: t('OSPFv3') },
  dhcp: { prompt: 'R1(dhcp-config)#', name: t('DHCP pool') },
  dhcp6: { prompt: 'R1(config-dhcpv6)#', name: t('DHCPv6 pool') },
  nacl: { prompt: 'R1(config-ext-nacl)#', name: t('Named ACL') },
};

export const TOPICS = [
  'Moving around', 'Basics and security', 'Interfaces', 'VLANs and trunks', 'EtherChannel', 'Static routing',
  'OSPF', 'EIGRP and RIP', 'DHCP', 'IPv6', 'NAT', 'Access lists', 'Layer 3 switching', 'Checking and troubleshooting',
  'Spanning tree', 'Switch security', 'HSRP', 'Network services',
].map((name) => t(name));

// [mode, topic index, command, what it does]
const C = [
  ['user', 0, 'enable', 'Go from user EXEC (>) to privileged EXEC (#).'],
  ['exec', 0, 'disable', 'Back to user EXEC.'],
  ['exec', 0, 'configure terminal', 'Enter global configuration mode. Short form: conf t.'],
  ['config', 0, 'exit', 'Go up one mode, for example from interface to global configuration.'],
  ['config', 0, 'end', 'Leave configuration mode straight back to privileged EXEC. Ctrl+Z does the same.'],
  ['config', 0, 'do <command>', 'Run an EXEC command (show, ping, write) without leaving configuration mode.'],
  ['exec', 0, 'copy running-config startup-config', 'Save the configuration so it survives a reload. write memory does the same.'],
  ['exec', 0, 'write memory', 'Save the configuration. Short form: wr.'],
  ['exec', 0, 'reload', 'Restart the device. Unsaved changes are lost.'],
  ['exec', 0, 'erase startup-config', 'Delete the saved configuration; after a reload the device starts blank.'],
  ['exec', 0, 'delete vlan.dat', 'On a switch, delete the VLAN database too. Do this with erase startup-config to reset a switch.'],
  ['config', 0, '<command> ?', 'Type ? after a command or a partial word to list what can follow. Tab completes a word.'],
  ['config', 0, 'no <command>', 'Undo a command, for example no shutdown or no ip address.'],

  ['config', 1, 'hostname <name>', 'Name the device. The prompt changes to the new name.'],
  ['config', 1, 'no ip domain-lookup', 'Stop the device treating mistyped commands as host names to look up.'],
  ['config', 1, 'enable secret <password>', 'Password for enable, stored as a hash.'],
  ['config', 1, 'service password-encryption', 'Hide plain-text passwords in the config with weak type 7 encryption.'],
  ['config', 1, 'banner motd #<text>#', 'Message shown to anyone who connects. The first character is the delimiter.'],
  ['config', 1, 'line console 0', 'Configure the console port.'],
  ['config', 1, 'line vty 0 4', 'Configure remote access lines (0 15 on switches).'],
  ['line', 1, 'password <password>', 'Password for the line.'],
  ['line', 1, 'login', 'Ask for the line password.'],
  ['line', 1, 'login local', 'Ask for a username and secret from the local user list.'],
  ['line', 1, 'transport input ssh', 'Only accept SSH on these lines, not Telnet.'],
  ['line', 1, 'exec-timeout <minutes> <seconds>', 'Log out idle sessions.'],
  ['line', 1, 'logging synchronous', 'Stop log messages breaking up what you are typing.'],
  ['config', 1, 'ip domain-name <domain>', 'Domain name, needed to generate SSH keys.'],
  ['config', 1, 'username <user> secret <password>', 'Create a local user for login local.'],
  ['config', 1, 'username <user> privilege <0-15> secret <password>', 'A local user at a privilege level. 15 lands at the # prompt, 1 (the default) at >.'],
  ['config', 1, 'crypto key generate rsa general-keys modulus 1024', 'Create the RSA keys that enable SSH. Needs a hostname and domain name.'],
  ['config', 1, 'ip ssh version 2', 'Allow only SSH version 2.'],
  ['config', 1, 'security passwords min-length <n>', 'Refuse passwords shorter than n characters.'],
  ['config', 1, 'login block-for <s> attempts <n> within <s>', 'Block logins for a while after repeated failures.'],

  ['config', 2, 'interface <name>', 'Configure one interface, for example interface g0/0.'],
  ['config', 2, 'interface range <first> - <last>', 'Configure several interfaces at once, for example interface range f0/1 - 10.'],
  ['if', 2, 'ip address <address> <mask>', 'Set the IPv4 address and subnet mask.'],
  ['if', 2, 'ip address dhcp', 'Get the address from a DHCP server, for example from the ISP.'],
  ['if', 2, 'no shutdown', 'Turn the interface on. Router interfaces start shut down.'],
  ['if', 2, 'shutdown', 'Turn the interface off.'],
  ['if', 2, 'description <text>', 'Note what the interface connects to.'],
  ['if', 2, 'clock rate <bps>', 'On the DCE end of a serial cable, set the line speed, for example 64000.'],
  ['if', 2, 'bandwidth <kbps>', 'Tell routing protocols the link speed. Does not change the real speed.'],
  ['if', 2, 'duplex full', 'Force full duplex. Usually left on auto.'],
  ['config', 2, 'interface loopback <n>', 'A virtual interface that is always up. Handy for router IDs and tests.'],

  ['config', 3, 'vlan <id>', 'Create a VLAN and enter VLAN configuration.'],
  ['vlan', 3, 'name <name>', 'Name the VLAN.'],
  ['if', 3, 'switchport mode access', 'Make the port an access port: one VLAN, untagged.'],
  ['if', 3, 'switchport access vlan <id>', 'Put the access port in a VLAN.'],
  ['if', 3, 'switchport mode trunk', 'Make the port a trunk that carries several VLANs, tagged with 802.1Q.'],
  ['if', 3, 'switchport trunk native vlan <id>', 'The VLAN sent untagged on the trunk. Must match on both ends.'],
  ['if', 3, 'switchport trunk allowed vlan <list>', 'Limit which VLANs cross the trunk, for example 10,20,99.'],
  ['if', 3, 'switchport trunk encapsulation dot1q', 'On a 3560, choose 802.1Q before switchport mode trunk.'],
  ['if', 3, 'switchport nonegotiate', 'Stop sending DTP to negotiate trunking.'],
  ['config', 3, 'interface vlan <id>', 'A switch\'s VLAN interface (SVI), for its management address or, on a Layer 3 switch, a gateway.'],
  ['config', 3, 'ip default-gateway <address>', 'On a Layer 2 switch, the router to send management traffic to.'],
  ['subif', 3, 'encapsulation dot1Q <vlan>', 'On a router subinterface (g0/0.10), the VLAN it serves. Comes before ip address.'],
  ['subif', 3, 'encapsulation dot1Q <vlan> native', 'Use this subinterface for the trunk\'s untagged native VLAN.'],
  ['exec', 3, 'show vlan brief', 'VLANs with their names and access ports.'],
  ['exec', 3, 'show interfaces trunk', 'Trunk ports, their native VLAN and which VLANs they carry.'],
  ['exec', 3, 'show interfaces <port> switchport', 'Mode, access VLAN and trunk settings of one port.'],

  ['range', 4, 'channel-group <n> mode active', 'Bundle the ports with LACP, starting the negotiation. Pairs with active or passive.'],
  ['range', 4, 'channel-group <n> mode passive', 'LACP, waiting for the other end. Passive on both ends never forms a channel.'],
  ['range', 4, 'channel-group <n> mode desirable', 'Bundle with Cisco PAgP, starting the negotiation. Pairs with desirable or auto.'],
  ['range', 4, 'channel-group <n> mode auto', 'PAgP, waiting for the other end.'],
  ['range', 4, 'channel-group <n> mode on', 'Force a channel without negotiation. Both ends must be on.'],
  ['config', 4, 'interface port-channel <n>', 'Configure the bundle as one interface. Settings here apply to every member.'],
  ['exec', 4, 'show etherchannel summary', 'Each Port-channel with its flags: SU = in use, P = bundled member, D = down, I = standalone.'],
  ['exec', 4, 'show etherchannel port-channel', 'Details of each channel and the protocol in use.'],

  ['config', 5, 'ip route <network> <mask> <next hop>', 'Static route to a network through a next-hop address.'],
  ['config', 5, 'ip route <network> <mask> <interface>', 'Static route out of an interface (best on serial links).'],
  ['config', 5, 'ip route 0.0.0.0 0.0.0.0 <next hop>', 'Default route: where to send anything with no better match.'],
  ['config', 5, 'ip route <network> <mask> <next hop> <distance>', 'Floating static route: a backup with a higher administrative distance.'],
  ['config', 5, 'ipv6 route ::/0 <next hop>', 'IPv6 default route.'],
  ['exec', 5, 'show ip route', 'Routing table. C connected, L local, S static, O OSPF, D EIGRP, R RIP, * candidate default.'],
  ['exec', 5, 'show ip route static', 'Only the static routes.'],

  ['config', 6, 'router ospf <process id>', 'Start OSPF. The process ID only matters on this router.'],
  ['router', 6, 'network <network> <wildcard> area <area>', 'Run OSPF on interfaces in this range, for example network 192.168.10.0 0.0.0.255 area 0.'],
  ['router', 6, 'router-id <a.b.c.d>', 'Fix the router ID. Takes effect after clear ip ospf process.'],
  ['router', 6, 'passive-interface <interface>', 'Advertise the network but send no hellos there, for LANs with no routers.'],
  ['router', 6, 'default-information originate', 'Share this router\'s default route with the other OSPF routers.'],
  ['router', 6, 'auto-cost reference-bandwidth <Mbps>', 'Make OSPF cost tell fast links apart. Set the same on every router.'],
  ['if', 6, 'ip ospf <process id> area <area>', 'Run OSPF on this interface without a network statement.'],
  ['if', 6, 'ip ospf priority <0-255>', 'DR election priority. 0 never becomes DR.'],
  ['if', 6, 'ip ospf cost <cost>', 'Override the interface cost.'],
  ['if', 6, 'ip ospf network point-to-point', 'No DR or BDR election on this link. Set it on both ends.'],
  ['if', 6, 'ip ospf hello-interval <seconds>', 'Hello timer. Must match on both ends, or no adjacency forms.'],
  ['if', 6, 'ip ospf dead-interval <seconds>', 'How long without hellos before the neighbor is dropped. Must match too.'],
  ['exec', 6, 'show ip ospf interface <interface>', 'Network type, cost, priority, DR and BDR, and the timers for one interface.'],
  ['exec', 6, 'show ip ospf neighbor', 'Neighbors and their state. FULL means the adjacency is up.'],
  ['exec', 6, 'show ip ospf interface brief', 'Interfaces running OSPF with their area, cost and DR/BDR role.'],
  ['exec', 6, 'show ip protocols', 'Routing protocols running, router ID, networks and passive interfaces.'],
  ['exec', 6, 'clear ip ospf process', 'Restart OSPF, for example after changing the router ID.'],

  ['config', 7, 'router eigrp <as>', 'Start EIGRP. The AS number must match on all neighbors.'],
  ['router', 7, 'network <network> <wildcard>', 'Run EIGRP on interfaces in this range.'],
  ['router', 7, 'eigrp router-id <a.b.c.d>', 'Fix the EIGRP router ID.'],
  ['router', 7, 'no auto-summary', 'Advertise subnets as they are instead of summarizing at classful boundaries.'],
  ['router', 7, 'redistribute static', 'In EIGRP, advertise static routes, including the default route.'],
  ['exec', 7, 'show ip eigrp neighbors', 'EIGRP neighbors and how long they have been up.'],
  ['exec', 7, 'show ip eigrp topology', 'Successors and feasible successors for each network.'],
  ['config', 7, 'router rip', 'Start RIP.'],
  ['router', 7, 'version 2', 'Use RIPv2, which sends subnet masks.'],
  ['router', 7, 'network <classful network>', 'In RIP, the classful network, for example network 192.168.10.0 or network 10.0.0.0.'],
  ['exec', 7, 'show ip rip database', 'Routes RIP knows about.'],

  ['config', 8, 'ip dhcp excluded-address <first> <last>', 'Addresses the pool must not hand out, such as the gateway and servers. Set before the pool.'],
  ['config', 8, 'ip dhcp pool <name>', 'Create a DHCP pool.'],
  ['dhcp', 8, 'network <network> <mask>', 'The subnet the pool hands addresses from.'],
  ['dhcp', 8, 'default-router <address>', 'The gateway given to clients.'],
  ['dhcp', 8, 'dns-server <address>', 'The DNS server given to clients.'],
  ['dhcp', 8, 'domain-name <domain>', 'The domain name given to clients.'],
  ['if', 8, 'ip helper-address <server>', 'DHCP relay: forward broadcasts from this subnet to a DHCP server elsewhere.'],
  ['exec', 8, 'show ip dhcp binding', 'Addresses leased and to which MAC.'],
  ['exec', 8, 'show ip dhcp pool', 'Pools with their range and leased count.'],
  ['exec', 8, 'show ip dhcp conflict', 'Addresses found in use by someone else.'],

  ['config', 9, 'ipv6 unicast-routing', 'Let the router forward IPv6 and send router advertisements. Needed for SLAAC.'],
  ['if', 9, 'ipv6 address <prefix>/<length>', 'Set an IPv6 global address, for example 2001:db8:acad:10::1/64.'],
  ['if', 9, 'ipv6 address <prefix>/64 eui-64', 'Build the interface ID from the MAC address.'],
  ['if', 9, 'ipv6 address fe80::1 link-local', 'Set a readable link-local address instead of the EUI-64 one.'],
  ['if', 9, 'ipv6 address autoconfig', 'Get an address with SLAAC, as a client.'],
  ['if', 9, 'ipv6 enable', 'Turn on IPv6 with only a link-local address.'],
  ['if', 9, 'ipv6 nd other-config-flag', 'Tell hosts: use SLAAC for the address, ask DHCPv6 for DNS (stateless DHCPv6).'],
  ['if', 9, 'ipv6 nd managed-config-flag', 'Tell hosts: get the address from DHCPv6 (stateful DHCPv6).'],
  ['if', 9, 'ipv6 nd prefix default no-autoconfig', 'With stateful DHCPv6, stop hosts also building a SLAAC address.'],
  ['config', 9, 'ipv6 dhcp pool <name>', 'Create a DHCPv6 pool.'],
  ['dhcp6', 9, 'address prefix <prefix>/64', 'Stateful pool: the prefix to lease addresses from.'],
  ['dhcp6', 9, 'dns-server <address>', 'IPv6 DNS server for clients.'],
  ['dhcp6', 9, 'domain-name <domain>', 'Domain name for clients.'],
  ['if', 9, 'ipv6 dhcp server <pool>', 'Serve this DHCPv6 pool on the interface.'],
  ['config', 9, 'ipv6 router ospf <process id>', 'Start OSPFv3. Needs a router-id if the router has no IPv4 address.'],
  ['rtr6', 9, 'router-id <a.b.c.d>', 'The OSPFv3 router ID, still written like an IPv4 address.'],
  ['if', 9, 'ipv6 ospf <process id> area <area>', 'Run OSPFv3 on this interface. OSPFv3 has no network statements.'],
  ['exec', 9, 'show ipv6 interface brief', 'Interfaces with their link-local and global IPv6 addresses.'],
  ['exec', 9, 'show ipv6 route', 'IPv6 routing table.'],
  ['exec', 9, 'show ipv6 neighbors', 'IPv6 neighbor cache, the IPv6 version of the ARP table.'],
  ['exec', 9, 'show ipv6 dhcp pool', 'DHCPv6 pools and their settings.'],
  ['config', 9, 'ipv6 router rip <name>', 'Start a RIPng process. The name only matters on this router.'],
  ['if', 9, 'ipv6 rip <name> enable', 'Run RIPng on this interface. Like OSPFv3, RIPng has no network statements.'],
  ['exec', 9, 'show ipv6 rip', 'RIPng processes, their port (521) and update timers.'],
  ['exec', 9, 'show ipv6 route rip', 'Only the IPv6 routes learned through RIPng (R).'],
  ['exec', 9, 'show ipv6 protocols', 'IPv6 routing protocols and the interfaces each one runs on.'],
  ['config', 9, 'interface tunnel <number>', 'Create a tunnel interface: a virtual point-to-point link across another network.'],
  ['if', 9, 'tunnel source <interface>', 'Where the tunnel starts: the interface (or address) facing the far router.'],
  ['if', 9, 'tunnel destination <address>', 'The far router\'s IPv4 address that the tunnel runs to.'],
  ['if', 9, 'tunnel mode ipv6ip', 'Carry IPv6 inside IPv4 (6in4). Without it the tunnel is GRE, which carries IPv4 and IPv6.'],
  ['if', 9, 'ipv6 address <tunnel prefix>::1/64', 'On the tunnel interface: an address from the tunnel\'s own prefix. Both ends share it, like a point-to-point link.'],
  ['config', 9, 'ipv6 route <remote network>/64 tunnel <number>', 'Send traffic for an IPv6 network on the far side into the tunnel.'],
  ['config', 9, 'ipv6 route ::/0 tunnel <number>', 'IPv6 default route through the tunnel.'],
  ['exec', 9, 'show interfaces tunnel <number>', 'Tunnel state, source, destination and the tunnel protocol.'],
  ['exec', 9, 'ping <far tunnel address>', 'Test the tunnel itself, for example ping 3001::2. If it fails, check that the two endpoints can ping each other over IPv4 first.'],

  ['if', 10, 'ip nat inside', 'Mark a LAN-side interface for NAT.'],
  ['if', 10, 'ip nat outside', 'Mark the internet-side interface for NAT.'],
  ['config', 10, 'access-list 1 permit <network> <wildcard>', 'List which inside addresses may be translated.'],
  ['config', 10, 'ip nat inside source list 1 interface <outside> overload', 'PAT: share the outside interface\'s address among all inside hosts.'],
  ['config', 10, 'ip nat pool <name> <first> <last> netmask <mask>', 'A range of public addresses for dynamic NAT.'],
  ['config', 10, 'ip nat inside source list 1 pool <name>', 'Dynamic NAT: one public address per inside host from the pool. Add overload for PAT.'],
  ['config', 10, 'ip nat inside source static <inside> <outside>', 'Static NAT: one inside host always appears as one public address.'],
  ['config', 10, 'ip nat inside source static tcp <inside> <port> <outside> <port>', 'Port forwarding: send a public port to a server inside.'],
  ['exec', 10, 'show ip nat translations', 'Current translations: inside local, inside global, outside addresses.'],
  ['exec', 10, 'show ip nat statistics', 'Inside and outside interfaces, hits and misses.'],
  ['exec', 10, 'clear ip nat translation *', 'Remove dynamic translations.'],

  ['config', 11, 'access-list <1-99> permit|deny <source> <wildcard>', 'Numbered standard ACL: matches the source address only. Place it near the destination.'],
  ['config', 11, 'access-list <100-199> permit|deny <protocol> <source> <destination> eq <port>', 'Numbered extended ACL: protocol, source, destination and port. Place it near the source.'],
  ['config', 11, 'ip access-list standard <name>', 'Create a named standard ACL.'],
  ['config', 11, 'ip access-list extended <name>', 'Create a named extended ACL.'],
  ['nacl', 11, 'permit tcp <source> <destination> eq 80', 'A rule inside a named ACL. Rules are checked top to bottom, first match wins.'],
  ['nacl', 11, 'remark <text>', 'A comment line in the ACL.'],
  ['config', 11, 'host <a.b.c.d>', 'In a rule, one address. Same as <a.b.c.d> 0.0.0.0.'],
  ['config', 11, 'any', 'In a rule, every address. Same as 0.0.0.0 255.255.255.255.'],
  ['if', 11, 'ip access-group <acl> in|out', 'Apply an ACL to traffic entering or leaving the interface. One per direction.'],
  ['line', 11, 'access-class <acl> in', 'Limit who can open Telnet or SSH sessions to the device.'],
  ['exec', 11, 'show access-lists', 'ACLs with their rules and how many packets matched each.'],
  ['exec', 11, 'show ip interface <interface>', 'Which ACLs are applied to the interface, in and out.'],
  ['exec', 11, 'clear access-list counters', 'Reset the match counters.'],

  ['config', 12, 'ip routing', 'Let a Layer 3 switch route between VLANs.'],
  ['if', 12, 'no switchport', 'Turn a switch port into a routed port that takes an IP address.'],
  ['config', 12, 'sdm prefer lanbase-routing', 'On a 2960, enable basic routing (needs a reload).'],
  ['if', 12, 'ip helper-address <server>', 'On an SVI, relay DHCP requests to a server.'],

  ['exec', 13, 'show running-config', 'The configuration in use now.'],
  ['exec', 13, 'show startup-config', 'The saved configuration.'],
  ['exec', 13, 'show ip interface brief', 'Every interface with its IPv4 address and status. Start here.'],
  ['exec', 13, 'show interfaces <interface>', 'Status, speed, errors and counters of one interface.'],
  ['exec', 13, 'show version', 'IOS version, uptime, model and interfaces.'],
  ['exec', 13, 'show cdp neighbors', 'Directly connected Cisco devices and the ports they connect on.'],
  ['exec', 13, 'show mac address-table', 'On a switch, which MAC address was learned on which port and VLAN.'],
  ['exec', 13, 'show arp', 'IPv4 address to MAC mappings the device knows.'],
  ['exec', 13, 'show controllers <serial>', 'On a serial interface, shows whether this end is DCE (needs clock rate).'],
  ['exec', 13, 'ping <address>', 'Test reachability. ! = reply, . = timeout, U = unreachable.'],
  ['exec', 13, 'traceroute <address>', 'List the routers on the way to an address.'],
  ['exec', 13, 'show running-config | include <text>', 'Only the lines containing the text. section and begin also work.'],
  ['exec', 13, 'debug ip packet', 'Print packets as they pass. undebug all turns debugging off.'],
  ['exec', 13, 'terminal monitor', 'Show log and debug messages in a Telnet or SSH session.'],
  ['config', 3, 'vtp mode transparent', 'Keep this switch\'s VLANs to itself and pass VTP messages on unchanged. server and client share VLANs.'],
  ['config', 3, 'vtp domain <name>', 'VTP domain. Switches only share VLANs within the same domain.'],
  ['exec', 3, 'show vtp status', 'VTP mode, domain and configuration revision.'],
  ['range', 3, 'switchport voice vlan <id>', 'Tag IP phone traffic into the voice VLAN, while the PC behind the phone stays in the access VLAN.'],

  ['config', 14, 'spanning-tree mode rapid-pvst', 'Rapid PVST+: converges in seconds instead of 30 to 50. pvst is the default.'],
  ['config', 14, 'spanning-tree vlan <vlans> root primary', 'Make this switch the root bridge for the VLANs (sets priority 24576 or lower).'],
  ['config', 14, 'spanning-tree vlan <vlans> root secondary', 'Backup root bridge (priority 28672).'],
  ['config', 14, 'spanning-tree vlan <vlans> priority <0-61440>', 'Set the bridge priority directly, in steps of 4096. Lowest wins.'],
  ['range', 14, 'spanning-tree portfast', 'Forward at once on ports with PCs, skipping listening and learning.'],
  ['range', 14, 'spanning-tree bpduguard enable', 'Shut the port (err-disabled) if a BPDU arrives, meaning a switch was plugged in.'],
  ['config', 14, 'spanning-tree portfast default', 'PortFast on every access port.'],
  ['exec', 14, 'show spanning-tree vlan <id>', 'Root bridge, this switch\'s priority, and each port\'s role (Root, Desg, Altn) and state.'],
  ['exec', 14, 'show spanning-tree summary', 'Mode, which VLANs this switch is root for, and PortFast and BPDU guard defaults.'],
  ['exec', 14, 'show interfaces status err-disabled', 'Ports shut down by BPDU guard or port security. shutdown then no shutdown brings one back.'],

  ['range', 15, 'switchport port-security', 'Turn on port security. The port must be an access port first.'],
  ['range', 15, 'switchport port-security maximum <n>', 'How many MAC addresses may use the port. 1 by default.'],
  ['range', 15, 'switchport port-security mac-address sticky', 'Learn the MAC addresses seen and add them to the running-config.'],
  ['range', 15, 'switchport port-security violation <shutdown|restrict|protect>', 'shutdown err-disables the port; restrict drops and logs; protect drops silently.'],
  ['exec', 15, 'show port-security', 'Secured ports, their maximum, current count and violation action.'],
  ['exec', 15, 'show port-security interface <interface>', 'Status (Secure-up or Secure-shutdown), last source MAC and violation count.'],
  ['exec', 15, 'show port-security address', 'The secure MAC addresses learned on each port.'],
  ['config', 15, 'ip dhcp snooping', 'Turn on DHCP snooping. Also list the VLANs with ip dhcp snooping vlan.'],
  ['config', 15, 'ip dhcp snooping vlan <vlans>', 'VLANs where DHCP replies are only accepted on trusted ports.'],
  ['config', 15, 'no ip dhcp snooping information option', 'Don\'t add option 82. Without this, a router acting as DHCP server often ignores the requests.'],
  ['if', 15, 'ip dhcp snooping trust', 'Trust this port: the uplink toward the DHCP server.'],
  ['range', 15, 'ip dhcp snooping limit rate <pps>', 'Err-disable an untrusted port that sends more DHCP requests per second than this.'],
  ['exec', 15, 'show ip dhcp snooping binding', 'MAC, IP address, VLAN and port of each host that got an address over DHCP.'],
  ['config', 15, 'ip arp inspection vlan <vlans>', 'Dynamic ARP inspection: drop ARP replies that don\'t match the DHCP snooping table.'],
  ['if', 15, 'ip arp inspection trust', 'Skip ARP inspection on this port (uplinks).'],
  ['exec', 15, 'show ip arp inspection', 'VLANs inspected and how many ARP packets were dropped.'],

  ['if', 16, 'standby <group> ip <virtual address>', 'Join an HSRP group. Hosts use the virtual address as their default gateway.'],
  ['if', 16, 'standby <group> priority <0-255>', 'Higher priority becomes active. 100 by default.'],
  ['if', 16, 'standby <group> preempt', 'Take the active role back when this router has the higher priority again.'],
  ['if', 16, 'standby version 2', 'HSRP version 2: groups 0 to 4095 and IPv6 support. Both routers must match.'],
  ['exec', 16, 'show standby brief', 'Each group with its priority, P for preempt, state (Active or Standby) and virtual IP.'],
  ['exec', 16, 'show standby', 'Full detail, including the virtual MAC address and timers.'],

  ['config', 17, 'ntp server <address>', 'Take the time from an NTP server.'],
  ['exec', 17, 'show ntp associations', 'NTP servers; * marks the one the clock is synchronized to.'],
  ['exec', 17, 'show clock detail', 'The time and where it comes from.'],
  ['config', 17, 'logging <address>', 'Send log messages to a syslog server. Same as logging host.'],
  ['config', 17, 'logging trap <level>', 'Only send messages at this severity or more serious: 0 emergencies to 7 debugging.'],
  ['config', 17, 'service timestamps log datetime msec', 'Stamp log messages with the date and time.'],
  ['exec', 17, 'show logging', 'Logging settings and the recent messages.'],
  ['config', 17, 'snmp-server community <name> RO', 'Read-only SNMP community. RW allows changes too.'],
  ['config', 17, 'lldp run', 'Turn on LLDP, the vendor-neutral neighbor discovery protocol.'],
  ['exec', 17, 'show lldp neighbors', 'Neighbors found by LLDP.'],
  ['config', 17, 'no cdp run', 'Turn off CDP on the whole device. no cdp enable turns it off on one interface.'],
  ['exec', 17, 'show cdp neighbors detail', 'Neighbors with their IP address and IOS version.'],
  ['exec', 17, 'copy running-config tftp:', 'Back up the configuration to a TFTP server. You are asked for its address and a file name.'],
].map(([mode, topic, cmd, desc]) => ({ mode, topic: TOPICS[topic], cmd, desc: t(desc) }));

export const COMMANDS = C;

const highlight = (cmd) => esc(cmd).replace(/&lt;([^&]+)&gt;/g, '<i>&lt;$1&gt;</i>');

// In Italian, "e" finds "è" and so on: accents are ignored when searching.
const fold = lang === 'it' ? (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : (text) => text;

// Matches the command (English) and the description, topic and mode name as shown.
export function search(query, topic = '') {
  const words = fold(query.toLowerCase()).split(/\s+/).filter(Boolean);
  return COMMANDS.filter((c) => {
    if (topic && c.topic !== topic) return false;
    const hay = fold(`${c.cmd} ${c.desc} ${c.topic} ${MODES[c.mode].name}`.toLowerCase());
    return words.every((w) => hay.includes(w));
  });
}

export function init() {
  const input = $('#ref-search');
  const select = $('#ref-topic');
  const out = $('#ref-results');
  const countNode = $('#ref-count');
  select.innerHTML = `<option value="">${esc(t('All topics'))}</option>${TOPICS.map((name) => `<option>${esc(name)}</option>`).join('')}`;
  const draw = () => {
    const found = search(input.value, select.value);
    countNode.innerHTML = tally(found.length === COMMANDS.length ? t('{n} commands', { n: found.length }) : t('{n} of {total} commands', { n: found.length, total: COMMANDS.length }));
    if (!found.length) {
      out.innerHTML = `<p class="hint empty-list">${esc(t('Nothing matches. Try fewer words, or a command such as ospf, trunk or nat.'))}</p>`;
      return;
    }
    const groups = new Map();
    for (const c of found) {
      if (!groups.has(c.topic)) groups.set(c.topic, []);
      groups.get(c.topic).push(c);
    }
    out.innerHTML = [...groups].map(([topic, list]) => `
      <section class="ref-group">
        <h3 class="section-title">${esc(topic)}</h3>
        <dl class="ref-list">${list.map((c) => `
          <div class="ref-row">
            <dt><span class="ref-prompt" title="${esc(t('{mode} mode', { mode: MODES[c.mode].name }))}">${esc(MODES[c.mode].prompt)}</span> <code>${highlight(c.cmd)}</code></dt>
            <dd>${esc(c.desc)}</dd>
          </div>`).join('')}
        </dl>
      </section>`).join('');
  };
  input.addEventListener('input', draw);
  select.addEventListener('change', draw);
  draw();
}
