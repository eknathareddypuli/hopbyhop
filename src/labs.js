"use strict";
/* ================= labs.js: protocol labs (TCP window, MAC learning, anycast and BGP, load balancing) =================
   Every lab has a pure logic function (tcpSim, macSwitch, bgpConverge, lbPick) that the animation only draws. */
const LABS = [['tcp', 'TCP window', 'Slow start, congestion, sliding window'], ['mac', 'MAC learning', 'Learn, flood, forward'], ['bgp', 'Anycast and BGP', 'A withdrawal ripples, traffic reroutes'], ['lb', 'Load balancing', 'Four ways to pick a backend']];
const LAB = {tok:0, t:null, raf:null};
function labStop(){ LAB.tok++; clearTimeout(LAB.t); cancelAnimationFrame(LAB.raf); }
const labWait = ms => new Promise(r => { LAB.t = setTimeout(r, reduced ? 0 : ms / app.speed); });
function drawLabs(){
  labStop(); const el = $('#labspane');
  el.innerHTML = `<h2>Protocol labs</h2><p class="hint">Small interactive models. Change a setting and watch what the protocol does. Simplified on purpose: real stacks add many more details.</p><div class="labtabs">${LABS.map(([k, n, d]) => `<button data-lab="${k}" class="${app.lab === k ? 'on' : ''}"><b>${n}</b><span>${d}</span></button>`).join('')}</div><div id="labbody" class="labbody"></div>`;
  ({tcp:labTcp, mac:labMac, bgp:labBgp, lb:labLb, ...LABX})[app.lab]();
}
function bindLabs(){ $('#labspane').addEventListener('click', e => { const t = e.target.closest('[data-lab]'); if (t){ app.lab = t.dataset.lab; app.touched = true; drawLabs(); syncHash(); } }); }

