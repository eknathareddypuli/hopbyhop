"use strict";
/* ================= labs5.js (v9): 12 new labs. Each lab = pure model function + a small generic renderer ================= */
LABS.push(
  ['cc', 'BBR vs CUBIC', 'Loss-based vs model-based sending'], ['ecmp', 'ECMP and LACP hashing', 'Why one link is hot'],
  ['bgpsel', 'BGP path selection', 'Which route wins, and why'], ['ospfareas', 'OSPF / IS-IS areas', 'Why areas shrink the database'],
  ['macmob', 'EVPN MAC mobility', 'A VM moves, who finds out'], ['ddos', 'DDoS: SYN flood and amplification', 'Cookies, rate limits, factors'],
  ['scan', 'Port scanning', 'What SYN, connect and UDP scans see'], ['dnsatk', 'DNS cache poisoning', 'Why port randomisation matters'],
  ['ice', 'WebRTC ICE', 'Direct, STUN or TURN relay'], ['ntp', 'NTP offset and delay', 'Four timestamps, one clock'],
  ['slow', 'Why is it slow?', 'Diagnose from timings'], ['pcaptour', 'Read a capture', 'A guided tour, packet by packet']);
/* ---------- pure models ---------- */
/* congestion control: per-RTT fluid model. Returns series of send rate (Mbit/s) and queue delay (ms). */
function ccSim(o){
  const bw = o.bw, rtt = o.rtt, bdp = bw * rtt / 1000 / 8 * 1e6 / 1e6 /* MB */, bufMB = o.buf, N = 80, dt = rtt / 1000, out = {cubic:[], bbr:[], cubicQ:[], bbrQ:[], cubicGood:0, bbrGood:0};
  const bdpB = bw * 1e6 * dt / 8; // bytes per RTT at line rate
  let cw = 10 * 1460, ssthresh = 1e12, wmax = 0, tLoss = 0, rate = 1;
  let btl = bw, phase = 0, bbrRate = bw * 0.1;
  for (let i = 0; i < N; i++){
    const q = Math.max(0, cw - bdpB), qcap = bufMB * 1e6;
    const lossFull = q > qcap, lossRand = o.loss > 0 && (1 - Math.pow(1 - o.loss / 100, cw / 1460)) > 0.5;
    const cr = Math.min(bw, cw * 8 / dt / 1e6);
    out.cubic.push(cr); out.cubicQ.push(Math.min(q, qcap) * 8 / (bw * 1e6) * 1000); out.cubicGood += cr * dt;
    if (lossFull || lossRand){ wmax = cw; ssthresh = cw * 0.7; cw = ssthresh; tLoss = i; }
    else if (cw < ssthresh) cw *= 2;
    else { const t = (i - tLoss) * dt, K = Math.cbrt(wmax * 0.3 / 1460 / 0.4); cw = Math.max(cw, (0.4 * Math.pow(t - K, 3) + wmax / 1460) * 1460 + 1460); }
    // BBR: probes bandwidth 1.25x, drains, ignores random loss
    phase = i % 8; const gain = i < 6 ? 2.0 : (phase === 0 ? 1.25 : phase === 1 ? 0.75 : 1.0);
    bbrRate = Math.min(bw * 1.25, Math.max(bbrRate, 1) * (i < 6 ? 2 : 1)); const br = Math.min(bw, bbrRate * (i < 6 ? 1 : gain));
    out.bbr.push(br); out.bbrQ.push(i < 6 ? 0 : Math.max(0, (br - bw) * dt * 1e6 / 8) * 8 / (bw * 1e6) * 1000 + (gain > 1 ? 0.25 * rtt * 0.2 : 0)); out.bbrGood += br * dt; bbrRate = bw;
  }
  out.bdp = bdpB; out.cubicAvg = out.cubic.reduce((a, b) => a + b, 0) / N; out.bbrAvg = out.bbr.reduce((a, b) => a + b, 0) / N;
  out.cubicQavg = out.cubicQ.reduce((a, b) => a + b, 0) / N; out.bbrQavg = out.bbrQ.reduce((a, b) => a + b, 0) / N; return out;
}
/* ECMP/LACP: hash flows over n links. fields: which header fields feed the hash. */
function ecmpHash(flows, n, fields){
  const h = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++){ x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0; x ^= x >>> 16; return x >>> 0; };
  const links = Array.from({length:n}, () => ({flows:0, mbps:0}));
  flows.forEach(f => { const key = fields.map(k => f[k]).join('|'); const l = links[h(key) % n]; l.flows++; l.mbps += f.mbps; });
  const tot = links.reduce((a, l) => a + l.mbps, 0), max = Math.max(...links.map(l => l.mbps)); return {links, total:tot, hot:max, balance:tot ? tot / n / max : 1};
}
/* BGP best path: returns steps with the deciding rule. */
function bgpBest(routes){
  const rules = [['Highest weight', r => -r.weight], ['Highest local preference', r => -r.lp], ['Locally originated', r => r.local ? 0 : 1], ['Shortest AS path', r => r.asp], ['Lowest origin (IGP<EGP<?)', r => r.origin], ['Lowest MED (same neighbour AS)', r => r.med], ['eBGP over iBGP', r => r.ebgp ? 0 : 1], ['Lowest IGP metric to next hop', r => r.igp], ['Lowest router ID', r => r.rid]];
  let live = routes.slice(); const trace = [];
  for (const [name, key] of rules){ if (live.length === 1) break; const best = Math.min(...live.map(key)); const keep = live.filter(r => key(r) === best); trace.push({rule:name, kept:keep.map(r => r.name), dropped:live.filter(r => !keep.includes(r)).map(r => r.name), decided:keep.length < live.length}); live = keep; }
  return {winner:live[0], trace};
}
/* Area model: n routers in k areas (+ backbone). Returns LSDB entries and relative SPF cost per router. */
function ospfAreas(o){
  const n = o.routers, k = Math.max(1, o.areas), per = Math.ceil(n / k), links = o.linksPer || 3;
  const flat = n * links, intra = per * links, summ = k > 1 ? (k - 1) * o.prefixesPerArea : 0, area = intra + summ;
  const spf = x => Math.round(x * Math.log2(Math.max(2, x / links)) * 10) / 10;
  return {flat, area, spfFlat:spf(flat), spfArea:spf(area), saving:1 - area / flat, per};
}
/* EVPN MAC mobility timeline */
function evpnMove(o){
  const ev = [['t=0', 'Host MAC learned on VTEP1; VTEP1 advertises the MAC with sequence 0.']];
  ev.push(['t=1 s', 'The VM moves to VTEP2. VTEP2 sees the MAC locally (data frame or gratuitous ARP/RARP).']);
  ev.push(['t+10 ms', 'VTEP2 advertises the same MAC with sequence 1 (MAC mobility extended community). Higher sequence wins.']);
  ev.push(['t+20 ms', 'All VTEPs, including VTEP1, switch to VTEP2. VTEP1 withdraws its entry.']);
  const gw = o.anycast ? 'Anycast gateway: the VM keeps the same gateway IP and MAC on every VTEP, so its ARP cache and default route stay valid.' : 'Gateway only on VTEP1: after the move, traffic to the gateway must hairpin back to VTEP1 (a tromboning path), adding latency or breaking if VTEP1 fails.';
  const loss = o.grat ? 20 + o.vteps * 2 : 800 + o.vteps * 30;
  ev.push(['result', gw]);
  return {events:ev, blackholeMs:loss, hairpin:!o.anycast, note:o.grat ? 'Gratuitous ARP/RARP from the hypervisor makes the move visible in milliseconds.' : 'With no gratuitous ARP the new location is only learned when the VM sends something, so remote hosts keep sending to the old VTEP until the entry ages or the VM speaks.'};
}
/* SYN flood */
function synFlood(o){
  const limited = o.limit > 0 ? Math.min(o.rate, o.limit) : o.rate, demand = limited * o.timeout; // half-open entries wanted
  const full = !o.cookies && demand >= o.backlog;
  const legitOk = o.cookies ? 0.97 : (demand < o.backlog ? 1 : Math.max(0.01, o.backlog / (demand + o.backlog)));
  return {halfOpen:o.cookies ? 0 : Math.min(o.backlog, demand), full, legitOk, effRate:limited, cpuNote:o.cookies ? 'SYN cookies keep no state; the server spends a hash per SYN, so CPU, not memory, is the limit.' : 'Half-open connections hold memory until they time out, so the backlog fills.'};
}
const AMP = [['DNS (ANY / large TXT)', 28, 54], ['NTP monlist (old)', 556, 206], ['memcached UDP', 10000, 51000], ['SSDP', 30, 8], ['CLDAP', 56, 70]];
function scanResp(type, state){
  const T = {
    syn:{open:['SYN-ACK', 'open', 'Host replies SYN-ACK; the scanner sends RST, never completing the handshake.'], closed:['RST', 'closed', 'A closed port answers RST.'], filtered:['(nothing)', 'filtered', 'A firewall drops the SYN, so the scanner times out and retries.']},
    connect:{open:['SYN-ACK, ACK', 'open', 'Full handshake: logged by the application and easy to see.'], closed:['RST', 'closed', 'Connection refused.'], filtered:['(nothing)', 'filtered', 'Timeout.']},
    udp:{open:['(nothing) or UDP reply', 'open|filtered', 'UDP services often stay silent, so silence is ambiguous.'], closed:['ICMP port unreachable', 'closed', 'A closed UDP port returns ICMP type 3 code 3 (rate limited by many OSes).'], filtered:['(nothing)', 'open|filtered', 'Indistinguishable from an open port that does not answer.']}
  }; return T[type][state];
}
function poisonP(o){
  const space = 65536 * (o.ports > 1 ? o.ports : 1); const tries = Math.floor(o.pps * o.window); const p = 1 - Math.pow(1 - 1 / space, tries);
  const perRace = p, races = o.races, cum = 1 - Math.pow(1 - perRace, races); return {space, tries, perRace, cum, bits:Math.log2(space)};
}
function iceResult(a, b){
  const rank = {open:0, cone:1, restricted:2, symmetric:3, blocked:4};
  const A = rank[a], B = rank[b];
  if (A === 4 || B === 4) return {path:'TURN relay over TCP/TLS 443', cand:'relay', why:'UDP is blocked on one side, so only a relay (often TURN/TLS on 443) works.', rtt:'+ detour via relay'};
  if (A === 0 && B === 0) return {path:'Direct (host candidates)', cand:'host', why:'Both ends are publicly reachable or on the same LAN.', rtt:'lowest'};
  if (A === 3 && B === 3) return {path:'TURN relay', cand:'relay', why:'Two symmetric NATs allocate a new port per destination, so the STUN-learned address is useless to the peer. Hole punching fails.', rtt:'+ relay detour'};
  if ((A === 3 && B === 2) || (A === 2 && B === 3)) return {path:'TURN relay', cand:'relay', why:'The restricted side only accepts from the exact port the symmetric side uses, and that port cannot be predicted.', rtt:'+ relay detour'};
  return {path:'Direct (server-reflexive via STUN)', cand:'srflx', why:'STUN reveals each side\'s public mapping and both send at the same time, which punches holes in the NATs.', rtt:'direct'};
}
function ntpCalc(t1, t2, t3, t4){ const offset = ((t2 - t1) + (t3 - t4)) / 2, delay = (t4 - t1) - (t3 - t2); return {offset, delay}; }
function slowDiag(o){
  const total = o.dns + o.connect + o.tls + o.ttfb + o.dl, parts = [['DNS lookup', o.dns], ['TCP connect', o.connect], ['TLS handshake', o.tls], ['Server wait (TTFB)', o.ttfb], ['Download', o.dl]];
  const hints = [];
  if (o.dns > 100) hints.push(['DNS is slow', 'The resolver is far, overloaded or timing out on one server. Try dig +stats against each resolver.']);
  if (o.connect > 3 * o.rtt && o.connect > 100) hints.push(['Connect is much more than one RTT', 'A SYN was probably retransmitted (loss or a filter). One RTT is expected.']);
  else if (o.connect > o.rtt * 1.5) hints.push(['High latency path', 'Connect takes about one RTT, so distance is the limit. A CDN or nearer region helps.']);
  if (o.tls > 2.5 * o.rtt) hints.push(['TLS handshake is slow', 'More than two round trips: no session resumption, TLS 1.2, or a slow certificate check (OCSP).']);
  if (o.ttfb > 400) hints.push(['Server is slow to respond', 'Time to first byte is the application: database, cold cache or queueing. The network is fine.']);
  const mbps = o.size * 8 / Math.max(0.001, o.dl / 1000) / 1e6; if (o.dl > 500 && mbps < 20) hints.push(['Low throughput', 'About ' + mbps.toFixed(1) + ' Mbit/s. Suspects: loss (see Mathis lab), a small window, or a shaped link.']);
  if (!hints.length) hints.push(['Nothing stands out', 'Each phase is roughly in line with the round-trip time.']);
  return {total, parts, hints, mbps};
}
const PCAP = [
  ['Frame 1: SYN', '10.0.0.5:51234 → 93.184.216.34:443  [SYN]  Seq=0 Win=64240 MSS=1460 SACK_PERM WS=7', 'The client starts a connection. Look for the options: MSS 1460 (so MTU 1500), window scaling 7 (×128), SACK allowed.', 'What is the first thing you check? The flags: only SYN is set.'],
  ['Frame 2: SYN-ACK', '93.184.216.34:443 → 10.0.0.5:51234  [SYN,ACK]  Seq=0 Ack=1 Win=65535 MSS=1440', 'The server answers. MSS 1440 is smaller than ours: something on the path (a tunnel or PPPoE) reduces the MTU, so 1440 will be used.', 'The time between frames 1 and 2 is one round-trip time.'],
  ['Frame 3: ACK', '10.0.0.5:51234 → 93.184.216.34:443  [ACK]  Seq=1 Ack=1', 'The handshake is complete. After this, data can flow in both directions.', 'If frame 2 never appears, the SYN is lost or filtered.'],
  ['Frame 4: Client Hello', '[PSH,ACK]  Len=517  TLS 1.3 Client Hello  SNI=example.com', 'The first data is a TLS Client Hello. The SNI shows the host name in clear text, even over HTTPS.', 'ALPN offers h2 and http/1.1.'],
  ['Frame 9: retransmission', '[TCP Retransmission]  Seq=4381 Len=1400', 'The same sequence number seen twice means the first copy was lost or its ACK did. Look at the time gap: about one RTO.', 'A burst of these with duplicate ACKs before them is fast retransmit; without them it is a timeout.'],
  ['Frame 12: zero window', '[TCP ZeroWindow]  Win=0', 'The receiver cannot take more data: its application is not reading. The sender must stop and probe.', 'This is a receiver problem, not a network problem.'],
  ['Frame 15: RST', '[RST,ACK]', 'The connection is torn down abruptly. Who sent it matters: the server (application crash or no listener) or a middlebox (firewall idle timeout, IDS).', 'Compare the TTL of the RST with other packets from that host. A different TTL means a middlebox forged it.']
];
/* ---------- generic renderer ---------- */
function labChart(series, o){
  const W = 640, H = 200, P = 36, xs = Math.max(...series.map(s => s.v.length)) - 1 || 1, ym = o.max || Math.max(...series.flatMap(s => s.v), 1) * 1.1;
  const pt = (i, v) => [P + i / xs * (W - P - 10), H - 24 - (v / ym) * (H - 40)];
  let s = `<svg class="labchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc2(o.title || 'chart')}"><line x1="${P}" y1="${H - 24}" x2="${W - 8}" y2="${H - 24}" stroke="var(--line)"/><line x1="${P}" y1="10" x2="${P}" y2="${H - 24}" stroke="var(--line)"/>`;
  for (let k = 0; k <= 4; k++){ const y = H - 24 - k / 4 * (H - 40); s += `<line x1="${P}" y1="${y}" x2="${W - 8}" y2="${y}" stroke="var(--line)" stroke-dasharray="2 4" opacity=".5"/><text x="${P - 4}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--dim)">${Math.round(k / 4 * ym)}</text>`; }
  series.forEach(se => { s += `<polyline fill="none" stroke="${se.c}" stroke-width="2" ${se.d ? 'stroke-dasharray="5 3"' : ''} points="${se.v.map((v, i) => pt(i, v).join(',')).join(' ')}"/>`; });
  s += `<line id="lcCur" x1="${P}" y1="10" x2="${P}" y2="${H - 24}" stroke="var(--accent)" opacity="0"/><text x="${W / 2}" y="${H - 6}" text-anchor="middle" font-size="10" fill="var(--dim)">${esc2(o.x || '')}</text><text x="8" y="12" font-size="10" fill="var(--dim)">${esc2(o.y || '')}</text></svg>`;
  s += '<div class="legend">' + series.map(se => `<span style="color:${se.c}">${esc2(se.n)}</span>`).join(' ') + '</div>'; return s;
}
function labSweep(){ const c = $('#lcCur'); if (!c) return; const x0 = 36, x1 = 632; labStop(); const tok = LAB.tok; c.setAttribute('opacity', '1'); tween2(2400, u => { const x = x0 + u * (x1 - x0); c.setAttribute('x1', x); c.setAttribute('x2', x); }, tok); }
function labForm(spec){
  const b = $('#labbody'), V = {}; spec.ctl.forEach(c => V[c.id] = c.val);
  const ctl = spec.ctl.map(c => c.opts ? `<label>${c.label} <select data-k="${c.id}">${c.opts.map(([v, n]) => `<option value="${v}" ${v == c.val ? 'selected' : ''}>${esc2(n)}</option>`).join('')}</select></label>` : c.chk ? `<label><input type="checkbox" data-k="${c.id}" ${c.val ? 'checked' : ''}> ${c.label}</label>` : `<label>${c.label} <b data-v="${c.id}">${c.val}</b> ${c.unit || ''}<input type="range" data-k="${c.id}" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${c.val}"></label>`).join('');
  b.innerHTML = `<div class="labctl">${ctl}</div>${spec.sweep ? '<button class="btn" id="labPlay">▶ Play</button>' : ''}<div id="labout"></div><p class="hint">${spec.note || ''}</p>`;
  const run = () => { b.querySelectorAll('[data-k]').forEach(e => { const k = e.dataset.k; V[k] = e.type === 'checkbox' ? e.checked : (e.tagName === 'SELECT' ? (isNaN(+e.value) ? e.value : +e.value) : +e.value); const l = b.querySelector(`[data-v="${k}"]`); if (l) l.textContent = e.value; }); $('#labout').innerHTML = spec.view(spec.calc(V), V); };
  b.querySelectorAll('[data-k]').forEach(e => e.addEventListener('input', run)); const p = $('#labPlay'); if (p) p.addEventListener('click', labSweep); run(); return V;
}
/* ---------- the labs ---------- */
function labCc(){ labForm({ctl:[{id:'bw', label:'Bottleneck', min:10, max:1000, step:10, val:100, unit:'Mbit/s'}, {id:'rtt', label:'RTT', min:5, max:300, step:5, val:60, unit:'ms'}, {id:'buf', label:'Buffer', min:0.05, max:8, step:0.05, val:0.5, unit:'MB'}, {id:'loss', label:'Random loss', min:0, max:5, step:0.1, val:0, unit:'%'}],
  sweep:true, calc:v => ccSim(v), note:'Fluid model, one step per round trip. CUBIC treats loss as congestion and backs off; BBR estimates bandwidth and RTT and mostly ignores random loss, but can fill shallow buffers when sharing with CUBIC.',
  view:r => labChart([{n:'CUBIC', c:'var(--chg)', v:r.cubic}, {n:'BBR', c:'var(--ok)', v:r.bbr}], {x:'round trips', y:'Mbit/s'}) + `<table class="labtbl"><tr><th></th><th>Average rate</th><th>Average queue delay</th></tr><tr><td>CUBIC</td><td>${r.cubicAvg.toFixed(1)} Mbit/s</td><td>${r.cubicQavg.toFixed(0)} ms</td></tr><tr><td>BBR</td><td>${r.bbrAvg.toFixed(1)} Mbit/s</td><td>${r.bbrQavg.toFixed(0)} ms</td></tr></table>`}); }
