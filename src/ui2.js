"use strict";
/* ================= ui2.js (v9): home, command palette, header popovers, lab grid, footer, shortcuts ================= */
const HBH_VERSION = '11.0';
const lsGet = (k, d) => { try{ const v = localStorage.getItem(k); return v === null ? d : v; }catch(_){ return d; } };
const lsSet = (k, v) => { try{ localStorage.setItem(k, v); }catch(_){} };
const railOrder = () => { const gs = [...new Set(Object.values(SC).map(s => s.group))]; return gs.flatMap(g => Object.keys(SC).filter(k => SC[k].group === g)); };

/* ---------- home ---------- */
function heroSvg(){
  const N = [['Laptop', 40], ['Home NAT', 150], ['ISP', 260], ['CDN edge', 370], ['Server', 480]], path = 'M40,110 L150,110 L260,110 L370,110 L480,110', anim = !reduced;
  const cap = (t, a, b) => `<text x="260" y="168" text-anchor="middle" font-size="12" fill="var(--text)" opacity="${anim ? 0 : (a === 0 ? 1 : 0)}">${t}${anim ? `<animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;${a};${a + .03};${b};${b + .03};1" dur="10s" repeatCount="indefinite"/>` : ''}</text>`;
  return `<svg class="hhsvg" viewBox="0 0 520 200" role="img" aria-label="A packet travelling from a laptop through a home router, an ISP and a CDN edge to a server. The router rewrites the source address.">
    <path d="${path}" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>
    ${N.map(([n, x], i) => `<g><rect x="${x - 22}" y="88" width="44" height="44" rx="9" fill="var(--panel2)" stroke="${i === 1 ? 'var(--accent)' : 'var(--line)'}" stroke-width="${i === 1 ? 2 : 1.5}"/><text x="${x}" y="115" text-anchor="middle" font-size="12" fill="var(--dim)">${i + 1}</text><text x="${x}" y="152" text-anchor="middle" font-size="11" fill="var(--dim)">${n}</text></g>`).join('')}
    ${cap('10.0.0.5 → 93.184.216.34 · TTL 64', .02, .3)}${cap('NAT rewrote the source: 203.0.113.1 · TTL 63', .34, .6)}${cap('Every router lowers the TTL by one · 61', .64, .95)}
    <g>${anim ? `<circle r="9" fill="var(--accent)" opacity=".92"><animateMotion dur="10s" repeatCount="indefinite" path="${path}" keyPoints="0;1" keyTimes="0;1" calcMode="linear"/></circle>` : '<circle cx="40" cy="110" r="9" fill="var(--accent)"/>'}</g></svg>`;
}
function drawHome(){
  const el = $('#homepane'), nJ = Object.keys(SC).length, nL = LABS.length, nD = Object.keys(DOCS).length, gs = [...new Set(Object.values(SC).map(s => s.group))];
  const cont = Object.keys(app.prog || {}).find(k => SC[k] && app.prog[k] && app.prog[k].max > 0 && !app.prog[k].done);
  const door = (k, ic, t, d) => `<button class="door" data-door="${k}"><span class="dic" aria-hidden="true">${ic}</span><b>${t}</b><span>${d}</span></button>`;
  el.innerHTML = `<div class="home"><div class="hhero"><div class="htxt"><h1>Follow one packet.<br>See every hop.</h1><p>Real bytes, real checksums, and every rewrite explained. ${nJ} journeys and ${nL} interactive labs, free and offline.</p><div class="hcta"><button class="btn pri hstart" data-lp-start="start">Start here <small>2 min</small></button><button class="btn" data-door="follow">Follow a packet</button><button class="btn" id="hCmd">Search everything · Ctrl K</button></div></div>${heroSvg()}</div>
  <div class="doors">${door('follow', '➜', 'Follow a packet', 'Pick a journey and step through every device. Watch each header change.')}${door('break', '✕', 'Break something', 'Switch on a real failure, such as a firewall drop or an MTU black hole, and see the symptoms.')}${door('learn', '◇', 'Learn a protocol', nL + ' small labs: TCP, BGP, DNS, BBR, ECMP, DDoS and more.')}${door('data', '▤', 'Use your own data', 'Paste a traceroute, tcpdump, ss, ip, conntrack or firewall rules.')}</div>
  ${learnHomeHtml()}${cont && !LP.id ? `<p class="hcont">Pick up where you left off: <button class="btn" data-j="${cont}">${esc(SC[cont].short)}</button></p>` : ''}
  <h3>Browse by topic</h3><div class="chips hgroups">${gs.map(g => `<button class="chip" data-grp="${esc(g)}">${esc(g)} <small>${Object.values(SC).filter(s => s.group === g).length}</small></button>`).join('')}</div>
  <p class="hint">Simplified teaching models of real protocols. Everything runs in your browser and nothing is uploaded.</p></div>`;
}
function homeGo(k){
  lsSet('hbh-home', '1'); stopPlay();
  if (k === 'follow'){ app.page = 'journey'; renderAll(true); maybeTour(); }
  else if (k === 'break'){ const f = SCN().faults[0]; app.page = 'journey'; if (f) setFault(f.id); else renderAll(true); toast('Try the "What if…?" chips under the map to switch failures on and off.'); }
  else if (k === 'learn'){ app.page = 'labs'; renderAll(true); }
  else if (k === 'data'){ app.page = 'import'; renderAll(true); }
}

