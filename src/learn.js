"use strict";
/* ================= learn.js (v10): learning paths, check-yourself quiz, glossary on hover, challenge coaching =================
   Pure functions (pathState, pathNext, quizMake, chCoach, glossMatch) are testable; the rest draws them. */

/* ---------- 1. learning paths ---------- */
const PATHS = [
  {id:'start', title:'Start here: how a packet travels', level:1, mins:25, outcome:'Explain what happens between pressing Enter and seeing a page.', j:['primer', 'web', 'dns', 'ping', 'dhcp', 'arp', 'vlan', 'cgnatpool']},
  {id:'fix', title:'Troubleshoot like an SRE', level:2, mins:30, outcome:'Read a symptom, pick the layer, and name the command that proves it.', j:['ping', 'pmtud', 'dnsttl', 'sgnacl', 'netfilter', 'cgnatpool', 'email', 'wifi', 'ipv6nd', 'tcp_rto', 'tcp_zwin', 'tcp_close']},
  {id:'cloud', title:'AWS and hybrid networking', level:2, mins:35, outcome:'Trace traffic through subnets, gateways, peering, PrivateLink and VPN.', j:['aws', 'awspeer', 'awstgw', 'awspl', 'awsalb', 'hybrid', 'xregion', 'dxfail', 'azlb', 'cftun']},
  {id:'multi', title:'Azure and Google Cloud', level:2, mins:35, outcome:'Compare how the other two clouds filter, route and balance traffic.', j:['azpeer', 'aznsg', 'azhub', 'azagw', 'azureudr', 'gcpnat', 'gcplb', 'gcppeer']},
  {id:'k8s', title:'Kubernetes networking', level:2, mins:30, outcome:'Follow a request from outside the cluster to a pod, and through a mesh.', j:['k8s', 'k8snp', 'k8sing', 'k8spol', 'k8sdp', 'mesh', 'meshmtls', 'k8s_ndots', 'k8s_ebpf']},
  {id:'sec', title:'Security you can watch', level:2, mins:35, outcome:'See how attacks and defences change real packets.', j:['sgnacl', 'arp', 'synflood', 'dnsspoof', 'tlsmitm', 'dot1x', 'ztna', 'kerberos', 'ipsec', 'wg', 'gre']},
  {id:'route', title:'Routing and the wide area', level:3, mins:40, outcome:'Reason about BGP, MPLS, EVPN, anycast and what breaks them.', j:['bgpflap', 'bgpleak', 'bgphijack', 'mpls', 'evpn', 'anycast', 'sdwan', 'nat64', 'osfip', 'vrrp', 'multicast', 'gtpu', 'satellite']},
  {id:'apps', title:'Modern application protocols', level:2, mins:35, outcome:'Know what QUIC, HTTP/2, gRPC, MQTT, CoAP and SIP do differently.', j:['quic', 'quicmig', 'h2hol', 'ws', 'grpc', 'mqtt', 'coap', 'sip', 'cdn', 'api', 'dohj', 'cdncache', 'tls13', 'quicloss']},
  {id:'inc', title:'Real incidents, hop by hop', level:2, mins:45, outcome:'Replay ten public postmortems and name the missing safeguard in each.', j:['inc_fb', 'inc_ptcl', 'inc_leak', 'inc_dyn', 'inc_le', 'inc_rogers', 'inc_ms', 'inc_slack', 'inc_cf', 'inc_cl', 'inc_aws21', 'inc_cf19', 'inc_gcp19']},
  {id:'iv', title:'Interview warm-up', level:2, mins:30, outcome:'Rehearse the questions that come up most: web request, DNS, NAT, load balancing, BGP.', j:['web', 'dns', 'netfilter', 'k8sdp', 'awsalb', 'bgpleak', 'quic', 'dnssec']}
];
const LVN = ['', 'Beginner', 'Intermediate', 'Advanced'];
const LP = {id:lsGet('hbh-path', '')};
function pathById(id){ return PATHS.find(p => p.id === id); }
function pathJ(p){ return p.j.filter(k => SC[k]); }
function pathState(p){ const js = pathJ(p), pr = k => (app.prog && app.prog[k]) || {}; return {total:js.length, done:js.filter(k => pr(k).done).length, started:js.filter(k => pr(k).max > 0).length}; }
function pathNext(p, from){ const js = pathJ(p), pr = k => (app.prog && app.prog[k]) || {}, i = from ? js.indexOf(from) : -1; return js.slice(i + 1).find(k => !pr(k).done) || js.find(k => !pr(k).done) || js[0]; }
function pathStart(id){
  const p = pathById(id); if (!p) return; LP.id = id; lsSet('hbh-path', id); stopPlay(); lsSet('hbh-home', '1');
  const k = pathNext(p); app.page = 'journey'; setJourney(k); renderAll(true); window.scrollTo(0, 0);
  toast(p.title + ': ' + pathJ(p).indexOf(k) + ' of ' + pathJ(p).length + ' done');
}
function pathLeave(){ LP.id = ''; lsSet('hbh-path', ''); renderLearn(); }
function pathCardHtml(p){
  const st = pathState(p), pct = st.total ? Math.round(100 * st.done / st.total) : 0, cta = st.done >= st.total ? 'Replay' : st.started ? 'Continue' : 'Start';
  return `<article class="pcard ${LP.id === p.id ? 'cur' : ''}"><div class="pring" style="--p:${pct}" role="img" aria-label="${st.done} of ${st.total} journeys done"><b>${st.done}/${st.total}</b></div>
  <div class="pbody"><h3>${esc(p.title)}</h3><p>${esc(p.outcome)}</p><small>${LVN[p.level]} · about ${p.mins} min · ${st.total} journeys</small></div><button class="btn ${st.started ? '' : 'pri'}" data-lp-start="${p.id}" aria-label="${cta}: ${esc(p.title)}">${cta}</button></article>`;
}
function learnHomeHtml(){
  const cur = LP.id && pathById(LP.id), st = cur && pathState(cur);
  const cont = cur && st.done < st.total ? `<div class="hcontc"><div><small>Continue your path</small><b>${esc(cur.title)}</b><span>Next: ${esc(SC[pathNext(cur)].short)}</span></div><button class="btn pri" data-lp-start="${cur.id}">Continue</button></div>` : '';
  return cont + `<h2 id="hpaths">Learning paths</h2><div class="paths">${PATHS.map(pathCardHtml).join('')}</div>`;
}
function ensureLearn(){
  const c = $('#center'); if (!c || $('#lpath')) return;
  const mk = (id, cls, after) => { const d = document.createElement('div'); d.id = id; d.className = cls; after.after(d); return d; };
  mk('lpath', 'lpath', $('#crumb') || c.querySelector('.ctl'));
  const q = document.createElement('details'); q.id = 'lquiz'; q.className = 'lquiz'; $('#whatif') ? $('#whatif').after(q) : c.querySelector('.narr').after(q);
}
function pathBarHtml(){
  const p = LP.id && pathById(LP.id), js = p ? pathJ(p) : [], i = js.indexOf(app.j); if (!p || i < 0) return '';
  const st = pathState(p), nx = pathNext(p, app.j);
  return `<span class="lpl">Path</span><b>${esc(p.title)}</b><span class="lpc">journey ${i + 1} of ${js.length} · ${st.done} done</span>${nx && nx !== app.j ? `<button class="btn" data-lp-next="${nx}">Next: ${esc(SC[nx].short)} →</button>` : '<span class="lpc">Last journey in this path</span>'}<button class="btn" data-lp-exit aria-label="Leave this path">✕</button>`;
}