function labEcmp(){
  labForm({ctl:[{id:'n', label:'Links', min:2, max:8, val:4}, {id:'flows', label:'Flows', min:4, max:400, step:4, val:80}, {id:'ele', label:'Elephant flows', min:0, max:6, val:1}, {id:'f', label:'Hash on', val:'5', opts:[['2', 'src+dst IP only'], ['5', '5-tuple (IPs, ports, protocol)'], ['1', 'dst IP only']]}],
  calc:v => { const fl = []; for (let i = 0; i < v.flows; i++) fl.push({s:'10.0.' + (i % 7) + '.' + (i * 13 % 250), d:'10.9.0.' + (1 + i % 3), sp:20000 + i * 37 % 40000, dp:443, p:6, mbps:i < v.ele ? 4000 : 20}); const fs = v.f == 5 ? ['s', 'd', 'sp', 'dp', 'p'] : v.f == 2 ? ['s', 'd'] : ['d']; return ecmpHash(fl, v.n, fs); },
  note:'A hash keeps every packet of a flow on one link, so ordering is preserved. It spreads flows, not bytes: a few big flows or too few hash fields make one link run hot while others idle. Real devices use vendor hash functions and can add entropy such as flowlets or a label.',
  view:r => { const mx = Math.max(...r.links.map(l => l.mbps), 1); return `<svg class="labchart" viewBox="0 0 640 ${20 + r.links.length * 28}">` + r.links.map((l, i) => `<rect x="70" y="${10 + i * 28}" width="${Math.max(2, l.mbps / mx * 440)}" height="18" rx="3" fill="${l.mbps === mx && r.balance < 0.8 ? 'var(--bad)' : 'var(--ok)'}"/><text x="4" y="${24 + i * 28}" font-size="11" fill="var(--dim)">link ${i + 1}</text><text x="${76 + Math.max(2, l.mbps / mx * 440)}" y="${24 + i * 28}" font-size="11" fill="var(--text)">${Math.round(l.mbps)} Mbit/s · ${l.flows} flows</text>`).join('') + `</svg><p>Utilisation balance: <b>${Math.round(r.balance * 100)}%</b> (100% = perfectly even; the hottest link sets the limit).</p>`; }}); }
