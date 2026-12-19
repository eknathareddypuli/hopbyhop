"use strict";
/* ================= labs2.js (v6): DNS resolution, TLS certificates, OSPF, CIDR, QoS =================
   Same rule as labs.js: a pure logic function decides, the animation only draws what it decided. */
LABS.push(['dns', 'DNS walk', 'Root, TLD, authoritative, cache'], ['tls', 'TLS certificate', 'Why a browser trusts or refuses'], ['ospf', 'OSPF', 'Link failure and shortest path'], ['cidr', 'CIDR and subnets', 'Bits, masks and splitting'], ['qos', 'QoS queues', 'Priority, fairness and drops']);
const LABX = {dns:labDns, tls:labTls, ospf:labOspf, cidr:labCidr, qos:labQos};
const esc2 = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));

/* ---------- DNS resolution ---------- */
const DNSZ = {'example.com':{ip:'93.184.216.34', ns:'a.iana-servers.net', ttl:300}, 'example.org':{ip:'93.184.216.35', ns:'a.iana-servers.net', ttl:300}, 'shop.example.co.uk':{ip:'203.0.113.80', ns:'ns1.example.co.uk', ttl:60}};
const DNSTLD = {com:'a.gtld-servers.net', org:'a0.org.afilias-nst.info', uk:'nsa.nic.uk'};
function dnsResolve(name, cache, now){
  const steps = [], hit = cache[name];
  if (hit && hit.exp > now) return {steps:[{f:'stub', t:'rec', q:`${name} A?`, a:`cached answer ${hit.ip} (TTL left ${Math.round(hit.exp - now)} s)`, kind:'cache'}], ip:hit.ip, cached:true};
  const zone = Object.keys(DNSZ).find(z => name === z || name.endsWith('.' + z)), tld = name.split('.').pop();
  steps.push({f:'stub', t:'rec', q:`${name} A?`, a:'', kind:'ask'});
  if (!zone){ steps.push({f:'rec', t:'root', q:`${name} A?`, a:'refer to .' + tld, kind:'ask'}, {f:'root', t:'rec', q:'', a:'NXDOMAIN', kind:'bad'}, {f:'rec', t:'stub', q:'', a:'NXDOMAIN (the name does not exist)', kind:'bad'}); return {steps, ip:null, cached:false};}
  const z = DNSZ[zone];
  steps.push({f:'rec', t:'root', q:`${name} A?`, a:`I do not know, ask the .${tld} servers: ${DNSTLD[tld]}`, kind:'ref'},
    {f:'rec', t:'tld', q:`${name} A?`, a:`I do not know, ask the zone servers: ${z.ns}`, kind:'ref'},
    {f:'rec', t:'auth', q:`${name} A?`, a:`${name} ${z.ttl} IN A ${z.ip}`, kind:'ans'},
    {f:'rec', t:'stub', q:'', a:`${z.ip} (cached for ${z.ttl} s)`, kind:'ans'});
  cache[name] = {ip:z.ip, exp:now + z.ttl}; return {steps, ip:z.ip, cached:false};
}
const DNSS = {cache:{}, clock:0, busy:false};
const DNS_XY = {stub:[60, 135, 'Your laptop'], rec:[190, 135, 'Resolver'], root:[340, 40, 'Root'], tld:[480, 135, 'TLD'], auth:[340, 230, 'Authoritative']};
function labDns(){
  const b = $('#labbody'); DNSS.cache = {}; DNSS.clock = 0;
  b.innerHTML = `<div class="labctl"><label>Name <select id="dnN">${[...Object.keys(DNSZ), 'nothere.example.com'].map(n => `<option>${n}</option>`).join('')}</select></label><button class="btn" id="dnGo">Resolve</button><button class="btn" id="dnWait">Wait 60 s</button><button class="btn" id="dnFlush">Flush cache</button></div>
    <svg id="dnSvg" class="labchart" viewBox="0 0 560 270" role="img" aria-label="DNS resolution path"></svg><div class="mactbl"><h4>Conversation</h4><table id="dnLog"></table></div><p class="hint" id="dnNote">Press Resolve. The resolver does the legwork: root points to the TLD, the TLD points to the zone's servers, and they answer. The result is cached for its TTL.</p>`;
  dnsDraw(); $('#dnGo').addEventListener('click', dnsRun); $('#dnFlush').addEventListener('click', () => { labStop(); DNSS.cache = {}; $('#dnNote').textContent = 'Cache flushed. The next lookup walks the whole tree again.'; dnsDraw(); });
  $('#dnWait').addEventListener('click', () => { DNSS.clock += 60; $('#dnNote').textContent = `Clock advanced to +${DNSS.clock} s. Anything whose TTL ran out must be asked again.`; dnsDraw(); });
}
function dnsDraw(hot){
  let h = ''; [['stub', 'rec'], ['rec', 'root'], ['rec', 'tld'], ['rec', 'auth']].forEach(([a, c]) => { h += `<line x1="${DNS_XY[a][0]}" y1="${DNS_XY[a][1]}" x2="${DNS_XY[c][0]}" y2="${DNS_XY[c][1]}" class="ml ${hot && ((hot.f === a && hot.t === c) || (hot.f === c && hot.t === a)) ? 'hot' : ''}"/>`; });
  Object.entries(DNS_XY).forEach(([k, [x, y, l]]) => { const c = DNSS.cache && k === 'rec' ? Object.keys(DNSS.cache).filter(n => DNSS.cache[n].exp > DNSS.clock).length : 0; h += `<g class="mh ${hot && hot.t === k ? 'ok' : ''}"><rect x="${x - 50}" y="${y - 22}" width="100" height="44" rx="6"/><text x="${x}" y="${y - 3}" class="gt c b">${l}</text><text x="${x}" y="${y + 12}" class="gt c s">${k === 'rec' ? c + ' cached' : ''}</text></g>`; });
  $('#dnSvg').innerHTML = h + '<g id="dnDots"></g>';
}
async function dnsRun(){
  labStop(); const tok = LAB.tok, name = $('#dnN').value, r = dnsResolve(name, DNSS.cache, DNSS.clock); const log = $('#dnLog'); log.innerHTML = '<tr><th>From → to</th><th>Message</th></tr>'; dnsDraw();
  for (const s of r.steps){
    if (tok !== LAB.tok) return; const a = DNS_XY[s.f], c = DNS_XY[s.t]; dnsDraw(s);
    if (s.f !== s.t && !(s.kind === 'cache')){ const g = $('#dnDots'), d = SV('g', {}, g); SV('circle', {r:7, class:'md'}, d); if (!await tween2(480, u => d.setAttribute('transform', `translate(${a[0] + (c[0] - a[0]) * u},${a[1] + (c[1] - a[1]) * u})`), tok)) return; }
    log.insertAdjacentHTML('beforeend', `<tr class="${s.kind === 'ans' || s.kind === 'cache' ? 'new' : ''}"><td>${DNS_XY[s.f][2]} → ${DNS_XY[s.t][2]}</td><td>${esc2(s.q ? s.q + (s.a ? ' · ' : '') : '')}${esc2(s.a)}</td></tr>`); await labWait(260);
  }
  if (tok !== LAB.tok) return; dnsDraw(); $('#dnNote').textContent = r.cached ? 'Answered from the resolver cache: one step, no queries to the internet. This is why DNS is fast and why a stale record outlives a change until the TTL expires.' : r.ip ? `Resolved in ${r.steps.length - 1} steps. Try Resolve again to see the cache answer instantly, or Wait 60 s and then resolve shop.example.co.uk (TTL 60).` : 'The root said the name is not delegated, so the resolver returned NXDOMAIN. Negative answers are cached too.';
}

