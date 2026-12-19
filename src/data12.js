"use strict";
/* ============ v10: ten real-incident postmortems, replayed hop by hop ============
   Each journey is a simplified reconstruction of a public postmortem. Addresses are documentation
   ranges, not the real ones. Facts follow the cited sources; mechanisms are shortened. */
const IN = (n, src, dst, sp, dp) => ({ethSrc:MK10(300 + n * 2), ethDst:MK10(301 + n * 2), ipSrc:src, ipDst:dst, sport:sp, dport:dp});
DV('pm_fb', 'Meta Engineering · More details about the Oct. 4 outage', 'https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/', 'Postmortem');
DV('pm_ptcl', 'RIPE NCC · YouTube Hijacking: a RIS case study', 'https://www.ripe.net/publications/news/youtube-hijacking-a-ripe-ncc-ris-case-study/', 'Case study');
DV('pm_vz', 'Cloudflare · How Verizon and a BGP optimizer knocked large parts of the Internet offline', 'https://blog.cloudflare.com/how-verizon-and-a-bgp-optimizer-knocked-large-parts-of-the-internet-offline-today/', 'Postmortem');
DV('pm_dyn', 'ThousandEyes · The DDoS attack on Dyn\'s DNS infrastructure', 'https://www.thousandeyes.com/blog/dyn-dns-ddos-attack', 'Analysis');
DV('pm_le', 'Let\'s Encrypt · DST Root CA X3 expiration (September 2021)', 'https://letsencrypt.org/docs/dst-root-ca-x3-expiration-september-2021/', 'Notice');
DV('pm_rogers', 'CRTC · Assessment of Rogers networks after the 8 July 2022 outage', 'https://crtc.gc.ca/eng/publications/reports/xona2024.htm', 'Independent report');
DV('pm_ms', 'The Register · WAN router IP address change blamed for Microsoft 365 outage', 'https://www.theregister.com/2023/01/30/wan_router_ip_address_change/', 'News report');
DV('pm_slack', 'Slack Engineering · Slack\'s outage on January 4th 2021', 'https://slack.engineering/slacks-outage-on-january-4th-2021/', 'Postmortem');
DV('pm_cf', 'Cloudflare · Cloudflare outage on July 17, 2020', 'https://blog.cloudflare.com/cloudflare-outage-on-july-17-2020/', 'Postmortem');
DV('pm_cl', 'FCC · Report on the nationwide CenturyLink network outage of 27 December 2018', 'https://www.fcc.gov/document/fcc-report-centurylink-network-outage', 'Regulator report');
DR(2328, 'OSPF Version 2');
const INC = 'Real incidents';
Object.assign(SC, {

inc_fb: J(INC, 'Oct 2021 · DNS disappears with the backbone', 'Backbone command · BGP withdrawn · no DNS', 'User → resolver → DNS site → backbone → data centre', ['pm_fb', 'rfc4271', 'rfc1035'], [
  N('User', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.10', 'A person opens the site. Before any connection can start, the name must resolve to an address, so the first packets go to a recursive resolver.', {set:IN(1, '192.0.2.10', '198.51.100.53', 50011, 53), docs:['rfc1035']}),
  N('ISP resolver', 'DNS', 'server', 'ISP', 'RECURSIVE LOOKUP', 3, '198.51.100.53', 'The resolver asks the company\'s authoritative name servers. Its cache holds the answer only until the TTL runs out, so a failure shows up some minutes after it starts, not instantly.', {docs:['rfc1035']}),
  N('Authoritative DNS site', 'NS', 'router', 'Company edge', 'DNS + BGP ANNOUNCE', 8, '203.0.113.53', 'Small edge sites answer DNS for the company and advertise the name servers\' addresses with BGP. By design, a site withdraws those advertisements when it cannot reach the data centres, because that looks like an unhealthy site.', {router:true, docs:['pm_fb', 'rfc4271']}),
  N('Backbone', 'BB', 'router', 'Company backbone', 'INTER-DC LINKS', 20, 'private WAN', 'The private backbone joins every data centre and edge site. A command meant to check available capacity took down all backbone connections, and the audit tool that should have stopped it had a bug.', {router:true, docs:['pm_fb']}),
  N('Data centre', 'DC', 'server', 'Data centre', 'DELIVERED', 24, '203.0.113.80', 'Once backbone connectivity was restored, the sites advertised again and everything came back.', {docs:['pm_fb']})
], [
  Fx('bgpdns', 2, 'drop', 'DNS site cannot reach the data centres: it withdraws its BGP routes', 'NO ROUTE TO DNS', 'The name servers vanish from the internet', 'With the backbone down, every DNS site judged itself unhealthy and withdrew the BGP advertisements for the name servers. Resolvers worldwide could no longer reach them, so lookups failed and retries piled up. Internal tools that depended on the same names also stopped working, which slowed the recovery.', '$ dig +trace example.com\n;; connection timed out; no servers could be reached\n$ whois -h whois.radb.net 203.0.113.0/24   # prefix still registered\n$ # route collectors show the prefix withdrawn', ['pm_fb', 'rfc4271']),
  Fx('bbone', 3, 'drop', 'A capacity-check command takes down every backbone link', 'BACKBONE DOWN', 'The data centres are cut off from each other and from the edge', 'A routine maintenance job issued a command to assess backbone capacity. It unintentionally disconnected all backbone links, and a bug in the audit tool let it run. With no backbone, no site could reach any data centre.', '$ ping dc1.internal   # no reply from anywhere\n$ show isis neighbors   # empty', ['pm_fb'])
], {}),

inc_ptcl: J(INC, 'Feb 2008 · A /24 hijacks a video site', 'Longer-prefix hijack · BGP preference', 'Viewer → transit → hijacker → (should be) video site', ['pm_ptcl', 'rfc4271'], [
  N('Viewer', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.44', 'A viewer opens a video. Their packets follow whichever BGP route their ISP has for the video site\'s address block.', {set:IN(2, '192.0.2.44', '198.51.100.20', 50022, 80), docs:['rfc4271']}),
  N('Transit provider', 'TR', 'router', 'Backbone', 'LONGEST PREFIX WINS', 6, '198.51.100.1', 'Routers choose the most specific matching prefix before they compare anything else. The video site announced a /22. A /24 inside it is more specific, so it wins, whoever announced it.', {router:true, x:[TBL('Routes for 198.51.100.20', ['Prefix', 'Origin', 'Chosen'], [['198.51.100.0/22', 'video site', 'no'], ['198.51.100.0/24', 'local telecom', 'YES: longer match']], [1], 'Prefix length decides before path length.', {leak:[1]})], docs:['rfc4271']}),
  N('Local telecom', 'ISP', 'router', 'Telecom', 'BLACKHOLE (intended local)', 9, '198.51.100.99', 'A national telecom wanted to block the site for its own customers and announced the /24 with a route to nowhere. The announcement also reached its upstream, which passed it on to the world.', {router:true, docs:['pm_ptcl']}),
  N('Video site', 'SRV', 'server', 'Data centre', 'DELIVERED', 14, '198.51.100.20', 'Without the hijack, the packet ends here.', {docs:['pm_ptcl']})
], [
  Fx('hijack', 2, 'drop', 'More-specific /24 attracts the traffic and drops it', 'HIJACKED /24', 'Packets are black-holed at the telecom', 'The unauthorised /24 spread through the upstream provider. Because it was longer than the owner\'s /22, routers everywhere preferred it. The site\'s owner fought back by announcing the same /24 itself (a tie that AS-path length then decides) and the upstream finally withdrew the telecom\'s prefixes. Today, prefix filters and RPKI origin validation exist to stop exactly this.', '$ traceroute 198.51.100.20\n... ends inside the telecom\n$ whois -h whois.bgpmon.net 198.51.100.20   # origin AS differs', ['pm_ptcl', 'rfc4271'])
], {}),

inc_leak: J(INC, 'Jun 2019 · A route leak nobody filtered', 'BGP optimizer · more-specifics · no filters', 'User → big transit → small ISP → CDN', ['pm_vz', 'rfc4271'], [
  N('User', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.77', 'A user reaches a site that sits behind a large CDN. Normally the packets cross a few big networks and arrive in tens of milliseconds.', {set:IN(3, '192.0.2.77', '198.51.100.88', 50033, 443), docs:['rfc4271']}),
  N('Large transit provider', 'TR', 'router', 'Tier 1', 'ACCEPTS CUSTOMER ROUTES', 6, '198.51.100.2', 'This network accepted routes from a small customer without checking them against what the customer is allowed to announce. A leak from a customer should have stopped here.', {router:true, docs:['pm_vz']}),
  N('Small steel-maker network', 'ORG', 'router', 'Customer', 'LEAKED MORE-SPECIFICS', 9, '203.0.113.5', 'An ISP\'s BGP optimizer split big blocks into more-specific routes to steer traffic, and passed them to this customer, who passed them to the large provider. They were never meant to leave the ISP.', {router:true, docs:['pm_vz']}),
  N('CDN', 'CDN', 'server', 'Edge', 'DELIVERED', 14, '198.51.100.88', 'Without the leak, traffic goes straight to the CDN.', {docs:['pm_vz']})
], [
  Fx('leak', 2, 'drop', 'Leaked more-specifics send traffic through a network that cannot carry it', 'ROUTE LEAK', 'A small network is asked to carry a large slice of the internet', 'More than 20,000 prefixes were leaked and accepted. They were more specific than the real routes, so they won, and traffic for many large sites piled into a small network that could not handle it. Prefix filters by customer, max-prefix limits and RPKI would each have stopped it. The leak lasted a couple of hours.', '$ traceroute 198.51.100.88\n... via the small customer AS\n$ birdc show route for 198.51.100.88 all   # origin and AS path look wrong', ['pm_vz', 'rfc4271'])
], {}),

inc_dyn: J(INC, 'Oct 2016 · A DNS provider drowned', 'Botnet flood · managed DNS · retries', 'User → resolver → managed DNS → site', ['pm_dyn', 'rfc1035'], [
  N('User', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.15', 'A user opens a popular site. Names, not addresses, are the first thing needed.', {set:IN(4, '192.0.2.15', '198.51.100.53', 50044, 53), docs:['rfc1035']}),
  N('ISP resolver', 'DNS', 'server', 'ISP', 'RETRIES ON TIMEOUT', 3, '198.51.100.53', 'When the authoritative servers do not answer, resolvers retry. That makes more traffic exactly when the servers are already overloaded.', {docs:['rfc1035']}),
  N('Managed DNS provider', 'NS', 'server', 'DNS provider', 'AUTHORITATIVE FOR MANY SITES', 7, '203.0.113.53', 'Many large sites used this one provider for their authoritative DNS. A botnet of compromised consumer devices sent masked TCP and UDP traffic on port 53 in waves, and the retries from resolvers made it worse.', {docs:['pm_dyn']}),
  N('Web server', 'SRV', 'server', 'Data centre', 'DELIVERED', 12, '198.51.100.30', 'The sites themselves were up the whole time. Only the names could not be turned into addresses.', {docs:['pm_dyn']})
], [
  Fx('flood', 2, 'drop', 'DNS flood: servers cannot answer real queries', 'DNS OVERLOAD', 'Perfectly healthy sites become unreachable by name', 'Attack waves overloaded the provider\'s name servers. Lookups for every customer timed out. Users with the address cached still got through; everyone else did not. Using more than one DNS provider, and sensible TTLs, reduce the impact.', '$ dig example.com @ns1.provider.example\n;; connection timed out\n$ curl --resolve example.com:443:198.51.100.30 https://example.com   # works', ['pm_dyn', 'rfc1035'])
], {}),

inc_le: J(INC, 'Sep 2021 · The expired root certificate', 'Chain to an expired root · old OpenSSL', 'Client → TLS server (cross-signed chain)', ['pm_le', 'rfc5280', 'rfc8446'], [
  N('Old API client', 'PC', 'host', 'Customer site', 'ORIGIN · OPENSSL 1.0.x', 0, '192.0.2.60', 'A device or script that has not been updated in years connects to an HTTPS API. It trusts the new root in theory, but its verification code picks the first chain it finds.', {set:IN(5, '192.0.2.60', '198.51.100.70', 50055, 443), docs:['rfc5280']}),
  N('Load balancer', 'LB', 'proxy', 'Cloud edge', 'SENDS CHAIN', 5, '198.51.100.70', 'The server sends its certificate plus an intermediate that was cross-signed by an older root, so older devices could trust it. That older root expired on 30 September 2021.', {docs:['pm_le', 'rfc5280']}),
  N('API', 'SRV', 'server', 'Cloud', 'DELIVERED', 7, '10.0.0.20', 'Only after the handshake succeeds do requests reach the application.', {docs:['rfc8446']})
], [
  Fx('chain', 1, 'drop', 'Verification follows the expired path and rejects the certificate', 'CERT EXPIRED', 'The server is fine; one client library refuses its chain', 'Old OpenSSL 1.0.x builds could not use the alternative chain that ends in the newer root, even when the newer root was installed. Once the older root expired, the connection failed with "certificate has expired". Updating the client, or removing the expired root from its trust store, fixes it.', '$ openssl s_client -connect api.example.com:443 -showcerts\nVerify return code: 10 (certificate has expired)\n$ openssl version   # 1.0.x', ['pm_le', 'rfc5280'])
], {}),

inc_rogers: J(INC, 'Jul 2022 · A removed filter floods the core', 'Distribution routers · filter removed · core crash', 'Subscriber → distribution → core → internet gateway', ['pm_rogers', 'rfc4271'], [
  N('Subscriber', 'PC', 'host', 'Customer', 'ORIGIN', 0, '192.0.2.90', 'Phones and home internet shared the same IP core. Everything the customer does, calls and data, goes through it.', {set:IN(6, '192.0.2.90', '198.51.100.12', 50066, 443)}),
  N('Distribution router', 'DR', 'router', 'Regional network', 'POLICY FILTER (ACL)', 4, '10.20.0.1', 'These routers learn routes and pass the ones that the core needs to the core routers. A filter limits which routes get passed on. During a planned upgrade, staff removed that filter from the configuration.', {router:true, docs:['pm_rogers']}),
  N('Core router', 'CORE', 'router', 'IP core', 'NO OVERLOAD PROTECTION', 8, '10.0.0.1', 'The core received a flood of routing information and, with no overload limit configured, the routers crashed within minutes. User traffic could no longer be routed.', {router:true, docs:['pm_rogers']}),
  N('Internet gateway', 'GW', 'router', 'Edge', 'DELIVERED', 11, '198.51.100.12', 'With the core healthy, traffic leaves the network normally.', {router:true, docs:['pm_rogers']})
], [
  Fx('filter', 2, 'drop', 'Filter removed: a route flood crashes the core routers', 'ROUTE FLOOD', 'The core runs out of capacity and stops forwarding', 'Without the filter, the distribution routers passed far more routes than the core could hold. The core routers crashed and kept crashing as they tried to recover. The service was out for about a day. Missing protections that the independent review pointed out: no limit on received routes in the core, and a change process that did not flag the removal as risky.', '$ show ip route summary   # millions of routes\n$ show logging | include memory\n$ ping gateway   # no route', ['pm_rogers', 'rfc4271'])
], {}),

inc_ms: J(INC, 'Jan 2023 · A WAN command forces recompute', 'WAN change · adjacency · forwarding', 'Client → region → WAN → cloud service', ['pm_ms', 'rfc2328'], [
  N('Client', 'PC', 'host', 'Office', 'ORIGIN', 0, '192.0.2.120', 'A user in an office connects to a cloud service. The path crosses the provider\'s own wide-area network.', {set:IN(7, '192.0.2.120', '198.51.100.140', 50077, 443)}),
  N('Region edge', 'EDGE', 'router', 'Cloud region', 'FORWARDS INTO WAN', 5, '10.1.0.1', 'The edge hands traffic to the provider\'s backbone, which links regions and connects to the internet.', {router:true}),
  N('WAN router', 'WAN', 'router', 'Backbone', 'COMMAND ISSUED HERE', 10, '10.2.0.1', 'During a planned change to a router\'s IP address, a command was run that had not been through the full qualification process for this router type. Commands behave differently on different devices.', {router:true, docs:['pm_ms']}),
  N('Cloud service', 'SVC', 'server', 'Region', 'DELIVERED', 14, '198.51.100.140', 'Once the WAN forwards normally, requests arrive.', {docs:['pm_ms']})
], [
  Fx('recompute', 2, 'drop', 'Every router re-computes adjacency and forwarding at once', 'WAN RECOMPUTE', 'Packets cannot be forwarded while tables rebuild', 'The command sent messages to the other routers in the WAN, and they all recomputed their adjacency and forwarding tables. During that time they could not forward packets correctly, so users saw high latency, timeouts and packet loss. The change was rolled back, and most services recovered within a couple of hours; full mitigation took about five and a half.', '$ ping service.example   # loss and spikes\n$ traceroute service.example   # stalls at the WAN\n$ show ospf neighbor   # flapping', ['pm_ms', 'rfc2328'])
], {}),

inc_slack: J(INC, 'Jan 2021 · A saturated transit gateway', 'Transit gateway · packet loss · autoscaling', 'Client → web tier → transit gateway → backend', ['pm_slack'], [
  N('Client', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.200', 'Millions of people returned to work at the same hour after the holidays and connected at once.', {set:IN(8, '192.0.2.200', '198.51.100.160', 50088, 443)}),
  N('Web tier', 'WEB', 'server', 'VPC A', 'AUTOSCALES ON LOAD', 4, '10.30.0.10', 'The web servers scale up when load grows. When the network between them and the backend dropped packets, they got slower, which looked like more load.', {docs:['pm_slack']}),
  N('Transit gateway', 'TGW', 'router', 'Cloud network', 'MANAGED · EXPECTED TO SCALE', 9, 'TGW', 'A managed gateway joins several virtual networks. It is supposed to scale without being asked. This time it became overloaded and dropped packets, and the provider added capacity by hand.', {router:true, docs:['pm_slack']}),
  N('Backend', 'DB', 'server', 'VPC B', 'DELIVERED', 11, '10.40.0.20', 'With capacity restored, requests complete again.', {docs:['pm_slack']})
], [
  Fx('tgw', 2, 'drop', 'The managed gateway drops packets under a sudden surge', 'TGW SATURATED', 'Packet loss makes autoscaling add servers that cannot help', 'Loss between tiers raised error rates, so the provisioning system tried to add about 1,200 web servers. They could not be set up, because provisioning also needed the saturated network. The fix was more gateway capacity, and then re-provisioning. Alerts on packet rate limits at network boundaries were added afterwards.', '$ ping backend.internal   # 20% loss\n$ aws cloudwatch get-metric-statistics ... PacketDropCountBlackhole\n$ curl -w "%{time_total}\\n" https://app.example.com', ['pm_slack'])
], {}),

inc_cf: J(INC, 'Jul 2020 · One line sends all traffic to one router', 'Router change · backbone congestion · 27 minutes', 'Client → edge site → backbone → origin', ['pm_cf', 'rfc4271'], [
  N('Client', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.150', 'A user reaches a site through a CDN. The nearest edge site answers, and talks to the rest of the network over a private backbone.', {set:IN(9, '192.0.2.150', '198.51.100.180', 50099, 443)}),
  N('Edge site', 'POP', 'router', 'Edge', 'NEAREST SITE', 4, '198.51.100.5', 'The edge site is healthy. When the backbone misroutes traffic, it can no longer reach the rest of the network.', {router:true, docs:['pm_cf']}),
  N('Atlanta backbone router', 'ATL', 'router', 'Backbone', 'CHANGE MADE HERE', 8, '10.9.0.1', 'There was congestion on a backbone segment. To relieve it, engineers changed this router\'s configuration, meaning to remove its routes from the backbone. A one-line error made it attract everything instead.', {router:true, docs:['pm_cf']}),
  N('Origin', 'SRV', 'server', 'Data centre', 'DELIVERED', 12, '198.51.100.180', 'When the router was disabled, traffic flowed normally again.', {docs:['pm_cf']})
], [
  Fx('atl', 2, 'drop', 'All backbone traffic is sent to one router, which is overwhelmed', 'BACKBONE TO ATL', 'About half the traffic disappears for 27 minutes', 'The mistaken change told other backbone routers that this router was the best path for everything. It was quickly overwhelmed and the sites that depended on the backbone failed. Disabling that router ended the outage. A maximum prefix limit on backbone BGP sessions was added afterwards.', '$ traceroute origin.example\n... every path via the same router\n$ show bgp summary   # one peer has all prefixes', ['pm_cf', 'rfc4271'])
], {}),

inc_cl: J(INC, 'Dec 2018 · Malformed packets loop for 37 hours', 'Management packets · broadcast · endless loop', 'Subscriber → access → transport → core', ['pm_cl'], [
  N('Subscriber', 'PC', 'host', 'Customer', 'ORIGIN', 0, '192.0.2.250', 'A customer\'s data and voice traffic crosses a long-haul transport network.', {set:IN(10, '192.0.2.250', '198.51.100.200', 50110, 443)}),
  N('Transport node', 'OTN', 'router', 'Transport network', 'CARRIES TRAFFIC + MANAGEMENT', 6, 'node A', 'The same optical nodes carry customer traffic and also exchange management packets with each other. A faulty management module started creating malformed packets on its own.', {router:true, docs:['pm_cl']}),
  N('Neighbouring nodes', 'OTN', 'router', 'Transport network', 'REPLICATE THE PACKETS', 10, 'node B', 'The malformed packets carried a broadcast destination, so every connected node received them, replicated them, and sent them on. The process repeated without end, using up the capacity that customer traffic needed.', {router:true, docs:['pm_cl']}),
  N('Core', 'CORE', 'server', 'Core', 'DELIVERED', 13, '198.51.100.200', 'With the module removed and nodes restarted, traffic flowed normally again.', {docs:['pm_cl']})
], [
  Fx('storm', 2, 'drop', 'Malformed management packets loop and consume the network', 'PACKET STORM', 'Customer traffic is starved, including emergency calls', 'The storm affected much of the fibre network for almost 37 hours, including 911 services in several states. Finding the source took long because the same network that carried the management traffic that engineers used was itself saturated. The report recommended better controls on management traffic and rapid ways to isolate a bad module.', '$ show interface counters   # broadcast packets climbing\n$ ping core.example   # high loss\n$ # management access slow or unreachable', ['pm_cl'])
], {})
});
Object.assign(FMETA, {
  'inc_fb/bgpdns':{sym:['dns', 'timeout'], cmd:['dig +trace example.com', 'whois -h whois.radb.net 203.0.113.0/24', 'show bgp ipv4 unicast 203.0.113.0/24']},
  'inc_fb/bbone':{sym:['timeout'], cmd:['ping dc1.internal', 'show isis neighbors', 'show interfaces terse | match down']},
  'inc_ptcl/hijack':{sym:['timeout', 'cross'], cmd:['traceroute 198.51.100.20', 'whois -h whois.bgpmon.net 198.51.100.20', 'show bgp ipv4 unicast 198.51.100.0/24']},
  'inc_leak/leak':{sym:['timeout', 'cross'], cmd:['traceroute 198.51.100.88', 'birdc show route for 198.51.100.88 all', 'show bgp ipv4 unicast summary']},
  'inc_dyn/flood':{sym:['dns', 'timeout'], cmd:['dig example.com @ns1.provider.example', 'dig +trace example.com', 'curl --resolve example.com:443:198.51.100.30 https://example.com']},
  'inc_le/chain':{sym:['refused'], cmd:['openssl s_client -connect api.example.com:443 -showcerts', 'openssl version', 'curl -v https://api.example.com']},
  'inc_rogers/filter':{sym:['timeout', 'scope'], cmd:['show ip route summary', 'show logging | include memory', 'show bgp summary']},
  'inc_ms/recompute':{sym:['timeout', 'cross'], cmd:['ping service.example', 'traceroute service.example', 'show ospf neighbor']},
  'inc_slack/tgw':{sym:['timeout', 'http'], cmd:['ping backend.internal', 'aws cloudwatch get-metric-statistics --namespace AWS/TransitGateway', 'curl -w "%{time_total}\\n" https://app.example.com']},
  'inc_cf/atl':{sym:['timeout', 'scope'], cmd:['traceroute origin.example', 'show bgp summary', 'mtr -rw origin.example']},
  'inc_cl/storm':{sym:['timeout', 'scope'], cmd:['show interface counters', 'ping core.example', 'show running-config | include storm-control']}
});
Object.assign(STORY, {
  inc_fb:[['Names come first','No name, no connection.'],['The resolver asks the company','Until the cache expires.'],['The DNS site checks its health','It cannot reach any data centre, so it withdraws its routes.'],['The backbone is the root','A maintenance command removed it.'],['Restore the backbone','Everything advertises again.']],
  inc_ptcl:[['A normal request','Follows the best BGP route.'],['The longest prefix wins','A /24 beats a /22.'],['The hijack','A local block leaked to the world.'],['The real site is bypassed','Until the prefix is withdrawn.']],
  inc_leak:[['A normal request','Across a few big networks.'],['The big network did not filter','A customer\'s leak was accepted.'],['More-specifics steer traffic','Into a network too small for it.'],['The CDN is bypassed','Until the leak stops.']],
  inc_dyn:[['Names first','Then the connection.'],['Resolvers retry','And make it worse.'],['One provider, many sites','A flood took the names offline.'],['Sites were up','Only the names failed.']],
  inc_le:[['An old client','Picks the first chain it finds.'],['The server sends a cross-signed chain','Its older root expired.'],['The application','Never saw the request.']],
  inc_rogers:[['One IP core','For phones and home internet.'],['The filter is removed','During an upgrade.'],['The core crashes','No overload protection.'],['The gateway waits','Until the core recovers.']],
  inc_ms:[['A normal request','Through the provider\'s WAN.'],['The region edge','Hands traffic to the backbone.'],['A command on one router','Every router recomputes.'],['Service resumes','After rollback.']],
  inc_slack:[['A busy morning','Everyone returns at once.'],['The web tier scales','But the network is the limit.'],['The managed gateway saturates','Packets are dropped.'],['Capacity added','Requests complete again.']],
  inc_cf:[['A normal request','Nearest edge site.'],['The edge relies on the backbone','Which is now misrouted.'],['One line, one router','It attracts all traffic.'],['Disable the router','Traffic returns to normal.']],
  inc_cl:[['A normal request','Over the transport network.'],['A faulty module','Creates malformed packets.'],['Broadcast and replicate','Without end.'],['Remove the module','Restart the nodes.']]
});
