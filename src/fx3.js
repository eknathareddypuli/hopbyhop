"use strict";
/* ================= fx3.js: packet character, data motion, camera links, teaching views, polish =================
   Motion language (also in CSS as --ease-* and --d-*): fast 140 ms for feedback, med 280 ms for UI movement,
   slow 520 ms for story beats. Springy easing for things that land, ease-out for things that arrive, ease-in for things that leave. */
app.watch = null; app.lab = 'tcp';
const MO = {fast:140, med:280, slow:520};
const DIR = {tok:0};
const sleep3 = ms => new Promise(r => setTimeout(r, ms / app.speed));
function tween(ms, fn, tok){
  return new Promise(res => { const t0 = performance.now(); (function f(now){
    if (tok != null && tok !== DIR.tok){ res(false); return; }
    const k = Math.min(1, (now - t0) / ms); fn(k); if (k < 1) requestAnimationFrame(f); else res(true);
  })(t0); });
}
const FX3 = () => $('#fx3');
const chrOn = () => !!(app.fx.chr) && !reduced && app.page === 'journey' && app.view === 'map' && !!scene;
function dirStop(){ DIR.tok++; const g = FX3(); if (g) g.innerHTML = ''; const pb = $('#pbody'); if (pb) pb.classList.remove('crack'); const t = $('#ptxt'); if (t) t.classList.remove('ttl0'); }
function fxEl(tag, a, parent, life){ const e = SV(tag, a, parent || FX3()); if (life) setTimeout(() => { if (e.parentNode) e.remove(); }, life); return e; }
function fxText(x, y, cls, txt, life){ const e = fxEl('text', {x, y, class:cls}, null, life); e.textContent = txt; return e; }
function ring(x, y, cls){ return fxEl('ellipse', {cx:x, cy:y, rx:34, ry:19.5, class:'rx ' + cls}, null, 1400); }