/* ---------- TLS certificates ---------- */
function certCheck(chain, host, now, trusted, revoked){
  const out = chain.map(c => ({name:c.cn, ok:true, why:''}));
  const bad = (i, why) => { if (out[i].ok){ out[i].ok = false; out[i].why = why; } };
  if (chain.length === 1 && chain[0].issuer === chain[0].cn && !trusted.includes(chain[0].cn)) bad(0, 'self-signed: nobody you trust vouches for it');
  chain.forEach((c, i) => {
    if (now < c.from) bad(i, 'not valid yet'); if (now > c.to) bad(i, 'expired');
    if (revoked.includes(c.serial)) bad(i, 'revoked by its issuer');
    if (i === 0 && !c.san.some(s => s === host || (s.startsWith('*.') && host.split('.').slice(1).join('.') === s.slice(2)))) bad(0, `name mismatch: certificate is for ${c.san.join(', ')}, not ${host}`);
    if (i + 1 < chain.length && chain[i + 1].cn !== c.issuer) bad(i, 'issuer does not match the next certificate in the chain');
  });
  const top = chain[chain.length - 1]; if (!(chain.length === 1 && top.issuer === top.cn) && !trusted.includes(top.issuer) && !trusted.includes(top.cn)) bad(chain.length - 1, `missing intermediate: nothing links ${top.cn} to a trusted root`);
  return {ok:out.every(x => x.ok), chain:out};
}
const TLSNOW = 20; // days, an arbitrary clock
const TLSC = {
  good:{t:'Valid certificate', host:'shop.example.com', ch:[{cn:'shop.example.com', issuer:'Example Issuing CA', from:0, to:90, san:['shop.example.com'], serial:'01'}, {cn:'Example Issuing CA', issuer:'Example Root CA', from:-400, to:900, san:[], serial:'02'}]},
  expired:{t:'Expired', host:'shop.example.com', ch:[{cn:'shop.example.com', issuer:'Example Issuing CA', from:-120, to:-5, san:['shop.example.com'], serial:'03'}, {cn:'Example Issuing CA', issuer:'Example Root CA', from:-400, to:900, san:[], serial:'02'}]},
  name:{t:'Wrong hostname', host:'shop.example.com', ch:[{cn:'www.example.com', issuer:'Example Issuing CA', from:0, to:90, san:['www.example.com'], serial:'04'}, {cn:'Example Issuing CA', issuer:'Example Root CA', from:-400, to:900, san:[], serial:'02'}]},
  self:{t:'Self-signed', host:'shop.example.com', ch:[{cn:'shop.example.com', issuer:'shop.example.com', from:0, to:365, san:['shop.example.com'], serial:'05'}]},
  chain:{t:'Server forgot the intermediate', host:'shop.example.com', ch:[{cn:'shop.example.com', issuer:'Example Issuing CA', from:0, to:90, san:['shop.example.com'], serial:'06'}]},
  revoked:{t:'Revoked', host:'shop.example.com', ch:[{cn:'shop.example.com', issuer:'Example Issuing CA', from:0, to:90, san:['shop.example.com'], serial:'66'}, {cn:'Example Issuing CA', issuer:'Example Root CA', from:-400, to:900, san:[], serial:'02'}]},
  wild:{t:'Wildcard certificate (valid)', host:'shop.example.com', ch:[{cn:'*.example.com', issuer:'Example Issuing CA', from:0, to:90, san:['*.example.com'], serial:'07'}, {cn:'Example Issuing CA', issuer:'Example Root CA', from:-400, to:900, san:[], serial:'02'}]}
};
const TLSR = ['Example Root CA'], TLSREV = ['66'], TLSS = {k:'good'};
function labTls(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl">${Object.entries(TLSC).map(([k, v]) => `<button class="btn ${TLSS.k === k ? 'on' : ''}" data-tc="${k}">${v.t}</button>`).join('')}</div><svg id="tlSvg" class="labchart" viewBox="0 0 640 250" role="img" aria-label="Certificate chain"></svg><div class="labread" id="tlRead"></div><p class="hint" id="tlNote"></p>`;
  b.querySelectorAll('[data-tc]').forEach(e => e.addEventListener('click', () => { TLSS.k = e.dataset.tc; b.querySelectorAll('[data-tc]').forEach(x => x.classList.toggle('on', x === e)); tlsRun(); })); tlsRun();
}
async function tlsRun(){
  labStop(); const tok = LAB.tok, sc = TLSC[TLSS.k], res = certCheck(sc.ch, sc.host, TLSNOW, TLSR, TLSREV), n = sc.ch.length + 1; const full = [...res.chain, {name:'Example Root CA', ok:true, why:'', root:true}];
  const draw = (upto, fail) => { let h = `<text x="320" y="20" class="gt c b">Browser connects to ${sc.host}</text>`; full.forEach((c, i) => { const y = 38 + i * 70, shown = i < upto, bad = shown && !c.ok; h += `<g class="mh ${shown ? (bad ? 'bad' : 'ok') : ''}"><rect x="180" y="${y}" width="280" height="52" rx="8"/><text x="320" y="${y + 22}" class="gt c b">${esc2(c.name)}</text><text x="320" y="${y + 38}" class="gt c s">${c.root ? 'trusted root in your browser' : i === 0 ? 'leaf certificate' : 'intermediate'}${shown ? (bad ? ' · ✗' : ' · ✓') : ''}</text></g>`; if (i < full.length - 1) h += `<path d="M320 ${y + 52} L320 ${y + 70}" class="ml ${shown ? '' : 'dim'}"/>`; }); $('#tlSvg').innerHTML = h; };
  draw(0); $('#tlRead').textContent = 'Checking the chain from the leaf up…'; $('#tlNote').textContent = '';
  for (let i = 1; i <= full.length; i++){ await labWait(520); if (tok !== LAB.tok) return; draw(i); }
  const first = res.chain.find(c => !c.ok);
  $('#tlRead').innerHTML = res.ok ? '<b class="okc">✓ Trusted.</b> Every certificate is in date, names match, each one is signed by the next, and the chain ends at a root the browser already trusts.' : `<b class="bad">✗ Refused.</b> ${esc2(first.name)}: ${esc2(first.why)}.`;
  $('#tlNote').textContent = ({good:'The browser walks the chain from the leaf to a trusted root. No signature, date or name check may fail.', expired:'Expiry is the most common outage in practice. Automate renewals and alert 30 days ahead.', name:'The certificate is valid but for a different name. A browser must refuse it, otherwise anyone could present any certificate.', self:'Anyone can mint a self-signed certificate, so it proves nothing about identity. Fine for a lab, never for the public web.', chain:'Browsers cache intermediates, so this works on some devices and fails on others. Always serve the full chain.', revoked:'The issuer withdrew the certificate (for example after a key leak). Clients find out through OCSP or CRLs.', wild:'A wildcard covers one label: shop.example.com matches *.example.com, but a.b.example.com would not.'})[TLSS.k];
}

