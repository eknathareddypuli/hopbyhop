"use strict";
/* ================= fwcfg.js (v8): firewall config -> verdict + journey (iptables, nftables, Kubernetes NetworkPolicy) ================= */
function fwIp2n(s){ const m = IPRE.exec(s || ''); return m ? ((+m[1] << 24) >>> 0) + (+m[2] << 16) + (+m[3] << 8) + +m[4] : null; }
function inCidr(ip, c){ const [a, p] = String(c).split('/'), x = fwIp2n(ip), y = fwIp2n(a); if (x == null || y == null) return false; const bits = p == null ? 32 : +p; if (!(bits >= 0 && bits <= 32)) return false; const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0; return ((x & mask) >>> 0) === ((y & mask) >>> 0); }
function portsOf(s){ return String(s).replace(/[{}\s]/g, '').split(/[,]/).filter(Boolean).map(x => { const m = x.split(/[:-]/); return [+m[0], +(m[1] || m[0])]; }).filter(r => r[0] >= 0 && r[0] <= 65535); }
const inPorts = (rs, p) => rs.some(([a, b]) => p >= a && p <= b);

/* ---------- iptables-save ---------- */
function parseIptables(txt){
  const chains = {}, pol = {}; let table = null, n = 0; const unm = new Set();
  for (const raw of txt.split('\n')){ n++; const line = raw.trim(); if (!line || line[0] === '#') continue;
    if (line[0] === '*'){ table = line.slice(1); continue; } if (line === 'COMMIT'){ continue; }
    if (table !== 'filter') continue;
    let m = line.match(/^:(\S+)\s+(\S+)/); if (m){ chains[m[1]] = chains[m[1]] || []; if (m[2] !== '-') pol[m[1]] = m[2]; continue; }
    m = line.match(/^-A\s+(\S+)\s+(.*)$/); if (!m) continue; const toks = m[2].match(/"[^"]*"|\S+/g) || [], r = {n, line, conds:{}, un:[], target:null}; let neg = false;
    for (let i = 0; i < toks.length; i++){ const t = toks[i];
      if (t === '!'){ neg = true; continue; }
      const val = () => { let v = toks[++i]; if (v === '!'){ neg = true; v = toks[++i]; } return v; };
      if (t === '-s' || t === '--source'){ const v = val(); r.conds.src = {neg, v: v.split(',')}; }
      else if (t === '-d' || t === '--destination'){ const v = val(); r.conds.dst = {neg, v: v.split(',')}; }
      else if (t === '-p' || t === '--protocol'){ const v = val(); r.conds.proto = {neg, v: v.toLowerCase()}; }
      else if (t === '--dport' || t === '--destination-port' || t === '--dports'){ r.conds.dport = {neg, v: portsOf(val())}; }
      else if (t === '--sport' || t === '--source-port' || t === '--sports'){ r.conds.sport = {neg, v: portsOf(val())}; }
      else if (t === '--ctstate' || t === '--state'){ r.conds.ct = {neg, v: val().split(',').map(x => x.toUpperCase())}; }
      else if (t === '-i' || t === '--in-interface' || t === '-o' || t === '--out-interface'){ r.un.push(t + ' ' + val()); }
      else if (t === '-m' || t === '--match'){ i++; }
      else if (t === '-j' || t === '-g'){ r.target = toks[++i]; }
      else if (/^--/.test(t) && toks[i + 1] && !/^-/.test(toks[i + 1])){ r.un.push(t + ' ' + toks[++i]); }
      neg = false; }
    (chains[m[1]] = chains[m[1]] || []).push(r); }
  return {chains, pol};
}
function ruleMatch(r, pk){
  const why = []; let ok = true; const c = r.conds, flip = (x, b) => x.neg ? !b : b;
  if (c.src){ const b = flip(c.src, c.src.v.some(v => inCidr(pk.src, v))); if (!b){ ok = false; why.push('source ' + pk.src + ' does not match'); } }
  if (c.dst){ const b = flip(c.dst, c.dst.v.some(v => inCidr(pk.dst, v))); if (!b){ ok = false; why.push('destination ' + pk.dst + ' does not match'); } }
  if (c.proto && c.proto.v !== 'all'){ const b = flip(c.proto, c.proto.v === pk.proto); if (!b){ ok = false; why.push('protocol is ' + pk.proto); } }
  if (c.dport){ const b = flip(c.dport, pk.proto !== 'icmp' && inPorts(c.dport.v, pk.dport)); if (!b){ ok = false; why.push('port ' + pk.dport + ' not in rule'); } }
  if (c.sport){ const b = flip(c.sport, inPorts(c.sport.v, pk.sport)); if (!b){ ok = false; why.push('source port does not match'); } }
  if (c.ct){ const b = flip(c.ct, c.ct.v.includes('NEW')); if (!b){ ok = false; why.push('a new connection is not ' + c.ct.v.join('/').toLowerCase()); } }
  return {ok, why};
}
function evalChain(chains, name, pk, trace, depth){
  for (const r of chains[name] || []){
    const m = ruleMatch(r, pk); trace.push({n:r.n, text:r.line, match:m.ok, why:m.why.join('; '), un:r.un, chain:name});
    if (!m.ok) continue; const t = r.target;
    if (t === 'ACCEPT' || t === 'DROP' || t === 'REJECT') return {verdict:t, rule:r};
    if (t === 'RETURN') return {verdict:null};
    if (t && chains[t] && depth < 8){ const x = evalChain(chains, t, pk, trace, depth + 1); if (x.verdict) return x; }
  }
  return {verdict:null};
}
function iptEval(cfg, chain, pk){ const trace = [], x = evalChain(cfg.chains, chain, pk, trace, 0); if (x.verdict) return {verdict:x.verdict, rule:x.rule, trace, by:'rule'}; const p = cfg.pol[chain] || 'ACCEPT'; return {verdict:p, rule:null, trace, by:'policy'}; }

