"use strict";
/* ================= custom.js (v7): build your own path + import real data ================= */
const CKINDS = {
  host:{n:'Host', code:'PC', type:'host', d:'A client or machine.'},
  switch:{n:'Switch', code:'SW', type:'switch', d:'Layer 2 only: rewrites the MAC addresses, never the IP.'},
  router:{n:'Router', code:'RT', type:'router', d:'Routes at layer 3: TTL drops by one, MACs change.'},
  fw:{n:'Firewall', code:'FW', type:'switch', d:'Filters. Combine with the fault below to see a silent drop.'},
  nat:{n:'NAT', code:'NAT', type:'nat', d:'Rewrites the source address and port to its own.'},
  lb:{n:'Load balancer', code:'LB', type:'lb', d:'Receives the virtual address and rewrites it to the backend.'},
  proxy:{n:'Proxy', code:'PX', type:'proxy', d:'Ends the connection and opens a new one to the next hop.'},
  tunnel:{n:'Tunnel', code:'VPN', type:'tunnel', d:'Wraps the packet in an outer header (adds 50 bytes).'},
  server:{n:'Server', code:'SRV', type:'server', d:'The destination.'},
  mynet:{n:'My internet', code:'RT', type:'router', d:'The hops of your own saved traceroute, with their real addresses and delays. Saved only on this device.'}
};
function mynetLoad(){ try{ const o = JSON.parse(localStorage.getItem('hbh-mynet') || 'null'); return o && Array.isArray(o.hops) && o.hops.length ? o : null; }catch(_){ return null; } }
function mynetSave(tr){ const hops = tr.hops.filter(h => h.ip && ipOk(h.ip)).map(h => ({ip:h.ip, ms:h.avg != null ? Math.round(h.avg * 10) / 10 : null})); if (!hops.length) return false; try{ localStorage.setItem('hbh-mynet', JSON.stringify({dest:tr.dest || hops[hops.length - 1].ip, hops})); return true; }catch(_){ return false; } }
function mynetExpand(list){ const my = mynetLoad(); return list.flatMap((n, i) => { if (n.k !== 'mynet') return [n]; const hs = my ? my.hops.slice(0, i === list.length - 1 ? 0 : 40) : []; if (!hs.length) return [{k:'router', name:'Internet', ip:n.ip || '203.0.113.1', zone:'Internet'}]; let pv = 0; return hs.map((h, k) => { const c = classify(h.ip), d = h.ms != null ? Math.max(0.1, (h.ms - pv) / 2) : 1; if (h.ms != null) pv = h.ms; return {k:'router', name:'Hop ' + (k + 1), ip:h.ip, zone:c ? c.t : 'Internet', dms:Math.round(d * 10) / 10}; }); }); }
const CB = {name:'My path', proto:'tcp', dport:443, nodes:[], fault:'none', faultAt:1, enc:''};
const CDEFAULT = () => ({name:'My path', proto:'tcp', dport:443, fault:'none', faultAt:1, nodes:[{k:'host', name:'Laptop', ip:'192.168.1.20', zone:'Home'}, {k:'nat', name:'Home router', ip:'203.0.113.7', zone:'Home'}, {k:'fw', name:'Edge firewall', ip:'198.51.100.1', zone:'ISP'}, {k:'server', name:'Web server', ip:'93.184.216.34', zone:'Cloud'}]});
const IPRE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const ipOk = s => { const m = IPRE.exec(s || ''); return !!m && m.slice(1).every(x => +x <= 255); };

