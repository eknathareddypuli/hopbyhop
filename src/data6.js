"use strict";
/* ============ v5: IPv6 and NAT64 (the first journey that changes IP version mid-path) ============ */
Object.assign(DOCS, {
  rfc8200:{l:'RFC 8200 · IPv6 specification',u:R(8200),k:'Standard',s:'Internet Standard'},
  rfc6146:{l:'RFC 6146 · Stateful NAT64',u:R(6146),k:'Standard',s:'Proposed Standard'},
  rfc6052:{l:'RFC 6052 · IPv6 addressing of IPv4/IPv6 translators',u:R(6052),k:'Standard',s:'Proposed Standard'},
  rfc6147:{l:'RFC 6147 · DNS64',u:R(6147),k:'Standard',s:'Proposed Standard'},
  rfc4443:{l:'RFC 4443 · ICMPv6',u:R(4443),k:'Standard',s:'Internet Standard'},
  rfc8201:{l:'RFC 8201 · Path MTU discovery for IPv6',u:R(8201),k:'Standard',s:'Internet Standard'}
});
const MK6 = i => MKM(40 + i);
Object.assign(SC, {
nat64: J('Routing & naming', 'IPv6 to IPv4 (NAT64)', 'v6-only client · DNS64 · header translation', 'IPv6-only phone → NAT64 gateway → IPv4-only server', ['rfc8200', 'rfc6146', 'rfc6052', 'rfc6147'], [
  N('IPv6 client', 'PC', 'host', 'Home (IPv6 only)', 'ORIGIN · IPv6', 0, '2001:db8:1::10', 'The phone only has an IPv6 address. The server only has IPv4, so DNS64 invented an IPv6 address for it: the IPv4 address 198.51.100.7 written inside the well-known prefix 64:ff9b::/96, which is 64:ff9b::c633:6407. The client has no idea; it just sends IPv6 to that address.',
    {set:{ethSrc:MK6(1), ethDst:MK6(2), ipSrc:'2001:db8:1::10', ipDst:'64:ff9b::c633:6407', sport:51234, dport:443}, docs:['rfc8200', 'rfc6147'],
     how:[{t:'Where 64:ff9b::c633:6407 comes from', c:'DNS64 saw only an A record: 198.51.100.7\nIt synthesises an AAAA record by placing the IPv4 address in the last 32 bits:\n64:ff9b::/96 + c6.33.64.07\n= 64:ff9b::c633:6407\n198 = 0xc6, 51 = 0x33, 100 = 0x64, 7 = 0x07', d:['rfc6052', 'rfc6147']}],
     x:[TBL('Routing table (IPv6)', ['Prefix', 'Next hop'], [['2001:db8:1::/64', 'connected'], ['::/0', 'fe80::1 (home router)']], [1], 'The synthesised address is not special to the client: it follows the default route.')]}),
  N('Home router', 'R', 'router', 'Home (IPv6 only)', 'L3 FORWARD', 2, '2001:db8:1::1', 'A plain IPv6 router. No NAT is needed because every device has a public address. The hop limit drops by one and the MACs change.',
    {router:true, set:{ethSrc:MK6(3), ethDst:MK6(4)}, docs:['rfc8200']}),
  N('ISP IPv6 core', 'R', 'router', 'ISP', 'L3 FORWARD', 9, '2001:db8:ffff::1', 'The ISP core routes 64:ff9b::/96 toward the NAT64 gateway, like any other prefix. If this route is missing the packet has nowhere to go.',
    {router:true, set:{ethSrc:MK6(5), ethDst:MK6(6)}, docs:['rfc8200'],
     x:[TBL('Routing table (IPv6)', ['Prefix', 'Next hop'], [['2001:db8:1::/48', 'customer'], ['64:ff9b::/96', 'NAT64 gateway'], ['::/0', 'upstream']], [1], 'Without the 64:ff9b::/96 route the synthesised address is unreachable.', {noroute:[2]})]}),
  N('NAT64 gateway', 'NAT64', 'nat', 'ISP', 'IPv6 → IPv4 TRANSLATION', 12, '192.0.2.64', 'The gateway rebuilds the packet as IPv4. The 40-byte IPv6 header becomes a 20-byte IPv4 header, the source becomes a shared IPv4 address from its pool, and the destination is the IPv4 address extracted from the last 32 bits. It also keeps a table so replies can be translated back.',
    {router:true, set:{ethSrc:MK6(7), ethDst:MKM(60), v6:false, ipSrc:'192.0.2.64', ipDst:'198.51.100.7', sport:30112}, nat:{mode:'src', a:'[2001:db8:1::10]:51234', b:'192.0.2.64:30112'}, docs:['rfc6146', 'rfc6052'],
     how:[{t:'What translation does to the header', c:'IPv6 (40 B)                     IPv4 (20 B)\nsrc 2001:db8:1::10      →      192.0.2.64 (pool address)\ndst 64:ff9b::c633:6407  →      198.51.100.7 (last 32 bits)\nhop limit 62            →      TTL 61\nno header checksum      →      IPv4 checksum computed\nTCP port 51234          →      30112 (pool port)\nTCP checksum recomputed for the new pseudo-header', d:['rfc6146']}],
     x:[TBL('NAT64 session table', ['IPv6 side', 'IPv4 side', 'State'], [['[2001:db8:1::10]:51234', '192.0.2.64:30112', 'SYN_SENT']], [0], 'One entry per connection, like a normal NAT.', {pool:[0]})]}),
  N('IPv4 backbone', 'R', 'router', 'IPv4 internet', 'L3 FORWARD', 20, '198.51.100.1', 'From here it is an ordinary IPv4 packet. Nothing downstream knows an IPv6 client started it.',
    {router:true, set:{ethSrc:MKM(61), ethDst:MKM(62)}, docs:['rfc1812']}),
  N('IPv4-only server', 'SRV', 'server', 'IPv4 internet', 'DELIVERED', 24, '198.51.100.7', 'The server sees a normal IPv4 connection from 192.0.2.64. Its reply goes to the NAT64 gateway, which looks up the session and rebuilds an IPv6 packet for the phone.',
    {set:{}, docs:['rfc9293']})
], [
  {id:'noroute', at:2, type:'drop', label:'No route to 64:ff9b::/96', short:'NO ROUTE', title:'The ISP core has no route to the NAT64 prefix', body:'DNS64 handed the client an address inside 64:ff9b::/96, but the ISP never advertised that prefix toward the NAT64 gateway. The first router that does not know the prefix drops the packet, so the connection times out while IPv4-only sites fail and dual-stack sites work.', user:'curl: (28) Connection timed out\nOnly IPv4-only sites are affected', d:['rfc6052', 'rfc6146']},
  {id:'pool', at:3, type:'drop', label:'NAT64 pool exhausted', short:'POOL FULL', title:'The NAT64 gateway has no free IPv4 port to give', body:'Every IPv4 address and port pair in the gateway\'s pool is in use, so a new session cannot be created and the SYN is dropped. A larger pool, shorter timeouts or fewer chatty clients fixes it.', user:'Intermittent timeouts to IPv4-only sites at busy hours', d:['rfc6146']},
  {id:'ptb', at:3, type:'mtu', label:'Packet Too Big is filtered', short:'PMTUD', title:'The translated packet does not fit and the ICMPv6 message is lost', body:'IPv6 routers never fragment. When a packet is too big the router must send ICMPv6 Packet Too Big, and the sender then shrinks its packets. If a firewall drops that ICMPv6, large transfers hang while small ones work.', user:'Pages start loading, then stall', d:['rfc8201', 'rfc4443']}
], {base:{proto:'tcp', flags:0x02, seq:0x1a2b3c4d, ack:0, v6:true}, reply:{flags:0x12, seq:0x5e6f7a8b, ack:0x1a2b3c4e}, l7:HTTPQ([['Host', 'ipv4only.example.com'], ['Accept', '*/*']])}),
});
Object.assign(FMETA, {
  'nat64/noroute':{sym:['timeout', 'scope'], cmd:['ip -6 route get 64:ff9b::c633:6407', 'traceroute6 64:ff9b::c633:6407', 'dig AAAA ipv4only.arpa']},
  'nat64/pool':{sym:['timeout'], cmd:['jool session display --tcp', 'jool stats display', 'conntrack -L -f ipv4 | wc -l']},
  'nat64/ptb':{sym:['big', 'timeout'], cmd:['ping6 -M do -s 1400 64:ff9b::c633:6407', 'tracepath -6 64:ff9b::c633:6407', 'ip -6 route get 64:ff9b::c633:6407']}
});
Object.assign(STORY, {nat64:[
  ['A phone that only speaks IPv6','The phone has no IPv4 at all. The website does. DNS64 bridged the gap by inventing an IPv6 address that secretly contains the website\'s IPv4 address.'],
  ['An ordinary IPv6 router','No address swapping needed: IPv6 gives everyone a public address. The router just forwards and lowers the hop limit.'],
  ['The road to the translator','The ISP routes the special 64:ff9b:: prefix to its translator box. If it forgot to, this is where things die.'],
  ['Translation: IPv6 becomes IPv4','The translator rewrites the packet in a different format. Watch the header shrink from 40 bytes to 20 and the addresses become IPv4.'],
  ['Now it is plain IPv4','From here the packet looks like any other. The internet cannot tell an IPv6 phone started it.'],
  ['The IPv4-only server','It answers a normal IPv4 client. The reply returns to the translator, which turns it back into IPv6 for the phone.']
]});