/* ---------- OSPF shortest path ---------- */
const OSN = {A:[70, 135], B:[200, 50], C:[200, 220], D:[360, 50], E:[360, 220], F:[500, 135]};
const OSE0 = [['A', 'B', 10], ['A', 'C', 10], ['B', 'D', 10], ['C', 'E', 10], ['D', 'F', 10], ['E', 'F', 10], ['B', 'C', 5], ['D', 'E', 30]];
function spfFrames(edges, src){
  const nodes = [...new Set(edges.flatMap(e => [e[0], e[1]]))], dist = {}, prev = {}, done = new Set(), frames = []; nodes.forEach(n => { dist[n] = Infinity; }); dist[src] = 0;
  while (done.size < nodes.length){
    let u = null; nodes.forEach(n => { if (!done.has(n) && dist[n] < Infinity && (u === null || dist[n] < dist[u])) u = n; }); if (u === null) break; done.add(u);
    edges.forEach(([a, c, w]) => { const v = a === u ? c : c === u ? a : null; if (v && !done.has(v) && dist[u] + w < dist[v]){ dist[v] = dist[u] + w; prev[v] = u; } });
    frames.push({u, dist:{...dist}, prev:{...prev}, done:[...done]});
  }
  return frames;
}
const OSS = {down:new Set(), cost:{}};
function osEdges(){ return OSE0.filter(e => !OSS.down.has(e[0] + e[1])).map(e => [e[0], e[1], OSS.cost[e[0] + e[1]] || e[2]]); }
function labOspf(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><span class="hint">Click a link to fail or restore it. Source router: A.</span><button class="btn" id="osReset">Reset</button></div><svg id="osSvg" class="labchart" viewBox="0 0 560 270" role="img" aria-label="OSPF network"></svg><table class="bgt" id="osTable"></table><p class="hint" id="osNote">Every router floods its links and costs to all the others. Each then runs Dijkstra on the same map and picks the cheapest path to every destination.</p>`;
  osDraw(spfFrames(osEdges(), 'A').pop(), null); $('#osReset').addEventListener('click', () => { OSS.down.clear(); OSS.cost = {}; osPlay(); });
  $('#osSvg').addEventListener('click', e => { const t = e.target.closest('[data-e]'); if (t){ const k = t.dataset.e; OSS.down.has(k) ? OSS.down.delete(k) : OSS.down.add(k); osPlay(); } });
}
function osPathEdges(fr){ const s = new Set(); Object.keys(fr.prev).forEach(v => s.add([v, fr.prev[v]].sort().join(''))); return s; }
function osDraw(fr, hot){
  const used = osPathEdges(fr); let h = '';
  OSE0.forEach(([a, c, w]) => { const k = a + c, [x1, y1] = OSN[a], [x2, y2] = OSN[c], dn = OSS.down.has(k), mx = (x1 + x2) / 2, my = (y1 + y2) / 2; h += `<g data-e="${k}" class="oe ${dn ? 'dn' : ''}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bl ${used.has([a, c].sort().join('')) && !dn ? 'use' : ''}"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="16"/><text x="${mx}" y="${my - 6}" class="gt c b">${dn ? '✗' : (OSS.cost[k] || w)}</text></g>`; });
  Object.entries(OSN).forEach(([n, [x, y]]) => { const dn = fr.dist[n] === Infinity; h += `<g class="bn ${n === 'A' ? 'sa' : fr.done.includes(n) ? 'sb' : 'none'} ${hot === n ? 'chg' : ''}"><circle cx="${x}" cy="${y}" r="19"/><text x="${x}" y="${y + 4}" class="gt c b">${n}</text><text x="${x}" y="${y + 33}" class="gt c s">${dn ? '∞' : fr.dist[n]}</text></g>`; });
  $('#osSvg').innerHTML = h;
  $('#osTable').innerHTML = '<tr><th>Destination</th><th>Cost</th><th>Path from A</th></tr>' + Object.keys(OSN).filter(n => n !== 'A').map(n => { let p = [n]; while (fr.prev[p[0]]) p.unshift(fr.prev[p[0]]); return `<tr><td>${n}</td><td class="${fr.dist[n] === Infinity ? 'bad' : 'ok'}">${fr.dist[n] === Infinity ? 'unreachable' : fr.dist[n]}</td><td>${fr.dist[n] === Infinity ? 'no route' : p.join(' → ')}</td></tr>`; }).join('');
}
async function osPlay(){
  labStop(); const tok = LAB.tok, frames = spfFrames(osEdges(), 'A'); $('#osNote').textContent = 'Link state changed: a new advertisement floods the area, then every router re-runs the shortest-path calculation.';
  for (let i = 0; i < frames.length; i++){ if (tok !== LAB.tok) return; osDraw(frames[i], frames[i].u); await labWait(520); }
  if (tok !== LAB.tok) return; const last = frames[frames.length - 1], un = Object.keys(OSN).filter(n => last.dist[n] === Infinity); osDraw(last, null);
  $('#osNote').textContent = un.length ? `${un.join(', ')} can no longer be reached: the failure partitioned the network.` : `Converged. Cost to F is ${last.dist.F}. Fail a link on the highlighted path and watch traffic move to the next best route.`;
}

/* ---------- CIDR and subnets ---------- */
function ip2n(s){ const p = s.trim().split('.').map(Number); return p.length === 4 && p.every(x => x >= 0 && x <= 255 && Number.isInteger(x)) ? ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0 : null; }
function n2ip(n){ return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
function cidrInfo(s){
  const m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(s); if (!m) return null; const a = ip2n(m[1]), p = +m[2]; if (a === null || p > 32) return null;
  const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0, net = (a & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0, tot = Math.pow(2, 32 - p);
  return {ip:a, prefix:p, mask:n2ip(mask), wild:n2ip(~mask >>> 0), net:n2ip(net), bc:n2ip(bc), first:p >= 31 ? n2ip(net) : n2ip(net + 1), last:p >= 31 ? n2ip(bc) : n2ip(bc - 1), total:tot, hosts:p === 32 ? 1 : p === 31 ? 2 : tot - 2, netN:net};
}
function cidrSplit(s, np){ const c = cidrInfo(s); if (!c || np < c.prefix || np > 30 || np - c.prefix > 6) return []; const step = Math.pow(2, 32 - np), out = []; for (let i = 0; i < Math.pow(2, np - c.prefix); i++) out.push(n2ip(c.netN + i * step) + '/' + np); return out; }
const CIDRS = {v:'10.20.30.77/24'};
function labCidr(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><label>Address/prefix <input id="cdIn" value="${CIDRS.v}" size="18" spellcheck="false"></label><label>Prefix <b id="cdPV"></b><input type="range" id="cdP" min="8" max="32"></label><label>Split into /<input type="number" id="cdS" min="9" max="30" value="26" style="width:56px"></label></div>
    <div class="strip bits" id="cdBits"></div><div class="labread" id="cdRead"></div><div class="mactbl"><table id="cdTbl"></table></div><p class="hint" id="cdNote"></p>`;
  const run = src => { let v = $('#cdIn').value; if (src === 'p') v = v.split('/')[0] + '/' + $('#cdP').value; const c = cidrInfo(v); CIDRS.v = v; if (src === 'p') $('#cdIn').value = v; if (!c){ $('#cdRead').innerHTML = '<b class="bad">Not a valid IPv4 address/prefix.</b>'; $('#cdBits').innerHTML = ''; $('#cdTbl').innerHTML = ''; return; } $('#cdP').value = c.prefix; $('#cdPV').textContent = '/' + c.prefix; cidrDraw(c); };
  $('#cdIn').addEventListener('input', () => run('i')); $('#cdP').addEventListener('input', () => run('p')); $('#cdS').addEventListener('input', () => run('i')); run('i');
}
function cidrDraw(c){
  const bin = (c.ip >>> 0).toString(2).padStart(32, '0'); let h = ''; for (let i = 0; i < 32; i++) h += `<i class="${i < c.prefix ? 'ack' : 'fly'}${i % 8 === 7 ? ' oct' : ''}" title="bit ${i + 1}">${bin[i]}</i>`; $('#cdBits').innerHTML = h;
  $('#cdRead').innerHTML = `<b>${c.net}/${c.prefix}</b> · mask ${c.mask} · <b>${c.hosts.toLocaleString()}</b> usable addresses · green bits are the network, amber bits are the host part`;
  const sp = cidrSplit(CIDRS.v, +$('#cdS').value);
  $('#cdTbl').innerHTML = `<tr><th>Item</th><th>Value</th></tr><tr><td>Network</td><td>${c.net}</td></tr><tr><td>First usable</td><td>${c.first}</td></tr><tr><td>Last usable</td><td>${c.last}</td></tr><tr><td>Broadcast</td><td>${c.bc}</td></tr><tr><td>Wildcard</td><td>${c.wild}</td></tr><tr><td>Split /${$('#cdS').value}</td><td>${sp.length ? sp.length + ' subnets: ' + sp.slice(0, 8).join(', ') + (sp.length > 8 ? ' …' : '') : 'choose a longer prefix than ' + c.prefix + ' (at most 6 bits longer)'}</td></tr>`;
  $('#cdNote').textContent = c.prefix >= 31 ? '/31 (point-to-point) and /32 (single host) have no separate network or broadcast address.' : 'Each extra prefix bit halves the addresses: the first host bit that moves to the network side splits the block in two.';
}