/* pure: state -> {error} | {journey} */
function customBuild(st){
  const L = mynetExpand(st.nodes); if (L.length < 2) return {error:'Add at least two devices.'};
  if (L[0].k !== 'host') return {error:'The first device must be a host (the sender).'};
  if (!['host', 'server'].includes(L[L.length - 1].k)) return {error:'The last device must be a server or host (the receiver).'};
  for (const n of L) if (!ipOk(n.ip)) return {error:`"${n.name || n.k}" needs a valid IPv4 address.`};
  const last = L[L.length - 1], vi = L.findIndex((n, i) => i > 0 && i < L.length - 1 && (n.k === 'lb' || n.k === 'proxy')), vip = vi > 0 ? L[vi].ip : last.ip;
  let cum = 0, cur = {src:L[0].ip, dst:vip, sport:49321, dport:+st.dport || 443};
  const nodes = L.map((n, i) => {
    const K = CKINDS[n.k]; if (i) cum += n.dms != null ? n.dms : n.zone !== L[i - 1].zone ? 8 : 1.5;
    const set = {}, o = {set}; let tag = K.n.toUpperCase(), does = K.d, nat = null;
    if (i === 0){ Object.assign(set, {ipSrc:cur.src, ipDst:cur.dst, sport:cur.sport, dport:cur.dport}); tag = 'ORIGIN'; does = `${n.name} sends the first packet to ${vip}${vip !== last.ip ? ' (a virtual address)' : ''} on port ${cur.dport}.`; }
    else if (i === L.length - 1){ tag = 'DELIVERED'; does = `${n.name} receives the packet from ${cur.src}. Anything you changed on the way (addresses, ports) is visible here.`; }
    else if (n.k === 'nat'){ const ps = 40000 + i; nat = {mode:'src', a:`${cur.src}:${cur.sport}`, b:`${n.ip}:${ps}`}; cur = Object.assign({}, cur, {src:n.ip, sport:ps}); Object.assign(set, {ipSrc:cur.src, sport:cur.sport}); o.router = true; o.nat = nat; tag = 'SOURCE NAT'; does = `Replaces the private source ${nat.a} with ${nat.b} and remembers the mapping so the reply is translated back.`; }
    else if (n.k === 'lb'){ nat = {mode:'dst', a:`${cur.dst}:${cur.dport}`, b:`${last.ip}:${cur.dport}`}; cur = Object.assign({}, cur, {dst:last.ip}); set.ipDst = cur.dst; o.router = true; o.nat = nat; tag = 'LOAD BALANCER · DNAT'; does = `Picks a backend and rewrites the destination from ${nat.a} to ${nat.b}.`; }
    else if (n.k === 'proxy'){ const ps = 41000 + i; cur = {src:n.ip, dst:last.ip, sport:ps, dport:cur.dport}; Object.assign(set, {ipSrc:cur.src, ipDst:cur.dst, sport:ps}); o.router = true; o.reset = true; tag = 'PROXY · NEW CONNECTION'; does = `Ends the client connection and opens a new one to ${last.ip} from ${n.ip}. Sequence numbers start over.`; }
    else if (n.k === 'router'){ o.router = true; does = 'Looks up the destination, decrements the TTL and rewrites the MAC addresses for the next link.'; }
    else if (n.k === 'tunnel'){ o.router = true; set.outer = 'IPsec ESP tunnel (+50 B)'; does = 'Wraps the whole packet in an outer header. The inner packet is untouched but the total grows by 50 bytes.'; }
    else if (n.k === 'fw'){ does = 'Checks the packet against its rules. Forwards it if allowed, drops it silently if not.'; }
    return N(n.name || K.n, K.code, K.type, n.zone || 'Network', tag, cum, n.ip, does, o);
  });
  const faults = [], fa = Math.min(Math.max(1, +st.faultAt || 1), L.length - 1);
  if (st.fault === 'drop') faults.push({id:'drop', at:fa, type:'drop', label:`Dropped at ${L[fa].name}`, short:'DROP', title:`The packet vanishes at ${L[fa].name}`, body:'A rule drops the packet silently: no error is sent back, so the sender only sees a timeout.', user:`$ curl -m 5 http://${last.ip}:${cur.dport}\ncurl: (28) Connection timed out`, d:[]});
  if (st.fault === 'mtu') faults.push({id:'mtu', at:fa, type:'mtu', label:`MTU black hole at ${L[fa].name}`, short:'MTU', title:`Full-size packets stop at ${L[fa].name}`, body:'The link behind this device has a smaller MTU and the "fragmentation needed" message never reaches the sender, so big packets disappear while small ones still work.', user:'$ curl https://example.test\n# connects, then large responses hang', d:[]});
  const proto = st.proto, ex = {};
  if (proto === 'udp') Object.assign(ex, {base:{proto:'udp', payload:[0x68, 0x65, 0x6c, 0x6c, 0x6f], payName:'Application data'}, reply:{payload:[0x6f, 0x6b], payName:'Reply data'}, l7:{title:'UDP datagram', hdr:[['Payload', '5 bytes']]}, l7r:{title:'UDP reply', hdr:[['Payload', '2 bytes']]}});
  if (proto === 'icmp') Object.assign(ex, {base:{proto:'icmp', type:8, code:0, id:0x1a2b, seq:1, payload:ECHO, payName:'Echo data'}, reply:{type:0}, l7:{title:'ICMP echo request', hdr:[['Type', '8 (echo request)']]}, l7r:{title:'ICMP echo reply', hdr:[['Type', '0 (echo reply)']]}});
  return {journey:J('Your paths', st.name || 'My path', `${L.length} devices · ${proto.toUpperCase()}`, `${L[0].name} → ${last.name}`, [], nodes, faults, ex)};
}
function cEnc(st){ const o = {n:st.name, p:st.proto, d:st.dport, f:st.fault, a:st.faultAt, s:st.nodes.map(n => [n.k, n.name, n.ip, n.zone])}; return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function cDec(s){
  try{ const o = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); if (!Array.isArray(o.s) || o.s.length > 12) return null;
    const nodes = o.s.map(a => ({k:CKINDS[a[0]] ? a[0] : 'router', name:String(a[1] || '').slice(0, 40), ip:String(a[2] || '').slice(0, 15), zone:String(a[3] || '').slice(0, 30)}));
    return {name:String(o.n || 'Shared path').slice(0, 40), proto:['tcp', 'udp', 'icmp'].includes(o.p) ? o.p : 'tcp', dport:Math.min(65535, Math.max(1, +o.d || 443)), fault:['none', 'drop', 'mtu'].includes(o.f) ? o.f : 'none', faultAt:+o.a || 1, nodes}; }
  catch(_){ return null; }
}
function customRegister(st){
  const r = customBuild(st); if (r.error) return r; SC.custom = r.journey; CB.enc = cEnc(st); CACHE.clear(); return r;
}
function customFromHash(s){ const st = cDec(s); if (!st) return; Object.assign(CB, st); const r = customRegister(CB); if (r.error) delete SC.custom; }
const _hp = hashParams; hashParams = function(full){ const h = _hp(full); return app.j === 'custom' && app.page === 'journey' && CB.enc && SC.custom ? h + (h ? '&' : '') + 'b=' + CB.enc : h; };