/* ---------- 1. the packet as a character ---------- */
function pbAnim(kf, ms){ const e = $('#pbody'); if (!e || !e.animate) return; e.style.transformBox = 'fill-box'; e.style.transformOrigin = '50% 100%'; e.animate(kf, {duration:ms}); }
const WT = {nat:1.5, tunnel:1.6, lb:1.4, proxy:1.4, router:1, switch:.8, host:.9, server:1.1, pod:.9};
function pktLaunch(){
  if (!chrOn()) return; const g = geom(), nd = g.S.nodes[nodePos(Math.max(0, app.s - 1), g)], w = WT[nd.type] || 1;
  pbAnim([{transform:`scale(${1 + .08 * w},${1 - .18 * w})`}, {transform:`scale(${1 - .05 * w},${1 + .12 * w})`, offset:.45}, {transform:'scale(1,1)'}], 320);
}
function pktSettle(g, pos){
  const w = WT[g.S.nodes[pos].type] || 1;
  pbAnim([{transform:'scale(1,1)'}, {transform:`scale(${1 + .1 * w},${1 - .2 * w})`, offset:.35}, {transform:`scale(${1 - .03 * w},${1 + .05 * w})`, offset:.7}, {transform:'scale(1,1)'}], 380);
}
function flipText(x, y, a, b){
  const g = fxEl('g', {class:'flip', transform:`translate(${x},${y})`}, null, 2700), w = Math.max(a.length, b.length) * 5.4 + 16;
  SV('rect', {x:-w / 2, y:-11, width:w, height:17, rx:3, class:'flipbg'}, g);
  const t1 = SV('text', {class:'flipt old', y:2}, g); t1.textContent = a; const t2 = SV('text', {class:'flipt new', y:2}, g); t2.textContent = b;
}
const isGate = nd => /^(FW|SG|NACL|NSG|WAF|POL|FWD|DFW)$/.test(nd.code) || /firewall|nacl|security group|\bnsg\b|waf/i.test(nd.name);
function gateScan(x, y, nd, g){
  const f = g.f, xr = (nd.x || []).find(t => t.kind === 'table'); let row = '';
  if (xr){ const hit = (xr.hitF && f && xr.hitF[f.id]) || xr.hit || []; if (hit.length) row = (xr.rows[hit[0]] || []).join(' · '); }
  fxEl('rect', {x:x - 28, y:y - 38, width:56, height:3, rx:1.5, class:'rx-scan'}, null, 1300); ring(x, y, 'rx-pass');
  if (row){ if (row.length > 38) row = row.slice(0, 37) + '…'; flipText(x, y + 66, 'rule check', row); }
}
function reactAt(k, g){
  const nd = g.S.nodes[k], o = view(app.s), [x, y] = scene.scr[k];
  if (nd.nat){ const a = o.info.dir === 'f' ? nd.nat.a : nd.nat.b, b = o.info.dir === 'f' ? nd.nat.b : nd.nat.a; flipText(x, y + 66, a, b); ring(x, y, 'rx-nat'); }
  else if (isGate(nd)) gateScan(x, y, nd, g);
  else if (['router', 'switch', 'tunnel'].includes(nd.type)) ring(x, y, 'rx-route');
  else if (nd.type === 'lb' || nd.type === 'proxy'){ const tk = DIR.tok; ring(x, y, 'rx-term'); setTimeout(() => { if (DIR.tok === tk) ring(x, y, 'rx-term'); }, 160); }
  else ring(x, y, 'rx-end');
}
function shards(x, y, n){
  for (let i = 0; i < n; i++){
    const a = i * 2 * Math.PI / n + .3, d = 26 + (i % 3) * 9, g = fxEl('g', {transform:`translate(${x},${y})`}, null, 1100);
    const p = SV('polygon', {points:'-4,-3 4,-2 0,4', class:'shard', style:`--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d * .6 + 6).toFixed(1)}px;--rot:${i * 70 + 40}deg`}, g);
  }
}
async function icmpSpark(k){
  const tok = DIR.tok, a = scene.scr[k], b = scene.scr[Math.max(0, k - 1)], g = fxEl('g', {class:'spark'}); SV('circle', {r:6, class:'sparkc'}, g);
  const t = SV('text', {y:-11, class:'sparkt'}, g); t.textContent = 'ICMP 11';
  await tween(900, u => { const e = 1 - Math.pow(1 - u, 3); g.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * e},${a[1] + (b[1] - a[1]) * e - PZ + 10})`); g.style.opacity = 1 - u * u; }, tok);
  if (g.parentNode) g.remove();
}
async function retransEcho(k, g){
  if (!g.S.base || g.S.base.proto !== 'tcp' || k < 1) return;
  const tok = DIR.tok, a = scene.scr[k - 1], b = scene.scr[k], lab = ['retry +1 s', 'retry +3 s', 'retry +7 s'];
  await sleep3(900);
  for (let i = 0; i < 3; i++){
    if (tok !== DIR.tok) return;
    const gg = fxEl('g', {class:'ghostp'}); SV('circle', {r:4 + i, class:'ghc', style:`opacity:${(.35 + .25 * i).toFixed(2)}`}, gg); const t = SV('text', {y:-10, class:'ght'}, gg); t.textContent = lab[i];
    const ok = await tween(700 / app.speed, u => { gg.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * u},${a[1] + (b[1] - a[1]) * u - PZ + 14})`); gg.style.opacity = u < .85 ? 1 : (1 - u) * 6; }, tok);
    if (gg.parentNode) gg.remove(); if (!ok) return;
    ring(b[0], b[1], 'rx-bad'); await sleep3(350 * (i + 1));
  }
}
function dropFx(k, g){
  const [x, y] = scene.scr[k], f = g.f, py = y - PZ;
  if (f.type === 'drop' || f.type === 'mtu'){
    pbAnim([{transform:'translateX(0)'}, {transform:'translateX(-5px)'}, {transform:'translateX(5px)'}, {transform:'translateX(-4px)'}, {transform:'translateX(3px)'}, {transform:'translateX(0)'}], 360);
    const pb = $('#pbody'), tk = DIR.tok; setTimeout(() => { if (pb && tk === DIR.tok) pb.classList.add('crack'); }, 260);
    shards(x, py, 9); ring(x, y, 'rx-bad'); fxText(x, py - 26, 'dx', '✕', 1700); retransEcho(k, g);
  } else if (f.type === 'ttl'){
    const el = $('#ptxt'), tk = DIR.tok; setTimeout(() => { if (tk === DIR.tok){ el.classList.add('ttl0'); tweenNum(el, 1, 0, 'TTL ', 480); } }, 120);
    ring(x, y, 'rx-bad'); icmpSpark(k);
  } else { ring(x, y, 'rx-bad'); fxText(x, py - 26, 'dx', g.f.short || '!', 1700); }
}
function onArrive(){
  if (app.page !== 'journey' || !scene) return;
  if (chrOn()){ const g = geom(), pos = nodePos(app.s, g); pktSettle(g, pos); if (g.f && app.s === g.F) dropFx(pos, g); else reactAt(pos, g); }
  changeLink();
}
function e_rchg(g, pos){
  $$('#map .node.rchg').forEach(n => n.classList.remove('rchg'));
  if (reduced && tagText(app.s)){ const n = $('#nd' + pos); if (n) n.classList.add('rchg'); }
}