/* ---------- TCP: slow start, congestion avoidance, loss ---------- */
function tcpSim(o){
  const R = o.rounds || 24, rwnd = o.rwnd || 64, out = []; let cw = o.iw || 1, ss = o.ssthresh || 16;
  for (let r = 0; r < R; r++){
    const row = {r, cw:Math.min(cw, rwnd), ss, phase:cw < ss ? 'slow start' : 'congestion avoidance', event:null};
    if ((o.timeoutAt || []).includes(r)){ ss = Math.max(2, Math.floor(cw / 2)); row.event = 'timeout'; out.push(row); cw = 1; continue; }
    if ((o.lossAt || []).includes(r)){ ss = Math.max(2, Math.floor(cw / 2)); row.event = '3 duplicate ACKs'; out.push(row); cw = ss; continue; }
    out.push(row); cw = cw < ss ? Math.min(cw * 2, ss) : cw + 1;
  }
  return out;
}
const TCPL = {ss:16, ev:'dup', at:12};
function labTcp(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><label>Starting threshold <b id="tcSsV">${TCPL.ss}</b><input type="range" id="tcSs" min="4" max="40" value="${TCPL.ss}"></label>
    <label>Loss event <select id="tcEv"><option value="none">none</option><option value="dup" ${TCPL.ev === 'dup' ? 'selected' : ''}>3 duplicate ACKs (fast retransmit)</option><option value="to" ${TCPL.ev === 'to' ? 'selected' : ''}>timeout</option></select></label>
    <label>At round <b id="tcAtV">${TCPL.at}</b><input type="range" id="tcAt" min="5" max="20" value="${TCPL.at}"></label><button class="btn" id="tcGo">Replay</button></div>
    <div class="labread" id="tcRead"></div><svg id="tcChart" class="labchart" viewBox="0 0 680 270" role="img" aria-label="Congestion window over time"></svg>
    <div class="strip" id="tcStrip" aria-label="Sliding window"></div><p class="hint" id="tcNote"></p>`;
  const run = () => { TCPL.ss = +$('#tcSs').value; TCPL.ev = $('#tcEv').value; TCPL.at = +$('#tcAt').value; $('#tcSsV').textContent = TCPL.ss; $('#tcAtV').textContent = TCPL.at; tcpPlay(); };
  ['tcSs', 'tcEv', 'tcAt'].forEach(i => $('#' + i).addEventListener('input', run)); $('#tcGo').addEventListener('click', run); run();
}
function tcpData(){ return tcpSim({rounds:26, ssthresh:TCPL.ss, lossAt:TCPL.ev === 'dup' ? [TCPL.at] : [], timeoutAt:TCPL.ev === 'to' ? [TCPL.at] : []}); }
function tcpChart(d, upto){
  const W = 680, H = 270, L = 40, B = 28, T = 14, mx = Math.max(10, ...d.map(x => x.cw + 2)), X = r => L + r * (W - L - 12) / (d.length - 1), Y = v => H - B - v * (H - B - T) / mx;
  let h = '';
  for (let v = 0; v <= mx; v += Math.ceil(mx / 5)) h += `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${L - 6}" y="${Y(v) + 3}" class="gt r">${v}</text>`;
  for (let r = 0; r < d.length; r += 5) h += `<text x="${X(r)}" y="${H - 10}" class="gt c">${r}</text>`;
  h += `<text x="${W / 2}" y="${H - 0}" class="gt c">round trips</text>`;
  let pts = ''; d.slice(0, upto + 1).forEach((x, i) => { pts += `${i ? 'L' : 'M'}${X(x.r).toFixed(1)} ${Y(x.cw).toFixed(1)} `; });
  const ssp = d.slice(0, upto + 1).map((x, i) => `${i ? 'L' : 'M'}${X(x.r).toFixed(1)} ${Y(x.ss).toFixed(1)}`).join(' ');
  h += `<path d="${ssp}" class="tcs"/><path d="${pts}" class="tcl"/>`;
  d.slice(0, upto + 1).forEach(x => { if (x.event) h += `<g transform="translate(${X(x.r)},${Y(x.cw)})"><circle r="6" class="tce"/><text y="-11" class="gt c bad">${x.event}</text></g>`; });
  const c = d[upto]; if (c) h += `<circle cx="${X(c.r)}" cy="${Y(c.cw)}" r="5" class="tcd"/>`;
  return h;
}
function tcpStrip(d, i){
  const acked = d.slice(0, i).reduce((s, x) => s + x.cw, 0), cw = d[i].cw, base = Math.max(0, acked - 6), N = 60; let h = '';
  for (let k = 0; k < N; k++){ const n = base + k, cls = n < acked ? 'ack' : n < acked + cw ? 'fly' : 'uns'; h += `<i class="${cls}" title="packet ${n + 1}"></i>`; }
  return h;
}
async function tcpPlay(){
  labStop(); const tok = LAB.tok, d = tcpData();
  for (let i = 0; i < d.length; i++){
    if (tok !== LAB.tok) return; const x = d[i];
    $('#tcChart').innerHTML = tcpChart(d, i); $('#tcStrip').innerHTML = tcpStrip(d, i);
    $('#tcRead').innerHTML = `Round <b>${x.r}</b> · window <b id="tcCw">${x.cw}</b> packets · threshold ${x.ss} · <em class="ph ${x.phase === 'slow start' ? 'ss' : 'ca'}">${x.phase}</em>${x.event ? ` · <em class="bad">${x.event}</em>` : ''}`;
    $('#tcNote').textContent = x.event === 'timeout' ? 'A timeout is the worst case: no ACKs at all, so TCP restarts from a window of 1 and halves the threshold.' : x.event ? 'Duplicate ACKs say one packet was lost but the rest arrived. TCP halves the window and keeps going without starting over.' : x.phase === 'slow start' ? 'Slow start: the window doubles every round trip until it reaches the threshold.' : 'Congestion avoidance: the window grows by one packet per round trip, probing gently for more bandwidth.';
    await labWait(i === 0 ? 400 : 360);
  }
}

