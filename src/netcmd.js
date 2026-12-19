"use strict";
/* ================= netcmd.js (v9): read `ss`, `ip addr` / `ip route` and `conntrack -L` output ================= */
const SS_STATES = ['ESTAB', 'LISTEN', 'TIME-WAIT', 'SYN-SENT', 'SYN-RECV', 'CLOSE-WAIT', 'FIN-WAIT-1', 'FIN-WAIT-2', 'LAST-ACK', 'CLOSING', 'UNCONN'];
function netDetect(t){
  if (/^\s*(State|Netid)\s+Recv-Q\s+Send-Q/mi.test(t) || /^\s*(tcp\s+)?(ESTAB|LISTEN|TIME-WAIT|SYN-SENT|SYN-RECV|CLOSE-WAIT|FIN-WAIT-[12]|LAST-ACK)\s+\d+\s+\d+\s+\S+\s+\S+/m.test(t)) return 'ss';
  if (/^\s*(tcp|udp|icmp|sctp)\s+\d+\s+\d+\s+.*src=\S+\s+dst=\S+/m.test(t) || /^\s*(ipv4|ipv6)\s+\d+\s+(tcp|udp|icmp)\s+\d+\s+\d+/m.test(t)) return 'conntrack';
  if (/^\d+:\s+\S+:\s+<[^>]*>\s+mtu\s+\d+/m.test(t) || /^\s*(default|unreachable|blackhole|\d{1,3}(\.\d{1,3}){3}(\/\d+)?|[0-9a-f:]+\/\d+)\s+(via|dev|proto|scope)\b/m.test(t)) return 'iproute';
  return null;
}
function ssSplit(a){ const i = a.lastIndexOf(':'); return i < 0 ? [a, ''] : [a.slice(0, i).replace(/^\[|\]$/g, ''), a.slice(i + 1)]; }
function ssParse(t){
  const rows = [];
  for (const line of t.split('\n')){
    const m = line.match(/^\s*(?:(tcp|udp)\s+)?(ESTAB|LISTEN|TIME-WAIT|SYN-SENT|SYN-RECV|CLOSE-WAIT|FIN-WAIT-1|FIN-WAIT-2|LAST-ACK|CLOSING|UNCONN)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/);
    if (!m) continue; const l = ssSplit(m[5]), p = ssSplit(m[6]); rows.push({st:m[2], rq:+m[3], sq:+m[4], lip:l[0], lport:l[1], pip:p[0], pport:p[1], proc:(m[7] || '').trim()});
  } return rows;
}
function ssAnalyze(rows){
  const by = {}; rows.forEach(r => by[r.st] = (by[r.st] || 0) + 1); const f = [], n = s => by[s] || 0;
  rows.filter(r => r.st === 'LISTEN' && r.rq > 0).forEach(r => f.push({k:'bad', t:`Accept queue backing up on port ${r.lport}: Recv-Q ${r.rq} of backlog ${r.sq}`, d:'On a LISTEN socket Recv-Q is connections waiting for accept() and Send-Q is the backlog. A non-zero Recv-Q means the application is not accepting fast enough; when it reaches the backlog, new SYNs or final ACKs are dropped (see nstat TcpExtListenOverflows).'}));
  if (n('SYN-RECV') >= 20) f.push({k:'bad', t:`${n('SYN-RECV')} sockets in SYN-RECV`, d:'Many half-open connections: a SYN flood, a client population that never completes the handshake, or a return path that drops the ACK. Check SYN cookies (net.ipv4.tcp_syncookies) and the backlog.'});
  else if (n('SYN-RECV')) f.push({k:'warn', t:`${n('SYN-RECV')} socket(s) in SYN-RECV`, d:'A few are normal while handshakes are in flight; persistent entries are not.'});
  if (n('CLOSE-WAIT') >= 10) f.push({k:'bad', t:`${n('CLOSE-WAIT')} sockets in CLOSE-WAIT`, d:'The peer closed, but the local application never called close(). This is almost always a connection or file-descriptor leak in the application, not a network problem.'});
  if (n('TIME-WAIT') >= 1000) f.push({k:'warn', t:`${n('TIME-WAIT')} sockets in TIME-WAIT`, d:'Normal after many short connections, but a client opening thousands per second to a single address and port can run out of ephemeral ports (about 28k by default). Reuse connections with keep-alive or pooling.'});
  if (n('SYN-SENT') >= 5) f.push({k:'warn', t:`${n('SYN-SENT')} outgoing connections stuck in SYN-SENT`, d:'We sent SYNs and got no answer: the peer is down, a firewall drops the packets, or the route is wrong. Compare the destinations in the list.'});
  rows.filter(r => r.st === 'ESTAB' && r.sq > 50000).forEach(r => f.push({k:'warn', t:`Large send queue to ${r.pip}:${r.pport} (${r.sq} bytes unsent)`, d:'Data is waiting to be acknowledged: the peer is slow, the path is lossy or the window is small. Run ss -ti on that socket for rtt, retrans and cwnd.'}));
  rows.filter(r => r.st === 'ESTAB' && r.rq > 50000).forEach(r => f.push({k:'warn', t:`Large receive queue on ${r.lip}:${r.lport} (${r.rq} bytes unread)`, d:'The kernel has data the local application has not read yet: the application is slow or blocked, not the network.'}));
  const peers = {}; rows.filter(r => r.st === 'ESTAB').forEach(r => peers[r.pip] = (peers[r.pip] || 0) + 1); const top = Object.entries(peers).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (!f.length) f.push({k:'ok', t:'Nothing unusual in the socket table', d:'No queue build-up and no suspicious state counts.'});
  return {by, findings:f, top, total:rows.length, listen:rows.filter(r => r.st === 'LISTEN')};
}
function ipParse(t){
  const ifs = [], routes = []; let cur = null;
  for (const line of t.split('\n')){
    let m = line.match(/^\d+:\s+(\S+?)(?:@\S+)?:\s+<([^>]*)>\s+mtu\s+(\d+).*?state\s+(\S+)/); if (m){ cur = {name:m[1], flags:m[2].split(','), mtu:+m[3], state:m[4], v4:[], v6:[]}; ifs.push(cur); continue; }
    m = line.match(/^\d+:\s+(\S+?)(?:@\S+)?:\s+<([^>]*)>\s+mtu\s+(\d+)/); if (m){ cur = {name:m[1], flags:m[2].split(','), mtu:+m[3], state:m[2].includes('UP') ? 'UP' : 'DOWN', v4:[], v6:[]}; ifs.push(cur); continue; }
    m = line.match(/^\s+inet\s+(\S+)/); if (m && cur){ cur.v4.push(m[1]); continue; } m = line.match(/^\s+inet6\s+(\S+)\s+scope\s+(\S+)/); if (m && cur){ cur.v6.push({a:m[1], scope:m[2]}); continue; }
    m = line.match(/^(default|unreachable\s+\S+|blackhole\s+\S+|\S+\/\d+|\d{1,3}(?:\.\d{1,3}){3})\s+(.*)$/); if (m && !/^\d+:/.test(line)){ const rest = m[2], via = (rest.match(/via\s+(\S+)/) || [])[1], dev = (rest.match(/dev\s+(\S+)/) || [])[1], metric = +((rest.match(/metric\s+(\d+)/) || [])[1] || 0), proto = (rest.match(/proto\s+(\S+)/) || [])[1]; routes.push({dst:m[1], via, dev, metric, proto, raw:line.trim()}); }
  }
  return {ifs, routes};
}
function ipAnalyze(p){
  const f = [], v4def = p.routes.filter(r => r.dst === 'default');
  if (p.routes.length && !v4def.length) f.push({k:'bad', t:'No default route', d:'Anything outside the directly connected subnets has nowhere to go. Packets to the internet fail immediately with "Network is unreachable".'});
  if (v4def.length > 1){ const ms = new Set(v4def.map(r => r.metric)); f.push({k:ms.size === v4def.length ? 'warn' : 'bad', t:`${v4def.length} default routes`, d:ms.size === v4def.length ? 'The lowest metric wins; the others are backups. Check that is what you intended (for example Wi-Fi and Ethernet together).' : 'Two defaults with the same metric: traffic may split or flip unpredictably between interfaces.'}); }
  p.ifs.filter(i => i.name !== 'lo').forEach(i => {
    if (i.state === 'DOWN' || (i.flags.includes('NO-CARRIER'))) f.push({k:'bad', t:`Interface ${i.name} is down${i.flags.includes('NO-CARRIER') ? ' (no carrier)' : ''}`, d:i.flags.includes('NO-CARRIER') ? 'The link has no signal: cable, switch port or Wi-Fi association.' : 'The interface is administratively down. Bring it up with ip link set up.'});
    else if (i.state === 'UP' && !i.v4.length && !i.v6.some(x => x.scope === 'global')) f.push({k:'warn', t:`${i.name} is up but has no usable address`, d:'No IPv4 address and no global IPv6 address: DHCP or router advertisements are not reaching this interface.'});
    if (i.v6.length && !i.v6.some(x => x.scope === 'global') && i.state === 'UP') f.push({k:'warn', t:`${i.name} has only a link-local IPv6 address`, d:'No Router Advertisement was accepted, so IPv6 only works on this link. See the IPv6 autoconfiguration journey.'});
    if (i.mtu !== 1500 && i.mtu > 0) f.push({k:'warn', t:`${i.name} MTU is ${i.mtu}`, d:i.mtu < 1500 ? 'A smaller MTU is normal for tunnels, PPPoE and some clouds, but it must match the path or large packets vanish (see the MTU journey).' : 'A jumbo MTU only works if every device on the path supports it.'});
  });
  const dev = new Set(p.ifs.map(i => i.name)); p.routes.filter(r => r.dev && !dev.has(r.dev) && p.ifs.length).forEach(r => f.push({k:'warn', t:`Route uses unknown interface ${r.dev}`, d:r.raw}));
  p.routes.filter(r => /^(unreachable|blackhole)/.test(r.dst)).forEach(r => f.push({k:'warn', t:`Explicit ${r.dst}`, d:'A deliberate drop route: check it is not catching traffic you want.'}));
  if (!f.length) f.push({k:'ok', t:'Interfaces and routes look consistent', d:'A default route exists and the interfaces are up with addresses.'});
  return {findings:f};
}
function ctParse(t){
  const rows = [];
  for (const line of t.split('\n')){
    const m = line.match(/^\s*(?:(ipv4|ipv6)\s+\d+\s+)?(tcp|udp|icmp|icmpv6|sctp)\s+(\d+)\s+(\d+)\s*([A-Z_]+)?\s+(.*)$/); if (!m) continue;
    const kv = [...m[6].matchAll(/(\w+)=(\S+)/g)].map(x => [x[1], x[2]]); const o = {}, r = {}; let seen = {};
    kv.forEach(([k, v]) => { if (!['src', 'dst', 'sport', 'dport'].includes(k)) return; if (seen[k]) r[k] = v; else { seen[k] = 1; o[k] = v; } });
    rows.push({proto:m[2], ttl:+m[4], st:m[5] || '', o, r, unreplied:/\[UNREPLIED\]/.test(m[6]), assured:/\[ASSURED\]/.test(m[6]), nat:r.dst && o.src && r.dst !== o.src});
  } return rows;
}
function ctAnalyze(rows, max){
  const f = [], by = {}; rows.forEach(r => { const k = r.proto + (r.st ? ' ' + r.st : ''); by[k] = (by[k] || 0) + 1; });
  const un = rows.filter(r => r.unreplied); if (un.length >= 10) f.push({k:'bad', t:`${un.length} entries are UNREPLIED`, d:'The first packet was seen but no reply ever came. Typical causes: a filter dropping the traffic, a missing return route or a port scan / flood. Check the destinations in the table.'}); else if (un.length) f.push({k:'warn', t:`${un.length} UNREPLIED entr${un.length === 1 ? 'y' : 'ies'}`, d:'No reply seen yet; fine if recent.'});
  const sr = rows.filter(r => r.st === 'SYN_RECV' || r.st === 'SYN_SENT'); if (sr.length >= 20) f.push({k:'bad', t:`${sr.length} half-open TCP entries`, d:'Many handshakes that never complete: a SYN flood or a scan.'});
  const nat = rows.filter(r => r.nat); if (nat.length) f.push({k:'ok', t:`${nat.length} NAT'd flow${nat.length === 1 ? '' : 's'}`, d:'The reply tuple differs from the original, so source or destination NAT is in effect. The original and reply tuples are listed side by side.'});
  if (max && rows.length > max * 0.8) f.push({k:'bad', t:`Table is ${Math.round(rows.length / max * 100)}% full`, d:'At 100% the kernel drops new connections ("nf_conntrack: table full, dropping packet").'});
  const src = {}; rows.forEach(r => src[r.o.src] = (src[r.o.src] || 0) + 1); const top = Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (rows.length >= 10 && top[0] && top[0][1] / rows.length > 0.6) f.push({k:'warn', t:`One source (${top[0][0]}) owns ${Math.round(top[0][1] / rows.length * 100)}% of entries`, d:'A single host dominating the table is a heavy client, a scan or a leak.'});
  if (!f.length) f.push({k:'ok', t:'Connection tracking looks healthy', d:'No unreplied floods and no near-full table.'});
  return {findings:f, by, top, total:rows.length};
}
function netHtml(kind, t){
  const fi = x => `<ul class="findings">${x.map(i => `<li class="${i.k}"><b>${esc(i.t)}</b><br><span>${esc(i.d)}</span></li>`).join('')}</ul>`;
  const tile = (n, l) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`;
  if (kind === 'ss'){ const rows = ssParse(t); if (!rows.length) return emptyState('bad', 'No sockets parsed', 'Paste the output of ss -tan (or ss -tanp).', ''); const a = ssAnalyze(rows);
    return `<div class="tiles">${tile(a.total, 'sockets')}${tile(a.by['ESTAB'] || 0, 'established')}${tile(a.listen.length, 'listening')}${tile((a.by['TIME-WAIT'] || 0) + (a.by['CLOSE-WAIT'] || 0), 'closing')}</div>` + fi(a.findings) + '<table class="labtbl"><tr><th>State</th><th>Count</th></tr>' + Object.entries(a.by).sort((x, y) => y[1] - x[1]).map(([s, c]) => `<tr><td>${s}</td><td>${c}</td></tr>`).join('') + '</table>' + (a.listen.length ? '<h4>Listening ports</h4><table class="labtbl"><tr><th>Address</th><th>Port</th><th>Process</th></tr>' + a.listen.map(r => `<tr><td>${esc(r.lip)}</td><td>${esc(r.lport)}</td><td>${esc(r.proc)}</td></tr>`).join('') + '</table>' : ''); }
  if (kind === 'iproute'){ const p = ipParse(t); const a = ipAnalyze(p);
    return `<div class="tiles">${tile(p.ifs.length, 'interfaces')}${tile(p.routes.length, 'routes')}${tile(p.routes.filter(r => r.dst === 'default').length, 'default routes')}</div>` + fi(a.findings) + (p.ifs.length ? '<table class="labtbl"><tr><th>Interface</th><th>State</th><th>MTU</th><th>Addresses</th></tr>' + p.ifs.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.state)}</td><td>${i.mtu}</td><td>${esc(i.v4.concat(i.v6.map(x => x.a + ' (' + x.scope + ')')).join(', ') || '-')}</td></tr>`).join('') + '</table>' : '') + (p.routes.length ? '<table class="labtbl"><tr><th>Destination</th><th>Via</th><th>Device</th><th>Metric</th></tr>' + p.routes.map(r => `<tr><td>${esc(r.dst)}</td><td>${esc(r.via || '-')}</td><td>${esc(r.dev || '-')}</td><td>${r.metric}</td></tr>`).join('') + '</table>' : ''); }
  if (kind === 'conntrack'){ const rows = ctParse(t); if (!rows.length) return emptyState('bad', 'No entries parsed', 'Paste the output of conntrack -L.', ''); const a = ctAnalyze(rows, 0);
    return `<div class="tiles">${tile(a.total, 'entries')}${tile(rows.filter(r => r.unreplied).length, 'unreplied')}${tile(rows.filter(r => r.nat).length, 'NAT\'d')}</div>` + fi(a.findings) + '<table class="labtbl"><tr><th>Proto</th><th>State</th><th>Original</th><th>Reply</th></tr>' + rows.slice(0, 60).map(r => `<tr><td>${r.proto}</td><td>${esc(r.st || (r.unreplied ? 'UNREPLIED' : ''))}</td><td>${esc(r.o.src)}:${esc(r.o.sport || '')} → ${esc(r.o.dst)}:${esc(r.o.dport || '')}</td><td>${esc(r.r.src || '')}:${esc(r.r.sport || '')} → ${esc(r.r.dst || '')}:${esc(r.r.dport || '')}</td></tr>`).join('') + '</table>' + (rows.length > 60 ? `<p class="hint">Showing 60 of ${rows.length}.</p>` : ''); }
  return '';
}
const SAMPLE_SS = `State      Recv-Q Send-Q Local Address:Port   Peer Address:Port Process
LISTEN     129    128    0.0.0.0:8080         0.0.0.0:*     users:(("java",pid=812,fd=45))
LISTEN     0      128    0.0.0.0:22           0.0.0.0:*     users:(("sshd",pid=611,fd=3))
ESTAB      0      0      10.0.0.5:8080        10.0.0.9:51234
ESTAB      0      184320 10.0.0.5:8080        10.0.1.77:40012
ESTAB      0      0      10.0.0.5:22          203.0.113.7:50111
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50100 users:(("java",pid=812,fd=60))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50101 users:(("java",pid=812,fd=61))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50102 users:(("java",pid=812,fd=62))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50103 users:(("java",pid=812,fd=63))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50104 users:(("java",pid=812,fd=64))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50105 users:(("java",pid=812,fd=65))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50106 users:(("java",pid=812,fd=66))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50107 users:(("java",pid=812,fd=67))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50108 users:(("java",pid=812,fd=68))
CLOSE-WAIT 1      0      10.0.0.5:8080        10.0.0.21:50109 users:(("java",pid=812,fd=69))
SYN-SENT   0      1      10.0.0.5:44100       198.51.100.9:443
SYN-SENT   0      1      10.0.0.5:44101       198.51.100.9:443
SYN-SENT   0      1      10.0.0.5:44102       198.51.100.9:443
SYN-SENT   0      1      10.0.0.5:44103       198.51.100.9:443
SYN-SENT   0      1      10.0.0.5:44104       198.51.100.9:443`;
const SAMPLE_IP = `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000
    inet 127.0.0.1/8 scope host lo
2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000
    inet 192.168.1.50/24 brd 192.168.1.255 scope global dynamic eth0
    inet6 fe80::a8bb:ccff:fe00:1/64 scope link
3: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP group default qlen 1000
    inet 192.168.1.60/24 brd 192.168.1.255 scope global dynamic wlan0
4: wg0: <POINTOPOINT,NOARP,UP,LOWER_UP> mtu 1420 qdisc noqueue state UNKNOWN group default qlen 1000
    inet 10.9.0.2/32 scope global wg0
5: eth1: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc fq_codel state DOWN group default qlen 1000
default via 192.168.1.1 dev eth0 proto dhcp metric 100
default via 192.168.1.1 dev wlan0 proto dhcp metric 100
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.50 metric 100
10.9.0.0/16 dev wg0 scope link`;
const SAMPLE_CT = (() => { const L = []; for (let i = 0; i < 12; i++) L.push(`tcp      6 ${60 - i} SYN_SENT src=10.1.0.${20 + i} dst=198.51.100.9 sport=${40000 + i} dport=443 [UNREPLIED] src=198.51.100.9 dst=10.1.0.${20 + i} sport=443 dport=${40000 + i} mark=0 use=1`);
  L.push('tcp      6 431990 ESTABLISHED src=10.1.0.5 dst=93.184.216.34 sport=51234 dport=443 src=93.184.216.34 dst=203.0.113.1 sport=443 dport=61001 [ASSURED] mark=0 use=1', 'udp      17 25 src=10.1.0.5 dst=1.1.1.1 sport=40111 dport=53 src=1.1.1.1 dst=203.0.113.1 sport=53 dport=40111 mark=0 use=1', 'tcp      6 118 TIME_WAIT src=10.1.0.8 dst=93.184.216.34 sport=51300 dport=443 src=93.184.216.34 dst=203.0.113.1 sport=443 dport=61007 [ASSURED] mark=0 use=1'); return L.join('\n'); })();