function labBgpsel(){
  labForm({ctl:[{id:'lpA', label:'Local pref, route A', min:50, max:300, step:10, val:100}, {id:'aspB', label:'AS-path length, route B', min:1, max:6, val:2}, {id:'aspA', label:'AS-path length, route A', min:1, max:6, val:3}, {id:'medC', label:'MED, route C', min:0, max:200, step:10, val:50}, {id:'ibgpB', label:'Route B learnt via iBGP', chk:true, val:false}],
  calc:v => bgpBest([{name:'A (ISP 1)', weight:0, lp:v.lpA, local:0, asp:v.aspA, origin:0, med:100, ebgp:1, igp:10, rid:3}, {name:'B (ISP 2)', weight:0, lp:100, local:0, asp:v.aspB, origin:0, med:80, ebgp:v.ibgpB ? 0 : 1, igp:20, rid:2}, {name:'C (ISP 1, 2nd link)', weight:0, lp:100, local:0, asp:v.aspA, origin:0, med:v.medC, ebgp:1, igp:5, rid:1}]),
  note:'Routes are compared rule by rule; the first rule that separates them decides. Local preference beats AS-path length, which beats MED. MED is only compared between routes from the same neighbouring AS (simplified here: A and C share one).',
  view:r => `<p>Winner: <b>${esc2(r.winner.name)}</b></p><table class="labtbl"><tr><th>Rule</th><th>Kept</th><th>Eliminated</th></tr>${r.trace.map(t => `<tr class="${t.decided ? 'hit' : ''}"><td>${t.rule}${t.decided ? ' ◀ decided here' : ''}</td><td>${t.kept.join(', ')}</td><td>${t.dropped.join(', ') || '-'}</td></tr>`).join('')}</table>`}); }