/* ---------- nftables ---------- */
function parseNft(txt){
  const chains = []; const src = txt.replace(/#.*$/gm, ''); let n = 0; const lineOf = idx => src.slice(0, idx).split('\n').length;
  const re = /chain\s+(\S+)\s*\{/g; let m;
  while ((m = re.exec(src))){ let d = 1, i = re.lastIndex; const st = i; while (i < src.length && d){ if (src[i] === '{') d++; else if (src[i] === '}') d--; i++; } const body = src.slice(st, i - 1), name = m[1], hk = body.match(/hook\s+(\w+)/), pr = body.match(/priority\s+(-?\w+)/), po = body.match(/policy\s+(\w+)/);
    const rules = []; let off = 0; body.split(/\n|;(?![^{]*\})/).forEach(part => { const t = part.trim(); const ln = lineOf(st + body.indexOf(part, off)); off = Math.max(0, body.indexOf(part, off)); if (!t || /^type\s|^policy\b/.test(t)) return; rules.push(nftRule(t, ln)); });
    chains.push({name, hook:hk ? hk[1] : null, prio:pr ? pr[1] : '0', policy:po ? po[1] : 'accept', rules}); re.lastIndex = i; }
  return chains;
}
function nftRule(t, ln){
  const r = {n:ln, line:t, conds:{}, un:[], target:null}, set = s => s.replace(/[{}]/g, '').split(',').map(x => x.trim()).filter(Boolean);
  let m;
  if ((m = t.match(/ip\s+saddr\s+(!=\s*)?(\{[^}]*\}|\S+)/))) r.conds.src = {neg:!!m[1], v:set(m[2])};
  if ((m = t.match(/ip\s+daddr\s+(!=\s*)?(\{[^}]*\}|\S+)/))) r.conds.dst = {neg:!!m[1], v:set(m[2])};
  if ((m = t.match(/\b(tcp|udp)\s+dport\s+(!=\s*)?(\{[^}]*\}|[\d:-]+)/))){ r.conds.proto = {neg:false, v:m[1]}; r.conds.dport = {neg:!!m[2], v:portsOf(m[3])}; }
  if ((m = t.match(/\b(tcp|udp)\s+sport\s+(!=\s*)?(\{[^}]*\}|[\d:-]+)/))){ r.conds.proto = {neg:false, v:m[1]}; r.conds.sport = {neg:!!m[2], v:portsOf(m[3])}; }
  if ((m = t.match(/(?:meta\s+l4proto|ip\s+protocol)\s+(tcp|udp|icmp)/))) r.conds.proto = {neg:false, v:m[1]};
  if (/^icmp\b/.test(t) && !r.conds.proto) r.conds.proto = {neg:false, v:'icmp'};
  if ((m = t.match(/ct\s+state\s+(\{[^}]*\}|\S+)/))) r.conds.ct = {neg:false, v:set(m[1]).map(x => x.toUpperCase())};
  if ((m = t.match(/\b(iifname|oifname|iif|oif)\s+("?[\w*.-]+"?)/))) r.un.push(m[1] + ' ' + m[2]);
  if ((m = t.match(/\b(accept|drop|reject|return)\b/))) r.target = m[1].toUpperCase(); else if ((m = t.match(/\b(?:jump|goto)\s+(\S+)/))) r.target = m[1];
  return r;
}
function nftEval(chains, hook, pk){
  const base = chains.filter(c => c.hook === hook).sort((a, b) => parseInt(a.prio) - parseInt(b.prio)), c = base[0]; if (!c) return null;
  const map = {}; chains.forEach(x => { map[x.name] = x.rules; }); const trace = [], x = evalChain(map, c.name, pk, trace, 0);
  if (x.verdict) return {verdict:x.verdict, rule:x.rule, trace, by:'rule', chain:c.name};
  return {verdict:c.policy.toUpperCase(), rule:null, trace, by:'policy', chain:c.name};
}