/* ---------- 2. check yourself ---------- */
function lhash(s){ let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function lsent(t){ const m = String(t || '').match(/^.*?[.!?](?=\s|$)/); return (m ? m[0] : String(t || '')).trim(); }
function cleanTag(t){ return String(t || '').replace(/\s+/g, ' ').trim(); }
function shuf(rng, a){ const r = a.slice(); for (let i = r.length - 1; i > 0; i--){ const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
function quizMake(jid, attempt){
  const S = SC[jid]; if (!S) return []; const n = S.nodes, rng = chRng(lhash(jid) + (attempt || 0) * 977), qs = [], names = [...new Set(n.map(x => x.name))];
  const mkq = (text, right, wrongs, why) => { const w = [...new Set(wrongs)].filter(x => x !== right); const opts = shuf(rng, [right, ...shuf(rng, w).slice(0, 3)]); return opts.length >= 2 ? {q:text, opts, a:opts.indexOf(right), why} : null; };
  /* 1. next hop */
  if (n.length >= 3){ const i = Math.floor(rng() * (n.length - 1)), cur = n[i], nx = n[i + 1];
    const q = mkq(`After ${cur.name}, which device does the packet reach next?`, nx.name, names.filter(x => x !== cur.name), `${nx.name}: ${lsent(nx.does)}`); if (q) qs.push(q); }
  /* 2. role of a device */
  const mid = n.map((x, i) => i).filter(i => i > 0 && i < n.length - 1 && cleanTag(n[i].tag)); const ri = mid.length ? mid[Math.floor(rng() * mid.length)] : -1;
  if (ri >= 0){ const nd = n[ri], right = cleanTag(nd.tag), others = n.map(x => cleanTag(x.tag)).filter(x => x && x !== right), pool = [];
    Object.values(SC).forEach(s => s.nodes.forEach(x => { const t = cleanTag(x.tag); if (t && t !== right && !/ORIGIN|DELIVERED/.test(t)) pool.push(t); }));
    const q = mkq(`What is the job of ${nd.name} here?`, right, [...others.filter(x => !/ORIGIN|DELIVERED/.test(x)), ...shuf(rng, [...new Set(pool)]).slice(0, 6)], lsent(nd.does)); if (q) qs.push(q); }
  /* 3. fault location */
  if (S.faults && S.faults.length){ const f = S.faults[Math.floor(rng() * S.faults.length)], at = n[f.at];
    if (at){ const q = mkq(`With "${f.label}" switched on, where does the packet stop?`, at.name, names.filter(x => x !== at.name), `${f.title}. ${lsent(f.body)}`); if (q) qs.push(q); } }
  /* 4. fallback for short journeys: destination */
  if (qs.length < 3 && n.length >= 2){ const last = n[n.length - 1], pool = [];
    Object.entries(SC).forEach(([k, s]) => { if (k !== jid) s.nodes.forEach(x => { if (x.name !== last.name && !names.includes(x.name)) pool.push(x.name); }); });
    const q = mkq(`Which device is the destination in "${S.short}"?`, last.name, [...names.filter(x => x !== last.name), ...shuf(rng, [...new Set(pool)]).slice(0, 4)], `${last.name}: ${lsent(last.does)}`); if (q) qs.push(q); }
  return qs;
}
const LQ = {j:'', attempt:0, qs:[], i:0, picks:[], seen:{}};
function quizBest(jid){ try{ return (JSON.parse(lsGet('hbh-quiz', '{}')))[jid] || 0; }catch(_){ return 0; } }
function quizSave(jid, sc){ try{ const o = JSON.parse(lsGet('hbh-quiz', '{}')); o[jid] = Math.max(o[jid] || 0, sc); lsSet('hbh-quiz', JSON.stringify(o)); }catch(_){} }
function quizReset(){ LQ.j = app.j; LQ.qs = quizMake(app.j, LQ.attempt); LQ.i = 0; LQ.picks = []; }
function quizHtml(){
  if (LQ.j !== app.j) quizReset();
  const qs = LQ.qs, best = quizBest(app.j);
  if (!qs.length) return '';
  if (LQ.i >= qs.length){
    const sc = qs.filter((q, k) => LQ.picks[k] === q.a).length; quizSave(app.j, sc); const p = LP.id && pathById(LP.id), nx = p && pathJ(p).includes(app.j) ? pathNext(p, app.j) : '';
    return `<div class="lqend" role="status"><b>${sc} of ${qs.length} correct</b><span>${sc === qs.length ? 'Nicely done.' : 'Replay the journey and look at the highlighted hop, then try new questions.'}</span><div class="labctl"><button class="btn" data-lq-again>Try new questions</button>${nx && nx !== app.j ? `<button class="btn pri" data-lp-next="${nx}">Next: ${esc(SC[nx].short)} →</button>` : ''}</div></div>`;
  }
  const q = qs[LQ.i], pk = LQ.picks[LQ.i], ans = pk !== undefined;
  return `<div class="lqq"><p class="lqh">Question ${LQ.i + 1} of ${qs.length}</p><p class="lqt" id="lqt">${esc(q.q)}</p><div class="lqo" role="group" aria-labelledby="lqt">${q.opts.map((o, k) => `<button class="lqopt ${ans ? (k === q.a ? 'good' : k === pk ? 'bad' : '') : ''}" data-lq-pick="${k}" ${ans ? 'disabled' : ''} aria-pressed="${pk === k}">${esc(o)}</button>`).join('')}</div>
  ${ans ? `<div class="lqx" role="status"><b>${pk === q.a ? 'Correct.' : 'Not quite.'}</b> ${esc(q.why)}</div><button class="btn pri" data-lq-next>${LQ.i + 1 >= qs.length ? 'See score' : 'Next question'}</button>` : ''}</div>`;
}
function drawQuiz(){
  const d = $('#lquiz'); if (!d) return; const jr = app.page === 'journey'; d.hidden = !jr; if (!jr) return;
  const qs = LQ.j === app.j ? LQ.qs : quizMake(app.j, LQ.attempt), best = quizBest(app.j), g = geom(), last = app.s >= g.count - 1;
  const sum = `<summary>Check yourself <span class="lqs">${qs.length} questions${best ? ' · best ' + best + '/' + qs.length : ''}</span></summary>`;
  const keep = d.open;
  d.innerHTML = sum + `<div class="lqb" id="lqb">${quizHtml()}</div>`;
  if (last && !LQ.seen[app.j] && !reduced){ LQ.seen[app.j] = 1; d.open = true; d.classList.add('pulse'); setTimeout(() => d.classList.remove('pulse'), 2400); } else d.open = keep;
}

/* ---------- 3. challenge coaching ---------- */
const CH_LAYER = {drop:'The packet vanishes and nothing comes back. Think of a firewall rule, a missing route or a dead link.', mtu:'Small requests work but big ones hang. Think of a size limit on a link.', ttl:'The packet ran out of hops. Think of a loop or a TTL that is too small.', l7:'The network path works and the application answers with an error. Think of the app layer.'};
function chCoach(q, wrongCount, stage, wrongOpts){
  if (!q || wrongCount < 2) return null; const S = SC[q.j], f = S && S.faults.find(x => x.id === q.fid); if (!f) return null;
  if (stage === 'hop'){
    if (wrongCount >= 4){ const rest = q.hops.map((h, i) => i).filter(i => i !== q.hop && i !== 0).slice(0, 2); return {lvl:3, text:`Two devices that are not it: ${rest.map(i => q.hops[i].n).join(' and ')}. The packet gets as far as the device before the failing one.`}; }
    if (wrongCount >= 3) return {lvl:2, text:`It happens in the "${q.hops[q.hop].z}" part of the path.`};
    return {lvl:1, text:CH_LAYER[f.type] || CH_LAYER.drop};
  }
  if ((wrongOpts || []).length >= 2) return {lvl:2, text:`The answer starts with "${String(q.correct).split(' ').slice(0, 2).join(' ')}…"`};
  return {lvl:1, text:CH_LAYER[f.type] || CH_LAYER.drop};
}
function chCoachPaint(){
  const el = $('#chpane'); if (!el || !CH.q || CH.i >= CH.rounds || CH.stage === 'done') return; const c = chCoach(CH.q, CH.stage === 'hop' ? CH.wrong : CH.wrongOpts.length + CH.wrong, CH.stage, CH.wrongOpts); const old = el.querySelector('.coach'); if (old) old.remove(); if (!c) return;
  const h = el.querySelector('.chhops'); if (!h) return; const d = document.createElement('div'); d.className = 'coach'; d.setAttribute('role', 'status'); d.innerHTML = `<b>Coach</b> ${esc(c.text)}`; h.before(d);
}
const _drawCh = drawChallenge; drawChallenge = function(){ _drawCh.apply(this, arguments); chCoachPaint(); };

/* ---------- 4. glossary on hover ---------- */
const GLOSS = {
  'NAT':'Network Address Translation: a router rewrites addresses (and often ports) so many private hosts share one public address.',
  'CGNAT':'Carrier-grade NAT: your ISP shares one public address among many customers, so you may not be reachable from outside.',
  'SNAT':'Source NAT: rewrites the source address, usually so private hosts can reach the internet.',
  'DNAT':'Destination NAT: rewrites the destination address, for example to forward a public port to a private server.',
  'MTU':'Maximum Transmission Unit: the largest packet a link carries, commonly 1500 bytes on Ethernet.',
  'MSS':'Maximum Segment Size: the largest TCP payload a host will accept, set during the handshake.',
  'TTL':'Time To Live: a counter that each router lowers by one. At zero the packet is discarded, which stops loops.',
  'SYN':'The first TCP packet: "I want to open a connection".',
  'ACK':'A TCP acknowledgement: "I received everything up to this byte".',
  'TCP':'Transmission Control Protocol: reliable, ordered delivery with a handshake, retransmission and congestion control.',
  'UDP':'User Datagram Protocol: no handshake and no delivery guarantee, so it is fast and simple.',
  'ICMP':'Internet Control Message Protocol: error and test messages such as ping replies and "TTL exceeded".',
  'ARP':'Address Resolution Protocol: asks "who has this IPv4 address?" to learn a neighbour\'s MAC address.',
  'MAC':'Media Access Control address: the hardware address used to deliver a frame on the local network.',
  'VLAN':'Virtual LAN: splits one switch into separate broadcast domains using a tag.',
  'BGP':'Border Gateway Protocol: how networks on the internet tell each other which addresses they can reach.',
  'OSPF':'Open Shortest Path First: a link-state routing protocol used inside one organisation.',
  'RPKI':'Resource Public Key Infrastructure: signed records that say which network may originate a prefix.',
  'DNS':'Domain Name System: turns names like example.com into IP addresses.',
  'DNSSEC':'DNS Security Extensions: signatures that let a resolver check an answer was not forged.',
  'DHCP':'Dynamic Host Configuration Protocol: hands out an address, gateway and DNS server when a device joins a network.',
  'TLS':'Transport Layer Security: encrypts and authenticates a connection, the "S" in HTTPS.',
  'SNI':'Server Name Indication: the site name sent at the start of a TLS handshake so one IP can host many sites.',
  'mTLS':'Mutual TLS: both client and server present certificates.',
  'CDN':'Content Delivery Network: servers near users that cache and serve content.',
  'WAF':'Web Application Firewall: filters HTTP requests for known attack patterns.',
  'VPN':'Virtual Private Network: an encrypted tunnel across an untrusted network.',
  'IPsec':'A suite of protocols that encrypts and authenticates IP packets, often for site-to-site VPNs.',
  'GRE':'Generic Routing Encapsulation: wraps one packet inside another to carry it across a network.',
  'VXLAN':'Virtual Extensible LAN: carries Layer 2 frames inside UDP so a Layer 2 network can span a Layer 3 one.',
  'EVPN':'Ethernet VPN: uses BGP to share MAC and IP reachability in data-centre fabrics.',
  'MPLS':'Multiprotocol Label Switching: forwards on short labels instead of looking up IP addresses at every hop.',
  'QoS':'Quality of Service: giving some traffic priority over other traffic when a link is busy.',
  'ECMP':'Equal-Cost Multi-Path: spreads flows across several equally good routes.',
  'STP':'Spanning Tree Protocol: blocks redundant switch links to prevent Layer 2 loops.',
  'VRRP':'Virtual Router Redundancy Protocol: two routers share one gateway address so one can take over.',
  'PMTUD':'Path MTU Discovery: finding the largest packet that fits along a whole path.',
  'checksum':'A small number computed from the data, used to detect corruption.',
  'conntrack':'The Linux connection tracker: remembers each flow so NAT and stateful firewalls can match replies.',
  'iptables':'The classic Linux firewall and NAT tool that edits netfilter rules.',
  'netfilter':'The Linux kernel framework that filters and rewrites packets.',
  'kube-proxy':'A Kubernetes component that programs rules so a Service address reaches one of its pods.',
  'NodePort':'A Kubernetes Service type that opens the same port on every node.',
  'Ingress':'Kubernetes rules for routing external HTTP requests to Services.',
  'CNI':'Container Network Interface: the plugin that gives pods their network.',
  'sidecar':'A helper container that runs beside an app container, for example a mesh proxy.',
  'Envoy':'A widely used proxy that service meshes run as a sidecar.',
  'gRPC':'A remote procedure call framework that runs over HTTP/2.',
  'QUIC':'A transport built on UDP with encryption and multiplexed streams, used by HTTP/3.',
  'anycast':'The same address is announced from many places, and routing sends you to the nearest.',
  'multicast':'One packet delivered to many interested receivers instead of one.',
  'IGMP':'Internet Group Management Protocol: hosts tell routers which multicast groups they want.',
  'SLAAC':'Stateless Address Autoconfiguration: an IPv6 host builds its own address from a router\'s prefix.',
  'MITM':'Man-in-the-middle: an attacker sits between two parties and can read or change traffic.',
  'DDoS':'Distributed denial of service: many sources flood a target so real users cannot get through.',
  'ZTNA':'Zero-trust network access: every request is checked for identity and device health, wherever it comes from.',
  'SSO':'Single sign-on: one login for many applications.',
  'MFA':'Multi-factor authentication: a second proof of identity, such as a code.',
  'RADIUS':'A protocol that lets network devices ask a central server whether a user may connect.',
  '802.1X':'Port-based network access control: a device must authenticate before the port passes traffic.',
  'Kerberos':'A ticket-based login system used in many corporate networks.',
  'JWT':'JSON Web Token: a signed token that carries claims about a user.',
  'TGW':'AWS Transit Gateway: a hub that connects many VPCs and networks.',
  'VPC':'Virtual Private Cloud: your own isolated network inside a cloud provider.',
  'NACL':'Network ACL: a stateless allow/deny list on a subnet.',
  'NSG':'Network Security Group: Azure\'s allow/deny rules for a subnet or network interface.',
  'UDR':'User-defined route: a custom route in a cloud route table.',
  'NVA':'Network virtual appliance: a firewall or router that runs as a VM.',
  'PrivateLink':'A private connection to a service that never crosses the public internet.',
  'peering':'A direct connection between two networks so they can exchange traffic.',
  'BFD':'Bidirectional Forwarding Detection: very fast detection of a failed link.',
  'RTT':'Round-trip time: how long a packet takes to go and come back.',
  'jitter':'Variation in packet delay, which hurts voice and video.',
  'SYN flood':'An attack that sends many SYNs and never finishes the handshake, filling the server\'s table.',
  'IPv6':'The newer internet protocol with 128-bit addresses.',
  'TCP/IP':'The protocol family the internet runs on.',
  'HTTP/2':'A version of HTTP that multiplexes many requests over one connection.',
  'HTTP/3':'HTTP over QUIC.',
  'load balancer':'Spreads incoming requests over several servers.',
  'default gateway':'The router a host uses for any address that is not on its own subnet.',
  'prefix':'The network part of an address, written like 192.0.2.0/24.',
  'route leak':'A route announced to a network that should never have received it.',
  'blackhole':'A place where packets silently disappear.',
  'resolver':'A server that looks up DNS answers on a client\'s behalf.',
  'authoritative':'The DNS server that holds the real records for a domain.'
};
const GL = {on:lsGet('hbh-gl', '1') === '1', tip:null};
const GLK = Object.keys(GLOSS).sort((a, b) => b.length - a.length), GLRX = new RegExp('(^|[^\\w/.-])(' + GLK.map(k => k.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')).join('|') + ')(?![\\w/-])', 'g');
function glossMatch(text, max){
  const seen = new Set(), out = []; GLRX.lastIndex = 0; let m;
  while ((m = GLRX.exec(text)) && out.length < (max || 6)){ const t = m[2]; if (seen.has(t)) continue; seen.add(t); out.push({term:t, at:m.index + m[1].length}); }
  return out;
}
function glossApply(root){
  if (!GL.on || !root) return;
  const SKIP = 'code,pre,button,a,svg,textarea,select,abbr,script,style,input,summary,.hex,.gl';
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => (n.nodeValue.length > 2 && !n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT}), nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
  const used = new Set(); root.querySelectorAll('abbr.gl').forEach(a => used.add(a.dataset.term)); let budget = 6 - used.size;
  for (const tn of nodes){
    if (budget <= 0) break; const hits = glossMatch(tn.nodeValue, 3).filter(h => !used.has(h.term)); if (!hits.length) continue;
    const h = hits[0]; used.add(h.term); budget--; const t = tn.nodeValue, a = document.createElement('abbr'); a.className = 'gl'; a.tabIndex = 0; a.dataset.term = h.term; a.textContent = h.term;
    const after = tn.splitText(h.at); after.nodeValue = after.nodeValue.slice(h.term.length); tn.after(a);
  }
}
function glossTip(el){
  let tip = $('#gltip'); if (!tip){ tip = document.createElement('div'); tip.id = 'gltip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.appendChild(tip); }
  if (!el){ tip.hidden = true; document.querySelectorAll('abbr.gl[aria-describedby]').forEach(a => a.removeAttribute('aria-describedby')); return; }
  const t = el.dataset.term; tip.innerHTML = `<b>${esc(t)}</b> ${esc(GLOSS[t] || '')}`; tip.hidden = false; el.setAttribute('aria-describedby', 'gltip');
  const r = el.getBoundingClientRect(), tw = Math.min(300, innerWidth - 16); tip.style.maxWidth = tw + 'px'; const th = tip.offsetHeight; let x = Math.max(8, Math.min(innerWidth - tw - 8, r.left)), y = r.bottom + 6; if (y + th > innerHeight - 8) y = Math.max(8, r.top - th - 6);
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function glToggle(){ GL.on = !GL.on; lsSet('hbh-gl', GL.on ? '1' : '0'); const b = $('#bGl'); if (b){ b.setAttribute('aria-pressed', String(GL.on)); b.textContent = GL.on ? 'Explain terms on hover: on' : 'Explain terms on hover: off'; } if (!GL.on){ glossTip(null); document.querySelectorAll('abbr.gl').forEach(a => a.replaceWith(document.createTextNode(a.textContent))); } else renderAll(false); }

/* ---------- render hook and events ---------- */
function renderLearn(){
  ensureLearn(); const jr = app.page === 'journey', lp = $('#lpath'); if (!lp) return;
  lp.hidden = !jr; if (jr){ const h = pathBarHtml(); lp.innerHTML = h; lp.hidden = !h; drawQuiz(); [$('.narr'), $('#ibody'), $('#faultBox')].forEach(glossApply); }
  else { const q = $('#lquiz'); if (q) q.hidden = true; if (app.page === 'ch') glossApply($('#chpane')); }
  const h1 = $('#pgh1'); if (h1){ h1.hidden = app.page === 'home'; h1.textContent = 'Hop by Hop: ' + ({journey: (SC[app.j] && SC[app.j].short) || 'journey', ch: 'Challenge mode'}[app.page] || app.page); }
  document.body.dataset.lp = LP.id || '';
}
const _raL = renderAll; renderAll = function(a){ const r = _raL.apply(this, arguments); try{ renderLearn(); }catch(e){ if (window.console) console.error(e); } return r; };
function bindLearn(){
  document.addEventListener('click', e => {
    const t = e.target; if (!t.closest) return;
    let b;
    if ((b = t.closest('[data-lp-start]'))){ pathStart(b.dataset.lpStart); return; }
    if ((b = t.closest('[data-lp-next]'))){ stopPlay(); setJourney(b.dataset.lpNext); window.scrollTo(0, 0); return; }
    if (t.closest('[data-lp-exit]')){ pathLeave(); return; }
    if ((b = t.closest('[data-lq-pick]'))){ LQ.picks[LQ.i] = +b.dataset.lqPick; drawQuiz(); const x = $('#lquiz'); if (x) x.open = true; const nb = $('[data-lq-next]'); if (nb) nb.focus(); return; }
    if (t.closest('[data-lq-next]')){ LQ.i++; drawQuiz(); const x = $('#lquiz'); if (x) x.open = true; const f = $('#lqt') || $('.lqend b'); if (f){ f.tabIndex = -1; f.focus(); } return; }
    if (t.closest('[data-lq-again]')){ LQ.attempt++; quizReset(); drawQuiz(); const x = $('#lquiz'); if (x) x.open = true; const f = $('#lqt'); if (f){ f.tabIndex = -1; f.focus(); } return; }
    if (t.id === 'bGl'){ glToggle(); return; }
    const gl = t.closest('abbr.gl'); if (gl){ const same = $('#gltip') && !$('#gltip').hidden && gl.getAttribute('aria-describedby'); glossTip(same ? null : gl); return; }
    if (!t.closest('#gltip')) glossTip(null);
  });
  document.addEventListener('mouseover', e => { const gl = e.target.closest && e.target.closest('abbr.gl'); if (gl) glossTip(gl); });
  document.addEventListener('mouseout', e => { const gl = e.target.closest && e.target.closest('abbr.gl'); if (gl && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('abbr.gl'))) glossTip(null); });
  document.addEventListener('focusin', e => { const gl = e.target.closest && e.target.closest('abbr.gl'); if (gl) glossTip(gl); });
  document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest('abbr.gl')) glossTip(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') glossTip(null); });
  const b = $('#bGl'); if (b){ b.setAttribute('aria-pressed', String(GL.on)); b.textContent = GL.on ? 'Explain terms on hover: on' : 'Explain terms on hover: off'; }
  renderLearn();
}