/* ---------- 2. data in motion ---------- */
const TR = {on:false, raf:null, ps:[]};
function trafSync(){
  cancelAnimationFrame(TR.raf); TR.raf = null; const gr = $('#traf'), bt = $('#bTraffic'); if (bt) bt.classList.toggle('on', TR.on);
  if (!gr) return; gr.innerHTML = ''; TR.ps = [];
  if (!TR.on || !scene || app.view !== 'map' || app.page !== 'journey') return;
  const G = geom(), N = G.S.nodes, mx = scene.maxD || 1, big = ['router', 'tunnel', 'switch', 'lb'], med = ['nat', 'proxy'];
  for (let k = 0; k < N.length - 1; k++){
    if (G.f && G.kind === null && k >= G.F) continue;
    const a = scene.scr[k], b = scene.scr[k + 1], dm = Math.abs(N[k + 1].ms - N[k].ms) / mx;
    const isBig = big.includes(N[k].type) || big.includes(N[k + 1].type), isMed = med.includes(N[k].type) || med.includes(N[k + 1].type);
    const cnt = isBig ? 13 : isMed ? 9 : 6, jam = !!(G.f && (G.f.type === 'drop' || G.f.type === 'mtu') && k === G.F - 1);
    for (let i = 0; i < cnt; i++){ const c = SV('circle', {r:2, class:'tp' + (jam ? ' jam' : '')}, gr); TR.ps.push({c, a, b, ph:i / cnt, sp:.2 / (.45 + dm * 1.6), jam}); }
  }
  trafPlace(0); if (!reduced) TR.raf = requestAnimationFrame(trafLoop);
}
function trafPlace(t){
  TR.ps.forEach(p => { let u = (p.ph + t * p.sp * .5) % 1; if (p.jam) u = 1 - Math.pow(1 - u, 2.4); p.c.setAttribute('cx', (p.a[0] + (p.b[0] - p.a[0]) * u).toFixed(1)); p.c.setAttribute('cy', (p.a[1] + (p.b[1] - p.a[1]) * u - 3).toFixed(1)); });
}
function trafLoop(now){
  TR.raf = null; if (!TR.on || document.hidden || app.page !== 'journey' || app.view !== 'map') return;
  trafPlace(now / 1000 * app.speed); TR.raf = requestAnimationFrame(trafLoop);
}
const fdots = (items, a, b, ms, tok, ease) => new Promise(res => {
  const t0 = performance.now(), D = ms / app.speed, mxd = Math.max(...items.map(i => i.delay || 0));
  (function f(now){
    if (tok !== OV.tok){ res(false); return; }
    const el = now - t0; let done = true;
    items.forEach(it => { const k = Math.max(0, Math.min(1, (el - (it.delay || 0) / app.speed) / D)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; if (k < 1) done = false; const [x, y] = ovPt(a + (b - a) * e), dy = it.dy0 + (it.dy1 - it.dy0) * e; it.d.setAttribute('transform', `translate(${x.toFixed(1)},${(y + dy).toFixed(1)})`); });
    if (!done) requestAnimationFrame(f); else res(true);
  })(t0);
});
async function playFragments(){
  if (app.page !== 'journey' || app.view !== 'map'){ toast('Switch to the Map view'); return; }
  const G = geom(), S = G.S, N = S.nodes.length, dead = !!(G.f && G.kind === null), end = dead ? G.F : N - 1;
  stopPlay(); ovStop(); const tok = OV.tok, alive = () => tok === OV.tok;
  let nk = G.f && G.f.type === 'mtu' ? G.f.at : S.nodes.findIndex((n, i) => i > 0 && i < end && (n.type === 'tunnel' || (fwdState(S, null, i).outer || '') !== ''));
  if (nk < 1) nk = Math.max(1, Math.min(end - 1, Math.floor(end / 2)));
  const over = +((fwdState(S, null, nk).outer || '').match(/\+(\d+) B/) || [0, 0])[1], mtu = over ? 1500 - over : 1400, per = Math.floor((mtu - 20) / 8) * 8, n = Math.max(2, Math.ceil(1480 / per));
  const big = mkDot('1500 B', 'syn'); ovMsg(`A 1500-byte packet heads for the narrow link at ${S.nodes[nk].name} (MTU ${mtu}${over ? ', after ' + over + ' bytes of encapsulation' : ', illustrative'})`);
  if (!await fdots([{d:big, dy0:0, dy1:0}], 0, nk, 1500, tok)) return; big.remove();
  const df = !!(G.f && G.f.type === 'mtu');
  if (df){
    burst(nk); sfx('drop'); ovMsg(`Too big for MTU ${mtu} and Don't Fragment is set: dropped. The router should answer ICMP "fragmentation needed".`);
    await sleep3(3200); if (alive()) ovStop(); return;
  }
  ovMsg(`MTU ${mtu}: the router splits it into ${n} fragments. Each one travels on its own and every piece must arrive.`); sfx('rewrite');
  const fr = Array.from({length:n}, (_, i) => ({d:mkDot(`${i + 1}/${n}`, 'tls sm'), dy0:0, dy1:(i - (n - 1) / 2) * 11, delay:i * 140}));
  if (!await fdots(fr, nk, end, 2200, tok)) return; sfx('ack');
  ovMsg(`The far end holds the pieces until all ${n} arrive, then reassembles the packet. Lose one fragment and the whole packet is lost.`);
  await fdots(fr.map(f => ({d:f.d, dy0:f.dy1, dy1:0, delay:0})), end, end, 500, tok); fr.forEach(f => f.d.remove());
  const ok = mkDot('1500 B ✓', 'ack'); fdots([{d:ok, dy0:0, dy1:0}], end, end, 1, tok); sfx('done');
  await sleep3(2800); if (alive()) ovStop();
}
async function playTLS(){
  if (app.page !== 'journey' || app.view !== 'map'){ toast('Switch to the Map view'); return; }
  const G = geom(), b = G.S.base;
  if (!b || b.proto !== 'tcp' || view(0).st.dport !== 443){ toast('TLS applies to HTTPS journeys (TCP port 443)'); return; }
  stopPlay(); ovStop(); const tok = OV.tok, alive = () => tok === OV.tok, N = G.S.nodes.length, dead = !!(G.f && G.kind === null), end = dead ? G.F : N - 1;
  const leg = (label, cls, a, bb, ms) => { const d = mkDot(label, cls); return fdots([{d, dy0:0, dy1:0}], a, bb, ms, tok).then(r => { d.remove(); return r; }); };
  const mark = (k, c) => { const n = $('#nd' + k); if (n) n.classList.add(c); };
  ovMsg('TLS 1.3 · ClientHello: supported ciphers, a key share and the server name (SNI)'); sfx('syn');
  if (!await leg('ClientHello', 'tls', 0, end, 1500)) return;
  if (dead){ burst(end); sfx('drop'); ovMsg('The ClientHello never gets an answer: the path is broken before TLS can start.'); await sleep3(3000); if (alive()) ovStop(); return; }
  mark(end, 'rcv'); ovMsg('ServerHello: the server picks a cipher and sends its key share. Both sides can now derive keys.'); sfx('synack');
  if (!await leg('ServerHello', 'tls', end, 0, 1400)) return;
  ovMsg('Encrypted from here on: certificate, proof it owns the key, and Finished'); sfx('rewrite');
  if (!await leg('Cert + Finished', 'synack', end, 0, 1500)) return;
  mark(0, 'lock'); ovMsg('Client Finished: with TLS 1.3 this is one round trip, and the first request can ride along with it.'); sfx('ack');
  if (!await leg('Finished', 'ack', 0, end, 1400)) return;
  mark(0, 'lock'); mark(end, 'lock'); ovMsg('🔒 Secure channel up: everything after this point is encrypted'); sfx('done');
  await sleep3(2600); if (alive()) ovStop();
}
async function detective(){
  if (app.page !== 'journey'){ app.page = 'journey'; renderAll(false); }
  const G = geom(); if (!G.f){ toast('Pick a fault first (Fault menu), then Investigate'); return; }
  if (app.view !== 'map'){ app.view = 'map'; renderPanels(); updateMap(false); }
  stopPlay(); ovStop(); const tok = OV.tok, alive = () => tok === OV.tok, F = G.F, S = G.S;
  const d = mkDot('🔍', 'tls'); ovMsg('Walking the path hop by hop…');
  for (let k = 0; k <= F; k++){
    if (k > 0 && !await fdots([{d, dy0:0, dy1:0}], k - 1, k, 650, tok)) return; else if (k === 0) fdots([{d, dy0:0, dy1:0}], 0, 0, 1, tok);
    if (k < F){ const n = $('#nd' + k); if (n) n.classList.add('chk'); ovMsg(`${S.nodes[k].name}: forwards correctly ✓`); await sleep3(380); if (!alive()) return; }
  }
  const n = $('#nd' + F); if (n) n.classList.add('culprit'); burst(F); sfx('drop'); ovMsg(`Found it at ${S.nodes[F].name}: ${G.f.title}`);
  await sleep3(2200); if (!alive()) return; ovStop(); $$('#map .node.chk, #map .node.culprit').forEach(e => e.classList.remove('chk', 'culprit')); goto(F);
}

/* ---------- 3. camera and transitions ---------- */
function zoneWipe(pp, pos){
  if (!chrOn()) return; const a = scene.scr[pp], b = scene.scr[pos], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, z = $('#Z' + scene.zoneOf[pos]);
  const zc = z ? getComputedStyle(z).getPropertyValue('--zc') : '';
  const g = fxEl('g', {transform:`translate(${mx},${my})`, class:'zwipe', style:`--zc:${zc || 'var(--accent)'}`}, null, 1500);
  SV('rect', {x:-2, y:-46, width:4, height:84, rx:2, class:'zwbar'}, g); SV('ellipse', {rx:46, ry:24, class:'zwring'}, g);
}
function changeLink(){
  const svg = $('#lnk'); if (!svg) return; svg.innerHTML = '';
  if (reduced || app.view !== 'map' || app.itab !== 'passport' || app.page !== 'journey' || app.story) return;
  const row = $('#ibody .chg-item, #ibody .fr.chg, #ibody .fr.der'), pb = $('#pbody'); if (!row || !pb) return;
  const r = row.getBoundingClientRect(), p = pb.getBoundingClientRect(); if (!r.width || !p.width || r.top < 0 || r.bottom > innerHeight) return;
  const x1 = p.left + p.width / 2, y1 = p.top + p.height / 2, x2 = r.left, y2 = r.top + Math.min(18, r.height / 2), cx = (x1 + x2) / 2;
  SV('path', {d:`M${x1.toFixed(0)} ${y1.toFixed(0)} C${cx.toFixed(0)} ${y1.toFixed(0)},${cx.toFixed(0)} ${y2.toFixed(0)},${x2.toFixed(0)} ${y2.toFixed(0)}`, class:'lnkp', pathLength:1}, svg); SV('circle', {cx:x2, cy:y2, r:4, class:'lnkd'}, svg);
  svg.classList.remove('on'); void svg.getBoundingClientRect(); svg.classList.add('on'); row.classList.add('lk');
  clearTimeout(changeLink._t); changeLink._t = setTimeout(() => { svg.innerHTML = ''; svg.classList.remove('on'); row.classList.remove('lk'); }, 1700);
}
function morphSnap(){
  const m = $('#map'); if (reduced || !m || !m.firstChild || app.page !== 'journey' || app.view !== 'map') return null;
  const c = m.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); c.classList.add('morph-old'); $('#stage').appendChild(c); return c;
}
function morphRun(c){
  if (!c) return; const done = () => { if (c.parentNode) c.remove(); };
  if (!c.animate){ done(); return; }
  c.animate([{opacity:1, transform:'translateX(0)'}, {opacity:0, transform:'translateX(-48px)'}], {duration:MO.med, easing:'cubic-bezier(.4,0,1,1)', fill:'forwards'}).onfinish = done; setTimeout(done, 700);
  const iso = $('#map .iso'); if (iso && iso.animate) iso.animate([{opacity:0, transform:'translateX(48px)'}, {opacity:1, transform:'none'}], {duration:MO.slow, easing:'cubic-bezier(.22,1,.36,1)'});
}
function vt(fn){ if (reduced || !document.startViewTransition){ fn(); return; } try{ document.startViewTransition(fn); }catch(_){ fn(); } }

