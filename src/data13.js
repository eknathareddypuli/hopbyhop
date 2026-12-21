"use strict";
/* ============ v11: foundations primer, TCP and TLS and QUIC deep dives, Kubernetes DNS and eBPF, three more incidents ============ */
const I13 = (n, src, dst, sp, dp) => ({ethSrc:MK10(400 + n * 2), ethDst:MK10(401 + n * 2), ipSrc:src, ipDst:dst, sport:sp, dport:dp});
const TCPD = (seq, ack, flags) => ({base:{proto:'tcp', flags:flags || 0x18, seq, ack}, reply:{flags:0x10, seq:ack, ack:seq + 1}});
DR(793, 'Transmission Control Protocol'); DR(9293, 'Transmission Control Protocol (TCP)'); DR(6298, 'Computing TCP\'s Retransmission Timer'); DR(5681, 'TCP Congestion Control'); DR(7323, 'TCP Extensions for High Performance');
DR(8446, 'TLS 1.3'); DR(9000, 'QUIC: A UDP-Based Multiplexed and Secure Transport'); DR(9002, 'QUIC Loss Detection and Congestion Control'); DR(1035, 'Domain Names: Implementation and Specification'); DR(791, 'Internet Protocol');
DV('k8sdns', 'Kubernetes · DNS for Services and Pods', 'https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/', 'Documentation');
DV('ciliumkp', 'Cilium · Kubernetes without kube-proxy', 'https://docs.cilium.io/en/stable/network/kubernetes/kubeproxy-free/', 'Documentation');
DV('pm_aws21', 'AWS · Summary of the AWS Service Event in the Northern Virginia (US-EAST-1) Region', 'https://aws.amazon.com/message/12721/', 'Postmortem');
DV('pm_cf19', 'Cloudflare · Details of the Cloudflare outage on July 2, 2019', 'https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/', 'Postmortem');
DV('pm_gcp19', 'Google Cloud · Networking incident #19009', 'https://status.cloud.google.com/incident/cloud-networking/19009', 'Incident report');
const FND = 'Foundations', TR13 = 'Modern transport';
Object.assign(SC, {

primer: J(FND, 'Zero to hop: what is a packet?', 'Layers · headers · next hop · TTL', 'Your computer → home router → internet router → web server', ['rfc791', 'rfc793'], [
  N('Your computer', 'PC', 'host', 'Home', 'ORIGIN · WRAP IN LAYERS', 0, '192.168.1.10', 'You press send. Your message is only data, so the computer wraps it, like putting a letter in envelopes: a TCP envelope (which program to talk to), an IP envelope (who the packet is for), and an Ethernet envelope (who gets it next, one step away).',
    {set:I13(1, '192.168.1.10', '93.184.216.34', 50123, 443), docs:['rfc791'], x:[TBL('The envelopes, outside to inside', ['Layer', 'Says', 'Value'], [['Ethernet', 'who is next, one hop away', 'home router\'s MAC'], ['IP', 'who it is finally for', '93.184.216.34'], ['TCP', 'which program there', 'port 443 (web)'], ['Data', 'your message', 'hello']], [0, 1, 2], 'Only the outer envelope is rewritten at every hop.', {})]}),
  N('Home router', 'GW', 'nat', 'Home', 'NEW ETHERNET · NAT · TTL−1', 2, '192.168.1.1', 'The router opens the Ethernet envelope and throws it away, reads the IP address, picks the next hop, and puts the packet in a fresh Ethernet envelope. It also swaps your private address for the home\'s public one, and subtracts 1 from the TTL.',
    {router:true, set:{ipSrc:'203.0.113.7', sport:61001, ethSrc:MK10(410), ethDst:MK10(411)}, nat:{mode:'src', a:'192.168.1.10:50123', b:'203.0.113.7:61001'}, docs:['rfc791']}),
  N('Internet router', 'R', 'router', 'Internet', 'JUST FORWARD', 12, '198.51.100.1', 'Routers in the middle only look at the IP address and the TTL. They do not care what is inside. Each one gives the packet a new Ethernet envelope for the next hop and lowers the TTL by 1.',
    {router:true, set:{ethSrc:MK10(412), ethDst:MK10(413)}, docs:['rfc791']}),
  N('Web server', 'SRV', 'server', 'Data centre', 'DELIVERED · UNWRAP', 24, '93.184.216.34', 'The server unwraps each envelope in turn: Ethernet (for me), IP (for me), TCP (port 443, so the web program), and finally your message. The reply goes back the same way with the addresses swapped.',
    {set:{ethSrc:MK10(414), ethDst:MK10(415)}, docs:['rfc793']})
], [
  {id:'gw', at:1, type:'drop', label:'No default gateway set', short:'NO ROUTE', title:'The computer does not know where to send it', body:'To reach anything outside your own network the computer needs a default gateway, the router to hand packets to. Without one it can still talk to neighbours, but everything else fails immediately. The fix is a gateway from DHCP or a manual entry.', user:'ping 93.184.216.34 → Network is unreachable', d:['rfc791']},
  {id:'ttl0', at:2, type:'drop', label:'Routing loop: the TTL runs out', short:'TTL = 0', title:'The TTL counts down to zero and the packet is discarded', body:'If two routers each think the other is the way out, the packet bounces between them. Every hop subtracts 1 from the TTL, so after 64 (or 128, or 255) hops the packet is discarded. That is the safety net that stops a mistake from filling the network forever.', user:'traceroute shows the same two routers repeating; ping: Time to live exceeded', d:['rfc791']}
], {banner:'A teaching model: one home, one internet router and one server, with documentation-range addresses.'}),

tcp_rto: J(TR13, 'TCP loss: timeout and fast retransmit', 'RTO · duplicate ACKs · retransmission', 'Client → congested router → server', ['rfc6298', 'rfc5681', 'rfc9293'], [
  N('Client', 'PC', 'host', 'Office', 'ORIGIN · SEGMENT 7', 0, '10.1.1.20', 'The client sends numbered segments and starts a retransmission timer for the oldest unacknowledged one. If no ACK arrives before the timer (RTO) fires, it sends that segment again and doubles the timer.',
    {set:I13(2, '10.1.1.20', '203.0.113.60', 50500, 443), docs:['rfc6298']}),
  N('Congested router', 'R', 'router', 'Provider', 'QUEUE FULL', 9, '198.51.100.1', 'A router\'s buffer is finite. When it is full, new packets are discarded, and loss is how TCP learns the path is full. That is normal, not a fault: TCP is built to react.',
    {router:true, docs:['rfc5681']}),
  N('Server', 'SRV', 'server', 'Data centre', 'ACK / DUPLICATE ACK', 20, '203.0.113.60', 'The server acknowledges the next byte it expects. If segment 7 is missing but 8, 9 and 10 arrive, it keeps repeating "I still need 7". Three duplicate ACKs tell the sender to resend at once, without waiting for the timer.',
    {docs:['rfc5681']})
], [
  {id:'rto', at:1, type:'drop', label:'The segment is lost: only the timer saves it', short:'RTO', title:'A lone loss waits for the retransmission timer', body:'When the last segments of a burst are lost, nothing arrives behind them to trigger duplicate ACKs. The sender must wait for the RTO (at least 200 ms on most systems, then doubling: 400, 800 ms…). Every doubling is a visible stall for the user. Fewer round trips and tail-loss probes help.', user:'Page loads freeze for a second, then continue; ss -ti shows rto:204 and retrans:0/1', d:['rfc6298']},
  {id:'dupack', at:1, type:'drop', label:'One segment lost in the middle: fast retransmit', short:'3 DUP ACKS', title:'Three duplicate ACKs trigger an immediate resend', body:'Segments after the lost one still arrive, and each makes the server repeat its ACK. After the third duplicate the client resends the missing segment without waiting for the timer, then halves its congestion window. A short slowdown, not a stall.', user:'Brief throughput dip; ss -ti shows retrans:1 and a smaller cwnd', d:['rfc5681']}
], Object.assign({}, TCPD(0x4a7c1000, 0x2b90e000), {banner:'Teaching model. Real stacks add SACK, tail-loss probes and RACK.'})),

tcp_zwin: J(TR13, 'TCP window: slow receivers and window scaling', 'Receive window · zero window · scale option', 'Sender → middlebox → receiver', ['rfc7323', 'rfc9293'], [
  N('Sender', 'TX', 'host', 'Site A', 'ORIGIN · BULK DATA', 0, '10.2.0.10', 'The sender may only have as much unacknowledged data in flight as the receiver\'s window allows. The window is advertised in every ACK. Throughput can never exceed window ÷ round-trip time.',
    {set:I13(3, '10.2.0.10', '10.9.0.20', 50600, 5001), docs:['rfc9293']}),
  N('Firewall', 'FW', 'router', 'Site edge', 'OPTION INSPECTION', 14, '10.2.0.1', 'The 16-bit window field tops out at 64 KB. The window scale option, sent only in the SYN, multiplies it. A firewall that strips unknown options from the SYN silently caps every connection at 64 KB per round trip.',
    {router:true, docs:['rfc7323']}),
  N('Receiver', 'RX', 'server', 'Site B', 'WINDOW ADVERTISED', 80, '10.9.0.20', 'If the application reads slowly the receive buffer fills, and the receiver advertises a window of zero. The sender stops and sends small probes until the window opens again.',
    {docs:['rfc9293']})
], [
  {id:'zwin', at:2, type:'drop', label:'The receiving application stops reading: window = 0', short:'WINDOW 0', title:'The sender is told to stop', body:'A slow or stuck application leaves data unread in the socket buffer. The advertised window shrinks to zero and the sender pauses, sending a one-byte probe every few seconds. The network is fine; the problem is the application. Look at Recv-Q with ss, not at the network.', user:'Transfer stalls with the connection open; ss shows a large Recv-Q on the receiver', d:['rfc9293']},
  {id:'wscale', at:1, type:'drop', label:'Firewall removes the window-scale option', short:'64 KB CAP', title:'Long fat links crawl at a fraction of their speed', body:'Without scaling, the window is at most 65,535 bytes. On a 100 ms path that is about 5 Mbit/s however fast the link is. Symptoms: nothing is lost, the link is idle, and every connection is slow. Check the SYN for wscale in a capture.', user:'iperf3 gives 5 Mbit/s on a 1 Gbit/s link with 100 ms RTT; tcpdump SYN shows no wscale', d:['rfc7323']}
], Object.assign({}, TCPD(0x4a7c2000, 0x2b90f000, 0x10), {banner:'Teaching model of window-limited throughput.'})),

tcp_close: J(TR13, 'TCP closing: FIN, TIME_WAIT and RST', 'Four-way close · TIME_WAIT · idle timeout reset', 'Client → stateful firewall → server', ['rfc9293', 'rfc793'], [
  N('Client', 'PC', 'host', 'Office', 'ORIGIN · FIN', 0, '10.3.0.15', 'The side that closes first sends FIN and ends up in TIME_WAIT for about 60 seconds, so that late duplicate packets from this connection cannot be mistaken for a new one using the same ports.',
    {set:Object.assign(I13(4, '10.3.0.15', '203.0.113.70', 50700, 443), {}), docs:['rfc9293']}),
  N('Stateful firewall', 'FW', 'nat', 'Office edge', 'CONNECTION TABLE', 3, '10.3.0.1', 'The firewall remembers each connection in a table with an idle timeout. If a connection is silent longer than that, the entry is deleted without telling either end.',
    {router:true, docs:['rfc9293']}),
  N('Server', 'SRV', 'server', 'Data centre', 'ACK + FIN', 18, '203.0.113.70', 'The server acknowledges the FIN and sends its own when its application closes. After both FINs are acknowledged the connection is over. A RST, by contrast, ends it immediately with no handshake.',
    {docs:['rfc9293']})
], [
  {id:'timewait', at:1, type:'drop', label:'Thousands of short connections: ports stuck in TIME_WAIT', short:'NO PORTS', title:'The client runs out of source ports', body:'A client that opens thousands of short connections to one server address and port can use up its ephemeral port range, because each closed connection holds its port in TIME_WAIT. New connects fail with "Cannot assign requested address". Reuse connections (keep-alive, pooling) instead of tuning timers.', user:'connect: Cannot assign requested address; ss -s shows tens of thousands in timewait', d:['rfc9293']},
  {id:'idle', at:1, type:'drop', label:'Firewall forgets an idle connection, then resets it', short:'RST', title:'The first packet after a long silence is reset', body:'After the idle timeout the firewall deletes its entry. The next packet from either side is not in the table, so it is dropped or answered with a RST. Applications see "connection reset by peer" at random-looking moments. Send TCP keepalives more often than the firewall timeout.', user:'Long-lived DB connections die after 15 minutes idle: connection reset by peer', d:['rfc9293']}
], Object.assign({}, TCPD(0x4a7c3000, 0x2b910000, 0x11), {banner:'Teaching model of TCP close and state timeouts.'})),

tls13: J(TR13, 'TLS 1.3 handshake in one round trip', 'ClientHello · key share · Finished', 'Client → network → server', ['rfc8446'], [
  N('Client', 'PC', 'host', 'Home', 'ORIGIN · CLIENTHELLO', 0, '192.168.1.30', 'The client sends ClientHello with a fresh key share and the names it wants (SNI). Guessing the key exchange up front is what removes a round trip compared with TLS 1.2.',
    {set:I13(5, '192.168.1.30', '203.0.113.80', 50800, 443), docs:['rfc8446'], x:[TBL('ClientHello', ['Field', 'Value'], [['Version', 'TLS 1.3 (via extension)'], ['Key share', 'x25519 public key'], ['SNI', 'shop.example.com'], ['ALPN', 'h2, http/1.1']], [1, 2], 'The server can already derive keys from this.', {})]}),
  N('Middlebox', 'MB', 'router', 'Corporate network', 'INSPECTS THE HELLO', 8, '10.0.0.1', 'Old security devices were written for TLS 1.2 and may reject anything unfamiliar. TLS 1.3 deliberately looks like 1.2 on the wire to survive them, but some still drop it.',
    {router:true, docs:['rfc8446']}),
  N('Server', 'SRV', 'server', 'Data centre', 'SERVERHELLO + CERT + FINISHED', 30, '203.0.113.80', 'The server replies with its key share, then everything after that is encrypted: certificate, signature and Finished. The client verifies, sends Finished, and application data can follow in the same flight.',
    {docs:['rfc8446'], x:[TBL('Server flight (all encrypted after ServerHello)', ['Message', 'Purpose'], [['ServerHello', 'its key share: keys now agreed'], ['EncryptedExtensions', 'ALPN choice'], ['Certificate', 'who the server is'], ['CertificateVerify', 'proof it holds the key'], ['Finished', 'handshake not tampered with']], [2, 3], 'You can no longer see the certificate in a capture.', {})]})
], [
  {id:'ossify', at:1, type:'drop', label:'Old middlebox drops the TLS 1.3 hello', short:'HELLO DROPPED', title:'The handshake hangs after ClientHello', body:'The client sends ClientHello and hears nothing. A device that inspects TLS and does not understand a newer extension may drop the packet instead of ignoring it. Capture shows ClientHello with no ServerHello. Updating or bypassing the device fixes it; this is why TLS 1.3 copies 1.2\'s outer shape.', user:'curl: Connection timed out after the TCP handshake; works from another network', d:['rfc8446']},
  {id:'certexp', at:2, type:'drop', label:'Certificate expired: fatal alert', short:'ALERT 45', title:'The client rejects the server certificate', body:'The client checks the certificate chain and dates. An expired certificate ends the handshake with a fatal alert (certificate_expired). Since 1.3 encrypts the certificate, a capture shows the alert only through the failure, so check with openssl s_client.', user:'curl: SSL certificate problem: certificate has expired', d:['rfc8446']}
], {banner:'Teaching model of the TLS 1.3 full handshake without resumption.'}),

quicloss: J(TR13, 'QUIC loss recovery: ACK ranges and probe timeout', 'Packet numbers never repeat · PTO · ACK ranges', 'Client → lossy path → server', ['rfc9002', 'rfc9000'], [
  N('Client', 'PC', 'host', 'Mobile', 'ORIGIN · PACKET 12', 0, '192.0.2.90', 'QUIC numbers every packet and never reuses a number. A retransmission carries the same data in a new packet with a new number, so the sender can tell the original from the resend and measure round-trip time exactly.',
    {set:I13(6, '192.0.2.90', '203.0.113.90', 50900, 443), docs:['rfc9002']}),
  N('Lossy radio path', 'RF', 'router', 'Mobile network', 'PACKET LOSS', 25, 'radio link', 'Wireless links lose packets in bursts. TCP treats a loss as one signal for the whole connection; QUIC streams are independent, so one lost packet stalls only the streams it carried.',
    {router:true, docs:['rfc9002']}),
  N('Server', 'SRV', 'server', 'Data centre', 'ACK RANGES', 60, '203.0.113.90', 'The server acknowledges ranges ("1 to 11, 13 to 20"), which shows the exact gap. Once later packets are acknowledged the client declares packet 12 lost and resends its data in packet 21.',
    {docs:['rfc9002']})
], [
  {id:'gap', at:1, type:'drop', label:'One packet lost: a gap in the ACK ranges', short:'PKT 12 LOST', title:'The server\'s ACK skips packet 12', body:'Packets 13 to 20 arrive; the ACK covers 1-11 and 13-20. After three later packets are acknowledged, or after a time threshold, the client marks packet 12 lost, re-sends its frames in packet 21, and reduces its sending rate.', user:'qlog shows packet_lost for 12 and packet_sent 21 with the same stream data', d:['rfc9002']},
  {id:'pto', at:1, type:'drop', label:'Tail loss: nothing follows, so a probe timeout fires', short:'PTO', title:'The last packets are lost and no ACK can reveal it', body:'When the final packets of a burst are lost, nothing arrives behind them. After the probe timeout (based on measured RTT) the sender sends one or two probe packets to provoke an ACK, rather than waiting for a long fixed timer as TCP historically did.', user:'qlog: loss_timer_updated, then packet_sent as a probe', d:['rfc9002']}
], Object.assign({}, UDPB([0xc3, 0, 0, 0, 1, 8], 'QUIC short-header packet'), {banner:'Teaching model: a simplified view of RFC 9002.'})),

k8s_ndots: J('Kubernetes', 'DNS in a pod: ndots:5 and the 5-second stall', 'Search domains · NXDOMAIN storm · UDP race', 'App pod → CoreDNS → upstream DNS', ['k8sdns', 'rfc1035'], [
  N('App pod', 'POD', 'pod', 'Node 1', 'ORIGIN · api.example.com', 0, '10.244.1.5', 'Pods get ndots:5 in resolv.conf. A name with fewer than five dots, like api.example.com, is tried with every search domain first (api.example.com.default.svc.cluster.local, …svc.cluster.local, …cluster.local) before the name itself.',
    {set:Object.assign(I13(7, '10.244.1.5', '10.96.0.10', 40321, 53), {}), docs:['k8sdns']}),
  N('CoreDNS', 'DNS', 'server', 'kube-system', 'CLUSTER DNS', 2, '10.96.0.10', 'CoreDNS answers cluster names itself and forwards the rest. Each of those search-list guesses is a real query and gets a real NXDOMAIN answer, doubled because the resolver asks for both A and AAAA records.',
    {router:true, docs:['k8sdns']}),
  N('Upstream DNS', 'NS', 'server', 'Provider', 'THE REAL ANSWER', 12, '198.51.100.53', 'Only the last attempt reaches the real name and is answered. One user lookup became up to ten packets and several round trips.',
    {docs:['rfc1035']})
], [
  {id:'ndots', at:1, type:'drop', label:'Short external name: four failed lookups first', short:'SLOW LOOKUP', title:'One lookup becomes many NXDOMAIN round trips', body:'Every external name with fewer than five dots pays for the search list. Fixes: use a fully qualified name with a trailing dot, lower ndots with dnsConfig, or cache with NodeLocal DNSCache. The packets are all answered; the cost is latency and load on CoreDNS.', user:'Calls to external APIs are 20 ms slower than from the node; CoreDNS shows many NXDOMAIN', d:['k8sdns']},
  {id:'race', at:1, type:'drop', label:'A and AAAA sent together: one UDP reply dropped, 5 s stall', short:'5 S TIMEOUT', title:'A rare race in connection tracking drops one reply', body:'The resolver sends the A and AAAA queries in parallel over the same UDP socket. A race in the kernel\'s connection tracking can drop one of them, so the client waits for its 5-second timeout and retries. Seen as occasional exactly-5-second DNS delays. Fixed in newer kernels; mitigated by NodeLocal DNSCache or single-request-reopen.', user:'Intermittent 5.0 s delays resolving names; conntrack -S shows insert_failed rising', d:['k8sdns']}
], Object.assign({}, UDPB([0x12, 0x34, 0x01, 0x00, 0x00, 0x01], 'DNS query'), {banner:'Teaching model of pod DNS behaviour.'})),

k8s_ebpf: J('Kubernetes', 'eBPF Service load balancing without kube-proxy', 'Socket-level translation · no per-packet DNAT', 'Client pod → node datapath → backend pod', ['ciliumkp', 'k8sdns'], [
  N('Client pod', 'POD', 'pod', 'Node 1', 'ORIGIN · connect(10.96.0.50:80)', 0, '10.244.1.5', 'The application calls connect() to the Service address. With the eBPF datapath, a hook at the socket layer rewrites the destination to a chosen backend before the first packet is built.',
    {set:Object.assign(I13(8, '10.244.1.5', '10.244.2.8', 41000, 8080), {}), docs:['ciliumkp'], x:[TBL('Same Service, two datapaths', ['', 'iptables kube-proxy', 'eBPF'], [['Where the Service IP is replaced', 'each packet, in the kernel', 'once, at connect()'], ['Rules to walk', 'grows with Services', 'hash lookup'], ['tcpdump on the wire shows', 'backend IP after DNAT', 'backend IP directly']], [0, 2], 'The application still thinks it talks to the Service address.', {})]}),
  N('Node datapath', 'BPF', 'nat', 'Node 1', 'SOCKET LB · POLICY', 3, '10.0.0.11', 'The node already knows the backend, so there is nothing to translate per packet and no conntrack entry for the Service address. Network policy is checked here, identity-based rather than IP-based.',
    {router:true, docs:['ciliumkp']}),
  N('Backend pod', 'POD', 'pod', 'Node 2', 'DELIVERED', 6, '10.244.2.8', 'The backend sees the real client pod address, not a masqueraded node address, which makes logs and policies simpler.',
    {docs:['ciliumkp']})
], [
  {id:'policy', at:1, type:'drop', label:'A network policy denies the client\'s identity', short:'POLICY DENY', title:'The connection is refused by policy, not by routing', body:'Everything above works, but the policy engine finds no rule allowing this client identity to reach the backend, so the packet is dropped at the node. In an eBPF datapath, use the policy trace or drop-monitor tool to see the verdict and the rule that caused it; tcpdump alone shows only silence.', user:'Connections time out; hubble observe shows verdict DROPPED, policy denied', d:['ciliumkp']},
  {id:'stale', at:2, type:'drop', label:'The backend pod is gone but still in the map', short:'STALE BACKEND', title:'Some connections go to a pod that no longer exists', body:'Existing sockets keep the backend they were given. If a pod is deleted and the connection is long-lived, the client keeps sending to a dead address until it times out. Use readiness gates, graceful shutdown with a preStop delay, and client-side retries.', user:'A fraction of requests time out after a rolling update', d:['k8sdns']}
], Object.assign({}, TCPD(0x4a7c4000, 0x2b911000), {banner:'Teaching model of an eBPF Service datapath; products differ in detail.'})),

inc_aws21: J(INC, 'Dec 2021 · A scaling job congests the internal network', 'Internal network congestion · retries · blind monitoring', 'Customer → API endpoint → internal-network link → internal services', ['pm_aws21'], [
  N('Customer', 'PC', 'host', 'Internet', 'ORIGIN · API CALL', 0, '192.0.2.77', 'A customer calls a cloud API to launch or describe instances. Instances already running were unaffected in this event; the calls that manage them were not.',
    {set:I13(9, '192.0.2.77', '203.0.113.100', 50911, 443), docs:['pm_aws21']}),
  N('Regional API endpoint', 'API', 'server', 'Main network', 'REQUEST ACCEPTED', 4, '203.0.113.100', 'The public front door sits in the main network. To do its work it must call services that live in a separate internal network, through a small number of connecting devices.',
    {docs:['pm_aws21']}),
  N('Internal-network link', 'LNK', 'router', 'Between networks', 'CONGESTED', 8, 'network devices', 'An automated activity to scale one internal service triggered an unexpected surge of activity from a large number of internal clients. The devices connecting the two networks became congested, delaying communication, and retries made it worse.',
    {router:true, docs:['pm_aws21']}),
  N('Internal services', 'SVC', 'server', 'Internal network', 'DELAYED', 30, 'internal', 'Monitoring and control services also lived behind the congested link, which slowed the team\'s own view of the problem. Access to these services was restored step by step as the congestion was cleared and clients recovered.',
    {docs:['pm_aws21']})
], [
  {id:'congest', at:2, type:'drop', label:'Congested link between the internal and main network', short:'CONGESTION', title:'API calls time out while running workloads continue', body:'The congested devices delayed or dropped calls between the networks. Retrying clients added load, so the congestion persisted. Control-plane calls (launch, describe, change DNS entries) failed with increased errors and latency, while existing instances and answers to DNS queries kept working.', user:'DescribeInstances and RunInstances time out; running instances still serve traffic; console login fails', d:['pm_aws21']},
  {id:'blind', at:3, type:'drop', label:'Monitoring is behind the same link: operators are half blind', short:'NO VISIBILITY', title:'The tools needed to diagnose it share the failing path', body:'Impaired monitoring and a degraded status dashboard delayed understanding and customer communication. The general lesson is to keep the observability and recovery path independent of the network it observes.', user:'Status page lags behind reality; internal dashboards partially empty', d:['pm_aws21']}
], {banner:'Simplified reconstruction of AWS\'s own summary. Addresses are documentation ranges; mechanisms are shortened.'}),

inc_cf19: J(INC, 'Jul 2019 · One firewall rule uses all the CPU', 'Regex backtracking · global deploy · 502s', 'User → edge server (WAF) → origin', ['pm_cf19'], [
  N('User', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.88', 'A visitor requests a website that uses the CDN. The request goes to the nearest edge location.',
    {set:I13(10, '192.0.2.88', '203.0.113.110', 50922, 443), docs:['pm_cf19']}),
  N('Edge server', 'WAF', 'server', 'Edge location', 'WAF RULES · CPU 100 %', 3, '203.0.113.110', 'Every request passes through the web application firewall rules. A new managed rule contained a regular expression that backtracked enormously on some inputs, exhausting every CPU core that handles web traffic, in every location at once.',
    {docs:['pm_cf19']}),
  N('Origin server', 'ORG', 'server', 'Customer', 'NEVER REACHED', 40, '198.51.100.110', 'The customer\'s origin was healthy the whole time. Requests never reached it, because the edge had no CPU left to forward them.',
    {docs:['pm_cf19']})
], [
  {id:'regex', at:1, type:'drop', label:'A new WAF rule deployed globally at once exhausts the CPU', short:'502', title:'Visitors see 502 errors on every site behind the network', body:'The rule was deployed worldwide in one step, in a way that skipped the usual gradual rollout, and a protection against runaway regular expressions was missing. CPU hit 100% on the machines handling web traffic, and traffic dropped sharply until the rule was disabled with a global kill switch about half an hour later.', user:'Every site behind the CDN returns 502 Bad Gateway; origin logs show no requests', d:['pm_cf19']}
], {banner:'Simplified reconstruction of the published postmortem. Addresses are documentation ranges.'}),

inc_gcp19: J(INC, 'Jun 2019 · A config change reaches too many regions', 'Mis-scoped change · capacity halved · slow repair', 'User → front end → backbone → backend', ['pm_gcp19'], [
  N('User', 'PC', 'host', 'Internet', 'ORIGIN', 0, '192.0.2.99', 'A user opens a Google service or one hosted on Google Cloud in the eastern US. The path crosses the provider\'s own backbone.',
    {set:I13(11, '192.0.2.99', '203.0.113.120', 50933, 443), docs:['pm_gcp19']}),
  N('Front end', 'FE', 'server', 'Edge', 'ACCEPT', 3, '203.0.113.120', 'The front end terminates the request, then forwards it across the backbone to wherever the service runs. Large, less latency-sensitive traffic is dropped first when links are congested, which protects small interactive requests.',
    {docs:['pm_gcp19']}),
  N('Backbone regions', 'BB', 'router', 'Backbone', 'CAPACITY HALVED', 12, 'backbone', 'A configuration change meant for a small number of servers in one region was applied to many servers across several neighbouring regions. They stopped using more than half of the available network capacity, so the remaining links congested.',
    {router:true, docs:['pm_gcp19']}),
  N('Backend', 'SRV', 'server', 'Data centre', 'DELAYED', 35, '203.0.113.121', 'Services recovered as the network control plane was restarted and its configuration rebuilt and redistributed.',
    {docs:['pm_gcp19']})
], [
  {id:'scope', at:2, type:'drop', label:'The change applies to the wrong, larger set of servers', short:'PACKET LOSS', title:'Elevated packet loss across several US regions for hours', body:'Capacity fell below demand, so congestion and loss followed. The same congestion slowed the engineers\' own tools, which lengthened the repair, as the provider\'s report describes. Takeaways: scope changes tightly, roll out in stages, and keep the repair path off the congested network.', user:'Intermittent timeouts and slow loads to services hosted in the affected regions', d:['pm_gcp19']}
], {banner:'Simplified reconstruction of the provider\'s incident report. Addresses are documentation ranges.'})
});
Object.assign(FMETA, {
  'primer/gw':{sym:['scope'], cmd:['ip route', 'ping 192.168.1.1', 'ip route add default via 192.168.1.1']},
  'primer/ttl0':{sym:['timeout', 'trace'], cmd:['traceroute 93.184.216.34', 'ping -t 3 93.184.216.34', 'ip route get 93.184.216.34']},
  'tcp_rto/rto':{sym:['timeout'], cmd:['ss -ti dst 203.0.113.60', 'tcpdump -ni eth0 host 203.0.113.60', 'nstat -az TcpExtTCPTimeouts']},
  'tcp_rto/dupack':{sym:['timeout'], cmd:['ss -ti dst 203.0.113.60', 'nstat -az TcpExtTCPFastRetrans', 'tcpdump -ni eth0 "tcp[tcpflags] & tcp-ack != 0"']},
  'tcp_zwin/zwin':{sym:['timeout'], cmd:['ss -tmn state established', 'tcpdump -ni eth0 "tcp[14:2] = 0"', 'cat /proc/net/sockstat']},
  'tcp_zwin/wscale':{sym:['big'], cmd:['tcpdump -nni eth0 "tcp[tcpflags] & tcp-syn != 0" -v', 'iperf3 -c 10.9.0.20 -t 10', 'sysctl net.ipv4.tcp_window_scaling']},
  'tcp_close/timewait':{sym:['refused'], cmd:['ss -s', 'sysctl net.ipv4.ip_local_port_range', 'ss -tan state time-wait | wc -l']},
  'tcp_close/idle':{sym:['refused', 'timeout'], cmd:['sysctl net.ipv4.tcp_keepalive_time', 'conntrack -L | grep 10.3.0.15', 'tcpdump -ni eth0 "tcp[tcpflags] & tcp-rst != 0"']},
  'tls13/ossify':{sym:['timeout'], cmd:['openssl s_client -connect shop.example.com:443 -tls1_3', 'curl -v --tlsv1.3 https://shop.example.com', 'tcpdump -ni eth0 port 443']},
  'tls13/certexp':{sym:['http'], cmd:['openssl s_client -connect shop.example.com:443 -servername shop.example.com </dev/null | openssl x509 -noout -dates', 'curl -v https://shop.example.com']},
  'quicloss/gap':{sym:['timeout'], cmd:['qlog viewer (qvis)', 'curl --http3 -v https://example.com', 'tcpdump -ni eth0 udp port 443']},
  'quicloss/pto':{sym:['timeout'], cmd:['qlog viewer (qvis)', 'ping -c 20 203.0.113.90', 'tcpdump -ni eth0 udp port 443']},
  'k8s_ndots/ndots':{sym:['dns'], cmd:['kubectl exec POD -- cat /etc/resolv.conf', 'kubectl exec POD -- time getent hosts api.example.com', 'kubectl logs -n kube-system -l k8s-app=kube-dns']},
  'k8s_ndots/race':{sym:['dns', 'timeout'], cmd:['conntrack -S | grep insert_failed', 'kubectl exec POD -- sh -c "time nslookup api.example.com"', 'tcpdump -ni any port 53']},
  'k8s_ebpf/policy':{sym:['timeout', 'scope'], cmd:['hubble observe --verdict DROPPED', 'cilium monitor --type drop', 'kubectl get networkpolicy -A']},
  'k8s_ebpf/stale':{sym:['timeout'], cmd:['kubectl get endpointslices', 'kubectl rollout status deploy/web', 'cilium service list']},
  'inc_aws21/congest':{sym:['timeout'], cmd:['aws ec2 describe-instances --region us-east-1', 'curl -w "%{time_total}\\n" -o /dev/null -s https://ec2.us-east-1.amazonaws.com', 'mtr -rw ec2.us-east-1.amazonaws.com']},
  'inc_aws21/blind':{sym:['timeout'], cmd:['curl -s https://status.aws.amazon.com', 'aws health describe-events --region us-east-1']},
  'inc_cf19/regex':{sym:['http'], cmd:['curl -I https://example.com', 'curl -I --resolve example.com:443:ORIGIN_IP https://example.com', 'dig example.com']},
  'inc_gcp19/scope':{sym:['timeout'], cmd:['mtr -rw 203.0.113.120', 'ping -c 50 203.0.113.120', 'curl -w "%{time_connect} %{time_total}\\n" -o /dev/null -s https://example.com']}
});
Object.assign(STORY, {
  primer:[['You write a message','It is only data. The computer wraps it in three envelopes: TCP, IP and Ethernet.'],['The home router','It opens the outer envelope, reads the IP address and puts the packet in a fresh Ethernet envelope. It swaps your private address for the public one and lowers the TTL by one.'],['Routers in the middle','They read only the IP address and the TTL, and add a new Ethernet envelope for the next hop.'],['The server','It unwraps every envelope in turn and hands your message to the web program.']],
  tcp_rto:[['A segment is sent','And a timer starts.'],['The router queue is full','A packet is discarded.'],['The ACK stalls','Duplicate ACKs or the timer: the resend comes.']],
  tcp_zwin:[['Bulk data starts','Limited by the receiver\'s window.'],['A firewall on the way','May strip the window-scale option.'],['The receiver\'s buffer','If it is full, the window is zero.']],
  tcp_close:[['The client closes','And waits in TIME_WAIT.'],['The firewall table','Remembers the connection, until it forgets.'],['The server finishes','Both FINs acknowledged.']],
  tls13:[['ClientHello','With a key share, so no extra round trip.'],['A middlebox','Must not drop what it does not understand.'],['The server flight','Everything after ServerHello is encrypted.']],
  quicloss:[['Packet 12 goes out','Numbers are never reused.'],['The radio link','Loses it.'],['ACK ranges','Show the gap; the data returns in packet 21.']],
  k8s_ndots:[['The app resolves a name','Fewer than five dots means search domains first.'],['CoreDNS','Answers NXDOMAIN for each guess.'],['The real answer','Arrives after several round trips.']],
  k8s_ebpf:[['connect() to the Service','Translated at the socket.'],['The node datapath','No per-packet rewrite; policy checked here.'],['The backend pod','Sees the real client address.']],
  inc_aws21:[['A customer API call','Running instances are fine.'],['The API endpoint','Needs the internal network.'],['The link between networks','Congested by a surge from internal clients.'],['Internal services','Monitoring was behind the same link.']],
  inc_cf19:[['A normal request','To the nearest edge.'],['The WAF','One new rule uses every CPU.'],['The origin','Healthy, but never reached.']],
  inc_gcp19:[['A normal request','Eastern US.'],['The front end','Drops large traffic first under congestion.'],['The backbone','Half its capacity unused after a mis-scoped change.'],['The backend','Recovers as the control plane is rebuilt.']]
});