/* ---------- command palette ---------- */
const CMD = {open:false, items:[], sel:0};
function cmdItems(){
  const it = [];
  const act = (g, t, h, fn) => it.push({g, t, h, fn});
  Object.entries(SC).forEach(([k, s]) => act('Journey', s.short, s.group + ' · ' + s.sub, () => { setJourney(k); }));
  const S = SCN(); S.faults.forEach(f => act('Fault', f.label, 'in ' + S.short, () => { if (app.page !== 'journey') app.page = 'journey'; setFault(f.id); }));
  LABS.forEach(([k, n, d]) => act('Lab', n, d + ' · ' + ((LABMETA[k] || [])[2] || ''), () => { app.lab = k; app.page = 'labs'; LABUI.keep = true; LABUI.open = false; renderAll(true); }));
  PATHS.forEach(p => act('Path', p.title, p.outcome, () => pathStart(p.id)));
  act('Action', 'Quiz me on this journey', 'Three quick questions', () => { app.page = 'journey'; renderAll(false); const q = $('#lquiz'); if (q){ q.open = true; q.scrollIntoView({block:'center'}); } });
  Object.entries(PAGES).forEach(([k, n]) => act('Page', n, '', () => { app.page = k; renderAll(true); }));
  act('Page', 'Home', 'The four doors', () => { app.page = 'home'; renderAll(true); });
  act('Action', 'Switch theme', 'Dark, light, high contrast', () => $('#bTheme').click()); act('Action', 'Colour-blind safe mode', 'Patterns and icons as well as colour', () => cbToggle());
  act('Action', 'Keyboard shortcuts', 'The ? sheet', () => shortOpen()); act('Action', 'Replay the tour', 'Three quick spots', () => { app.page = 'journey'; renderAll(false); tourStart(); });
  Object.entries(DOCS).forEach(([k, d]) => act('Reference', d.l, d.k + (d.s ? ' · ' + d.s : ''), () => { window.open(d.u, '_blank', 'noopener'); }));
  return it;
}
function cmdScore(it, q){ const hay = (it.t + ' ' + it.h + ' ' + it.g).toLowerCase(); let sc = 0; for (const w of q){ const i = hay.indexOf(w); if (i < 0) return -1; sc += it.t.toLowerCase().startsWith(w) ? 30 : it.t.toLowerCase().includes(w) ? 15 : 3; } return sc - (it.g === 'Reference' ? 8 : 0); }
function cmdFilter(q){ const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return CMD.all.filter(i => i.g !== 'Reference').slice(0, 30); return CMD.all.map(i => [cmdScore(i, w), i]).filter(x => x[0] >= 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map(x => x[1]); }
function cmdPaint(){
  const l = $('#cmdList'); l.innerHTML = CMD.items.length ? CMD.items.map((i, n) => `<li role="option" id="cmd${n}" data-n="${n}" aria-selected="${n === CMD.sel}" class="${n === CMD.sel ? 'on' : ''}"><i>${i.g}</i><b>${esc(i.t)}</b><span>${esc(i.h)}</span></li>`).join('') : '<li class="none">Nothing matches. Try a protocol name, a failure or a lab.</li>';
  $('#cmdIn').setAttribute('aria-activedescendant', CMD.items.length ? 'cmd' + CMD.sel : ''); const s = $('#cmd' + CMD.sel); if (s) s.scrollIntoView({block:'nearest'});
}
function cmdOpen(){
  if (CMD.open) return; CMD.open = true; CMD.all = cmdItems(); CMD.sel = 0; CMD.prev = document.activeElement;
  const d = document.createElement('div'); d.id = 'cmdk'; d.className = 'cmdk'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Search');
  d.innerHTML = `<div class="cmdbox"><input id="cmdIn" type="search" autocomplete="off" spellcheck="false" placeholder="Search journeys, failures, labs, pages, RFCs…" role="combobox" aria-expanded="true" aria-controls="cmdList"><ul id="cmdList" role="listbox" aria-label="Results"></ul><div class="cmdft"><span>↑↓ choose</span><span>Enter open</span><span>Esc close</span></div></div>`;
  document.body.appendChild(d); CMD.items = cmdFilter(''); cmdPaint(); $('#cmdIn').focus();
  $('#cmdIn').addEventListener('input', e => { CMD.items = cmdFilter(e.target.value); CMD.sel = 0; cmdPaint(); });
  d.addEventListener('mousedown', e => { if (e.target === d) cmdClose(); }); $('#cmdList').addEventListener('click', e => { const li = e.target.closest('li[data-n]'); if (li) cmdRun(+li.dataset.n); });
}
function cmdClose(){ const d = $('#cmdk'); if (d) d.remove(); CMD.open = false; try{ if (CMD.prev && CMD.prev.focus) CMD.prev.focus(); }catch(_){} }
function cmdRun(n){ const it = CMD.items[n]; if (!it) return; cmdClose(); lsSet('hbh-home', '1'); try{ it.fn(); }catch(e){ toast('Could not open that: ' + e.message); } }

/* ---------- shortcuts sheet and colour-blind mode ---------- */
const SHORTCUTS = [['Ctrl/Cmd K', 'Search everything'], ['?', 'This sheet'], ['← →', 'Previous / next step'], ['Home End', 'First / last step'], ['Space', 'Play or pause'], ['D', 'Story, Engineer or Expert depth'], ['S', 'Story mode'], ['E', 'Explode the header stack'], ['X', 'Raw bytes (X-ray)'], ['A', 'Ambient demo'], ['T', 'Traffic'], ['Esc', 'Close a dialog']];
function shortOpen(){ if ($('#shortk')) return; const d = document.createElement('div'); d.id = 'shortk'; d.className = 'cmdk'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Keyboard shortcuts'); d.innerHTML = `<div class="cmdbox shortbox"><h3>Keyboard shortcuts</h3><dl>${SHORTCUTS.map(([k, t]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(t)}</dd>`).join('')}</dl><button class="btn pri" id="shortX">Close</button></div>`; document.body.appendChild(d); $('#shortX').focus(); $('#shortX').addEventListener('click', shortClose); d.addEventListener('mousedown', e => { if (e.target === d) shortClose(); }); }
function shortClose(){ const d = $('#shortk'); if (d) d.remove(); }
function cbApply(on){ document.body.classList.toggle('cb', !!on); const b = $('#bCb'); if (b){ b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', !!on); } }
function cbToggle(){ const on = !document.body.classList.contains('cb'); lsSet('hbh-cb', on ? '1' : '0'); cbApply(on); toast(on ? 'Colour-blind safe mode on: patterns and icons now back up the colours.' : 'Colour-blind safe mode off.'); }

/* ---------- header popovers ---------- */
const TOOLPAGES = [['ch', 'Challenge mode', 'Find the broken hop, score points'], ['build', 'Build your own path', 'Drag devices, run a packet, share by link'], ['import', 'Import real data', 'traceroute, mtr, tcpdump or firewall config'], ['live', 'Live network', 'Pull the cable, many flows, time-scrub'], ['labs', 'Protocol labs', 'TCP, MAC, BGP, LB, DNS, TLS, OSPF, CIDR, QoS'], ['dbg', 'Debug sessions', 'Read a real capture, find the fault'], ['why', 'Why is it failing?', 'Symptom to fault, with commands'], ['pcap', 'PCAP viewer', 'Open a capture, decode locally'], ['trace', 'Traceroute decoder', 'Paste output, get annotated hops']];
function paintTools(){
  const w = document.querySelector('.hpop.pages'); if (!w) return; let on = false;
  w.querySelectorAll('.tpg').forEach(b => { const a = b.dataset.page === app.page; b.classList.toggle('act', a); if (a){ b.setAttribute('aria-current', 'page'); on = true; } else b.removeAttribute('aria-current'); });
  w.classList.toggle('has', on);
}
function regroupHeader(){
  const top = document.querySelector('header.top'); if (!top || top.querySelector('.hpop')) return;
  const g = id => document.getElementById(id), mk = (id, label, nodes) => { const w = document.createElement('span'); w.className = 'hpop'; w.innerHTML = `<button class="btn hpt" data-pop="${id}" aria-haspopup="true" aria-expanded="false">${label} <i aria-hidden="true">▾</i></button><div class="hdrop" id="pop_${id}" hidden></div>`; const d = w.querySelector('.hdrop'); nodes.forEach(n => n && d.appendChild(n)); return w; };
  const lab = t => { const s = document.createElement('div'); s.className = 'hlab'; s.textContent = t; return s; };
  const cb = document.createElement('button'); cb.className = 'btn'; cb.id = 'bCb'; cb.textContent = 'Colour-blind safe'; cb.setAttribute('aria-pressed', 'false');
  const sh = document.createElement('button'); sh.className = 'btn'; sh.id = 'bKeys'; sh.textContent = 'Keyboard shortcuts (?)';
  const gl = document.createElement('button'); gl.className = 'btn'; gl.id = 'bGl'; gl.setAttribute('aria-pressed', 'true'); gl.textContent = 'Explain terms on hover: on';
  const snd = document.createElement('button'); snd.className = 'btn'; snd.id = 'bSnd'; snd.setAttribute('aria-pressed', 'false'); snd.textContent = 'Sound: off';
  const lite = document.createElement('button'); lite.className = 'btn'; lite.id = 'bLite'; lite.textContent = 'Effects: auto';
  const hm = document.createElement('button'); hm.className = 'btn'; hm.id = 'bHome'; hm.textContent = 'Home';
  const search = document.createElement('button'); search.className = 'btn'; search.id = 'bCmd'; search.title = 'Search (Ctrl/Cmd K)'; search.innerHTML = 'Search <kbd>Ctrl K</kbd>';
  const jn = mk('journey', 'Journey', [lab('What if…?'), g('selF'), lab('Presentation'), g('bStory'), g('bCine'), g('bExplode'), hm]);
  const vw = mk('view', 'View', [lab('Layer, view, zoom, detail'), top.querySelector('.hgrp'), lab('Appearance'), g('bTheme'), g('lang'), cb, gl, snd, lite, sh]);
  const ex = mk('export', 'Export', [g('bShare'), g('bExport')]);
  const tl = mk('probes', 'Probes', [top.parentElement.querySelector('.fxrow') || document.querySelector('.fxrow')]); tl.classList.add('probes');
  const pgw = mk('tools', 'Tools', TOOLPAGES.map(([k, n, d]) => { const b = document.createElement('button'); b.className = 'btn tpg'; b.dataset.page = k; b.innerHTML = `<b>${n}</b><small>${d}</small>`; return b; })); pgw.classList.add('pages');
  const anchor = g('bInstall'); [tl, search, jn, vw, ex, pgw].forEach(n => top.insertBefore(n, anchor)); paintTools();
}
function popClose(){ document.querySelectorAll('.hdrop').forEach(d => { d.hidden = true; }); document.querySelectorAll('.hpt').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function popToggle(id){ const d = document.getElementById('pop_' + id), was = d.hidden; popClose(); d.hidden = !was; d.style.left = d.style.right = ''; if (was && innerWidth > 860){ const r = d.getBoundingClientRect(); if (r.left < 8){ d.style.right = 'auto'; d.style.left = '0'; } else if (r.right > innerWidth - 8){ d.style.left = 'auto'; d.style.right = '0'; } } const b = document.querySelector(`.hpt[data-pop="${id}"]`); if (b) b.setAttribute('aria-expanded', String(was)); }

/* ---------- lab grid ---------- */
const LABMETA = {
  tcp:['Transport', 1, 'congestion window slow start'], mac:['LAN & L2', 1, 'switch learning flooding'], bgp:['Routing', 2, 'path internet AS'], lb:['Apps & cloud', 1, 'load balancing'], dns:['Naming & apps', 1, 'resolver cache'], tls:['Security', 2, 'handshake certificate'],
  ospf:['Routing', 2, 'link-state spf'], cidr:['Addressing', 1, 'subnet prefix'], qos:['Performance', 2, 'queue priority'], stp:['LAN & L2', 2, 'spanning tree loops'], dhcp:['Addressing', 1, 'lease dora'], arp:['LAN & L2', 1, 'neighbour cache'],
  sack:['Transport', 3, 'loss recovery retransmit'], aqm:['Performance', 3, 'bufferbloat codel'], loss:['Transport', 2, 'mathis throughput'], phys:['Performance', 1, 'latency light distance'], egress:['Apps & cloud', 1, 'cost nat transfer'],
  cc:['Transport', 3, 'bbr cubic congestion'], ecmp:['Routing', 2, 'lacp hash balance'], bgpsel:['Routing', 3, 'local-pref med as-path'], ospfareas:['Routing', 2, 'is-is lsdb area'], macmob:['Routing', 3, 'evpn vxlan anycast'],
  ddos:['Security', 2, 'syn flood amplification'], scan:['Security', 1, 'nmap ports'], dnsatk:['Security', 3, 'poisoning kaminsky'], ice:['Apps & cloud', 2, 'webrtc stun turn nat'], ntp:['Naming & apps', 2, 'time offset delay'], slow:['Performance', 1, 'diagnose curl timings'], pcaptour:['Troubleshooting', 1, 'tcpdump wireshark']
};
const LVL = ['', 'Beginner', 'Intermediate', 'Advanced'], LABUI = {q:'', cat:'', lvl:0, open:true, keep:false};
function labSeen(id){ try{ const o = JSON.parse(lsGet('hbh-labseen', '{}')); o[id] = Date.now(); lsSet('hbh-labseen', JSON.stringify(o)); }catch(_){} }
function ago(ts){ if (!ts) return ''; const m = Math.round((Date.now() - ts) / 60000); return m < 2 ? 'visited just now' : m < 90 ? 'visited ' + m + ' min ago' : m < 2880 ? 'visited ' + Math.round(m / 60) + ' h ago' : 'visited ' + Math.round(m / 1440) + ' days ago'; }
function labGridHtml(){
  let seen = {}; try{ seen = JSON.parse(lsGet('hbh-labseen', '{}')); }catch(_){}
  const q = LABUI.q.toLowerCase(), cats = [...new Set(LABS.map(l => (LABMETA[l[0]] || ['Other'])[0]))];
  const vis = LABS.filter(([k, n, d]) => { const m = LABMETA[k] || ['Other', 1, '']; return (!LABUI.cat || m[0] === LABUI.cat) && (!LABUI.lvl || m[1] === LABUI.lvl) && (!q || (n + ' ' + d + ' ' + m[0] + ' ' + m[2]).toLowerCase().includes(q)); });
  const tools = `<div class="labtools"><input type="search" id="labQ" placeholder="Filter labs: bgp, loss, tls…" value="${esc(LABUI.q)}" aria-label="Filter labs"><div class="chips" id="labCats"><button class="chip ${LABUI.cat ? '' : 'on'}" data-cat="">All <small>${LABS.length}</small></button>${cats.map(c => `<button class="chip ${LABUI.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)} <small>${LABS.filter(l => (LABMETA[l[0]] || ['Other'])[0] === c).length}</small></button>`).join('')}</div><div class="chips" id="labLvl">${[0, 1, 2, 3].map(v => `<button class="chip ${LABUI.lvl === v ? 'on' : ''}" data-lvl="${v}">${v ? LVL[v] : 'Any level'}</button>`).join('')}</div></div>`;
  const grid = vis.map(([k, n, d]) => { const m = LABMETA[k] || ['Other', 1, '']; return `<button data-lab="${k}" class="${app.lab === k ? 'on' : ''}"><b>${esc(n)}</b><span>${esc(d)}</span><small><u class="lv${m[1]}">${LVL[m[1]]}</u> · ${esc(m[0])}</small>${seen[k] ? `<em>${ago(seen[k])}</em>` : ''}</button>`; }).join('');
  return {tools, grid: grid || '<p class="hint">No lab matches those filters.</p>', n: vis.length};
}
function labPickHtml(){
  const r = labGridHtml(), cur = LABS.find(l => l[0] === app.lab) || LABS[0];
  return `<details class="labpick" ${LABUI.open ? 'open' : ''}><summary><span class="lpn">${esc(cur[1])}</span><span class="lpd">${esc(cur[2])}</span><em>Browse all ${LABS.length} labs</em></summary>${r.tools}<div class="labtabs" id="labgrid">${r.grid}</div></details>`;
}
function labGridPaint(){ const g = $('#labgrid'); if (!g) return; const r = labGridHtml(); g.innerHTML = r.grid; const c = $('#labCats'), l = $('#labLvl'), t = document.querySelector('.labtools'); if (t){ const tmp = document.createElement('div'); tmp.innerHTML = r.tools; c.innerHTML = tmp.querySelector('#labCats').innerHTML; l.innerHTML = tmp.querySelector('#labLvl').innerHTML; } }

/* ---------- footer ---------- */
function drawFooter(){
  const f = document.querySelector('footer.foot'); if (!f) return;
  const sw = ('serviceWorker' in navigator && navigator.serviceWorker.controller) ? 'Works offline: cached on this device' : (location.protocol === 'file:' ? 'Works offline: this is a single file' : 'Works offline once cached');
  f.innerHTML = `<div class="fmeta"><b>Hop by Hop ${HBH_VERSION}</b><span>${sw}</span><span>${CNT.on ? 'Your data stays on this device' : 'Nothing is uploaded'}</span><span>${CNT.on ? 'No cookies · anonymous visit count' : 'No cookies or analytics'}</span><span id="visits" ${CNT.total == null ? 'hidden' : ''}>${CNT.total != null ? CNT.total.toLocaleString() + ' visitors (unique per day, approximate)' : ''}</span><span>EknathaLabs</span></div><div class="fnote">Only your theme, language, progress and settings are saved on this device.${CNT.on ? ' The visit count is one anonymous request a day: no cookie, and no IP address is kept, only a one-way hash that is deleted after a day. Turn it off in the View menu.' : ''} Journeys and labs are simplified teaching models: real devices, vendors and networks vary. Verify against your own environment, and never test attacks, scans or failures on networks you do not own or have permission to test.</div>`;
}

function bindUi2(){
  regroupHeader(); cbApply(lsGet('hbh-cb', '0') === '1'); drawFooter();
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('controllerchange', drawFooter);
  document.addEventListener('click', e => {
    const pt = e.target.closest('.hpt'); if (pt){ popToggle(pt.dataset.pop); return; }
    const tp = e.target.closest('.tpg'); if (tp){ stopPlay(); popClose(); app.page = tp.dataset.page; renderAll(false); window.scrollTo(0, 0); return; }
    if (!e.target.closest('.hpop')) popClose();
    if (e.target.id === 'bCmd' || e.target.id === 'hCmd'){ popClose(); cmdOpen(); }
    else if (e.target.id === 'bKeys'){ popClose(); shortOpen(); } else if (e.target.id === 'bCb') cbToggle();
    else if (e.target.id === 'bHome'){ popClose(); app.page = 'home'; renderAll(true); }
    const brand = e.target.closest('.brand'); if (brand){ app.page = 'home'; renderAll(true); }
    const d = e.target.closest('[data-door]'); if (d && d.closest('#homepane')) homeGo(d.dataset.door);
    const gr = e.target.closest('[data-grp]'); if (gr){ lsSet('hbh-home', '1'); const k = railOrder().find(x => SC[x].group === gr.dataset.grp); if (k) setJourney(k); }
    const hj = e.target.closest('#homepane [data-j]'); if (hj){ lsSet('hbh-home', '1'); setJourney(hj.dataset.j); }
    const es = e.target.closest('[data-es-click]'); if (es){ const b = document.getElementById(es.dataset.esClick); if (b) b.click(); }
    const ct = e.target.closest('#labCats [data-cat]'); if (ct){ LABUI.cat = ct.dataset.cat; labGridPaint(); }
    const lv = e.target.closest('#labLvl [data-lvl]'); if (lv){ LABUI.lvl = +lv.dataset.lvl; labGridPaint(); }
  });
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('labpick')) LABUI.open = e.target.open; }, true);
  document.addEventListener('input', e => { if (e.target.id === 'labQ'){ LABUI.q = e.target.value; labGridPaint(); } });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); if (CMD.open) cmdClose(); else cmdOpen(); return; }
    if (CMD.open){
      if (e.key === 'Escape'){ e.preventDefault(); cmdClose(); } else if (e.key === 'ArrowDown'){ e.preventDefault(); CMD.sel = Math.min(CMD.items.length - 1, CMD.sel + 1); cmdPaint(); } else if (e.key === 'ArrowUp'){ e.preventDefault(); CMD.sel = Math.max(0, CMD.sel - 1); cmdPaint(); } else if (e.key === 'Enter'){ e.preventDefault(); cmdRun(CMD.sel); }
      e.stopPropagation(); return;
    }
    if ($('#shortk') && e.key === 'Escape'){ shortClose(); return; }
    if (e.key === 'Escape') popClose();
    if ((e.key === '?' || (e.key === '/' && e.shiftKey)) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){ e.preventDefault(); shortOpen(); }
  }, true);
}