/* ---------- Kubernetes NetworkPolicy (small YAML subset) ---------- */
function yamlParse(txt){
  const docs = txt.split(/^---\s*$/m).map(d => d.split('\n').map(l => l.replace(/\s+#.*$/, '').replace(/^#.*$/, '')).filter(l => l.trim()).map(l => ({ind:l.match(/^ */)[0].length, t:l.trim()}))).filter(d => d.length);
  const scalar = s => { s = s.trim(); if (s === '{}') return {}; if (s === '[]') return []; if (/^\{.+\}$/.test(s)) return Object.fromEntries(s.slice(1, -1).split(',').map(x => x.split(':').map(y => y.trim())).filter(a => a[0]).map(a => [a[0], scalar(a.slice(1).join(':'))])); if (/^\[.*\]$/.test(s)) return s.slice(1, -1).split(',').map(x => scalar(x)).filter(x => x !== ''); if (/^(['"]).*\1$/.test(s)) return s.slice(1, -1); if (/^-?\d+$/.test(s)) return +s; if (s === 'true') return true; if (s === 'false') return false; if (s === 'null' || s === '~') return null; return s; };
  return docs.map(L => { let i = 0;
    const block = ind => { if (i >= L.length) return null; return L[i].t.startsWith('- ') || L[i].t === '-' ? list(L[i].ind) : map(L[i].ind); };
    const list = ind => { const out = []; while (i < L.length && L[i].ind === ind && (L[i].t.startsWith('- ') || L[i].t === '-')){ const rest = L[i].t.slice(1).trim(); if (!rest){ i++; out.push(i < L.length && L[i].ind > ind ? block(L[i].ind) : null); } else if (/^[^'"\s][^:]*:(\s|$)/.test(rest)){ L[i] = {ind:ind + 2, t:rest}; out.push(map(ind + 2)); } else { i++; out.push(scalar(rest)); } } return out; };
    const map = ind => { const o = {}; while (i < L.length && L[i].ind === ind && !L[i].t.startsWith('- ')){ const m = L[i].t.match(/^([^:]+?):(?:\s+(.*))?$/); if (!m){ i++; continue; } const k = m[1].replace(/^['"]|['"]$/g, ''); i++; if (m[2] != null && m[2] !== '') o[k] = scalar(m[2]); else if (i < L.length && (L[i].ind > ind || (L[i].ind === ind && L[i].t.startsWith('- ')))) o[k] = block(L[i].ind); else o[k] = null; } return o; };
    return block(L[0].ind); });
}
const subset = (sel, labels) => Object.entries((sel && sel.matchLabels) || {}).every(([k, v]) => String(labels[k]) === String(v));
function k8sEval(docs, q){ /* q: {dir, ns, labels (target), pns, plabels, pip, port, proto} */
  const pols = docs.filter(d => d && d.kind === 'NetworkPolicy'), trace = []; const tl = Object.assign({}, q.labels);
  const selected = pols.filter(p => ((p.metadata && p.metadata.namespace) || 'default') === q.ns && subset(p.spec && p.spec.podSelector, tl) && (((p.spec && p.spec.policyTypes) || (p.spec && p.spec.egress ? ['Ingress', 'Egress'] : ['Ingress'])).includes(q.dir === 'ingress' ? 'Ingress' : 'Egress')));
  pols.forEach(p => { const nm = (p.metadata && p.metadata.name) || '?'; trace.push({text:'NetworkPolicy ' + nm, match:selected.includes(p), why:selected.includes(p) ? 'selects the pod' : 'does not select the pod (namespace, labels or policyTypes differ)'}); });
  if (!selected.length) return {verdict:'ACCEPT', by:'default', trace, why:'No policy selects this pod, so everything is allowed.'};
  for (const p of selected){ const rules = (p.spec && (q.dir === 'ingress' ? p.spec.ingress : p.spec.egress)) || [], nm = p.metadata.name, pn = p.metadata.namespace || 'default';
    for (let ri = 0; ri < rules.length; ri++){ const r = rules[ri] || {}, peers = (q.dir === 'ingress' ? r.from : r.to), ports = r.ports;
      const pm = !peers || !peers.length || peers.some(e => { const hasIp = e.ipBlock, ns = e.namespaceSelector, ps = e.podSelector; if (hasIp) return inCidr(q.pip, e.ipBlock.cidr) && !((e.ipBlock.except || []).some(x => inCidr(q.pip, x))); const nsOk = ns ? subset(ns, {'kubernetes.io/metadata.name':q.pns}) : q.pns === pn; return nsOk && (ps ? subset(ps, q.plabels) : true); });
      const qp = !ports || !ports.length || ports.some(x => String(x.protocol || 'TCP').toUpperCase() === q.proto.toUpperCase() && (x.port == null || (typeof x.port === 'number' ? (q.port >= x.port && q.port <= (x.endPort || x.port)) : false)));
      trace.push({text:`${nm}: ${q.dir} rule ${ri + 1}`, match:pm && qp, why:!pm ? 'peer does not match' : !qp ? 'port or protocol does not match' : 'peer and port match'});
      if (pm && qp) return {verdict:'ACCEPT', by:'rule', rule:{line:`${nm}: ${q.dir} rule ${ri + 1}`, n:ri + 1}, trace}; } }
  return {verdict:'DROP', by:'policy', trace, why:'The pod is selected by a policy but no rule allows this traffic, so it is denied.'};
}

/* ---------- UI glue ---------- */
const FWS = {src:'10.1.2.30', dst:'192.168.50.10', proto:'tcp', dport:443, sport:50123, chain:'auto', ns:'shop', labels:'app=db', pns:'shop', plabels:'app=api', pip:'10.244.1.5', dir:'ingress'};
const lbl = s => Object.fromEntries(String(s).split(',').map(x => x.trim().split('=')).filter(a => a[0] && a[1] != null));
function fwDetect(t){ if (/kind:\s*NetworkPolicy/.test(t)) return 'k8s'; if (/^\s*(table\s+(ip6?|inet)\s+\S+\s*\{|chain\s+\S+\s*\{)/m.test(t) || /\bhook\s+(input|forward|output)\b/.test(t)) return 'nft'; if (/^\*(filter|nat|mangle)\b|^-A\s+\S+\s|^:(INPUT|FORWARD|OUTPUT)\s/m.test(t)) return 'ipt'; return null; }
function fwForm(kind){
  const f = (id, l, v, w) => `<label>${l} <input id="${id}" value="${esc(v)}" style="width:${w || 120}px"></label>`;
  if (kind === 'k8s') return `<div class="labctl"><label>Direction <select id="fwDir"><option value="ingress" ${FWS.dir === 'ingress' ? 'selected' : ''}>ingress to the target pod</option><option value="egress" ${FWS.dir === 'egress' ? 'selected' : ''}>egress from the target pod</option></select></label>${f('fwNs', 'Target namespace', FWS.ns, 90)}${f('fwLb', 'Target labels', FWS.labels, 130)}${f('fwPn', 'Peer namespace', FWS.pns, 90)}${f('fwPl', 'Peer labels', FWS.plabels, 130)}${f('fwPip', 'Peer IP', FWS.pip, 110)}${f('fwPort', 'Port', FWS.dport, 60)}<label>Proto <select id="fwProto"><option>tcp</option><option ${FWS.proto === 'udp' ? 'selected' : ''}>udp</option></select></label></div>`;
  return `<div class="labctl">${f('fwSrc', 'Source IP', FWS.src)}${f('fwDst', 'Destination IP', FWS.dst)}<label>Proto <select id="fwProto">${['tcp', 'udp', 'icmp'].map(p => `<option ${FWS.proto === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>${f('fwPort', 'Dest port', FWS.dport, 60)}<label>Chain <select id="fwChain">${['auto', 'FORWARD', 'INPUT', 'OUTPUT'].map(c => `<option ${FWS.chain === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div><p class="hint">The packet is treated as a new connection. Interfaces and NAT are not modelled.</p>`;
}
function fwRun(kind, t){
  const pk = {src:FWS.src, dst:FWS.dst, proto:FWS.proto, dport:+FWS.dport, sport:+FWS.sport, ct:'NEW'}; let r, hook;
  if (kind === 'k8s'){ const docs = yamlParse(t); r = k8sEval(docs, {dir:FWS.dir, ns:FWS.ns, labels:lbl(FWS.labels), pns:FWS.pns, plabels:lbl(FWS.plabels), pip:FWS.pip, port:+FWS.dport, proto:FWS.proto}); r.kind = 'k8s'; return r; }
  if (!ipOk(pk.src) || !ipOk(pk.dst)) return {error:'Enter valid IPv4 source and destination addresses.'};
  if (kind === 'ipt'){ const cfg = parseIptables(t), ch = FWS.chain === 'auto' ? (cfg.chains.FORWARD ? 'FORWARD' : 'INPUT') : FWS.chain; if (!cfg.chains[ch]) return {error:'No chain ' + ch + ' in the filter table.'}; r = iptEval(cfg, ch, pk); r.chainName = ch; r.kind = 'ipt'; return r; }
  const ch = parseNft(t); hook = FWS.chain === 'auto' ? (ch.some(c => c.hook === 'forward') ? 'forward' : 'input') : FWS.chain.toLowerCase(); r = nftEval(ch, hook, pk); if (!r) return {error:'No base chain with hook ' + hook + ' found.'}; r.chainName = r.chain; r.kind = 'nft'; return r;
}
function fwHtml(r, kind){
  if (r.error) return `<p class="note2 bad">${esc(r.error)}</p>`; const denied = r.verdict === 'DROP' || r.verdict === 'REJECT';
  const head = `<div class="tiles"><div class="tile"><b class="${denied ? 'bad' : 'ok'}">${esc(r.verdict)}</b><span>verdict${r.chainName ? ' · chain ' + esc(r.chainName) : ''}</span></div><div class="tile"><b>${r.by === 'rule' ? 'rule' : kind === 'k8s' ? 'default' : 'policy'}</b><span>decided by</span></div></div>`;
  const why = r.by === 'rule' ? `<p class="note2 ${denied ? 'bad' : 'ok'}">Matched <span class="mono">${esc(r.rule.line)}</span>${r.rule.n && kind !== 'k8s' ? ' (line ' + r.rule.n + ')' : ''}.</p>` : `<p class="note2 ${denied ? 'bad' : 'ok'}">${esc(r.why || 'No rule matched, so the chain policy applies: ' + r.verdict + '.')}</p>`;
  const un = r.trace.filter(x => x.un && x.un.length && x.match).length ? '<p class="note2 warn">Some matching rules use interfaces or options this tool does not model, so they were treated as matching.</p>' : '';
  const tr = `<details open><summary>Rules checked, in order (${r.trace.length})</summary><table class="bgt"><tr><th></th><th>Rule</th><th>Result</th></tr>${r.trace.slice(0, 60).map(x => `<tr class="${x.match ? 'new' : ''}"><td>${x.match ? '✓' : '✗'}</td><td class="mono">${esc(x.text)}</td><td>${esc(x.match ? 'match' : x.why || '')}</td></tr>`).join('')}</table></details>`;
  return head + why + un + tr + `<div class="cact"><button class="btn pri" id="fwReplay">▶ Replay as a journey</button><span class="hint">${denied ? 'The replay includes a fault at the firewall, named after the rule that stops the packet.' : 'The packet passes the firewall.'}</span></div>`;
}
function fwJourney(kind, r){
  const denied = r.verdict === 'DROP' || r.verdict === 'REJECT', k8s = kind === 'k8s', s = k8s ? FWS.pip : FWS.src, d = k8s ? '10.244.2.8' : FWS.dst, port = FWS.dport;
  if (!ipOk(s) || !ipOk(d)) return {error:'Source and destination must be IPv4 addresses.'};
  const st = {name:'Firewall check', proto:FWS.proto === 'icmp' ? 'icmp' : FWS.proto, dport:+port || 443, fault:denied ? 'drop' : 'none', faultAt:1, nodes:[{k:'host', name:k8s ? 'Peer pod' : 'Source', ip:s, zone:'Source'}, {k:'fw', name:k8s ? 'NetworkPolicy (CNI)' : 'Firewall', ip:'192.0.2.254', zone:'Filter'}, {k:'server', name:k8s ? 'Target pod' : 'Destination', ip:d, zone:'Destination'}]};
  const o = customBuild(st); if (o.error) return o; const j = o.journey; j.group = 'Your paths'; j.short = 'Firewall check'; j.sub = (r.verdict + ' · ' + (r.by === 'rule' ? 'rule match' : 'default policy'));
  const why = r.by === 'rule' ? `Rule: ${r.rule.line}` : (r.why || 'No rule matched, so the chain policy applies.');
  j.nodes[1].does = (denied ? 'The packet is denied here. ' : 'The packet is allowed here. ') + why; j.nodes[1].tag = (r.verdict || '') + (r.by === 'rule' ? ' · RULE MATCH' : ' · DEFAULT');
  if (j.faults[0]){ j.faults[0].label = `${r.verdict} by ${r.by === 'rule' ? 'a rule' : 'the default policy'}`; j.faults[0].title = `The firewall answers ${r.verdict}`; j.faults[0].body = why + (r.verdict === 'REJECT' ? ' A REJECT sends an error back immediately; DROP stays silent.' : ' A DROP is silent: the sender only sees a timeout.'); }
  return {journey:j, denied};
}