function labOspfAreas(){
  labForm({ctl:[{id:'routers', label:'Routers', min:10, max:1000, step:10, val:200}, {id:'areas', label:'Areas', min:1, max:20, val:4}, {id:'prefixesPerArea', label:'Summary routes per area', min:1, max:50, val:5}],
  calc:v => ospfAreas(v), note:'Within an area every router holds every router and link record, and any change re-runs SPF on all of them. Between areas only summaries cross, so a flap in one area stays there. Too many areas adds summary routes and path stretch. IS-IS levels work the same way. Numbers are a rough model.',
  view:r => `<table class="labtbl"><tr><th></th><th>Database entries</th><th>Relative SPF cost</th></tr><tr><td>Single flat area</td><td>${r.flat}</td><td>${r.spfFlat}</td></tr><tr><td>With areas (${r.per} routers each)</td><td>${r.area}</td><td>${r.spfArea}</td></tr></table><p>Database reduced by <b>${Math.round(r.saving * 100)}%</b>.</p>`}); }
function labMacmob(){
  labForm({ctl:[{id:'vteps', label:'VTEPs in the fabric', min:2, max:100, val:20}, {id:'anycast', label:'Anycast gateway on every VTEP', chk:true, val:true}, {id:'grat', label:'VM sends gratuitous ARP / RARP', chk:true, val:true}],
  calc:v => evpnMove(v), note:'The sequence number in the MAC mobility extended community tells every VTEP which advertisement is newest. Anycast gateways mean the VM never has to change its gateway when it moves. Timings are illustrative.',
  view:r => `<ol class="labsteps">${r.events.map(e => `<li><b>${e[0]}</b> ${esc2(e[1])}</li>`).join('')}</ol><p>Estimated blackhole: <b>~${r.blackholeMs} ms</b>. ${esc2(r.note)}</p>`}); }