function cSaved(){ try{ return JSON.parse(localStorage.getItem('hbh-paths') || '[]'); }catch(_){ return []; } }
function cSaveList(l){ try{ localStorage.setItem('hbh-paths', JSON.stringify(l.slice(0, 20))); }catch(_){} }
let CDRAG = -1;
function drawBuilder(){
  if (!CB.nodes.length) Object.assign(CB, CDEFAULT());
  const P = $('#buildpane'), r = customBuild(CB), saved = cSaved();
  P.innerHTML = `<h2>Build your own path</h2><p class="hint">Add devices, drag to reorder, edit names and addresses, then run one packet through your design. Nothing leaves your browser; the share link contains the whole design.</p><p class="caution"><b>Caution:</b> A share link carries your whole design in the URL. Do not put real hostnames, addresses or secrets in it if you will post it.</p>
  <div class="cpal">${Object.entries(CKINDS).filter(([k]) => k !== 'mynet' || mynetLoad()).map(([k, v]) => `<button class="btn" data-ca="${k}" title="${esc(v.d)}">+ ${v.n}${k === 'mynet' ? ' (' + mynetLoad().hops.length + ' hops)' : ''}</button>`).join('')}</div>
  <div class="clist" id="clist">${CB.nodes.map((n, i) => `<div class="crow" draggable="true" data-ci="${i}"><span class="cgrip" aria-hidden="true">⋮⋮</span><span class="chip pub">${CKINDS[n.k].n}</span><input data-cf="name" value="${esc(n.name)}" aria-label="Name" maxlength="40"><input data-cf="ip" value="${esc(n.ip)}" aria-label="IPv4 address" class="mono ${ipOk(n.ip) ? '' : 'bad'}" maxlength="15"><input data-cf="zone" value="${esc(n.zone)}" aria-label="Zone" maxlength="30"><button class="btn" data-cm="-1" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button class="btn" data-cm="1" aria-label="Move down" ${i < CB.nodes.length - 1 ? '' : 'disabled'}>↓</button><button class="btn" data-cx="1" aria-label="Remove">✕</button></div>`).join('')}</div>
  <div class="cset"><label>Name <input id="cName" value="${esc(CB.name)}" maxlength="40"></label><label>Protocol <select id="cProto">${['tcp', 'udp', 'icmp'].map(p => `<option ${CB.proto === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label>Port <input id="cPort" type="number" min="1" max="65535" value="${CB.dport}" ${CB.proto === 'icmp' ? 'disabled' : ''}></label><label>Fault <select id="cFault"><option value="none" ${CB.fault === 'none' ? 'selected' : ''}>none</option><option value="drop" ${CB.fault === 'drop' ? 'selected' : ''}>silent drop</option><option value="mtu" ${CB.fault === 'mtu' ? 'selected' : ''}>MTU black hole</option></select></label><label>at <select id="cAt" ${CB.fault === 'none' ? 'disabled' : ''}>${CB.nodes.slice(1).map((n, i) => `<option value="${i + 1}" ${CB.faultAt === i + 1 ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label></div>
  <div class="cact"><button class="btn pri" id="cRun" ${r.error ? 'disabled' : ''}>▶ Run this path</button><button class="btn" id="cShare" ${r.error ? 'disabled' : ''}>Copy share link</button><button class="btn" id="cSave" ${r.error ? 'disabled' : ''}>Save</button><button class="btn" id="cReset">Reset</button></div>
  <p class="note2 ${r.error ? 'bad' : 'ok'}" id="cMsg" role="status">${r.error ? esc(r.error) : 'Ready: ' + r.journey.nodes.length + ' devices, ' + r.journey.faults.length + ' fault' + (r.journey.faults.length === 1 ? '' : 's') + '.'}</p>
  ${saved.length ? `<h3>Saved paths</h3><div class="cpal">${saved.map((s, i) => `<span class="csv"><button class="btn" data-cl="${i}">${esc(s.name)}</button><button class="btn" data-cd="${i}" aria-label="Delete ${esc(s.name)}">✕</button></span>`).join('')}</div>` : ''}`;
}
function cRefresh(keepFocus){ const a = document.activeElement, id = a && a.id, idx = a && a.closest ? (a.closest('[data-ci]') || {}).dataset : null, f = a && a.dataset ? a.dataset.cf : null, ci = idx ? idx.ci : null; drawBuilder(); const sel = id ? '#' + id : (f && ci != null ? `[data-ci="${ci}"] [data-cf="${f}"]` : null); if (keepFocus && sel){ const e = $(sel); if (e){ e.focus(); try{ e.setSelectionRange(e.value.length, e.value.length); }catch(_){} } } }
function cRun(){ const r = customRegister(CB); if (r.error){ toast(r.error); return false; } setJourney('custom'); return true; }
function bindCustom(){
  const P = $('#buildpane');
  P.addEventListener('click', e => {
    const a = e.target.closest('[data-ca]'), m = e.target.closest('[data-cm]'), x = e.target.closest('[data-cx]'), row = e.target.closest('[data-ci]');
    if (a){ if (CB.nodes.length >= 12){ toast('Twelve devices is the limit.'); return; } const k = a.dataset.ca, n = CKINDS[k], i = CB.nodes.length, add = {k, name:n.n + ' ' + (i + 1), ip:`10.0.${i}.1`, zone:CB.nodes[i - 1] ? CB.nodes[i - 1].zone : 'Network'};
      if (k === 'server' || k === 'host'){ CB.nodes.push(add); } else { const li = CB.nodes.length - 1; CB.nodes.splice(CB.nodes[li] && ['server', 'host'].includes(CB.nodes[li].k) && li > 0 ? li : CB.nodes.length, 0, add); } cRefresh(); }
    else if (m && row){ const i = +row.dataset.ci, j = i + +m.dataset.cm; if (j >= 0 && j < CB.nodes.length){ [CB.nodes[i], CB.nodes[j]] = [CB.nodes[j], CB.nodes[i]]; cRefresh(); } }
    else if (x && row){ CB.nodes.splice(+row.dataset.ci, 1); CB.faultAt = Math.min(CB.faultAt, Math.max(1, CB.nodes.length - 1)); cRefresh(); }
    else if (e.target.id === 'cRun') cRun();
    else if (e.target.id === 'cShare'){ if (!customRegister(CB).error){ const u = location.href.split('#')[0] + '#j=custom&b=' + CB.enc; try{ navigator.clipboard.writeText(u); toast('Link copied'); }catch(_){ toast('Copy not available'); } } }
    else if (e.target.id === 'cSave'){ const l = cSaved().filter(s => s.name !== CB.name); l.unshift({name:CB.name, enc:cEnc(CB)}); cSaveList(l); cRefresh(); toast('Saved on this device'); }
    else if (e.target.id === 'cReset'){ Object.assign(CB, CDEFAULT()); cRefresh(); }
    else if (e.target.dataset.cl != null){ const s = cSaved()[+e.target.dataset.cl]; if (s){ const st = cDec(s.enc); if (st){ Object.assign(CB, st); cRefresh(); } } }
    else if (e.target.dataset.cd != null){ const l = cSaved(); l.splice(+e.target.dataset.cd, 1); cSaveList(l); cRefresh(); }
  });
  P.addEventListener('input', e => { const t = e.target, row = t.closest('[data-ci]');
    if (row && t.dataset.cf){ CB.nodes[+row.dataset.ci][t.dataset.cf] = t.value; if (t.dataset.cf === 'ip') t.classList.toggle('bad', !ipOk(t.value)); const r = customBuild(CB); $('#cMsg').textContent = r.error || 'Ready.'; $('#cMsg').className = 'note2 ' + (r.error ? 'bad' : 'ok'); ['#cRun', '#cShare', '#cSave'].forEach(s => { $(s).disabled = !!r.error; }); }
    else if (t.id === 'cName') CB.name = t.value; else if (t.id === 'cPort') CB.dport = +t.value || 443; });
  P.addEventListener('change', e => { const t = e.target; if (t.id === 'cProto'){ CB.proto = t.value; cRefresh(); } else if (t.id === 'cFault'){ CB.fault = t.value; cRefresh(); } else if (t.id === 'cAt') CB.faultAt = +t.value; });
  P.addEventListener('dragstart', e => { const r = e.target.closest && e.target.closest('[data-ci]'); if (r){ CDRAG = +r.dataset.ci; try{ e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(CDRAG)); }catch(_){} r.classList.add('drag'); } });
  P.addEventListener('dragover', e => { if (CDRAG >= 0) e.preventDefault(); });
  P.addEventListener('drop', e => { const r = e.target.closest && e.target.closest('[data-ci]'); if (r && CDRAG >= 0){ e.preventDefault(); const j = +r.dataset.ci, [m] = CB.nodes.splice(CDRAG, 1); CB.nodes.splice(j, 0, m); CDRAG = -1; cRefresh(); } });
  P.addEventListener('dragend', () => { CDRAG = -1; P.querySelectorAll('.drag').forEach(x => x.classList.remove('drag')); });
  bindImport();
}

/* ================= import ================= */
function importDetect(t){
  const fw = fwDetect(t); if (fw) return fw;
  if (/^\s*\d{2}:\d{2}:\d{2}\.\d+\s+(IP6?|ARP)\s/m.test(t)) return 'tcpdump';
  const nk = netDetect(t); if (nk) return nk;
  if (/^\s*\d+\s+.*(\d+\.\d+\s*ms|\*)/m.test(t) || /traceroute to|Tracing route|HOST:\s/i.test(t)) return 'trace';
  return null;
}
function parseMtr(t){ /* "  1.|-- 192.168.1.1   0.0%  10  1.2  1.3  1.1  2.0  0.3" or report mode */
  const hops = []; for (const line of t.split('\n')){ const m = line.match(/^\s*(\d+)\.?\|?-*\s+(\S+)\s+([\d.]+)%\s+\d+\s+([\d.]+)\s+([\d.]+)/); if (m) hops.push({n:+m[1], ip:IPRE.test(m[2]) ? m[2] : null, avg:+m[5], loss:+m[3], host:IPRE.test(m[2]) ? null : m[2]}); }
  return hops;
}
function importTrace(t){
  let hops = /%\s+\d+\s+[\d.]+\s+[\d.]+/.test(t) ? parseMtr(t) : parseTrace(t); const dm = t.match(/(?:traceroute to|Tracing route to)\s+\S+\s*(?:\[|\()?(\d{1,3}(?:\.\d{1,3}){3})/i);
  const by = new Map(); hops.forEach(h => { if (!by.has(h.n)) by.set(h.n, h); }); hops = [...by.values()].sort((a, b) => a.n - b.n);
  return {hops, dest:dm ? dm[1] : null};
}
function traceToJourney(tr, name){
  const hops = tr.hops; if (!hops.length) return {error:'No hops found.'};
  const lastIp = [...hops].reverse().find(h => h.ip); const dest = tr.dest || (lastIp && lastIp.ip); if (!dest || !ipOk(dest)) return {error:'No reachable address found to use as the destination.'};
  let lastReply = -1; hops.forEach((h, i) => { if (h.ip) lastReply = i; });
  const reached = lastReply >= 0 && hops[lastReply].ip === dest, trailing = lastReply < hops.length - 1 || !reached;
  const nodes = [N('This host', 'PC', 'host', 'You', 'ORIGIN', 0, 'your machine', 'Where the trace started.', {set:{ipSrc:'192.0.2.2', ipDst:dest, sport:49321, dport:443}})]; let cum = 0, prev = 0;
  hops.forEach((h, i) => {
    const isLast = reached && i === lastReply; cum = Math.max(cum, h.avg != null ? h.avg / 2 : cum) + 0.05; prev = h.avg != null ? h.avg : prev;
    if (reached && i > lastReply) return; const c = classify(h.ip);
    nodes.push(N(isLast ? 'Destination' : 'Hop ' + h.n, isLast ? 'SRV' : h.ip ? 'RT' : '??', isLast ? 'server' : 'router', c ? c.t : 'no reply', isLast ? 'DELIVERED' : h.ip ? 'ROUTER' : 'NO REPLY', Math.round(cum * 10) / 10, h.ip || '* * *',
      isLast ? 'The last responding hop is the destination. The time shown is half the measured round trip.' : h.ip ? `Answered the probe with RTT ${h.avg != null ? h.avg.toFixed(1) + ' ms' : 'unknown'}${h.loss ? ' and ' + h.loss + '% loss' : ''}. Time shown on the map is half of that.` : 'No answer: this router ignores or rate-limits probes. If later hops answer, packets still pass through it.', h.ip ? {router:true} : {router:true}));
  });
  if (!reached) nodes.push(N('Destination', 'SRV', 'server', 'unknown', 'NOT REACHED', Math.round((cum + 1) * 10) / 10, dest, 'The trace never got an answer from this address.'));
  const faults = []; if (trailing){ let at = lastReply + 1; if (at >= nodes.length - 1) at = nodes.length - 1; at = Math.max(1, at); faults.push({id:'dead', at, type:'drop', label:'Trace goes silent here', short:'SILENT', title:`Probes stop being answered at ${nodes[at].name}`, body:'Every hop after this point is silent. The packet is dropped here, or the replies are filtered on the way back. A firewall that drops quietly looks exactly like this.', user:'$ traceroute -n ' + dest + '\n ...\n * * *', d:[]}); }
  const J1 = J('Your paths', name || 'Imported trace', `${hops.length} hops · from your text`, `This host → ${dest}`, [], nodes, faults);
  J1.ttl = 64; return {journey:J1, trailing};
}
function parseTcpdump(t){
  const pk = []; for (const line of t.split('\n')){
    const m = line.match(/^\s*(\d{2}):(\d{2}):(\d{2}\.\d+)\s+IP6?\s+(\S+)\s+>\s+(\S+?):\s+(.*)$/); if (!m) continue; const ts = +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]), sp = e => { const i = e.lastIndexOf('.'); return {ip:e.slice(0, i), port:e.slice(i + 1)}; }, a = sp(m[4]), b = sp(m[5]), rest = m[6];
    const fl = rest.match(/Flags \[([^\]]*)\]/), seq = rest.match(/seq (\d+)(?::(\d+))?/), ack = rest.match(/ack (\d+)/), win = rest.match(/win (\d+)/), len = rest.match(/length (\d+)/);
    pk.push({ts, a, b, proto:fl ? 'tcp' : /UDP/.test(rest) ? 'udp' : /ICMP/i.test(rest) ? 'icmp' : '?', flags:fl ? fl[1] : '', seq:seq ? +seq[1] : null, ack:ack ? +ack[1] : null, win:win ? +win[1] : null, len:len ? +len[1] : 0, txt:rest.slice(0, 90)});
  }
  return pk;
}
function flowAnalyze(pk){
  const flows = new Map(); pk.forEach(p => { const A = p.a.ip + ':' + p.a.port, B = p.b.ip + ':' + p.b.port, k = [A, B].sort().join(' ⇄ '); if (!flows.has(k)) flows.set(k, {k, a:A, b:B, pk:[]}); flows.get(k).pk.push(Object.assign({dir:A === flows.get(k).a ? 0 : 1}, p)); });
  return [...flows.values()].map(f => { const syn = f.pk.filter(p => p.proto === 'tcp' && /^S$/.test(p.flags)), rst = f.pk.filter(p => /R/.test(p.flags)), zw = f.pk.filter(p => p.win === 0 && !/R/.test(p.flags)), seen = new Set(), rtx = []; f.pk.forEach(p => { if (p.proto === 'tcp' && p.len > 0 && p.seq != null){ const k = p.dir + ':' + p.seq; if (seen.has(k)) rtx.push(p); seen.add(k); } });
    const synRetx = syn.length > 1 && new Set(syn.map(s => s.seq)).size === 1, hs = f.pk.some(p => p.flags === 'S.'), notes = [];
    if (synRetx) notes.push({k:'bad', t:`SYN sent ${syn.length} times with no answer: the server is down, a firewall drops it, or the path is broken.`});
    else if (syn.length && !hs) notes.push({k:'bad', t:'A SYN was sent but no SYN-ACK came back.'});
    if (rst.length) notes.push({k:'bad', t:`${rst.length} reset${rst.length > 1 ? 's' : ''} (RST): the connection was refused or torn down abruptly.`});
    if (zw.length) notes.push({k:'warn', t:'Zero window advertised: the receiver is not reading fast enough and the sender must pause.'});
    if (rtx.length) notes.push({k:'warn', t:`${rtx.length} retransmitted segment${rtx.length > 1 ? 's' : ''}: loss or delay on the path.`});
    if (hs && !rst.length && !synRetx) notes.push({k:'ok', t:'Three-way handshake completed.'});
    const syn0 = f.pk.find(p => p.flags === 'S'), sa = f.pk.find(p => p.flags === 'S.'); if (syn0 && sa) notes.push({k:'info', t:`Handshake RTT about ${((sa.ts - syn0.ts) * 1000).toFixed(1)} ms.`});
    return Object.assign(f, {notes, syn:syn.length, rst:rst.length, zw:zw.length, rtx:rtx.length, handshake:hs}); });
}
function drawImport(){
  const P = $('#importpane'); if (P.dataset.ready) { importRun(false); return; }
  P.dataset.ready = '1';
  P.innerHTML = `<h2>Import real data</h2><p class="hint">Paste the output of <code>traceroute</code>, <code>tracert</code>, <code>mtr -r</code> or <code>tcpdump -nn</code>, or a firewall config (<code>iptables-save</code>, <code>nft list ruleset</code>, a Kubernetes NetworkPolicy). The format is detected automatically and parsed in this page: nothing is uploaded.</p><p class="caution"><b>Caution:</b> Traceroutes, captures and firewall configs can contain private addresses, hostnames, passwords, keys and SNMP communities. Nothing is uploaded, but remove secrets before you share a screenshot or a link.</p>
  <textarea id="imTxt" spellcheck="false" aria-label="Pasted output" placeholder="Paste traceroute or tcpdump -nn output here"></textarea>
  <div class="cact"><button class="btn" id="imTr">Sample: traceroute</button><button class="btn" id="imTd">Sample: tcpdump</button><button class="btn" id="imTdBad">Sample: tcpdump (failing)</button><button class="btn" id="imIpt">Sample: iptables</button><button class="btn" id="imNft">Sample: nftables</button><button class="btn" id="imK8s">Sample: NetworkPolicy</button><button class="btn" id="imSs">Sample: ss</button><button class="btn" id="imIp">Sample: ip addr/route</button><button class="btn" id="imCt">Sample: conntrack</button><button class="btn" id="imClear">Clear</button><span class="hint" id="imFmt"></span></div><div id="imOut"></div>`;
  importPrefill(); importRun(false);
}
const SAMPLE_TD = `12:00:01.000100 IP 10.0.0.5.51234 > 93.184.216.34.443: Flags [S], seq 1000, win 64240, length 0
12:00:01.021500 IP 93.184.216.34.443 > 10.0.0.5.51234: Flags [S.], seq 5000, ack 1001, win 65535, length 0
12:00:01.021600 IP 10.0.0.5.51234 > 93.184.216.34.443: Flags [.], ack 5001, win 502, length 0
12:00:01.022000 IP 10.0.0.5.51234 > 93.184.216.34.443: Flags [P.], seq 1001:1518, ack 5001, win 502, length 517
12:00:01.043000 IP 93.184.216.34.443 > 10.0.0.5.51234: Flags [.], ack 1518, win 1024, length 0
12:00:01.050000 IP 93.184.216.34.443 > 10.0.0.5.51234: Flags [P.], seq 5001:6461, ack 1518, win 1024, length 1460
12:00:01.050100 IP 10.0.0.5.51234 > 93.184.216.34.443: Flags [F.], seq 1518, ack 6461, win 502, length 0
12:00:01.071000 IP 93.184.216.34.443 > 10.0.0.5.51234: Flags [F.], seq 6461, ack 1519, win 1024, length 0`;
const SAMPLE_TD_BAD = `12:00:01.000100 IP 10.0.0.5.51240 > 203.0.113.9.443: Flags [S], seq 777, win 64240, length 0
12:00:02.003000 IP 10.0.0.5.51240 > 203.0.113.9.443: Flags [S], seq 777, win 64240, length 0
12:00:04.010000 IP 10.0.0.5.51240 > 203.0.113.9.443: Flags [S], seq 777, win 64240, length 0
12:00:05.000000 IP 10.0.0.5.51241 > 203.0.113.10.8080: Flags [S], seq 55, win 64240, length 0
12:00:05.001000 IP 203.0.113.10.8080 > 10.0.0.5.51241: Flags [R.], seq 0, ack 56, win 0, length 0`;
function importPrefill(){ const q = new URLSearchParams(location.search), t = q.get('text') || q.get('url') || ''; if (t && !$('#imTxt').value){ $('#imTxt').value = t; } }
function bindImport(){
  const P = $('#importpane');
  P.addEventListener('input', e => { if (e.target.id === 'imTxt') importRun(true); else if (/^fw/.test(e.target.id || '')) fwInput(e.target); });
  P.addEventListener('change', e => { if (/^fw/.test(e.target.id || '')) fwInput(e.target); });
  P.addEventListener('click', e => { const id = e.target.id;
    if (id === 'imIpt'){ $('#imTxt').value = SAMPLE_IPT; FWS.src = '10.1.2.30'; FWS.dst = '192.168.50.10'; FWS.dport = 22; FWS.proto = 'tcp'; FWS.chain = 'auto'; importRun(true); } else if (id === 'imNft'){ $('#imTxt').value = SAMPLE_NFT; FWS.src = '203.0.113.7'; FWS.dst = '192.168.50.10'; FWS.dport = 3306; FWS.proto = 'tcp'; FWS.chain = 'auto'; importRun(true); } else if (id === 'imK8s'){ $('#imTxt').value = SAMPLE_K8S; FWS.dport = 5432; FWS.proto = 'tcp'; importRun(true); }
    else if (id === 'imSs' || id === 'imIp' || id === 'imCt'){ $('#imTxt').value = {imSs:SAMPLE_SS, imIp:SAMPLE_IP, imCt:SAMPLE_CT}[id]; importRun(true); }
    else if (id === 'fwReplay'){ const kind = importDetect($('#imTxt').value), r = fwRun(kind, $('#imTxt').value); if (r.error){ toast(r.error); return; } const j = fwJourney(kind, r); if (j.error){ toast(j.error); return; } SC.imported = j.journey; CACHE.clear(); setJourney('imported'); if (j.denied) setFault('drop'); }
    else if (id === 'imMine'){ const tr = importTrace($('#imTxt').value); if (mynetSave(tr)){ const my = mynetLoad(); Object.assign(CB, {name:'Home to my destination', proto:'tcp', dport:443, fault:'none', faultAt:1, nodes:[{k:'host', name:'My laptop', ip:'192.168.1.20', zone:'Home'}, {k:'mynet', name:'My internet', ip:my.dest, zone:'Internet'}, {k:'server', name:'Destination', ip:my.dest, zone:'Destination'}]}); app.page = 'build'; renderAll(false); toast('Saved on this device. Added to the builder.'); } else toast('No hops with an address to save.'); }
    else if (id === 'imTr'){ $('#imTxt').value = SAMPLE_TR; importRun(true); } else if (id === 'imTd'){ $('#imTxt').value = SAMPLE_TD; importRun(true); } else if (id === 'imTdBad'){ $('#imTxt').value = SAMPLE_TD_BAD; importRun(true); } else if (id === 'imClear'){ $('#imTxt').value = ''; importRun(true); }
    else if (id === 'imReplay'){ const r = traceToJourney(importTrace($('#imTxt').value), 'Imported trace'); if (r.error){ toast(r.error); return; } SC.imported = r.journey; CACHE.clear(); setJourney('imported'); if (r.trailing && r.journey.faults.length) setFault('dead'); } });
  const ta = P.querySelector('#imTxt'); if (ta) ta.addEventListener('drop', () => {});
}
function importRun(){
  const ta = $('#imTxt'); if (!ta) return; const t = ta.value, fmt = importDetect(t), O = $('#imOut'); $('#imFmt').textContent = t.trim() ? (fmt ? 'Detected: ' + ({trace:'traceroute / mtr', tcpdump:'tcpdump -nn', ipt:'iptables-save', nft:'nftables ruleset', k8s:'Kubernetes NetworkPolicy', ss:'ss socket table', iproute:'ip addr / ip route', conntrack:'conntrack table'})[fmt] : 'Format not recognised') : '';
  if (!t.trim()){ O.innerHTML = emptyState('notrace', 'Nothing to import yet', 'Paste text or load a sample. A traceroute can be replayed as a journey; a tcpdump capture becomes a flow table and a sequence diagram.', '<button class="btn pri" data-es-click="imTr">Load a sample traceroute</button>'); return; }
  if (fmt === 'ipt' || fmt === 'nft' || fmt === 'k8s'){ O.innerHTML = fwForm(fmt) + '<div id="fwOut"></div>'; fwPaint(fmt); return; }
  if (fmt === 'ss' || fmt === 'iproute' || fmt === 'conntrack'){ O.innerHTML = netHtml(fmt, t); return; }
  if (fmt === 'trace'){ const tr = importTrace(t); if (!tr.hops.length){ O.innerHTML = emptyState('bad', 'No hops found', 'Expected lines such as "1  192.168.1.1  1.2 ms".', ''); return; }
    const r = traceToJourney(tr, 'Imported trace'), ann = annotate(tr.hops), bad = ann.flatMap(h => h.notes.filter(n => n.k === 'bad').map(n => `Hop ${h.n}: ${n.t}`));
    O.innerHTML = `<div class="tiles"><div class="tile"><b>${tr.hops.length}</b><span>hops</span></div><div class="tile"><b>${tr.hops.filter(h => !h.ip).length}</b><span>silent</span></div><div class="tile"><b>${(tr.hops.filter(h => h.avg != null).pop() || {avg:null}).avg == null ? '—' : tr.hops.filter(h => h.avg != null).pop().avg.toFixed(1) + ' ms'}</b><span>final RTT</span></div></div>${bad.length ? bad.map(b => `<p class="note2 bad">${esc(b)}</p>`).join('') : '<p class="note2 ok">Nothing alarming in this trace.</p>'}${r.error ? `<p class="note2 bad">${esc(r.error)}</p>` : `<div class="cact"><button class="btn pri" id="imReplay">▶ Replay as a journey</button><button class="btn" id="imMine">Use as my internet path</button><span class="hint">${r.trailing ? 'The trace ends silently, so the replay includes a "goes silent" fault.' : 'Each hop becomes a device; time on the map is half the round trip.'}</span></div>`}`; return; }
  if (fmt === 'tcpdump'){ const pk = parseTcpdump(t), fl = flowAnalyze(pk); if (!pk.length){ O.innerHTML = emptyState('bad', 'No packets parsed', 'Use tcpdump -nn so addresses and ports stay numeric.', ''); return; }
    O.innerHTML = `<div class="tiles"><div class="tile"><b>${pk.length}</b><span>packets</span></div><div class="tile"><b>${fl.length}</b><span>flows</span></div><div class="tile"><b>${fl.reduce((s, f) => s + f.rst, 0)}</b><span>resets</span></div><div class="tile"><b>${fl.reduce((s, f) => s + f.rtx, 0)}</b><span>retransmits</span></div></div>` + fl.map(f => `<div class="cflow"><h3 class="mono">${esc(f.a)} ⇄ ${esc(f.b)}</h3>${f.notes.map(n => `<p class="note2 ${n.k}">${esc(n.t)}</p>`).join('')}${flowSvg(f)}</div>`).join(''); return; }
  O.innerHTML = emptyState('bad', 'Format not recognised', 'Supported: traceroute, tracert, mtr -r, tcpdump -nn, ss -tan, ip addr / ip route, conntrack -L, iptables-save, nft list ruleset and Kubernetes NetworkPolicy YAML.', '');
}
function flowSvg(f){
  const rows = f.pk.slice(0, 40), H = 40 + rows.length * 22, t0 = rows[0].ts; let h = `<svg class="cseq" viewBox="0 0 640 ${H}" role="img" aria-label="Packet sequence"><text x="110" y="16" class="gt c b">${esc(f.a)}</text><text x="530" y="16" class="gt c b">${esc(f.b)}</text><line x1="110" y1="24" x2="110" y2="${H - 6}" class="bl"/><line x1="530" y1="24" x2="530" y2="${H - 6}" class="bl"/>`;
  rows.forEach((p, i) => { const y = 40 + i * 22, x1 = p.dir ? 530 : 110, x2 = p.dir ? 110 : 530, bad = /R/.test(p.flags) || p.win === 0; h += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${bad ? 'var(--bad)' : 'var(--chg)'}" stroke-width="1.6" marker-end="url(#arr)"/><text x="320" y="${y - 4}" class="gt c s">${esc(p.proto === 'tcp' ? '[' + p.flags + '] ' + (p.seq != null ? 'seq ' + p.seq : '') + (p.len ? ' len ' + p.len : '') : p.txt.slice(0, 40))}</text><text x="4" y="${y + 3}" class="gt s">+${((p.ts - t0) * 1000).toFixed(0)}ms</text>`; });
  return h + `<defs><marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="currentColor"/></marker></defs></svg>${f.pk.length > 40 ? `<p class="hint">Showing the first 40 of ${f.pk.length} packets.</p>` : ''}`;
}

function fwInput(el){ const m = {fwSrc:'src', fwDst:'dst', fwProto:'proto', fwPort:'dport', fwChain:'chain', fwDir:'dir', fwNs:'ns', fwLb:'labels', fwPn:'pns', fwPl:'plabels', fwPip:'pip'}[el.id]; if (!m) return; FWS[m] = el.id === 'fwPort' ? +el.value || 0 : el.value; fwPaint(importDetect($('#imTxt').value)); }
function fwPaint(kind){ const o = $('#fwOut'); if (!o) return; const r = fwRun(kind, $('#imTxt').value); o.innerHTML = fwHtml(r, kind); }
const SAMPLE_IPT = `*filter
:INPUT DROP [0:0]
:FORWARD DROP [0:0]
:OUTPUT ACCEPT [0:0]
-A FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
-A FORWARD -s 10.1.0.0/16 -d 192.168.50.0/24 -p tcp -m multiport --dports 80,443 -j ACCEPT
-A FORWARD -s 10.1.9.0/24 -d 192.168.50.0/24 -p tcp --dport 22 -j ACCEPT
-A FORWARD -p icmp -j ACCEPT
COMMIT`;
const SAMPLE_NFT = `table inet filter {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state established,related accept
    ip saddr 10.0.0.0/8 tcp dport { 80, 443 } accept
    ip saddr 203.0.113.0/24 tcp dport 3306 drop
    ip saddr 192.0.2.0/24 tcp dport 3306 accept
  }
}`;
const SAMPLE_K8S = `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-allow-api
  namespace: shop
spec:
  podSelector:
    matchLabels:
      app: db
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: api
      ports:
        - protocol: TCP
          port: 5432`;