/* ---------- 4. teaching moments ---------- */
const watchVals = key => { const g = geom(); return Array.from({length:g.count}, (_, s) => { const o = view(s); return {s, v:o.pk.v[key], dir:o.info.dir}; }); };
function watchBar(){
  if (!app.watch) return ''; const F = FI(app.watch, view(app.s)), vs = watchVals(app.watch); let prev;
  return `<div class="wbar"><div class="wbh"><b>◎ Watching ${esc(F ? F.l : app.watch)}</b><button class="btn" data-w="">Stop</button></div><div class="wchips">${vs.map(x => { const ch = prev !== undefined && x.v !== prev; prev = x.v; return `<button class="wch ${ch ? 'chg' : ''} ${x.s === app.s ? 'cur' : ''} ${x.s > app.s ? 'fut' : ''} ${x.dir === 'r' ? 'r' : ''}" data-s="${x.s}" title="Step ${x.s + 1}">${esc(String(x.v === undefined ? '—' : x.v))}</button>`; }).join('')}</div></div>`;
}
function drawWatch(){
  const g = $('#watch'); if (!g || !scene) return; g.innerHTML = ''; if (!app.watch || app.view !== 'map') return;
  const G = geom(), pos = nodePos(app.s, G); let prev;
  for (let k = 0; k <= G.F; k++){
    const v = view(k).pk.v[app.watch], txt = String(v === undefined ? '—' : v), ch = prev !== undefined && v !== prev; prev = v;
    const [x, y] = scene.scr[k], w = txt.length * 5.6 + 12, on = k <= pos || app.s > G.F;
    const c = SV('g', {class:'wchip' + (ch ? ' chg' : '') + (on ? ' on' : '')}, g); SV('rect', {x:x - w / 2, y:y + 54, width:w, height:16, rx:3}, c); const t = SV('text', {x, y:y + 65.5}, c); t.textContent = txt;
  }
}
const RACE = {tok:0, key:''};
function raceStop(){ RACE.tok++; }
const tup = v => `${v.ipSrc}${v.sport ? ':' + v.sport : ''} → ${v.ipDst}${v.dport ? ':' + v.dport : ''}`;
function drawRace(){
  const g = geom(), el = $('#race'), key = [app.j, app.f, app.lang].join('|'); if (key === RACE.key && el.firstChild) return; RACE.key = key;
  const S = g.S, F = g.F; let h = `<div class="rhead"><h4>Request and reply, side by side</h4><button class="btn" id="raceGo">Replay</button></div><div class="lgrid rgrid" style="--n:${F + 1}"><div class="lc lh"></div>`;
  for (let i = 0; i <= F; i++) h += `<div class="lc lh" data-i="${i}"><b>${i + 1}</b><span>${esc(S.nodes[i].code)}</span></div>`;
  h += `<div class="lc ll"><span class="lay L3">→</span><small>Request</small></div>`;
  for (let i = 0; i <= F; i++) h += `<div class="lc rcell q" data-q="${i}" title="${esc(tup(view(i).pk.v))}"><span>${esc(tup(view(i).pk.v))}</span></div>`;
  h += `<div class="lc ll"><span class="lay L4">←</span><small>${g.kind === null ? 'No reply' : 'Reply'}</small></div>`;
  for (let i = 0; i <= F; i++){
    if (g.kind === null){ h += `<div class="lc rcell lost" data-r="${i}"><span>${i === F ? 'lost here' : '—'}</span></div>`; continue; }
    const v = view(2 * F + 1 - i).pk.v, nd = S.nodes[i];
    h += `<div class="lc rcell r" data-r="${i}" title="${esc(tup(v))}"><span>${esc(tup(v))}</span>${nd.nat ? '<em>↺ undoes the translation</em>' : ''}</div>`;
  }
  el.innerHTML = h + '</div><p class="hint rnote">Each reply cell is the request cell with its addresses swapped, except where a NAT or load balancer rewrote them on the way out and has to undo that on the way back.</p>';
  $('#raceGo').addEventListener('click', raceRun); raceRun();
}
async function raceRun(){
  const g = geom(), F = g.F; RACE.tok++; const tok = RACE.tok;
  $$('#race .rcell, #race .lh').forEach(e => e.classList.remove('on', 'past'));
  for (let t = 0; t <= F; t++){
    if (tok !== RACE.tok) return;
    $$('#race .q').forEach(e => { const i = +e.dataset.q; e.classList.toggle('on', i === t); e.classList.toggle('past', i < t); });
    $$('#race [data-r]').forEach(e => { const i = +e.dataset.r, at = F - t; e.classList.toggle('on', i === at); e.classList.toggle('past', i > at); });
    $$('#race .lh[data-i]').forEach(e => e.classList.toggle('on', +e.dataset.i === t));
    await new Promise(r => setTimeout(r, reduced ? 0 : 650 / app.speed));
  }
  if (tok === RACE.tok) $$('#race .rcell').forEach(e => { e.classList.remove('on'); e.classList.add('past'); });
}
const CMP = {tok:0, key:'', b:null, raf:null, done:false};
const COMPARE_NOTE = {web:'TCP handshake plus TLS 1.3: 2 round trips before the first request.', quic:'QUIC merges transport and TLS: 1 round trip (0-RTT when resuming).'};
function cmpStop(){ CMP.tok++; cancelAnimationFrame(CMP.raf); }
function pathFor(S, f){
  const N = S.nodes, F = f ? f.at : N.length - 1, kind = !f ? 'normal' : f.type === 'ttl' ? 'icmp' : f.type === 'l7' ? 'normal' : null, cnt = kind ? 2 * (F + 1) : F + 1;
  return {F, kind, steps:Array.from({length:cnt}, (_, s) => { const j = s <= F ? s : 2 * F + 1 - s; return {pos:j, ms:s <= F ? N[j].ms : N[F].ms * 2 - N[j].ms}; }), n:N.length};
}
function pathPos(P, m){
  const st = P.steps; if (m >= st[st.length - 1].ms) return st[st.length - 1].pos;
  for (let i = 0; i < st.length - 1; i++){ if (m >= st[i].ms && m < st[i + 1].ms){ const d = st[i + 1].ms - st[i].ms; return st[i].pos + (st[i + 1].pos - st[i].pos) * (d ? (m - st[i].ms) / d : 1); } }
  return st[0].pos;
}
function cmpDefault(){ const J = SC[app.j]; return app.j === 'web' ? 'j:quic' : app.j === 'quic' ? 'j:web' : J.faults[0] ? 'f:' + J.faults[0].id : 'j:dns'; }
function cmpRows(){
  const a = SC[app.j], fa = app.f === 'none' ? null : a.faults.find(f => f.id === app.f) || null; let b = a, fb = null, lb = '';
  if (CMP.b && CMP.b.startsWith('j:') && SC[CMP.b.slice(2)]){ b = SC[CMP.b.slice(2)]; lb = b.short; }
  else { const id = CMP.b && CMP.b.slice(2); fb = a.faults.find(f => f.id === id) || a.faults[0] || null; lb = fb ? 'With fault: ' + fb.label : 'Healthy'; }
  return [{S:a, f:fa, label:a.short + (fa ? ' · ' + fa.label : ' · healthy'), id:app.j}, {S:b, f:fb, label:lb, id:b === a ? app.j : CMP.b.slice(2)}];
}
function drawCompare(){
  const el = $('#compare'); if (!CMP.b || (CMP.b.startsWith('f:') && !SC[app.j].faults.some(f => f.id === CMP.b.slice(2))) || (CMP.b.startsWith('j:') && !SC[CMP.b.slice(2)])) CMP.b = cmpDefault();
  const key = [app.j, app.f, CMP.b, app.lang].join('|'); if (key === CMP.key && el.firstChild) return; CMP.key = key; cmpStop();
  const rows = cmpRows(), opts = Object.keys(SC).filter(k => k !== 'pcap' && k !== app.j).map(k => `<option value="j:${k}" ${CMP.b === 'j:' + k ? 'selected' : ''}>${esc(SC[k].short)}</option>`).join('')
    + SC[app.j].faults.map(f => `<option value="f:${f.id}" ${CMP.b === 'f:' + f.id ? 'selected' : ''}>Same journey, fault: ${esc(f.label)}</option>`).join('');
  let h = `<div class="rhead"><h4>Compare</h4><label>Against <select id="cmpSel">${opts}</select></label><button class="btn" id="cmpGo">Replay</button></div>`;
  rows.forEach((r, i) => {
    const P = pathFor(r.S, r.f); r.P = P; const tot = P.steps[P.steps.length - 1].ms;
    h += `<div class="crow" data-i="${i}"><div class="ct"><b>${esc(r.label)}</b><span class="cms" data-ms="${i}">0 ms</span></div><div class="ctrack">${r.S.nodes.map((n, k) => `<i class="cst ${r.f && k === P.F ? 'bad' : ''}" style="left:${(k / (P.n - 1) * 100).toFixed(2)}%" title="${esc(n.name)}"><u>${esc(n.code)}</u></i>`).join('')}<b class="cmk" data-mk="${i}" style="left:0"></b></div><div class="csum" data-sum="${i}"></div></div>`;
  });
  CMP.rows = rows; el.innerHTML = h + '<p class="hint rnote" id="cmpNote"></p>';
  $('#cmpSel').addEventListener('change', e => { CMP.b = e.target.value; CMP.key = ''; drawCompare(); });
  $('#cmpGo').addEventListener('click', cmpRun); cmpRun();
}
function cmpSummary(r){
  const P = r.P, last = P.steps[P.steps.length - 1].ms, hops = P.F, out = [];
  out.push(r.f && P.kind === null ? `Lost at ${r.S.nodes[P.F].name} after ${hops} hops` : `${hops} hops, ${(last).toFixed(0)} ms round trip`);
  if (COMPARE_NOTE[r.id] && !r.f) out.push(COMPARE_NOTE[r.id]); return out.join(' · ');
}
function cmpRun(){
  cmpStop(); const tok = CMP.tok, rows = CMP.rows, T = Math.max(1, ...rows.map(r => r.P.steps[r.P.steps.length - 1].ms)), D = reduced ? 1 : 6500 / app.speed, t0 = performance.now();
  $$('#compare [data-sum]').forEach(e => { e.textContent = ''; }); const note = $('#cmpNote'); if (note) note.textContent = '';
  (function f(now){
    if (tok !== CMP.tok) return; const k = Math.min(1, (now - t0) / D), m = k * T;
    rows.forEach((r, i) => { const x = pathPos(r.P, m) / (r.P.n - 1) * 100, mk = $(`[data-mk="${i}"]`), ms = $(`[data-ms="${i}"]`); if (mk) mk.style.left = x.toFixed(2) + '%'; if (ms) ms.textContent = Math.min(m, r.P.steps[r.P.steps.length - 1].ms).toFixed(0) + ' ms'; });
    if (k < 1) CMP.raf = requestAnimationFrame(f);
    else { rows.forEach((r, i) => { const s = $(`[data-sum="${i}"]`); if (s) s.textContent = cmpSummary(r); });
      const [a, b] = rows, ta = a.P.steps[a.P.steps.length - 1].ms, tb = b.P.steps[b.P.steps.length - 1].ms;
      if (note) note.textContent = Math.abs(ta - tb) < 1 ? 'Both paths take the same time here. The difference is in what happens along the way.' : `${ta < tb ? 'Top' : 'Bottom'} row finishes first, ${Math.abs(ta - tb).toFixed(0)} ms ahead.`; CMP.done = true; }
  })(t0);
}

