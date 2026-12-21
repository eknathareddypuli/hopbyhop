"use strict";
/* ============ v11: debug sessions. Read the evidence, name the fault, then watch it animated ============ */
const DBG = [
  {id:'syn', lvl:1, title:'The connection just hangs', j:'awsalb', f:'sg',
   ctx:'A user cannot open https://shop.example.com. The page spins forever. You run tcpdump on the client.',
   cap:'$ sudo tcpdump -ni eth0 host 203.0.113.40 and port 443\n10:02:01.000 IP 10.0.0.5.51044 > 203.0.113.40.443: Flags [S], seq 1001, win 64240\n10:02:02.003 IP 10.0.0.5.51044 > 203.0.113.40.443: Flags [S], seq 1001, win 64240\n10:02:04.011 IP 10.0.0.5.51044 > 203.0.113.40.443: Flags [S], seq 1001, win 64240\n10:02:08.027 IP 10.0.0.5.51044 > 203.0.113.40.443: Flags [S], seq 1001, win 64240\n(no reply of any kind)',
   opts:['Something on the path silently drops the SYN (firewall or security group)', 'Nothing is listening on port 443', 'The DNS name points to the wrong address', 'The path MTU is too small'], a:0,
   hint:'Look at the gaps between retries: 1, 2, 4 s. And what did NOT come back?', why:'The SYN is repeated with doubling gaps and nothing at all returns. If nothing were listening you would get an immediate RST. Silence means a device dropped the packet: a firewall rule, a security group or a missing route.'},
  {id:'refused', lvl:1, title:'Instant "connection refused"', j:'k8sdp', f:'noep',
   ctx:'A pod calls a Service and fails in a few milliseconds.',
   cap:'$ curl -sv http://10.96.0.50:80/\n* connect to 10.96.0.50 port 80 failed: Connection refused\n$ sudo tcpdump -ni any host 10.96.0.50\n11:15:00.000100 IP 10.244.1.5.40222 > 10.96.0.50.80: Flags [S], seq 7\n11:15:00.000320 IP 10.96.0.50.80 > 10.244.1.5.40222: Flags [R.], seq 0, ack 8\n$ kubectl get endpoints web\nNAME   ENDPOINTS   AGE\nweb    <none>      3d',
   opts:['The Service has no ready backends, so the cluster rejects the connection', 'A firewall is dropping SYN packets', 'The TTL is too low', 'DNS returned a stale address'], a:0,
   hint:'A RST within 0.2 ms came from somewhere very close. Read the last two lines.', why:'A fast RST means something answered "no". The Service exists but its endpoint list is empty (labels do not match, or no pod is ready), so there is no backend to forward to.'},
  {id:'mtu', lvl:2, title:'Small requests work, big ones hang', j:'pmtud', f:'blackhole',
   ctx:'A VPN user can log in but file downloads freeze after the first page of data.',
   cap:'$ ping -c2 -M do -s 1372 files.example.com\n2 packets transmitted, 2 received\n$ ping -c2 -M do -s 1472 files.example.com\n2 packets transmitted, 0 received          # no "need to frag" message either\n$ ss -ti dst files.example.com\nESTAB ... mss:1460 pmtu:1500 ... retrans:0/6 rto:6400',
   opts:['A smaller MTU on the path and the ICMP "too big" message is blocked', 'The server is overloaded', 'DNS is slow', 'The TLS certificate expired'], a:0,
   hint:'Which packet size is the first to fail, and does anything come back to explain why?', why:'The handshake and small packets pass, but full-size packets with Don\'t Fragment vanish and no ICMP explains it. A tunnel lowered the MTU, and the router\'s "fragmentation needed" message is filtered, so the sender never learns to shrink. Clamp the MSS or allow ICMP type 3 code 4.'},
  {id:'dnsfail', lvl:1, title:'Works by IP, fails by name', j:'dns', f:'drop',
   ctx:'A script fails with "could not resolve host". The same service works when you use its IP.',
   cap:'$ curl -s https://203.0.113.5/health\nok\n$ curl -s https://api.example.com/health\ncurl: (6) Could not resolve host: api.example.com\n$ dig api.example.com\n;; communications error to 10.0.0.2#53: timed out\n;; no servers could be reached',
   opts:['The configured DNS resolver is unreachable', 'The API server is down', 'The certificate is wrong', 'A NAT table is full'], a:0,
   hint:'What does using the IP address prove?', why:'The server and the network path work (the IP request succeeded). Only the name lookup fails, and dig shows the resolver at 10.0.0.2 does not answer. Fix the resolver or point resolv.conf at a working one.'},
  {id:'stale', lvl:2, title:'The old address keeps coming back', j:'dnsttl', f:'stale',
   ctx:'You moved a site to a new server 20 minutes ago. Some people still reach the old one.',
   cap:'$ dig +noall +answer www.example.com @198.51.100.53   # office resolver\nwww.example.com. 247 IN A 192.0.2.10\n$ dig +noall +answer www.example.com @203.0.113.53    # authoritative\nwww.example.com. 3600 IN A 192.0.2.99',
   opts:['The office resolver cached the old record and it is still within its TTL', 'The authoritative server is misconfigured', 'The new server is down', 'DNSSEC validation failed'], a:0,
   hint:'Compare the answers and look at the number in the second column.', why:'The authoritative server already returns the new address, while the resolver serves the old one with 247 seconds of TTL left. The cache will refresh by itself. Next time lower the TTL a day before a move.'},
  {id:'dhcp', lvl:2, title:'A new VLAN never gets an address', j:'dhcp', f:'nohelper',
   ctx:'A laptop plugged into the new guest VLAN shows 169.254.x.x after a minute.',
   cap:'$ sudo tcpdump -ni eth0 port 67 or port 68\n09:00:01 IP 0.0.0.0.68 > 255.255.255.255.67: BOOTP/DHCP, Request, Discover\n09:00:03 IP 0.0.0.0.68 > 255.255.255.255.67: BOOTP/DHCP, Request, Discover\n09:00:07 IP 0.0.0.0.68 > 255.255.255.255.67: BOOTP/DHCP, Request, Discover\n(no Offer. The DHCP server lives in another subnet, 10.0.0.10)',
   opts:['The VLAN\'s gateway has no DHCP relay (ip helper-address) to the server', 'The lease pool is exhausted on the server', 'The laptop network card is faulty', 'The switch port is shut down'], a:0,
   hint:'A Discover is a broadcast. How far does a broadcast travel?', why:'Discover is a broadcast and stops at the router. A relay agent on the VLAN gateway must forward it to the server as unicast. Without it the server never hears the request, so no Offer appears.'},
  {id:'ndots', lvl:3, title:'Pods are slow to call external APIs', j:'k8s_ndots', f:'ndots',
   ctx:'Calls to api.partner.com take 40 ms longer from pods than from the node.',
   cap:'$ cat /etc/resolv.conf\nsearch app.svc.cluster.local svc.cluster.local cluster.local\nnameserver 10.96.0.10\noptions ndots:5\n$ tcpdump -ni any port 53 -c 8\nQ api.partner.com.app.svc.cluster.local A?   -> NXDOMAIN\nQ api.partner.com.svc.cluster.local A?       -> NXDOMAIN\nQ api.partner.com.cluster.local A?           -> NXDOMAIN\nQ api.partner.com A?                          -> 198.51.100.7',
   opts:['ndots:5 makes the resolver try the search domains first, costing extra round trips', 'CoreDNS is crashing', 'The partner\'s DNS is slow', 'A network policy blocks port 53'], a:0,
   hint:'Count the lookups for one name and read the answers to the first three.', why:'The name has two dots, fewer than five, so the resolver appends each search domain before trying it as-is. Three NXDOMAINs come first. Use a trailing dot (api.partner.com.), lower ndots, or run NodeLocal DNSCache.'},
  {id:'idle', lvl:3, title:'Resets after exactly 15 minutes idle', j:'tcp_close', f:'idle',
   ctx:'A service holds database connections in a pool. After quiet periods the first query fails.',
   cap:'ERROR: connection reset by peer   (always after >900 s without traffic)\n$ ss -tno state established dst 10.50.0.9:5432\n... timer:(keepalive,119min,0)   # tcp_keepalive_time = 7200 s\n$ conntrack -L | grep 5432\n(no entry)                                  # firewall timeout 900 s',
   opts:['A firewall deleted the idle connection before TCP keepalive ever fired', 'The database crashes every 15 minutes', 'The pool uses too many connections', 'Packet loss on the link'], a:0,
   hint:'Compare the keepalive timer with the firewall timeout.', why:'Keepalives start after 7200 s but the firewall forgets idle connections after 900 s. The next packet finds no state and is reset. Set the keepalive below the firewall timeout (for example 300 s), or validate pooled connections before use.'},
  {id:'wscale', lvl:3, title:'A fast link crawls at 5 Mbit/s', j:'tcp_zwin', f:'wscale',
   ctx:'Two data centres 100 ms apart are joined by a 1 Gbit/s link, yet transfers are slow. Nothing is lost.',
   cap:'$ iperf3 -c 10.9.0.20\n[ ID] Interval       Transfer     Bitrate\n[  5] 0.00-10.00 sec  6.0 MBytes  5.0 Mbits/sec\n$ ping 10.9.0.20   # rtt avg = 100 ms, loss 0%\n$ tcpdump -nnvi eth0 "tcp[tcpflags] & tcp-syn != 0"\nSYN     ... options [mss 1460,sackOK,TS val 1 ecr 0,nop,nop]            # no wscale\nSYN-ACK ... options [mss 1460,sackOK,TS val 2 ecr 1]',
   opts:['The window-scale option is missing, capping the window at 64 KB per round trip', 'The link is congested', 'The CPU is too slow', 'TLS is adding overhead'], a:0,
   hint:'Throughput = window ÷ RTT. What is the largest window without scaling?', why:'65,535 bytes every 100 ms is about 5.2 Mbit/s: exactly what iperf shows. The SYN carries no window-scale option (a firewall stripped it), so the window cannot grow.'}
];
const DB = {open:'', picked:{}, hint:{}, seen: {}};
function dbgSolved(){ try{ return JSON.parse(lsGet('hbh-dbg', '{}')); }catch(_){ return {}; } }
function dbgSave(id, v){ try{ const o = dbgSolved(); if (!o[id] || v === 1) o[id] = v; lsSet('hbh-dbg', JSON.stringify(o)); }catch(_){} }
/* options are shuffled per session id, with the answer tracked, so position never gives it away */
function dbgOrder(s){ const r = chRng(lhash(s.id)); const idx = shuf(r, s.opts.map((_, i) => i)); return idx; }
function drawDebug(){
  const el = $('#dbgpane'); if (!el) return; const sol = dbgSolved(), n = Object.keys(sol).length;
  const s = DBG.find(x => x.id === DB.open);
  if (!s){
    el.innerHTML = `<h2>Debug sessions</h2><p class="hint">Real-looking command output, one problem each. Read the evidence, choose the cause, then see it animated. ${n} of ${DBG.length} solved.</p><div class="dbglist">${DBG.map(x => `<button class="dbgcard ${sol[x.id] ? 'done' : ''}" data-dbg="${x.id}"><span class="dbgl">Level ${x.lvl}</span><b>${esc(x.title)}</b><small>${sol[x.id] === 1 ? 'Solved first try' : sol[x.id] ? 'Solved' : 'Not solved yet'}</small></button>`).join('')}</div>`; return;
  }
  const ord = dbgOrder(s), pk = DB.picked[s.id], done = pk !== undefined && pk === s.a, hint = DB.hint[s.id];
  el.innerHTML = `<button class="btn" data-dbg-back>← All sessions</button><h2>${esc(s.title)}</h2><p>${esc(s.ctx)}</p><pre class="dbgcap" tabindex="0" aria-label="Captured command output">${esc(s.cap)}</pre><p class="lqt" id="dbgq">What is the most likely cause?</p>
  <div class="lqo" role="group" aria-labelledby="dbgq">${ord.map(i => `<button class="lqopt ${DB.tried && DB.tried[s.id] && DB.tried[s.id].includes(i) ? (i === s.a ? 'good' : 'bad') : done && i === s.a ? 'good' : ''}" data-dbg-pick="${i}" ${done || (DB.tried && DB.tried[s.id] && DB.tried[s.id].includes(i)) ? 'disabled' : ''}>${esc(s.opts[i])}</button>`).join('')}</div>
  ${!done ? `<div class="labctl"><button class="btn" data-dbg-hint>${hint ? 'Hint shown' : 'Show a hint'}</button></div>${hint ? `<p class="coach"><b>Hint</b>${esc(s.hint)}</p>` : ''}${DB.tried && DB.tried[s.id] && DB.tried[s.id].length ? '<p class="lqx" role="status">Not quite. Look at the evidence again.</p>' : ''}` : `<div class="lqx" role="status"><b>Correct.</b> ${esc(s.why)}</div><div class="labctl"><button class="btn pri" data-dbg-see="${s.id}">See it animated</button>${DBG.indexOf(s) < DBG.length - 1 ? '<button class="btn" data-dbg-next>Next session</button>' : ''}</div>`}`;
}
function bindDbg(){
  PAGES.dbg = 'Debug sessions';
  const el = $('#dbgpane'); if (!el) return;
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const s = DBG.find(x => x.id === DB.open);
    if (t.dataset.dbg){ DB.open = t.dataset.dbg; drawDebug(); const q = $('#dbgq'); if (q){ q.tabIndex = -1; q.focus(); } }
    else if ('dbgBack' in t.dataset){ DB.open = ''; drawDebug(); }
    else if ('dbgHint' in t.dataset){ DB.hint[s.id] = 1; drawDebug(); }
    else if (t.dataset.dbgPick !== undefined && s){ const i = +t.dataset.dbgPick; DB.tried = DB.tried || {}; DB.tried[s.id] = DB.tried[s.id] || []; DB.tried[s.id].push(i);
      if (i === s.a){ DB.picked[s.id] = i; dbgSave(s.id, DB.tried[s.id].length === 1 && !DB.hint[s.id] ? 1 : 2); if (typeof sfx === 'function') try{ sfx('done'); }catch(_){} }
      drawDebug(); }
    else if ('dbgNext' in t.dataset){ DB.open = DBG[DBG.indexOf(s) + 1].id; drawDebug(); }
    else if (t.dataset.dbgSee){ const x = DBG.find(d => d.id === t.dataset.dbgSee); app.page = 'journey'; setJourney(x.j); setFault(x.f); }
  });
}