function labDdos(){
  labForm({ctl:[{id:'rate', label:'Attack SYN rate', min:100, max:200000, step:100, val:20000, unit:'/s'}, {id:'backlog', label:'Backlog', min:128, max:65536, step:128, val:4096, unit:'entries'}, {id:'timeout', label:'Half-open timeout', min:1, max:63, val:30, unit:'s'}, {id:'limit', label:'Rate limit (0 = off)', min:0, max:50000, step:500, val:0, unit:'/s'}, {id:'cookies', label:'SYN cookies', chk:true, val:false}],
  calc:v => synFlood(v), note:'Caution: this is a model only. Never flood or test a network you do not own or have written permission to test. Without cookies each SYN reserves a half-open entry until it times out; when the backlog fills, real clients are refused. Cookies encode the state in the sequence number and keep none. Amplification works differently: a small spoofed request makes a service send a much larger reply to the victim.',
  view:r => `<p>Half-open entries: <b>${Math.round(r.halfOpen)}</b> · backlog ${r.full ? '<b style="color:var(--bad,#e5484d)">FULL</b>' : 'has room'} · real clients succeed: <b>${Math.round(r.legitOk * 100)}%</b></p><p class="hint">${esc2(r.cpuNote)}</p><table class="labtbl"><tr><th>Amplification vector</th><th>Request</th><th>Reply</th><th>Factor</th></tr>${AMP.map(a => `<tr><td>${a[0]}</td><td>${a[1]} B</td><td>${a[2]} B</td><td>×${(a[2] / a[1]).toFixed(1)}</td></tr>`).join('')}</table><p class="hint">Example sizes are typical, not exact. Defence: BCP 38 source address validation, response rate limiting, disabling open services.</p>`}); }