/* ---------- 5. polish ---------- */
function rollNum(el, to, suf){
  if (!el) return; const from = parseInt(el.textContent) || 0;
  if (reduced || from === to){ el.textContent = to + suf; return; }
  const t0 = performance.now(); el._rn = t0;
  (function f(now){ if (el._rn !== t0) return; const k = Math.min(1, (now - t0) / 500); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(f); })(t0);
}
const IND = {l:0, w:0};
function moveInd(){
  const bar = $('#itabs'), on = bar && $('#itabs button.on'); if (!on || !on.offsetWidth) return;
  let ind = $('#itInd'); if (!ind){ ind = document.createElement('i'); ind.id = 'itInd'; bar.appendChild(ind); }
  const l = on.offsetLeft, w = on.offsetWidth; if (!IND.w){ IND.l = l; IND.w = w; }
  ind.style.left = IND.l + 'px'; ind.style.width = IND.w + 'px';
  requestAnimationFrame(() => requestAnimationFrame(() => { ind.style.left = l + 'px'; ind.style.width = w + 'px'; IND.l = l; IND.w = w; }));
}
function introBuild(){
  const m = $('#map'); if (reduced || !m || !scene) return; m.classList.add('building');
  setTimeout(() => m.classList.remove('building'), 1500 + scene.scr.length * 110);
}

