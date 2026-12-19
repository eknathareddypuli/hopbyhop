"use strict";
/* ================= labs4.js (v8): packet microscope (physics of a link) and cloud egress cost ================= */
LABS.push(['phys', 'Packet microscope', 'Bits, light and distance'], ['egress', 'Cloud egress cost', 'What each hop costs per GB']);
Object.assign(LABX, {phys:labPhys, egress:labEgress});

/* ---------- physics of one link ---------- */
const PHYS = [
  ['Office Ethernet, 1 Gbit/s, 100 m copper', 1e9, 0.1, 2e5], ['Data-centre fibre, 10 Gbit/s, 2 km', 1e10, 2, 2e5], ['Wi-Fi 6, 600 Mbit/s, 30 m', 6e8, 0.03, 3e5],
  ['London to Singapore subsea fibre, 10 Gbit/s, ~15 000 km route', 1e10, 15000, 2e5], ['LEO satellite (up and down), 100 Mbit/s', 1e8, 1200, 3e5], ['Geostationary satellite (up and down), 50 Mbit/s', 5e7, 71572, 3e5], ['Old dial-up modem, 56 kbit/s, 5 km copper', 56000, 5, 2e5]
];
function physLink(o){
  const bits = o.bytes * 8, ser = bits / o.rate, prop = o.km / o.speed, bdp = o.rate * prop;
  return {ser, prop, total:ser + prop, bdpBits:bdp, bdpBytes:bdp / 8, lenKm:ser * o.speed, dom:ser > prop ? 'serialisation' : 'propagation'};
}
function fmtT(s){ return s >= 1 ? s.toFixed(2) + ' s' : s >= 1e-3 ? (s * 1e3).toFixed(s >= 0.1 ? 0 : 2) + ' ms' : s >= 1e-6 ? (s * 1e6).toFixed(1) + ' µs' : (s * 1e9).toFixed(0) + ' ns'; }
function fmtLen(km){ return km >= 1 ? km.toFixed(km >= 100 ? 0 : 1) + ' km' : km >= 1e-3 ? (km * 1e3).toFixed(km >= 0.1 ? 0 : 1) + ' m' : (km * 1e6).toFixed(0) + ' mm'; }
function fmtB(b){ return b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? (b / 1e3).toFixed(1) + ' kB' : Math.round(b) + ' B'; }
const PHS = {i:3, bytes:1500};
function labPhys(){
  const b = $('#labbody');
  b.innerHTML = `<div class="labctl"><label>Link <select id="phL">${PHYS.map((p, i) => `<option value="${i}" ${i === PHS.i ? 'selected' : ''}>${esc(p[0])}</option>`).join('')}</select></label><label>Packet <b id="phBv">${PHS.bytes}</b> bytes<input type="range" id="phB" min="64" max="9000" step="1" value="${PHS.bytes}"></label><button class="btn" id="phGo">Send</button></div><svg id="phSvg" class="labchart" viewBox="0 0 640 170" role="img" aria-label="A packet travelling along a link"></svg><table class="bgt" id="phTbl"></table><p class="hint" id="phNote"></p>`;
  $('#phL').addEventListener('change', () => { PHS.i = +$('#phL').value; phDraw(0); }); $('#phB').addEventListener('input', () => { PHS.bytes = +$('#phB').value; $('#phBv').textContent = PHS.bytes; phDraw(0); }); $('#phGo').addEventListener('click', phPlay); phDraw(0);
}
function phDraw(u){
  const [name, rate, km, speed] = PHYS[PHS.i], r = physLink({bytes:PHS.bytes, rate, km, speed}), W = 560, frac = Math.min(1, r.lenKm / Math.max(km, 1e-9)), pl = Math.max(6, Math.min(W, W * frac)), x = 40 + (W - pl) * u;
  $('#phSvg').innerHTML = `<line x1="40" y1="80" x2="600" y2="80" class="bl use"/><rect x="${x}" y="64" width="${pl}" height="32" rx="4" fill="var(--chg)" opacity=".85"/><text x="40" y="50" class="gt s">sender</text><text x="600" y="50" class="gt s" text-anchor="end">receiver</text><text x="320" y="124" class="gt c s">${frac >= 1 ? 'The packet is longer than the wire: its head arrives before its tail has left.' : 'Drawn to scale: the packet occupies ' + (frac * 100).toFixed(frac < .01 ? 3 : 1) + '% of the cable at once.'}</text><text x="320" y="146" class="gt c s">cable length ${fmtLen(km)}</text>`;
  $('#phTbl').innerHTML = `<tr><th>Part</th><th>Time</th><th>Why</th></tr><tr class="${r.dom === 'serialisation' ? 'new' : ''}"><td>Serialisation</td><td>${fmtT(r.ser)}</td><td>${PHS.bytes * 8} bits at ${rate >= 1e9 ? rate / 1e9 + ' Gbit/s' : rate >= 1e6 ? rate / 1e6 + ' Mbit/s' : rate / 1e3 + ' kbit/s'}</td></tr><tr class="${r.dom === 'propagation' ? 'new' : ''}"><td>Propagation</td><td>${fmtT(r.prop)}</td><td>${fmtLen(km)} at ${speed === 2e5 ? 'about two thirds of light speed in glass or copper' : 'light speed in air or vacuum'}</td></tr><tr><td><b>One way, this link</b></td><td><b>${fmtT(r.total)}</b></td><td>Dominated by ${r.dom}</td></tr><tr><td>Bits in flight</td><td>${fmtB(r.bdpBytes)}</td><td>Rate × propagation delay (the bandwidth-delay product): data that must be on the wire to keep it full</td></tr>`;
  $('#phNote').textContent = r.dom === 'propagation' ? 'Making the link faster would barely help. Only a shorter path would. This is why CDNs exist.' : 'The wire is short and the link is slow compared with the packet, so serialisation dominates. A faster link or a smaller packet helps.';
}
async function phPlay(){ labStop(); const tok = LAB.tok; await tween2(reduced ? 0 : 1600, u => phDraw(u), tok); if (tok === LAB.tok) phDraw(1); }