function labScan(){
  labForm({ctl:[{id:'type', label:'Scan type', val:'syn', opts:[['syn', 'SYN (half-open)'], ['connect', 'TCP connect'], ['udp', 'UDP']]}, {id:'state', label:'Target port is', val:'open', opts:[['open', 'open'], ['closed', 'closed'], ['filtered', 'filtered by a firewall']]}],
  calc:v => scanResp(v.type, v.state), note:'Only scan systems you own or are allowed to test. This shows what the scanner sees, not how to evade detection.',
  view:r => `<table class="labtbl"><tr><th>Target answers</th><td>${esc2(r[0])}</td></tr><tr><th>Scanner reports</th><td><b>${esc2(r[1])}</b></td></tr><tr><th>Why</th><td>${esc2(r[2])}</td></tr></table>`}); }
function labDnsatk(){
  labForm({ctl:[{id:'ports', label:'Source ports used', min:1, max:64000, step:1, val:1}, {id:'pps', label:'Forged replies per second', min:1000, max:100000, step:1000, val:20000}, {id:'window', label:'Race window', min:0.01, max:0.5, step:0.01, val:0.05, unit:'s'}, {id:'races', label:'Attempts (cache misses forced)', min:1, max:100000, step:1, val:5000}],
  calc:v => poisonP(v), note:'Caution: a probability model for learning, not a how-to. Do not attempt poisoning against resolvers you do not operate. An off-path attacker must guess the 16-bit transaction ID and, if ports are randomised, the source port too. The answer must arrive before the real one. Randomising the port multiplies the work by about 60,000. DNSSEC and DNS cookies close the hole properly.',
  view:r => `<table class="labtbl"><tr><th>Guess space</th><td>${r.space.toLocaleString('en-US')} (${r.bits.toFixed(1)} bits)</td></tr><tr><th>Forged replies in the window</th><td>${r.tries.toLocaleString('en-US')}</td></tr><tr><th>Success per race</th><td>${(r.perRace * 100).toFixed(4)}%</td></tr><tr><th>Cumulative success</th><td><b>${(r.cum * 100).toFixed(1)}%</b></td></tr></table>`}); }