/* ---------- record the journey as WebM ---------- */
const REC_PROPS = ['fill', 'stroke', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-anchor', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'display', 'visibility'];
function svgFrame(w, h){
  const src = $('#map'), c = src.cloneNode(true), A = [src, ...src.querySelectorAll('*')], B = [c, ...c.querySelectorAll('*')];
  A.forEach((e, i) => { const cs = getComputedStyle(e); let s = ''; REC_PROPS.forEach(p => { const v = cs.getPropertyValue(p); if (v) s += p + ':' + v.replace(/"/g, "'") + ';'; }); B[i].setAttribute('style', s); B[i].removeAttribute('class'); B[i].removeAttribute('id'); });
  c.setAttribute('xmlns', NS); c.setAttribute('width', w); c.setAttribute('height', h); c.removeAttribute('style');
  return new XMLSerializer().serializeToString(c);
}
async function recordJourney(){
  if (app.page !== 'journey' || app.view !== 'map'){ toast('Switch to the Map view to record'); return; }
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream){ toast('Recording is not supported in this browser'); return; }
  const btn = $('#bRec'); if (btn.classList.contains('on')) return; btn.classList.add('on'); btn.textContent = 'Recording…';
  const W = 960, H = 540, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'), stream = cv.captureStream(12), chunks = [];
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)); const rec = new MediaRecorder(stream, mime ? {mimeType:mime} : {});
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() || '#151a29', fin = new Promise(r => { rec.onstop = r; });
  stopPlay(); ovStop(); const wasZoom = app.zoom; app.zoom = 'fit'; app.s = 0; app.t = 0; renderAll(false); rec.start(); startPlay();
  let frames = 0, alive = true; const T0 = performance.now();
  while (alive && performance.now() - T0 < 90000){
    const img = new Image(); const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgFrame(W, H));
    await new Promise(r => { img.onload = r; img.onerror = r; img.src = url; });
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H); frames++;
    ctx.fillStyle = 'rgba(128,128,128,.7)'; ctx.font = '12px sans-serif'; ctx.fillText('hopbyhop.eknathalabs.com', 12, H - 12);
    await new Promise(r => setTimeout(r, 60)); alive = app.playing || app.t !== app.s;
  }
  await new Promise(r => setTimeout(r, 400)); rec.stop(); await fin; app.zoom = wasZoom; renderAll(false);
  const blob = new Blob(chunks, {type:'video/webm'}), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hopbyhop-${app.j}.webm`; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 1500);
  btn.classList.remove('on'); btn.textContent = 'Record'; REC.last = {size:blob.size, frames}; toast('Saved ' + a.download);
}
const REC = {last:null};

function bindFx3(){
  $('#bTraffic').addEventListener('click', () => { TR.on = !TR.on; trafSync(); });
  $('#bTls').addEventListener('click', playTLS); $('#bFrag').addEventListener('click', playFragments); $('#bDetect').addEventListener('click', detective); $('#bRec').addEventListener('click', recordJourney);
  document.addEventListener('click', e => {
    const w = e.target.closest('[data-w]');
    if (w && w.closest('#ibody')){ const k = w.dataset.w; app.watch = (!k || app.watch === k) ? null : k; drawInspector(); drawWatch(); e.stopPropagation(); return; }
    const c = e.target.closest('.wch'); if (c){ stopPlay(); goto(+c.dataset.s); }
  }, true);
  document.addEventListener('visibilitychange', () => trafSync());
}