/* ---------- cloud egress cost ---------- */
const EGR = {rates:{nat:0.045, az:0.01, net:0.09, natHour:0.045, endpoint:0.01}, gbNat:2000, gbS3:5000, gbAz:3000, gbNet:1500, gw:3, s3ep:false, cdn:0};
function egressTier(gb){ const T = [[10240, 0.09], [40960, 0.085], [102400, 0.07], [Infinity, 0.05]]; let left = gb, usd = 0, prev = 0; for (const [cap, r] of T){ const take = Math.min(left, cap - prev); if (take <= 0) break; usd += take * r; left -= take; prev = cap; } return usd; }
function egressCost(o){
  const R = o.rates, netGb = o.gbNet * (1 - o.cdn / 100), lines = [];
  lines.push({k:'NAT gateway data processing (traffic to the internet)', gb:o.gbNat, usd:o.gbNat * R.nat});
  lines.push({k:o.s3ep ? 'S3 through a gateway endpoint (no charge)' : 'S3 traffic through the NAT gateway', gb:o.gbS3, usd:o.s3ep ? 0 : o.gbS3 * R.nat});
  lines.push({k:'NAT gateways, hourly (' + o.gw + ' × 730 h)', gb:0, usd:o.gw * 730 * R.natHour});
  lines.push({k:'Cross-AZ transfer (both directions)', gb:o.gbAz, usd:o.gbAz * R.az * 2});
  lines.push({k:'Internet egress' + (o.cdn ? ' after ' + o.cdn + '% served by a CDN' : ''), gb:netGb, usd:R.net === 0.09 ? egressTier(netGb) : netGb * R.net});
  return {lines, total:lines.reduce((s, l) => s + l.usd, 0)};
}
function labEgress(){
  const b = $('#labbody'), E = EGR, R = E.rates, sl = (id, lab, v, mx, st) => `<label>${lab} <b id="${id}V">${v}</b> GB<input type="range" id="${id}" min="0" max="${mx}" step="${st}" value="${v}"></label>`;
  b.innerHTML = `<div class="labctl">${sl('egN', 'Internet via NAT', E.gbNat, 20000, 100)}${sl('egS', 'To S3 via NAT', E.gbS3, 20000, 100)}${sl('egA', 'Cross-AZ', E.gbAz, 20000, 100)}${sl('egI', 'Internet egress', E.gbNet, 50000, 100)}</div><div class="labctl"><label>NAT gateways <b id="egGV">${E.gw}</b><input type="range" id="egG" min="1" max="6" value="${E.gw}"></label><label>CDN serves <b id="egCV">${E.cdn}</b>%<input type="range" id="egC" min="0" max="95" step="5" value="${E.cdn}"></label><label><input type="checkbox" id="egE" ${E.s3ep ? 'checked' : ''}> S3 gateway endpoint</label></div><svg id="egSvg" class="labchart" viewBox="0 0 640 140" role="img" aria-label="Cost per hop"></svg><table class="bgt" id="egTbl"></table><details><summary>Rates (editable, per GB)</summary><div class="labctl">${[['nat', 'NAT processing'], ['az', 'Cross-AZ (each way)'], ['net', 'Internet egress'], ['natHour', 'NAT per hour']].map(([k, n]) => `<label>${n} $<input type="number" step="0.001" min="0" data-eg="${k}" value="${R[k]}" style="width:80px"></label>`).join('')}</div></details><p class="hint">Illustrative list prices (US East, tiered internet egress). They change by region and over time, so edit them to match your bill. Pricing is a model, not an invoice.</p>`;
  const run = () => { E.gbNat = +$('#egN').value; E.gbS3 = +$('#egS').value; E.gbAz = +$('#egA').value; E.gbNet = +$('#egI').value; E.gw = +$('#egG').value; E.cdn = +$('#egC').value; E.s3ep = $('#egE').checked; [['egN', E.gbNat], ['egS', E.gbS3], ['egA', E.gbAz], ['egI', E.gbNet], ['egG', E.gw], ['egC', E.cdn]].forEach(([i, v]) => { $('#' + i + 'V').textContent = v; }); egDraw(); };
  b.querySelectorAll('input[type=range],#egE').forEach(e => e.addEventListener('input', run)); b.querySelectorAll('[data-eg]').forEach(e => e.addEventListener('input', () => { R[e.dataset.eg] = Math.max(0, +e.value || 0); egDraw(); })); egDraw();
}
function egDraw(){
  const r = egressCost(EGR), mx = Math.max(...r.lines.map(l => l.usd), 1); const usd = v => '$' + v.toLocaleString('en-US', {maximumFractionDigits:0});
  $('#egSvg').innerHTML = r.lines.map((l, i) => `<rect x="10" y="${6 + i * 26}" width="${Math.max(2, l.usd / mx * 330)}" height="18" rx="3" fill="${l.usd === 0 ? 'var(--ok)' : 'var(--chg)'}"/><text x="${16 + Math.max(2, l.usd / mx * 330)}" y="${20 + i * 26}" class="gt s">${usd(l.usd)}</text>`).join('') + `<text x="630" y="130" class="gt b" text-anchor="end">Total per month ${usd(r.total)}</text>`;
  $('#egTbl').innerHTML = '<tr><th>Line</th><th>GB</th><th>Per month</th></tr>' + r.lines.map(l => `<tr><td>${esc(l.k)}</td><td>${l.gb ? Math.round(l.gb).toLocaleString('en-US') : '-'}</td><td>${usd(l.usd)}</td></tr>`).join('') + `<tr><td><b>Total</b></td><td></td><td><b>${usd(r.total)}</b></td></tr>`;
}