function labIce(){
  const N = [['open', 'Public IP / open'], ['cone', 'Full-cone NAT'], ['restricted', 'Port-restricted NAT'], ['symmetric', 'Symmetric NAT'], ['blocked', 'UDP blocked']];
  labForm({ctl:[{id:'a', label:'Peer A', val:'cone', opts:N}, {id:'b', label:'Peer B', val:'symmetric', opts:N}], calc:v => iceResult(v.a, v.b),
  note:'ICE gathers host, server-reflexive (from STUN) and relayed (from TURN) candidates, tests pairs and picks the best that works. Roughly 8–20% of real calls need a relay, which is why TURN servers cost real bandwidth.',
  view:r => `<table class="labtbl"><tr><th>Selected path</th><td><b>${esc2(r.path)}</b></td></tr><tr><th>Candidate type</th><td>${r.cand}</td></tr><tr><th>Why</th><td>${esc2(r.why)}</td></tr><tr><th>Latency</th><td>${esc2(r.rtt)}</td></tr></table>`}); }
function labNtp(){
  labForm({ctl:[{id:'off', label:'True client offset', min:-500, max:500, step:5, val:120, unit:'ms'}, {id:'up', label:'Delay out', min:1, max:200, val:20, unit:'ms'}, {id:'dn', label:'Delay back', min:1, max:200, val:20, unit:'ms'}, {id:'srv', label:'Server processing', min:0, max:50, val:1, unit:'ms'}],
  calc:v => { const t1 = 1000, t2 = t1 + v.up - v.off, t3 = t2 + v.srv, t4 = t3 + v.dn + v.off; const r = ntpCalc(t1, t2, t3, t4); return Object.assign({t1, t2, t3, t4, err:r.offset - (-v.off), true_:-v.off}, r); },
  note:'The client records T1 and T4, the server T2 and T3. Offset = ((T2−T1)+(T3−T4))/2, delay = (T4−T1)−(T3−T2). If the path is asymmetric (delay out ≠ back) the offset is wrong by half the difference, which no software can detect. PTP uses hardware timestamps to remove most of this.',
  view:r => `<table class="labtbl"><tr><th>T1 / T2 / T3 / T4</th><td>${r.t1} / ${r.t2.toFixed(0)} / ${r.t3.toFixed(0)} / ${r.t4.toFixed(0)} ms</td></tr><tr><th>Computed offset</th><td><b>${r.offset.toFixed(1)} ms</b> (server minus client)</td></tr><tr><th>Round-trip delay</th><td>${r.delay.toFixed(1)} ms</td></tr><tr><th>Error from asymmetry</th><td>${Math.abs(r.err).toFixed(1)} ms</td></tr></table>`}); }
