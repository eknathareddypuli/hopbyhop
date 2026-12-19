"use strict";
/* ================= labs3.js (v7): STP, DHCP lease, ARP poisoning, SACK recovery, bufferbloat/CoDel, loss vs throughput ================= */
LABS.push(['stp', 'Spanning tree', 'Elect a root, block the loop'], ['dhcp', 'DHCP lease', 'DORA, renew, rebind, expire'], ['arp', 'ARP poisoning', 'A forged reply and its defences'], ['sack', 'Loss recovery', 'Fast retransmit, SACK and timeouts'], ['aqm', 'Bufferbloat', 'Tail drop versus CoDel'], ['loss', 'Loss and throughput', 'Why 1% loss hurts so much']);
Object.assign(LABX, {stp:labStp, dhcp:labDhcp, arp:labArp, sack:labSack, aqm:labAqm, loss:labLoss});

/* ---------- STP ---------- */
const STPB = [{n:'S1', pri:32768, id:1, xy:[300, 50]}, {n:'S2', pri:32768, id:2, xy:[110, 140]}, {n:'S3', pri:32768, id:3, xy:[490, 140]}, {n:'S4', pri:32768, id:4, xy:[300, 230]}];
const STPL = [[0, 1, 4], [0, 2, 4], [1, 2, 4], [1, 3, 4], [2, 3, 19]];
function stpCompute(br, links, down){
  const up = links.map((l, i) => !down.has(i)), key = b => [br[b].pri, br[b].id], less = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const comp = br.map((_, i) => i); const find = x => comp[x] === x ? x : (comp[x] = find(comp[x]));
  links.forEach((l, li) => { if (up[li]) comp[find(l[0])] = find(l[1]); });
  const roots = []; br.forEach((_, i) => { const c = find(i); if (!roots.some(r => find(r) === c)) roots.push(i); else { const k = roots.findIndex(r => find(r) === c); if (less(key(i), key(roots[k]))) roots[k] = i; } });
  let root = roots[0]; roots.forEach(r => { if (less(key(r), key(root))) root = r; });
  const dist = br.map(() => Infinity), via = br.map(() => -1), done = new Set(); roots.forEach(r => { dist[r] = 0; });
  while (done.size < br.length){ let u = -1; br.forEach((_, i) => { if (!done.has(i) && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i; }); if (u < 0) break; done.add(u);
    links.forEach((l, li) => { if (!up[li]) return; const v = l[0] === u ? l[1] : l[1] === u ? l[0] : -1; if (v < 0 || done.has(v)) return; const c = dist[u] + l[2]; if (c < dist[v] || (c === dist[v] && via[v] >= 0 && less(key(u), key(links[via[v]][0] === v ? links[via[v]][1] : links[via[v]][0])))){ dist[v] = c; via[v] = li; } }); }
  const st = links.map((l, li) => { if (!up[li]) return {a:'down', b:'down'}; const [x, y] = l;     const rpX = via[x] === li, rpY = via[y] === li; if (rpX) return {a:'RP', b:'DP'}; if (rpY) return {a:'DP', b:'RP'};
    const dpX = dist[x] < dist[y] || (dist[x] === dist[y] && less(key(x), key(y))); return dpX ? {a:'DP', b:'BLK'} : {a:'BLK', b:'DP'}; });
  return {root, roots, dist, via, st, blocked:st.filter(s => s.a === 'BLK' || s.b === 'BLK').length, reach:dist.filter((d, i) => d < Infinity && find(i) === find(root)).length};
}
const STPS = {pri:STPB.map(b => b.pri), down:new Set(), off:false};
function labStp(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><span class="hint">Click a switch to make it the root. Click a link to fail or restore it.</span><button class="btn" id="stpOff">Turn STP off</button><button class="btn" id="stpReset">Reset</button></div><svg id="stpSvg" class="labchart" viewBox="0 0 600 280" role="img" aria-label="Spanning tree"></svg><table class="bgt" id="stpTbl"></table><p class="hint" id="stpNote"></p>`;
  const act = () => { STPB.forEach((x, i) => { x.pri = STPS.pri[i]; }); stpDraw(true); };
  $('#stpSvg').addEventListener('click', e => { const s = e.target.closest('[data-sw]'), l = e.target.closest('[data-lk]'); if (s){ const i = +s.dataset.sw; STPS.pri = STPS.pri.map((p, k) => k === i ? 4096 : 32768); act(); } else if (l){ const i = +l.dataset.lk; STPS.down.has(i) ? STPS.down.delete(i) : STPS.down.add(i); act(); } });
  $('#stpOff').addEventListener('click', () => { STPS.off = !STPS.off; $('#stpOff').textContent = STPS.off ? 'Turn STP on' : 'Turn STP off'; stpDraw(true); });
  $('#stpReset').addEventListener('click', () => { STPS.pri = STPB.map(() => 32768); STPS.down.clear(); STPS.off = false; $('#stpOff').textContent = 'Turn STP off'; act(); });
  act();
}
function stpStorm(t){ return Math.min(4096, Math.pow(2, t)); }
async function stpDraw(anim){
  labStop(); const tok = LAB.tok, r = stpCompute(STPB, STPL, STPS.down), svg = $('#stpSvg'); const phases = ['blocking', 'listening', 'learning', 'forwarding'];
  const render = (ph, storm) => { let h = ''; STPL.forEach(([x, y, c], i) => { const [x1, y1] = STPB[x].xy, [x2, y2] = STPB[y].xy, s = r.st[i], blk = !STPS.off && (s.a === 'BLK' || s.b === 'BLK'), dn = s.a === 'down'; const cls = dn ? 'dn' : blk ? 'blk' : (ph && ph < 3 ? 'learn' : 'use');
    h += `<g data-lk="${i}" class="oe ${dn ? 'dn' : ''}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bl ${cls}" ${blk ? 'stroke-dasharray="6 6"' : ''}/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="18"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}" class="gt c s">cost ${c}${dn ? ' ✗' : blk ? ' · BLOCKED' : ''}</text></g>`; });
    STPB.forEach((x, i) => { h += `<g data-sw="${i}" class="bn ${r.roots.includes(i) && !STPS.off ? 'sa' : 'sb'}" style="cursor:pointer"><circle cx="${x.xy[0]}" cy="${x.xy[1]}" r="24"/><text x="${x.xy[0]}" y="${x.xy[1] - 1}" class="gt c b">${x.n}</text><text x="${x.xy[0]}" y="${x.xy[1] + 12}" class="gt c s">${r.roots.includes(i) && !STPS.off ? 'ROOT' : 'pri ' + x.pri}</text></g>`; });
    if (STPS.off) h += `<text x="300" y="150" class="gt c b" fill="var(--bad)">${storm} copies of one broadcast circulating</text>`; else if (ph !== null) h += `<text x="300" y="268" class="gt c s">${phases[ph]}${ph < 3 ? ' (forward delay: 15 s each in real life)' : ''}</text>`; svg.innerHTML = h; };
  const tbl = () => { $('#stpTbl').innerHTML = '<tr><th>Switch</th><th>Role</th><th>Cost to root</th></tr>' + STPB.map((x, i) => `<tr><td>${x.n}</td><td>${STPS.off ? 'no STP' : r.roots.includes(i) ? 'root bridge' : 'non-root'}</td><td>${STPS.off ? '-' : r.dist[i] === Infinity ? '∞' : r.dist[i]}</td></tr>`).join(''); };
  tbl();
  if (STPS.off){ for (let t = 0; t < 12; t++){ if (tok !== LAB.tok) return; render(null, stpStorm(t)); await labWait(260); } $('#stpNote').textContent = 'Without STP a loop copies every broadcast around the ring forever: the number doubles each lap until the switches and links are saturated. This is a broadcast storm.'; return; }
  if (anim){ for (let ph = 0; ph < 4; ph++){ if (tok !== LAB.tok) return; render(ph); await labWait(520); } } else render(null);
  if (tok !== LAB.tok) return; render(null); $('#stpNote').textContent = r.roots.length > 1 ? `The failures split the network into ${r.roots.length} islands. Each island elects its own root (${r.roots.map(i => STPB[i].n).join(', ')}) and runs its own tree.` : `${STPB[r.root].n} is the root (lowest priority, then lowest ID). ${r.blocked} link${r.blocked === 1 ? ' is' : 's are'} blocked so that exactly one active path reaches every switch.`;
}