/* ---------- MAC learning ---------- */
const BCAST = 'FF:FF:FF:FF:FF:FF', MACH = [{n:'A', mac:'AA:AA:AA:00:00:01', port:1}, {n:'B', mac:'AA:AA:AA:00:00:02', port:2}, {n:'C', mac:'AA:AA:AA:00:00:03', port:3}, {n:'D', mac:'AA:AA:AA:00:00:04', port:4}];
function macSwitch(table, inPort, srcMac, dstMac, ports){
  ports = ports || [1, 2, 3, 4]; const learned = table[srcMac] !== inPort; table[srcMac] = inPort; const others = ports.filter(p => p !== inPort);
  if (dstMac === BCAST) return {learned, out:others, kind:'broadcast: flooded to every other port'};
  if (table[dstMac] === undefined) return {learned, out:others, kind:'unknown destination: flooded to every other port'};
  if (table[dstMac] === inPort) return {learned, out:[], kind:'destination is on the same port: filtered'};
  return {learned, out:[table[dstMac]], kind:'known destination: forwarded out one port only'};
}
const MACT = {table:{}, log:[]};
const MAC_XY = [[70, 52], [70, 218], [490, 52], [490, 218]], SW_XY = [280, 135];
function labMac(){
  const b = $('#labbody'); MACT.table = {}; MACT.log = [];
  b.innerHTML = `<div class="labctl"><button class="btn" data-ms="0,2">A → C</button><button class="btn" data-ms="2,0">C → A</button><button class="btn" data-ms="1,3">B → D</button><button class="btn" data-ms="0,bc">A → everyone (ARP request)</button><button class="btn" data-ms="arp">Full ARP exchange A ↔ D</button><button class="btn" id="macReset">Reset table</button></div>
    <div class="macwrap"><svg id="macSvg" class="labchart" viewBox="0 0 560 270" role="img" aria-label="A switch with four hosts"></svg><div class="mactbl"><h4>Switch MAC table</h4><table id="macTable"></table><p class="hint" id="macNote">Empty: the switch starts knowing nothing. Send a frame.</p></div></div>`;
  macDraw(); b.querySelectorAll('[data-ms]').forEach(e => e.addEventListener('click', () => macRun(e.dataset.ms)));
  $('#macReset').addEventListener('click', () => { labStop(); MACT.table = {}; macDraw(); $('#macNote').textContent = 'Table cleared. The switch has forgotten everything.'; });
}
function macDraw(hl, accepted){
  let h = '';
  MACH.forEach((H, i) => { const [x, y] = MAC_XY[i]; h += `<line x1="${x}" y1="${y}" x2="${SW_XY[0]}" y2="${SW_XY[1]}" class="ml"/><text x="${(x + SW_XY[0]) / 2 + (x < 280 ? -14 : 14)}" y="${(y + SW_XY[1]) / 2 + (y < 135 ? -6 : 14)}" class="gt c">port ${H.port}</text>`; });
  h += `<rect x="${SW_XY[0] - 44}" y="${SW_XY[1] - 22}" width="88" height="44" rx="6" class="msw"/><text x="${SW_XY[0]}" y="${SW_XY[1] + 4}" class="gt c b">SWITCH</text>`;
  MACH.forEach((H, i) => { const [x, y] = MAC_XY[i], st = accepted && accepted[i]; h += `<g class="mh ${st || ''}"><rect x="${x - 34}" y="${y - 22}" width="68" height="44" rx="6"/><text x="${x}" y="${y - 3}" class="gt c b">${H.n}</text><text x="${x}" y="${y + 12}" class="gt c s">…:${H.mac.slice(-2)}</text></g>`; });
  $('#macSvg').innerHTML = h + '<g id="macDots"></g>';
  const rows = Object.entries(MACT.table); $('#macTable').innerHTML = '<tr><th>MAC</th><th>Port</th></tr>' + (rows.length ? rows.map(([m, p]) => `<tr class="${hl === m ? 'new' : ''}"><td>${m}</td><td>${p}</td></tr>`).join('') : '<tr><td colspan="2" class="dim">(empty)</td></tr>');
}
async function macMove(a, b, tok, label){
  const g = $('#macDots'), c = SV('g', {}, g); SV('circle', {r:7, class:'md'}, c); const t = SV('text', {y:-11, class:'gt c s'}, c); t.textContent = label || '';
  const ok = await tween2(520, u => { c.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * u},${a[1] + (b[1] - a[1]) * u})`); }, tok); if (c.parentNode) c.remove(); return ok;
}
const tween2 = (ms, fn, tok) => new Promise(res => { const t0 = performance.now(); (function f(now){ if (tok !== LAB.tok){ res(false); return; } const k = reduced ? 1 : Math.min(1, (now - t0) / (ms / app.speed)); fn(k); if (k < 1) LAB.raf = requestAnimationFrame(f); else res(true); })(t0); });
async function macFrame(si, dstMac, label, tok){
  const S = MACH[si], r = macSwitch(MACT.table, S.port, S.mac, dstMac);
  $('#macNote').textContent = `${S.n} sends a frame to ${dstMac === BCAST ? 'broadcast' : MACH.find(h => h.mac === dstMac).n}. ${r.learned ? 'The switch learns that ' + S.n + ' lives on port ' + S.port + '. ' : ''}${r.kind}.`;
  if (!await macMove(MAC_XY[si], SW_XY, tok, label)) return false; macDraw(S.mac);
  const acc = {}; r.out.forEach(p => { const hi = MACH.findIndex(h => h.port === p); acc[hi] = dstMac === BCAST || MACH[hi].mac === dstMac ? 'ok' : 'ign'; });
  await Promise.all(r.out.map(p => macMove(SW_XY, MAC_XY[MACH.findIndex(h => h.port === p)], tok, label)));
  if (tok !== LAB.tok) return false; macDraw(S.mac, acc); await labWait(900); return tok === LAB.tok;
}
async function macRun(spec){
  labStop(); const tok = LAB.tok;
  if (spec === 'arp'){ if (!await macFrame(0, BCAST, 'ARP who-has D?', tok)) return; await macFrame(3, MACH[0].mac, 'ARP reply', tok); await macFrame(0, MACH[3].mac, 'data', tok); return; }
  const [a, b] = spec.split(','); await macFrame(+a, b === 'bc' ? BCAST : MACH[+b].mac, b === 'bc' ? 'ARP' : 'frame', tok);
}

/* ---------- anycast and BGP ---------- */
const BGPN = {C1:{x:50, y:130, l:'Client (Asia)', t:'c'}, T1:{x:170, y:130, l:'Transit 1', t:'t'}, T2:{x:290, y:60, l:'Transit 2', t:'t'}, T3:{x:410, y:130, l:'Transit 3', t:'t'}, SA:{x:170, y:225, l:'Site A · Mumbai', t:'s'}, SB:{x:530, y:225, l:'Site B · Frankfurt', t:'s'}, C2:{x:530, y:60, l:'Client (Europe)', t:'c'}};
const BGPE = [['C1', 'T1'], ['T1', 'SA'], ['T1', 'T2'], ['T2', 'T3'], ['T3', 'SB'], ['C2', 'T3']];
function bgpStep(st, ann){
  const ids = Object.keys(BGPN), nx = {};
  ids.forEach(n => {
    if (ann.includes(n)){ nx[n] = [n]; return; } let best = null;
    BGPE.forEach(([a, b]) => { const m = a === n ? b : b === n ? a : null; if (!m) return; const r = st[m]; if (!r || r.includes(n)) return; const c = [n, ...r]; if (!best || c.length < best.length || (c.length === best.length && c[1] < best[1])) best = c; });
    nx[n] = best;
  });
  return nx;
}
function bgpConverge(st, ann){ const frames = [st]; for (let i = 0; i < 30; i++){ const nx = bgpStep(st, ann); if (JSON.stringify(nx) === JSON.stringify(st)) break; frames.push(nx); st = nx; } return frames; }
const BGPL = {ann:['SA', 'SB'], st:null};
function labBgp(){
  const b = $('#labbody'); if (!BGPL.st){ const e = {}; Object.keys(BGPN).forEach(k => { e[k] = null; }); BGPL.st = bgpConverge(e, BGPL.ann).pop(); }
  b.innerHTML = `<div class="labctl"><label><input type="checkbox" id="bgA" ${BGPL.ann.includes('SA') ? 'checked' : ''}> Site A announces the prefix</label><label><input type="checkbox" id="bgB" ${BGPL.ann.includes('SB') ? 'checked' : ''}> Site B announces the prefix</label><span id="bgRound" class="labread"></span></div>
    <svg id="bgSvg" class="labchart" viewBox="0 0 580 270" role="img" aria-label="Anycast network"></svg><table class="bgt" id="bgTable"></table><p class="hint" id="bgNote">Both sites announce the same address (anycast). Each client follows the shortest AS path to whichever site is closest. Untick a site to withdraw it.</p>`;
  bgpDraw(BGPL.st, []); ['bgA', 'bgB'].forEach(i => $('#' + i).addEventListener('change', bgpToggle));
}
function bgpDraw(st, changed){
  const col = n => { const r = st[n]; if (!r) return 'none'; return r[r.length - 1] === 'SA' ? 'sa' : 'sb'; };
  const used = new Set(); ['C1', 'C2'].forEach(c => { const r = st[c]; if (r) for (let i = 0; i < r.length - 1; i++) used.add([r[i], r[i + 1]].sort().join('-')); });
  let h = ''; BGPE.forEach(([a, b]) => { h += `<line x1="${BGPN[a].x}" y1="${BGPN[a].y}" x2="${BGPN[b].x}" y2="${BGPN[b].y}" class="bl ${used.has([a, b].sort().join('-')) ? 'use' : ''}"/>`; });
  Object.entries(BGPN).forEach(([k, n]) => { h += `<g class="bn ${col(k)} ${changed.includes(k) ? 'chg' : ''} ${n.t}"><circle cx="${n.x}" cy="${n.y}" r="${n.t === 's' ? 20 : 17}"/><text x="${n.x}" y="${n.y + 4}" class="gt c b">${k}</text><text x="${n.x}" y="${n.y + 34}" class="gt c s">${n.l}</text></g>`; });
  $('#bgSvg').innerHTML = h;
  $('#bgTable').innerHTML = '<tr><th>Client</th><th>Best AS path</th><th>Reaches</th></tr>' + ['C1', 'C2'].map(c => { const r = st[c]; return `<tr><td>${BGPN[c].l}</td><td>${r ? r.join(' → ') : 'no route'}</td><td class="${r ? 'ok' : 'bad'}">${r ? (r[r.length - 1] === 'SA' ? 'Site A' : 'Site B') : 'unreachable'}</td></tr>`; }).join('');
}
async function bgpToggle(){
  labStop(); const tok = LAB.tok, ann = [$('#bgA').checked ? 'SA' : null, $('#bgB').checked ? 'SB' : null].filter(Boolean); BGPL.ann = ann;
  const frames = bgpConverge(BGPL.st, ann);
  for (let i = 1; i < frames.length; i++){
    if (tok !== LAB.tok) return; const ch = Object.keys(BGPN).filter(k => JSON.stringify(frames[i][k]) !== JSON.stringify(frames[i - 1][k]));
    bgpDraw(frames[i], ch); $('#bgRound').innerHTML = `Update round <b>${i}</b> of ${frames.length - 1}`;
    const lost = ['C1', 'C2'].filter(c => !frames[i][c]).length; $('#bgNote').textContent = i < frames.length - 1 ? `Routing updates spread one hop per round. Until they arrive, some routers still use the old path${lost ? ', and ' + lost + ' client(s) briefly have no route' : ''}.` : 'Converged: every router agrees on the best path again.';
    await labWait(900);
  }
  BGPL.st = frames[frames.length - 1]; if (tok === LAB.tok){ bgpDraw(BGPL.st, []); if (frames.length === 1) $('#bgNote').textContent = 'No change: the routes are already the best available.'; }
}

/* ---------- load balancing ---------- */
function lbPick(alg, st, req){
  const n = st.conns.length, ups = [...Array(n).keys()].filter(i => st.up[i]); if (!ups.length) return -1;
  if (alg === 'rr'){ for (let t = 0; t < n; t++){ const i = (st.rr + t) % n; if (st.up[i]){ st.rr = (i + 1) % n; return i; } } }
  if (alg === 'lc') return ups.reduce((b, i) => st.conns[i] < st.conns[b] ? i : b, ups[0]);
  if (alg === 'wrr'){ let tot = 0; ups.forEach(i => { st.cur[i] += st.w[i]; tot += st.w[i]; }); let b = ups[0]; ups.forEach(i => { if (st.cur[i] > st.cur[b]) b = i; }); st.cur[b] -= tot; return b; }
  let h = 0; for (const c of req.ip) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ups[h % ups.length];
}
const LBN = {alg:'rr', st:null, seq:0, run:true, gen:0};
const LB_ALG = {rr:['Round robin', 'Take turns, one request each. Fair when requests cost the same.'], lc:['Least connections', 'Send to whoever has the fewest active connections. Adapts when requests take different times.'], wrr:['Weighted round robin', 'Like round robin but bigger servers (weight 4, 2, 1, 1) get proportionally more.'], hash:['IP hash', 'The same client IP always lands on the same backend: simple stickiness without cookies.']};
function lbFresh(){ return {rr:0, conns:[0, 0, 0, 0], up:[1, 1, 1, 1], w:[4, 2, 1, 1], cur:[0, 0, 0, 0], served:[0, 0, 0, 0]}; }
function labLb(){
  const b = $('#labbody'); LBN.st = lbFresh(); LBN.seq = 0;
  b.innerHTML = `<div class="labctl">${Object.entries(LB_ALG).map(([k, [n]]) => `<button class="btn ${LBN.alg === k ? 'on' : ''}" data-alg="${k}">${n}</button>`).join('')}<button class="btn" id="lbPause">${LBN.run ? 'Pause' : 'Resume'}</button></div>
    <p class="hint" id="lbDesc">${LB_ALG[LBN.alg][1]}</p><div class="lbwrap"><div class="lbbox"><b>Load balancer</b><small>VIP 203.0.113.10:443</small><div id="lbLast" class="lbl">waiting…</div></div><div class="lbbacks" id="lbBacks"></div></div>`;
  lbDraw(); b.querySelectorAll('[data-alg]').forEach(e => e.addEventListener('click', () => { LBN.alg = e.dataset.alg; LBN.st.rr = 0; LBN.st.cur = [0, 0, 0, 0]; b.querySelectorAll('[data-alg]').forEach(x => x.classList.toggle('on', x === e)); $('#lbDesc').textContent = LB_ALG[LBN.alg][1]; }));
  $('#lbPause').addEventListener('click', () => { LBN.run = !LBN.run; $('#lbPause').textContent = LBN.run ? 'Pause' : 'Resume'; if (LBN.run) lbLoop(LAB.tok); });
  $('#lbBacks').addEventListener('click', e => { const t = e.target.closest('[data-bk]'); if (t){ const i = +t.dataset.bk; LBN.st.up[i] = LBN.st.up[i] ? 0 : 1; lbDraw(); } });
  lbLoop(LAB.tok);
}
function lbDraw(){
  const st = LBN.st, mx = Math.max(4, ...st.conns);
  const el = $('#lbBacks'); if (!el) return;
  el.innerHTML = st.conns.map((c, i) => `<div class="bk ${st.up[i] ? '' : 'down'}" id="bk${i}"><div class="bh"><b>Backend ${i + 1}</b><small>weight ${st.w[i]}</small><button class="btn" data-bk="${i}">${st.up[i] ? 'Fail it' : 'Recover'}</button></div><div class="bbar"><i style="width:${(c / mx * 100).toFixed(0)}%"></i></div><div class="bs"><span>active <b>${c}</b></span><span>served <b>${st.served[i]}</b></span></div></div>`).join('');
}
async function lbLoop(tok){
  const gen = ++LBN.gen;
  while (gen === LBN.gen && tok === LAB.tok && LBN.run && app.page === 'labs' && app.lab === 'lb'){
    const r = LBN.seq++, pool = ['10.0.1.7', '10.0.2.33', '10.0.3.91', '10.0.4.12', '10.0.5.58', '10.0.6.140'], req = {ip:pool[(r * 5 + (r >> 2)) % pool.length]}, i = lbPick(LBN.alg, LBN.st, req);
    if (i >= 0){ LBN.st.conns[i]++; LBN.st.served[i]++; const last = $('#lbLast'); if (last) last.textContent = `${req.ip} → Backend ${i + 1}`; lbDraw(); const dur = 1800 + ((r * 677) % 2400); setTimeout(() => { if (LBN.st.conns[i] > 0) LBN.st.conns[i]--; if (app.page === 'labs' && app.lab === 'lb') lbDraw(); }, reduced ? 200 : dur / app.speed); }
    else { const last = $('#lbLast'); if (last) last.textContent = 'No healthy backend: 503'; }
    await labWait(520);
  }
}
