"use strict";
/* ================= live.js (v8): live network - pull the cable, many flows, time-scrub, perspectives ================= */
const LNODES = [['Client', 60, 110], ['R1', 180, 110], ['R2', 320, 45], ['R3', 320, 110], ['R5', 320, 178], ['R4', 460, 110], ['Server', 585, 110]];
const LLINKS = [[0, 1, 1, 1], [1, 2, 10, 5], [1, 3, 10, 5], [2, 5, 10, 5], [3, 5, 10, 5], [1, 4, 30, 15], [4, 5, 30, 15], [5, 6, 1, 1]]; /* a, b, cost, ms */
const LMODES = {bfd:['BFD (0.3 s)', 3], fast:['OSPF fast hello (4 s)', 40], dflt:['OSPF default dead timer (40 s)', 400]};
const LTICK = 0.1, LTICKS = 300, LSPF = 2;
function lPaths(known){
  const adj = LNODES.map(() => []); LLINKS.forEach((l, i) => { if (known[i]){ adj[l[0]].push([l[1], i]); adj[l[1]].push([l[0], i]); } });
  const out = []; (function dfs(n, seen, path, cost){ if (n === 6){ out.push({path:path.slice(), cost}); return; } for (const [m, li] of adj[n]){ if (seen.has(m)) continue; seen.add(m); path.push(li); dfs(m, seen, path, cost + LLINKS[li][2]); path.pop(); seen.delete(m); } })(0, new Set([0]), [], 0);
  if (!out.length) return []; const best = Math.min(...out.map(p => p.cost)); return out.filter(p => p.cost === best).map(p => p.path).sort((a, b) => a.join() < b.join() ? -1 : 1);
}
function lHash(f){ return (Math.imul(f + 1, 2654435761) >>> 0) >>> 8; }
function liveSim(o){
  const F = o.flows, D = o.detect + LSPF, ev = o.events.slice().sort((a, b) => a.t - b.t), frames = [], cap = LLINKS.map((l, i) => i === 0 || i === 7 ? F * 2 : i === 5 || i === 6 ? Math.ceil(F * 0.3) : Math.ceil(F * 0.6)), QMAX = F * 2, q = LLINKS.map(() => 0);
  const physAt = t => { const s = LLINKS.map(() => true); ev.forEach(e => { if (e.t <= t) s[e.link] = e.up; }); return s; };
  for (let t = 0; t < LTICKS; t++){
    const phys = physAt(t), known = physAt(Math.max(0, t - D)), paths = lPaths(known), flows = [], arr = LLINKS.map(() => 0); let bh = 0, nr = 0, delivered = 0;
    for (let f = 0; f < F; f++){
      if (!paths.length){ flows.push({path:null, st:'noroute'}); nr++; continue; }
      const path = paths[lHash(f) % paths.length], dead = path.find(l => !phys[l]);
      if (dead != null){ flows.push({path, st:'blackhole', at:dead}); bh++; } else { flows.push({path, st:'ok'}); path.forEach(l => { arr[l]++; }); }
    }
    const qd = [], w = flows.map(x => x.st === 'ok' ? 1 : 0); LLINKS.forEach((l, i) => { let ar = 0; flows.forEach((x, k) => { if (x.st === 'ok' && x.path.includes(i)) ar += w[k]; }); const before = q[i] + ar - cap[i]; q[i] = Math.max(0, before); let drop = 0; if (q[i] > QMAX){ drop = q[i] - QMAX; q[i] = QMAX; } const ps = ar ? Math.max(0, (ar - drop) / ar) : 1; flows.forEach((x, k) => { if (x.st === 'ok' && x.path.includes(i)) w[k] *= ps; }); qd.push(q[i]); });
    const ok = flows.filter(x => x.st === 'ok').length, sent = F; let dsum = w.reduce((a, b) => a + b, 0);
    delivered = Math.round(dsum); const lq = Math.max(0, ok - delivered), lost = sent - delivered;
    let lat = 0, n = 0; flows.forEach(x => { if (x.st === 'ok'){ lat += x.path.reduce((s, l) => s + LLINKS[l][3] + q[l] / cap[l] * LTICK * 1000, 0); n++; } });
    frames.push({t, phys, known, npaths:paths.length, flows, q:qd, sent, delivered, lostBH:bh + nr, lostQ:lq, lat:n ? lat / n : 0, ok, paths});
  }
  return {frames, cap, QMAX};
}
const LV = {events:[], t:0, mode:'bfd', flows:12, persp:'packet', flow:0, play:false, sim:null, timer:0, speed:1};
function liveRun(){ LV.sim = liveSim({flows:LV.flows, detect:LMODES[LV.mode][1], events:LV.events}); }
function drawLive(){
  const P = $('#livepane'); if (!LV.sim) liveRun();
  if (!P.dataset.ready){
    P.dataset.ready = '1';
    P.innerHTML = `<h2>Live network</h2><p class="hint">Twelve flows cross a small network with two equal paths. <b>Click a link to pull its cable</b> at the current moment, click it again to plug it back in. Drag the timeline to rewind: the state of every table is shown for that instant. Failures are not free: watch the lost packets until routing notices, then the queue on the survivor.</p>
    <div class="labctl"><button class="btn pri" id="lvPlay">▶ Play</button><label>Failure detection <select id="lvMode">${Object.entries(LMODES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label><label>Flows <b id="lvFv">12</b><input type="range" id="lvF" min="4" max="48" step="4" value="12"></label><div class="seg" id="lvSpd">${[1, 2, 4].map(v => `<button data-v="${v}" class="${v === 1 ? 'on' : ''}">${v}×</button>`).join('')}</div><button class="btn" id="lvReset">Reset</button></div>
    <svg id="lvMap" class="labchart" viewBox="0 0 640 215" role="img" aria-label="Network with links you can pull"></svg>
    <div class="lvtl"><input type="range" id="lvT" min="0" max="${LTICKS - 1}" value="0" aria-label="Time"><span id="lvTl"></span></div>
    <svg id="lvChart" viewBox="0 0 640 96" class="labchart" role="img" aria-label="Loss and latency over time"></svg>
    <div class="tiles" id="lvTiles"></div>
    <div class="labtabs" id="lvP">${[['packet', 'Packet view'], ['router', 'Router R1 view'], ['server', 'Server view']].map(([k, n]) => `<button class="${k === LV.persp ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}</div><div id="lvView" class="mactbl"></div><p class="hint" id="lvNote"></p>`;
    $('#lvPlay').addEventListener('click', lvPlay);
    $('#lvT').addEventListener('input', e => { lvStop(); LV.t = +e.target.value; lvPaint(); });
    $('#lvMode').addEventListener('change', e => { LV.mode = e.target.value; liveRun(); lvPaint(); });
    $('#lvF').addEventListener('input', e => { LV.flows = +e.target.value; $('#lvFv').textContent = LV.flows; LV.flow = Math.min(LV.flow, LV.flows - 1); liveRun(); lvPaint(); });
    $('#lvSpd').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; LV.speed = +b.dataset.v; $('#lvSpd').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
    $('#lvReset').addEventListener('click', () => { lvStop(); LV.events = []; LV.t = 0; liveRun(); lvPaint(); });
    $('#lvP').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; LV.persp = b.dataset.p; $('#lvP').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); lvPaint(); });
    $('#lvMap').addEventListener('click', e => { const g = e.target.closest('[data-l]'); if (!g) return; const l = +g.dataset.l, f = LV.sim.frames[LV.t], up = !f.phys[l]; LV.events = LV.events.filter(x => !(x.link === l && x.t === LV.t)); LV.events.push({t:LV.t, link:l, up}); liveRun(); lvPaint(); });
    const ch = $('#lvChart'), scrub = e => { const r = ch.getBoundingClientRect(); LV.t = Math.max(0, Math.min(LTICKS - 1, Math.round((e.clientX - r.left) / r.width * 640 / 640 * LTICKS))); $('#lvT').value = LV.t; lvPaint(); };
    ch.addEventListener('pointerdown', e => { lvStop(); scrub(e); const mv = ev => scrub(ev), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  }
  lvPaint();
}
function lvStop(){ LV.play = false; clearInterval(LV.timer); const b = $('#lvPlay'); if (b) b.textContent = '▶ Play'; }
function lvPlay(){ if (LV.play){ lvStop(); return; } if (reduced){ LV.t = Math.min(LTICKS - 1, LV.t + 30); $('#lvT').value = LV.t; lvPaint(); return; } if (LV.t >= LTICKS - 1) LV.t = 0; LV.play = true; $('#lvPlay').textContent = '❚❚ Pause'; LV.timer = setInterval(() => { LV.t = Math.min(LTICKS - 1, LV.t + LV.speed); $('#lvT').value = LV.t; lvPaint(); if (LV.t >= LTICKS - 1) lvStop(); }, 50); }
function lvPos(path, k, total){ /* position along a path polyline */
  const pts = [LNODES[0]]; let n = 0; path.forEach(li => { const [a, b] = LLINKS[li]; n = a === n ? b : a; pts.push(LNODES[n]); });
  const segs = pts.length - 1, u = (k % 1) * segs, i = Math.min(segs - 1, Math.floor(u)), r = u - i; return [pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * r];
}
function lvPaint(){
  const S = LV.sim, f = S.frames[LV.t], t = LV.t; if (!f) return;
  let h = ''; LLINKS.forEach(([a, b], i) => { const up = f.phys[i], u = Math.min(1, f.q[i] / S.QMAX), load = f.flows.filter(x => x.st === 'ok' && x.path.includes(i)).length / S.cap[i], col = !up ? 'var(--bad)' : u > .5 ? 'var(--bad)' : load > .6 ? 'var(--chg)' : 'var(--ok)';
    h += `<g data-l="${i}" style="cursor:pointer" role="button" aria-label="Link ${LNODES[a][0]} to ${LNODES[b][0]}, ${up ? 'up' : 'cable pulled'}"><line x1="${LNODES[a][1]}" y1="${LNODES[a][2]}" x2="${LNODES[b][1]}" y2="${LNODES[b][2]}" stroke="${col}" stroke-width="${up ? 3 + load * 3 : 2}" ${up ? '' : 'stroke-dasharray="5 5"'}/><line x1="${LNODES[a][1]}" y1="${LNODES[a][2]}" x2="${LNODES[b][1]}" y2="${LNODES[b][2]}" stroke="transparent" stroke-width="22"/>${!up ? `<text x="${(LNODES[a][1] + LNODES[b][1]) / 2}" y="${(LNODES[a][2] + LNODES[b][2]) / 2 - 6}" class="gt c b" fill="var(--bad)">✕ pulled</text>` : f.known[i] === false ? '' : ''}${up && !f.known[i] ? `<text x="${(LNODES[a][1] + LNODES[b][1]) / 2}" y="${(LNODES[a][2] + LNODES[b][2]) / 2 - 6}" class="gt c s">restored, routing unaware</text>` : ''}${f.q[i] > 2 ? `<text x="${(LNODES[a][1] + LNODES[b][1]) / 2}" y="${(LNODES[a][2] + LNODES[b][2]) / 2 + 14}" class="gt c s">queue ${f.q[i]}</text>` : ''}</g>`; });
  LNODES.forEach(([n, x, y], i) => { h += `<g class="bn sb"><circle cx="${x}" cy="${y}" r="${i === 0 || i === 6 ? 24 : 15}"/><text x="${x}" y="${y + 4}" class="gt c s">${n}</text></g>`; });
  f.flows.forEach((fl, i) => { if (!fl.path){ return; } if (fl.st === 'blackhole'){ const [a, b] = LLINKS[fl.at], x = (LNODES[a][1] + LNODES[b][1]) / 2, y = (LNODES[a][2] + LNODES[b][2]) / 2; h += `<circle cx="${x + (i % 5 - 2) * 4}" cy="${y + 10 + Math.floor(i / 5) * 3}" r="2.5" fill="var(--bad)"/>`; return; } const [x, y] = lvPos(fl.path, (i * 0.37 + t * 0.05) % 1); h += `<circle cx="${x}" cy="${y + (i % 3 - 1) * 2}" r="${i === LV.flow ? 4.5 : 2.6}" fill="${i === LV.flow ? 'var(--chg)' : 'var(--fg, #345)'}" opacity=".85"/>`; });
  $('#lvMap').innerHTML = h;
  const W = 640, bw = W / LTICKS, mxLat = Math.max(...S.frames.map(x => x.lat), 1); let c = '';
  S.frames.forEach((x, i) => { const lh = (1 - x.delivered / x.sent) * 70; if (lh > 0) c += `<rect x="${i * bw}" y="${78 - lh}" width="${Math.max(1, bw)}" height="${lh}" fill="var(--bad)"/>`; });
  c += `<polyline fill="none" stroke="var(--chg)" stroke-width="1.5" points="${S.frames.map((x, i) => `${(i + .5) * bw},${78 - x.lat / mxLat * 60}`).join(' ')}"/>`;
  LV.events.forEach(e => { c += `<line x1="${e.t * bw}" y1="6" x2="${e.t * bw}" y2="78" stroke="${e.up ? 'var(--ok)' : 'var(--bad)'}" stroke-dasharray="3 3"/>`; });
  c += `<line x1="${t * bw}" y1="2" x2="${t * bw}" y2="82" stroke="currentColor" stroke-width="2"/><text x="4" y="92" class="gt s">red = packets lost · amber = average delay (max ${mxLat.toFixed(0)} ms)</text>`; $('#lvChart').innerHTML = c;
  $('#lvTl').textContent = `t = ${(t * LTICK).toFixed(1)} s of ${(LTICKS * LTICK).toFixed(0)} s`;
  const lostNow = f.sent - f.delivered, tot = S.frames.reduce((s, x) => s + (x.sent - x.delivered), 0), all = S.frames.reduce((s, x) => s + x.sent, 0);
  $('#lvTiles').innerHTML = [[f.npaths, 'equal paths in the routing table'], [lostNow + ' of ' + f.sent, 'packets lost this instant'], [f.lat.toFixed(1) + ' ms', 'average delay'], [(tot / all * 100).toFixed(1) + '%', 'lost over the whole run']].map(([v, l]) => `<div class="tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  $('#lvView').innerHTML = lvView(f);
  $('#lvNote').textContent = lvNote(f);
}
const LNM = i => LNODES[LLINKS[i][0]][0] + '–' + LNODES[LLINKS[i][1]][0];
function lvView(f){
  if (LV.persp === 'router'){
    return `<table><tr><th>Destination</th><th>Next hops (ECMP)</th><th>Cost</th></tr><tr><td>Server /24</td><td>${f.paths.length ? f.paths.map(p => LNODES[LLINKS[p[1]][0] === 1 ? LLINKS[p[1]][1] : LLINKS[p[1]][0]][0] + ' via ' + LNM(p[1])).join(', ') : '<span class="bad">none: no route</span>'}</td><td>${f.paths.length ? f.paths[0].reduce((s, l) => s + LLINKS[l][2], 0) : '-'}</td></tr></table><table><tr><th>Link</th><th>Physical</th><th>Routing thinks</th><th>Queue</th></tr>${LLINKS.map((l, i) => `<tr class="${f.phys[i] !== f.known[i] ? 'new' : ''}"><td>${LNM(i)}</td><td class="${f.phys[i] ? 'ok' : 'bad'}">${f.phys[i] ? 'up' : 'down'}</td><td>${f.known[i] ? 'up' : 'down'}</td><td>${f.q[i]}</td></tr>`).join('')}</table>`;
  }
  if (LV.persp === 'server'){
    const fr = LV.sim.frames, win = fr.slice(Math.max(0, LV.t - 20), LV.t + 1), got = win.reduce((s, x) => s + x.delivered, 0), exp = win.reduce((s, x) => s + x.sent, 0);
    return `<table><tr><th>Last ${win.length} ticks</th><th>Value</th></tr><tr><td>Packets expected</td><td>${exp}</td></tr><tr><td>Packets received</td><td>${got}</td></tr><tr><td>Sequence gaps (missing packets)</td><td class="${exp - got ? 'bad' : 'ok'}">${exp - got}</td></tr><tr><td>Distinct client ports seen now</td><td>${f.ok}</td></tr><tr><td>Delay seen by the application</td><td>${f.lat.toFixed(1)} ms</td></tr></table><p class="hint">The server cannot tell why packets are missing. It only sees gaps: TCP will retransmit them, which adds delay on top of the loss.</p>`;
  }
  const fl = f.flows[LV.flow], names = fl && fl.path ? ['Client', ...fl.path.map(l => LNM(l))] : [];
  return `<div class="labctl"><label>Flow <b id="lvFlv">${LV.flow + 1}</b><input type="range" id="lvFl" min="0" max="${LV.flows - 1}" value="${LV.flow}"></label></div><table><tr><th>Field</th><th>Value</th></tr><tr><td>5-tuple</td><td class="mono">10.0.0.2:${40000 + LV.flow} → 198.51.100.10:443 TCP</td></tr><tr><td>Hash → path</td><td>${f.paths.length ? 'hash % ' + f.paths.length + ' = ' + (lHash(LV.flow) % f.paths.length) : 'no route'}</td></tr><tr><td>Hops</td><td>${fl && fl.path ? names.slice(1).join(' → ') : '-'}</td></tr><tr><td>Status</td><td class="${fl && fl.st === 'ok' ? 'ok' : 'bad'}">${fl ? ({ok:'delivered', blackhole:'sent into a dead link (' + (fl.at != null ? LNM(fl.at) : '') + ')', noroute:'no route to the server'})[fl.st] : ''}</td></tr></table><p class="hint">A flow keeps one path: the router hashes the 5-tuple so packets of one connection are not reordered. Pulling a cable moves only the flows that used it.</p>`;
}
function lvNote(f){
  if (!LV.events.length) return 'Everything is healthy: both paths carry half of the flows each. Click a link such as R2–R4 to pull it.';
  if (f.lostBH && f.lostBH > 0) return 'Routing still believes the cable is fine, so the router keeps sending into it. Everything hashed onto the dead link is lost until the failure is detected. Faster detection (BFD) shortens this.';
  if (f.lostQ > 0) return 'Routing has moved every flow onto the surviving path, which is now too small. The queue fills, delay rises, then packets are dropped: failover capacity matters as much as failover speed.';
  if (f.npaths === 1) return 'Routing converged: all flows use the one remaining path.';
  return 'Back to normal, or recovering.';
}
document.addEventListener('input', e => { if (e.target.id === 'lvFl'){ LV.flow = +e.target.value; const v = $('#lvFlv'); if (v) v.textContent = LV.flow + 1; lvPaint(); } });