/* ---------- QoS queues ---------- */
function qosSim(o){
  const cls = [{n:'Voice', pr:0, w:4, rate:o.voice}, {n:'Video', pr:1, w:3, rate:o.video}, {n:'Bulk', pr:2, w:1, rate:o.bulk}], q = cls.map(() => []), out = [], served = cls.map(() => 0), drop = cls.map(() => 0), lat = cls.map(() => []), deficit = [0, 0, 0];
  for (let t = 0; t < o.ticks; t++){
    cls.forEach((c, i) => { for (let k = 0; k < c.rate; k++){ if (q[i].length < o.buf) q[i].push(t); else drop[i]++; } });
    let cap = o.cap; const sent = [0, 0, 0];
    if (o.sched === 'fifo'){ const all = []; q.forEach((x, i) => x.forEach(a => all.push([a, i]))); all.sort((a, b) => a[0] - b[0] || a[1] - b[1]); all.slice(0, cap).forEach(([a, i]) => { q[i].shift(); sent[i]++; lat[i].push(t - a); }); }
    else if (o.sched === 'prio'){ for (let i = 0; i < 3 && cap > 0; i++) while (q[i].length && cap > 0){ lat[i].push(t - q[i].shift()); sent[i]++; cap--; } }
    else { let guard = 0; while (cap > 0 && q.some(x => x.length) && guard++ < 50){ for (let i = 0; i < 3 && cap > 0; i++){ if (!q[i].length){ deficit[i] = 0; continue; } deficit[i] += cls[i].w; while (deficit[i] >= 1 && q[i].length && cap > 0){ lat[i].push(t - q[i].shift()); sent[i]++; deficit[i]--; cap--; } } } }
    sent.forEach((n, i) => { served[i] += n; }); out.push({t, q:q.map(x => x.length), sent});
  }
  return {cls, out, served, drop, avgLat:lat.map(a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0), left:q.map(x => x.length)};
}
const QOS = {sched:'fifo', cap:6, voice:2, video:4, bulk:6, buf:12};
function labQos(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl">${[['fifo', 'FIFO (no QoS)'], ['prio', 'Strict priority'], ['wfq', 'Weighted fair queuing']].map(([k, n]) => `<button class="btn ${QOS.sched === k ? 'on' : ''}" data-q="${k}">${n}</button>`).join('')}<label>Link capacity <b id="qcV">${QOS.cap}</b>/tick<input type="range" id="qc" min="4" max="14" value="${QOS.cap}"></label><label>Bulk load <b id="qbV">${QOS.bulk}</b>/tick<input type="range" id="qb" min="0" max="12" value="${QOS.bulk}"></label><button class="btn" id="qGo">Replay</button></div>
    <svg id="qSvg" class="labchart" viewBox="0 0 640 250" role="img" aria-label="Queues and a link"></svg><table class="bgt" id="qTbl"></table><p class="hint" id="qNote"></p>`;
  b.querySelectorAll('[data-q]').forEach(e => e.addEventListener('click', () => { QOS.sched = e.dataset.q; b.querySelectorAll('[data-q]').forEach(x => x.classList.toggle('on', x === e)); qosPlay(); }));
  $('#qc').addEventListener('input', () => { QOS.cap = +$('#qc').value; $('#qcV').textContent = QOS.cap; qosPlay(); }); $('#qb').addEventListener('input', () => { QOS.bulk = +$('#qb').value; $('#qbV').textContent = QOS.bulk; qosPlay(); }); $('#qGo').addEventListener('click', qosPlay); qosPlay();
}
async function qosPlay(){
  labStop(); const tok = LAB.tok, r = qosSim({...QOS, ticks:24}), col = ['var(--ok)', 'var(--chg)', 'var(--accent)'];
  for (let i = 0; i < r.out.length; i++){
    if (tok !== LAB.tok) return; const f = r.out[i]; let h = `<text x="10" y="16" class="gt b">tick ${f.t + 1} of ${r.out.length}</text>`;
    r.cls.forEach((c, k) => { const y = 34 + k * 62; h += `<text x="10" y="${y + 10}" class="gt b">${c.n}</text>`; for (let j = 0; j < QOS.buf; j++) h += `<rect x="${80 + j * 30}" y="${y}" width="24" height="22" rx="3" fill="${j < f.q[k] ? col[k] : 'var(--line)'}" opacity="${j < f.q[k] ? 1 : .35}"/>`; h += `<text x="${80 + QOS.buf * 30 + 10}" y="${y + 16}" class="gt">→ sent ${f.sent[k]}</text>`; });
    $('#qSvg').innerHTML = h; await labWait(220);
  }
  if (tok !== LAB.tok) return;
  $('#qTbl').innerHTML = '<tr><th>Class</th><th>Offered/tick</th><th>Delivered</th><th>Dropped</th><th>Avg wait (ticks)</th></tr>' + r.cls.map((c, i) => `<tr><td>${c.n}</td><td>${c.rate}</td><td class="ok">${r.served[i]}</td><td class="${r.drop[i] ? 'bad' : ''}">${r.drop[i]}</td><td>${r.avgLat[i].toFixed(1)}</td></tr>`).join('');
  $('#qNote').textContent = ({fifo:'One shared line: a burst of bulk traffic fills the buffer, so voice waits behind it and is dropped when the buffer is full.', prio:'Voice always goes first, so its wait stays near zero. Under overload the lowest class can be starved completely.', wfq:'Each class gets a share in proportion to its weight, so nothing starves and voice still sees short waits.'})[QOS.sched];
}