function labSlow(){
  labForm({ctl:[{id:'rtt', label:'Network RTT', min:5, max:300, val:40, unit:'ms'}, {id:'dns', label:'DNS', min:1, max:2000, val:30, unit:'ms'}, {id:'connect', label:'TCP connect', min:1, max:3000, val:45, unit:'ms'}, {id:'tls', label:'TLS handshake', min:1, max:3000, val:90, unit:'ms'}, {id:'ttfb', label:'Server wait (TTFB)', min:1, max:5000, val:120, unit:'ms'}, {id:'dl', label:'Download', min:1, max:20000, val:300, unit:'ms'}, {id:'size', label:'Response size', min:1000, max:50000000, step:1000, val:800000, unit:'bytes'}],
  calc:v => slowDiag(v), note:'Enter the timings from curl -w or the browser network panel. The slowest phase usually points at the layer to look at.',
  view:r => { const mx = Math.max(...r.parts.map(p => p[1])); return `<svg class="labchart" viewBox="0 0 640 ${r.parts.length * 28 + 8}">` + r.parts.map((p, i) => `<rect x="150" y="${6 + i * 28}" width="${Math.max(2, p[1] / mx * 380)}" height="18" rx="3" fill="${p[1] === mx ? 'var(--chg)' : 'var(--ok)'}"/><text x="4" y="${20 + i * 28}" font-size="11" fill="var(--dim)">${p[0]}</text><text x="${156 + Math.max(2, p[1] / mx * 380)}" y="${20 + i * 28}" font-size="11" fill="var(--text)">${p[1]} ms</text>`).join('') + `</svg><p>Total: <b>${r.total} ms</b></p><ul>${r.hints.map(h => `<li><b>${esc2(h[0])}.</b> ${esc2(h[1])}</li>`).join('')}</ul>`; }}); }
function labPcaptour(){
  const b = $('#labbody'); let i = 0;
  const draw = () => { const p = PCAP[i]; b.innerHTML = `<p class="hint">Step ${i + 1} of ${PCAP.length}</p><h3>${esc2(p[0])}</h3><pre class="cap">${esc2(p[1])}</pre><p>${esc2(p[2])}</p><p class="hint">${esc2(p[3])}</p><div class="labctl"><button class="btn" id="pcP" ${i === 0 ? 'disabled' : ''}>◀ Previous</button> <button class="btn" id="pcN" ${i === PCAP.length - 1 ? 'disabled' : ''}>Next ▶</button></div><p class="hint">This is a short constructed example, not a real capture. Try the Import page to annotate your own tcpdump output.</p>`; $('#pcP').onclick = () => { i--; draw(); }; $('#pcN').onclick = () => { i++; draw(); }; };
  draw();
}
Object.assign(LABX, {cc:labCc, ecmp:labEcmp, bgpsel:labBgpsel, ospfareas:labOspfAreas, macmob:labMacmob, ddos:labDdos, scan:labScan, dnsatk:labDnsatk, ice:labIce, ntp:labNtp, slow:labSlow, pcaptour:labPcaptour});