/* ---------- DHCP lease ---------- */
function dhcpTimeline(lease, mode){
  const T1 = lease * 0.5, T2 = lease * 0.875, ev = [{t:0, k:'dora', s:'DISCOVER → OFFER → REQUEST → ACK', st:'BOUND'}];
  if (mode === 'ok') ev.push({t:T1, k:'renew', s:'T1: unicast REQUEST to the same server, server ACKs', st:'RENEWING'}, {t:T1, k:'ok', s:'Lease restarted from the full length', st:'BOUND'});
  else { ev.push({t:T1, k:'renew', s:'T1: unicast REQUEST to the server, no answer (retries with back-off)', st:'RENEWING'});
    if (mode === 'rebind') ev.push({t:T2, k:'rebind', s:'T2: broadcast REQUEST to any server, a second server ACKs', st:'REBINDING'}, {t:T2, k:'ok', s:'Lease restarted by the second server', st:'BOUND'});
    else ev.push({t:T2, k:'rebind', s:'T2: broadcast REQUEST to any server, nobody answers', st:'REBINDING'}, {t:lease, k:'expire', s:'Lease expired: the address must be dropped, back to DISCOVER', st:'INIT'}); }
  return {T1, T2, lease, ev, final:ev[ev.length - 1].st};
}
const DHCPS = {lease:3600, mode:'ok'};
function fmtDur(s){ return s >= 86400 ? (s / 86400) + ' days' : s >= 3600 ? (s / 3600) + ' h' : Math.round(s / 60) + ' min'; }
function labDhcp(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><label>Lease <select id="dhL">${[[3600, '1 hour'], [28800, '8 hours'], [86400, '1 day'], [604800, '7 days']].map(([v, n]) => `<option value="${v}" ${v === DHCPS.lease ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${[['ok', 'Server stays up'], ['rebind', 'Server dies, a second one exists'], ['dead', 'Server dies, nobody else']].map(([k, n]) => `<button class="btn ${DHCPS.mode === k ? 'on' : ''}" data-dm="${k}">${n}</button>`).join('')}</div><svg id="dhSvg" class="labchart" viewBox="0 0 640 190" role="img" aria-label="Lease timeline"></svg><div class="mactbl"><table id="dhLog"></table></div><p class="hint" id="dhNote"></p>`;
  b.querySelectorAll('[data-dm]').forEach(e => e.addEventListener('click', () => { DHCPS.mode = e.dataset.dm; b.querySelectorAll('[data-dm]').forEach(x => x.classList.toggle('on', x === e)); dhcpPlay(); })); $('#dhL').addEventListener('change', () => { DHCPS.lease = +$('#dhL').value; dhcpPlay(); }); dhcpPlay();
}
async function dhcpPlay(){
  labStop(); const tok = LAB.tok, d = dhcpTimeline(DHCPS.lease, DHCPS.mode), X = t => 40 + 560 * t / d.lease, log = $('#dhLog'); log.innerHTML = '<tr><th>After</th><th>State</th><th>What happens</th></tr>';
  const base = `<line x1="40" y1="90" x2="600" y2="90" class="bl use"/>` + [[0, 'lease start'], [d.T1, 'T1 · 50%'], [d.T2, 'T2 · 87.5%'], [d.lease, 'expires']].map(([t, n]) => `<line x1="${X(t)}" y1="78" x2="${X(t)}" y2="102" class="bl"/><text x="${X(t)}" y="124" class="gt c s">${n}</text><text x="${X(t)}" y="138" class="gt c s">${fmtDur(t || 1) === '0 min' ? '0' : fmtDur(t || 1)}</text>`).join('');
  for (let i = 0; i < d.ev.length; i++){
    if (tok !== LAB.tok) return; const e = d.ev[i], x0 = i ? X(d.ev[i - 1].t) : 40; await tween2(i ? 600 : 100, u => { $('#dhSvg').innerHTML = base + `<circle cx="${x0 + (X(e.t) - x0) * u}" cy="90" r="9" class="md"/><text x="320" y="40" class="gt c b">${e.st}</text>`; }, tok);
    if (tok !== LAB.tok) return; log.insertAdjacentHTML('beforeend', `<tr class="${e.k === 'expire' ? '' : 'new'}"><td>${fmtDur(e.t || 1) === '0 min' ? 'start' : fmtDur(e.t)}</td><td class="${e.k === 'expire' ? 'bad' : 'ok'}">${e.st}</td><td>${esc2(e.s)}</td></tr>`); await labWait(200);
  }
  if (tok !== LAB.tok) return; $('#dhNote').textContent = ({ok:'Renewal at half the lease keeps the address without any interruption. Most clients renew long before it matters.', rebind:'If the first server is gone the client waits for T2, then asks everyone. A second server (or relay with a failover peer) keeps the address alive.', dead:'With no server the client keeps using the address until the lease ends, then loses it: networking drops without warning. This is why DHCP servers are deployed in pairs.'})[DHCPS.mode];
}

/* ---------- ARP poisoning ---------- */
const ARPH = {A:{ip:'10.0.0.10', mac:'aa:aa:aa:00:00:0a'}, G:{ip:'10.0.0.1', mac:'bb:bb:bb:00:00:01'}, M:{ip:'10.0.0.66', mac:'66:66:66:00:00:66'}};
function arpApply(cache, msg, opt, bind){
  const cur = cache[msg.ip]; if (cur && cur.static) return {cache, dropped:'static entry wins'};
  if (opt.dai && bind[msg.ip] !== msg.mac) return {cache, dropped:'dropped by dynamic ARP inspection: MAC does not match the DHCP binding'};
  cache[msg.ip] = {mac:msg.mac}; return {cache, dropped:null};
}
function arpScenario(opt){
  const bind = {[ARPH.A.ip]:ARPH.A.mac, [ARPH.G.ip]:ARPH.G.mac, [ARPH.M.ip]:ARPH.M.mac};
  const A = {[ARPH.G.ip]:opt.static ? {mac:ARPH.G.mac, static:true} : {mac:ARPH.G.mac}}, G = {[ARPH.A.ip]:{mac:ARPH.A.mac}}, log = [];
  const r1 = arpApply(A, {ip:ARPH.G.ip, mac:ARPH.M.mac}, opt, bind); log.push({to:'A', msg:`"${ARPH.G.ip} is at ${ARPH.M.mac}" (forged)`, res:r1.dropped});
  const r2 = arpApply(G, {ip:ARPH.A.ip, mac:ARPH.M.mac}, opt, bind); log.push({to:'G', msg:`"${ARPH.A.ip} is at ${ARPH.M.mac}" (forged)`, res:r2.dropped});
  const poisoned = A[ARPH.G.ip].mac === ARPH.M.mac;
  return {A, G, log, poisoned, bothWays:poisoned && G[ARPH.A.ip].mac === ARPH.M.mac};
}
const ARPS = {def:'none'};
function labArp(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl">${[['none', 'No protection'], ['static', 'Static ARP entry on A'], ['dai', 'Dynamic ARP inspection']].map(([k, n]) => `<button class="btn ${ARPS.def === k ? 'on' : ''}" data-ad="${k}">${n}</button>`).join('')}<button class="btn pri" id="arGo">Attacker sends forged ARP replies</button></div><svg id="arSvg" class="labchart" viewBox="0 0 640 250" role="img" aria-label="ARP poisoning"></svg><div class="mactbl"><table id="arLog"></table></div><p class="hint" id="arNote">Without protection, any host on the LAN can claim any IP. Press the button.</p>`;
  b.querySelectorAll('[data-ad]').forEach(e => e.addEventListener('click', () => { ARPS.def = e.dataset.ad; b.querySelectorAll('[data-ad]').forEach(x => x.classList.toggle('on', x === e)); arpDraw(arpScenario({static:false, dai:false}), false, true); }));
  $('#arGo').addEventListener('click', arpPlay); arpDraw(arpScenario({static:false, dai:false}), false, true);
}
function arpDraw(r, flow, clean){
  const P = {A:[90, 120], M:[320, 40], G:[550, 120]}; let h = `<line x1="90" y1="120" x2="550" y2="120" class="bl ${flow === 'direct' ? 'use' : ''}"/>${flow === 'mitm' ? '<line x1="90" y1="120" x2="320" y2="40" class="bl use"/><line x1="320" y1="40" x2="550" y2="120" class="bl use"/>' : ''}`;
  [['A', 'Victim A'], ['M', 'Attacker'], ['G', 'Gateway']].forEach(([k, n]) => { const [x, y] = P[k]; h += `<g class="bn ${k === 'M' ? 'none' : 'sb'}"><circle cx="${x}" cy="${y}" r="26"/><text x="${x}" y="${y - 2}" class="gt c b">${k}</text><text x="${x}" y="${y + 12}" class="gt c s">${n}</text></g><text x="${x}" y="${y + 46}" class="gt c s">${ARPH[k].ip}</text>`; });
  const A = clean ? {[ARPH.G.ip]:{mac:ARPH.G.mac}} : r.A, G = clean ? {[ARPH.A.ip]:{mac:ARPH.A.mac}} : r.G;
  h += `<text x="90" y="195" class="gt c s ${!clean && r.poisoned ? 'bad' : ''}">A thinks gateway = ${A[ARPH.G.ip].mac.slice(0, 8)}…${A[ARPH.G.ip].mac === ARPH.M.mac ? ' ✗ ATTACKER' : ''}</text><text x="550" y="195" class="gt c s ${!clean && r.bothWays ? 'bad' : ''}">G thinks A = ${G[ARPH.A.ip].mac.slice(0, 8)}…${G[ARPH.A.ip].mac === ARPH.M.mac ? ' ✗ ATTACKER' : ''}</text>`;
  if (flow) h += `<text x="320" y="228" class="gt c b">${flow === 'mitm' ? 'Traffic now flows A → attacker → gateway (man in the middle)' : 'Traffic still goes straight to the real gateway'}</text>`; $('#arSvg').innerHTML = h;
}
async function arpPlay(){
  labStop(); const tok = LAB.tok, r = arpScenario({static:ARPS.def === 'static', dai:ARPS.def === 'dai'}), log = $('#arLog'); log.innerHTML = '<tr><th>To</th><th>Forged message</th><th>Result</th></tr>'; arpDraw(r, null, true);
  for (const l of r.log){ if (tok !== LAB.tok) return; await labWait(600); log.insertAdjacentHTML('beforeend', `<tr class="${l.res ? '' : 'new'}"><td>${l.to}</td><td>${esc2(l.msg)}</td><td class="${l.res ? 'ok' : 'bad'}">${l.res ? esc2(l.res) : 'accepted: cache updated'}</td></tr>`); }
  if (tok !== LAB.tok) return; arpDraw(r, r.poisoned ? 'mitm' : 'direct', false);
  $('#arNote').textContent = r.poisoned ? 'ARP has no authentication. A forged reply is accepted, the attacker forwards traffic so nothing seems broken, and reads or edits everything in between. Defences: dynamic ARP inspection, port security, static entries for critical hosts, and TLS everywhere.' : ARPS.def === 'static' ? 'A static entry cannot be overwritten, so A keeps the real gateway. It does not scale beyond a few critical hosts.' : 'The switch checked each ARP message against the DHCP snooping table. The forged claims did not match any lease, so they were dropped.';
}

/* ---------- loss recovery ---------- */
function lossRecovery(o){
  const n = o.segs, lost = new Set(o.lost), got = new Set(), rounds = []; let pending = [...Array(n).keys()], rto = false, round = 0, retrans = [];
  while (round < 8){
    round++; const sent = pending.slice(), arrive = sent.filter(s => !(lost.has(s) && !retrans.some(r => r.seg === s))); arrive.forEach(s => got.add(s));
    let cum = 0; while (got.has(cum)) cum++; const holes = []; for (let s = cum; s < n; s++) if (!got.has(s)) holes.push(s);
    const above = [...got].filter(s => s > cum).length, dup = above;
    if (!holes.length){ rounds.push({round, sent, cum, holes, note:'all data acknowledged'}); break; }
    let fix;
    if (dup >= 3){ fix = o.sack ? holes : [holes[0]]; rounds.push({round, sent, cum, holes, dup, note:o.sack ? `${dup} duplicate ACKs with SACK blocks: the sender sees every hole and resends all ${holes.length} now` : `${dup} duplicate ACKs: fast retransmit resends only the first hole (${holes[0] + 1})`}); }
    else { rto = true; fix = holes; rounds.push({round, sent, cum, holes, dup, note:`only ${dup} duplicate ACKs, not enough to trigger fast retransmit: the sender waits for the retransmission timer (RTO)`, rto:true}); }
    fix.forEach(s => retrans.push({round:round + 1, seg:s})); pending = fix; fix.forEach(s => { if (lost.has(s)) lost.delete(s); });
  }
  return {rounds, rtts:rounds.length, rto, retrans};
}
const LOSS = {sack:false, lost:[3, 6]};
function labSack(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><button class="btn ${LOSS.sack ? '' : 'on'}" data-sk="0">Cumulative ACKs only</button><button class="btn ${LOSS.sack ? 'on' : ''}" data-sk="1">With SACK</button><span class="hint">Lost segments:</span>${[[[3], 'one'], [[3, 6], 'two'], [[3, 6, 9], 'three'], [[11], 'the last one']].map(([v, n]) => `<button class="btn ${LOSS.lost.join() === v.join() ? 'on' : ''}" data-sl="${v.join()}">${n}</button>`).join('')}</div><svg id="skSvg" class="labchart" viewBox="0 0 640 260" role="img" aria-label="Loss recovery rounds"></svg><p class="hint" id="skNote"></p>`;
  b.querySelectorAll('[data-sk]').forEach(e => e.addEventListener('click', () => { LOSS.sack = e.dataset.sk === '1'; labSack(); })); b.querySelectorAll('[data-sl]').forEach(e => e.addEventListener('click', () => { LOSS.lost = e.dataset.sl.split(',').map(Number); labSack(); })); skPlay();
}
async function skPlay(){
  labStop(); const tok = LAB.tok, r = lossRecovery({segs:12, lost:LOSS.lost, sack:LOSS.sack}); let h = '';
  for (let i = 0; i < r.rounds.length; i++){
    const rd = r.rounds[i], y = 24 + i * 56; h += `<text x="6" y="${y + 16}" class="gt b">RTT ${rd.round}${rd.rto ? ' (+RTO)' : ''}</text>`;
    for (let s = 0; s < 12; s++){ const sent = rd.sent.includes(s), lostNow = sent && rd.holes.includes(s); h += `<rect x="${86 + s * 44}" y="${y}" width="38" height="24" rx="4" fill="${!sent ? 'var(--line)' : lostNow ? 'var(--bad)' : 'var(--ok)'}" opacity="${sent ? 1 : .25}"/><text x="${105 + s * 44}" y="${y + 16}" class="gt c s" fill="#0b1020">${s + 1}</text>`; }
    h += `<text x="86" y="${y + 40}" class="gt s">${esc2(rd.note)}</text>`; $('#skSvg').innerHTML = h; await labWait(650); if (tok !== LAB.tok) return;
  }
  $('#skNote').textContent = `Recovered after ${r.rtts} round trip${r.rtts === 1 ? '' : 's'}${r.rto ? ', including a timeout (typically 200 ms to 1 s of dead time)' : ''}. ${LOSS.sack ? 'SACK lets the sender repair every hole at once.' : 'Without SACK the sender learns about one hole per round trip.'} Red segments are lost; green arrived.`;
}

/* ---------- bufferbloat / CoDel ---------- */
function bloatSim(o){
  const q = [], delay = [], T = o.ticks, target = 1, interval = 20; let rate = o.bulk, drops = 0, arrived = 0, sent = 0, firstAbove = -1, dropNext = -1, cnt = 0, acc = 0;
  for (let t = 0; t < T; t++){
    acc += rate; const add = Math.floor(acc); acc -= add; let dropped = false;
    for (let k = 0; k < add; k++){ arrived++; if (q.length < o.buf) q.push(t); else { drops++; dropped = true; } }
    for (let k = 0; k < o.link && q.length; k++){ const born = q.shift(), soj = t - born; sent++;
      if (o.aqm === 'codel'){ if (soj < target || !q.length){ firstAbove = -1; } else if (firstAbove < 0){ firstAbove = t + interval; } else if (t >= firstAbove && (dropNext < 0 || t >= dropNext)){ drops++; sent--; dropped = true; cnt++; dropNext = t + interval / Math.sqrt(cnt); } } }
    if (o.aqm === 'codel' && !q.length){ cnt = 0; dropNext = -1; }
    if (dropped) rate = Math.max(o.link * 0.7, rate * 0.7); else rate = Math.min(o.bulk, rate + 0.02);
    delay.push(q.length / o.link);
  }
  return {delay, drops, arrived, sent, left:q.length, max:Math.max(...delay), avg:delay.reduce((a, b) => a + b, 0) / T};
}
const AQMS = {aqm:'taildrop'};
function labAqm(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl">${[['taildrop', 'Tail drop (big buffer)'], ['codel', 'CoDel']].map(([k, n]) => `<button class="btn ${AQMS.aqm === k ? 'on' : ''}" data-aq="${k}">${n}</button>`).join('')}<button class="btn" id="aqGo">Replay</button></div><svg id="aqSvg" class="labchart" viewBox="0 0 640 260" role="img" aria-label="Queue delay over time"></svg><table class="bgt" id="aqTbl"></table><p class="hint" id="aqNote"></p>`;
  b.querySelectorAll('[data-aq]').forEach(e => e.addEventListener('click', () => { AQMS.aqm = e.dataset.aq; b.querySelectorAll('[data-aq]').forEach(x => x.classList.toggle('on', x === e)); aqPlay(); })); $('#aqGo').addEventListener('click', aqPlay); aqPlay();
}
async function aqPlay(){
  labStop(); const tok = LAB.tok, base = {link:4, bulk:7, buf:300, ticks:260}, r = bloatSim({...base, aqm:AQMS.aqm}), mx = Math.max(bloatSim({...base, aqm:'taildrop'}).max, 1), ms = 5;
  const pts = r.delay.map((d, i) => `${30 + i * (580 / r.delay.length)},${230 - d / mx * 190}`); let n = 0;
  for (let i = 4; i <= pts.length; i += 12){ if (tok !== LAB.tok) return; n = i; $('#aqSvg').innerHTML = `<line x1="30" y1="230" x2="610" y2="230" class="bl"/><line x1="30" y1="30" x2="30" y2="230" class="bl"/><text x="34" y="24" class="gt s">queue delay (ms) · max ${Math.round(mx * ms)}</text><polyline points="${pts.slice(0, n).join(' ')}" fill="none" stroke="${AQMS.aqm === 'codel' ? 'var(--ok)' : 'var(--bad)'}" stroke-width="2.5"/><text x="320" y="252" class="gt c s">time →  (a video call shares this link)</text>`; await labWait(60); }
  if (tok !== LAB.tok) return; $('#aqSvg').innerHTML = $('#aqSvg').innerHTML.replace(/points="[^"]*"/, `points="${pts.join(' ')}"`);
  $('#aqTbl').innerHTML = `<tr><th>Metric</th><th>Value</th></tr><tr><td>Worst added delay</td><td class="${r.max * ms > 100 ? 'bad' : 'ok'}">${Math.round(r.max * ms)} ms</td></tr><tr><td>Average added delay</td><td>${Math.round(r.avg * ms)} ms</td></tr><tr><td>Packets dropped on purpose</td><td>${r.drops}</td></tr>`;
  $('#aqNote').textContent = AQMS.aqm === 'codel' ? 'CoDel watches how long packets wait, not how full the buffer is. When the wait stays above a small target it drops a packet early, the sender slows down and the queue stays short.' : 'A deep buffer never says no, so the sender keeps sending until the queue holds seconds of data. Every packet, including your voice call, waits behind it. This is bufferbloat.';
}

/* ---------- loss versus throughput (Mathis) ---------- */
function mathis(mss, rttMs, p, linkMbps){ const bps = p <= 0 ? linkMbps * 1e6 : (mss * 8 / (rttMs / 1000)) * 1.22 / Math.sqrt(p); return Math.min(bps, linkMbps * 1e6); }
const LSS = {rtt:50, loss:1, link:1000};
function labLoss(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><label>Round trip <b id="lsRv">${LSS.rtt}</b> ms<input type="range" id="lsR" min="5" max="300" value="${LSS.rtt}"></label><label>Packet loss <b id="lsPv">${LSS.loss}</b> %<input type="range" id="lsP" min="0" max="50" value="${LSS.loss * 10}"></label><label>Link <b id="lsLv">${LSS.link}</b> Mbit/s<input type="range" id="lsL" min="10" max="10000" step="10" value="${LSS.link}"></label></div><svg id="lsSvg" class="labchart" viewBox="0 0 640 230" role="img" aria-label="Throughput"></svg><table class="bgt" id="lsTbl"></table><p class="hint" id="lsNote"></p>`;
  const run = () => { LSS.rtt = +$('#lsR').value; LSS.loss = +$('#lsP').value / 10; LSS.link = +$('#lsL').value; $('#lsRv').textContent = LSS.rtt; $('#lsPv').textContent = LSS.loss; $('#lsLv').textContent = LSS.link; lossDraw(); };
  ['#lsR', '#lsP', '#lsL'].forEach(s => $(s).addEventListener('input', run)); lossDraw();
}
function lossDraw(){
  const losses = [0, 0.01, 0.1, 0.5, 1, 2, 5], cur = mathis(1460, LSS.rtt, LSS.loss / 100, LSS.link), mx = LSS.link * 1e6; let h = `<text x="30" y="20" class="gt b">Throughput of one TCP connection (Mathis model)</text>`;
  losses.forEach((p, i) => { const v = mathis(1460, LSS.rtt, p / 100, LSS.link), w = Math.max(2, v / mx * 470), y = 36 + i * 26; h += `<text x="6" y="${y + 14}" class="gt s">${p}% loss</text><rect x="86" y="${y}" width="${w}" height="18" rx="3" fill="${v >= mx * .95 ? 'var(--ok)' : 'var(--chg)'}"/><text x="${92 + w}" y="${y + 14}" class="gt s">${fmtBps(v)}</text>`; });
  $('#lsSvg').innerHTML = h;
  $('#lsTbl').innerHTML = `<tr><th>Your setting</th><th>Throughput</th><th>of the link</th></tr><tr><td>${LSS.rtt} ms RTT, ${LSS.loss}% loss</td><td class="${cur >= mx * .95 ? 'ok' : 'bad'}">${fmtBps(cur)}</td><td>${(cur / mx * 100).toFixed(1)}%</td></tr>`;
  $('#lsNote').textContent = 'Throughput falls with the square root of loss and in proportion to round-trip time, however fast the link is. That is why a small loss rate on a long path can cap a 1 Gbit/s link at a few Mbit/s, and why BBR and QUIC matter. This is the classic Mathis estimate for loss-based congestion control, so treat it as an approximation.';
}
function fmtBps(b){ return b >= 1e9 ? (b / 1e9).toFixed(2) + ' Gbit/s' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' Mbit/s' : (b / 1e3).toFixed(0) + ' kbit/s'; }
