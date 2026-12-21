"use strict";
/* ============ v11: scrub timeline, what-changed ribbon, depth dial text ============ */
const FIELD_NAMES = {ethSrc:'Source MAC', ethDst:'Destination MAC', ipSrc:'Source IP', ipDst:'Destination IP', ttl:'TTL', sport:'Source port', dport:'Destination port', flags:'TCP flags', outer:'Tunnel header', ipCk:'IP checksum', tcpCk:'TCP checksum', udpCk:'UDP checksum'};
const CK_KEYS = ['ipCk', 'tcpCk', 'udpCk'];
/* pure: what changed between two header value maps. Returns {main:[{k,name,from,to}], ck:[...]} */
function diffFields(a, b){
  const main = [], ck = []; if (!a || !b) return {main, ck};
  Object.keys(Object.assign({}, a, b)).forEach(k => {
    const x = a[k], y = b[k]; if (String(x) === String(y)) return;
    const row = {k, name: FIELD_NAMES[k] || k, from: x === undefined ? 'absent' : String(x), to: y === undefined ? 'removed' : String(y)};
    (CK_KEYS.includes(k) ? ck : main).push(row);
  });
  return {main, ck};
}
function depthNarr(s){
  const o = view(s), nd = o.g.S.nodes[o.info.j];
  if ((app.depth | 0) === 0 && typeof STORY !== 'undefined' && STORY[app.j] && STORY[app.j][o.info.j]){ const st = (typeof storyText === 'function' ? storyText(app.j, o.info.j) : null) || STORY[app.j][o.info.j]; return st[0] + '. ' + st[1]; }
  return narration(s);
}
function diffHtml(s){
  if (s <= 0) return '<span class="dfl">Start</span><span class="dfn">The packet leaves with these headers. Step forward and watch which ones change.</span>';
  let a, b; try{ a = view(s - 1).pk.v; b = view(s).pk.v; }catch(_){ return ''; }
  const d = diffFields(a, b), depth = app.depth | 0, chips = d.main.map(r => `<span class="df ${r.k === 'ttl' ? 'ttl' : ''}"><b>${esc(r.name)}</b><i>${esc(r.from)}</i><em aria-hidden="true">→</em><i class="to">${esc(r.to)}</i></span>`);
  if (depth === 2) d.ck.forEach(r => chips.push(`<span class="df ck"><b>${esc(r.name)}</b><i>${esc(r.from)}</i><em aria-hidden="true">→</em><i class="to">${esc(r.to)}</i></span>`));
  const core = d.main.filter(r => !/^eth/.test(r.k)), onlyTtl = core.length === 1 && core[0].k === 'ttl' && !d.main.some(r => r.k === 'outer');
  const note = !d.main.length ? (d.ck.length ? 'Only checksums were recomputed.' : 'Nothing in the headers changed here.') : onlyTtl ? 'Only the link addresses and the TTL changed: a plain forwarding hop.' : depth === 0 ? '' : d.ck.length && depth < 2 ? 'Checksums were recomputed too.' : '';
  return `<span class="dfl">What changed</span>${chips.join('')}${note ? `<span class="dfn">${esc(note)}</span>` : ''}`;
}
function ensureScrub(){
  if ($('#diff')) return; const w = document.querySelector('.scrubw'); if (!w || !w.parentNode) return;
  const d = document.createElement('div'); d.id = 'diff'; d.className = 'diff'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Header fields that changed at this hop'); w.parentNode.insertBefore(d, w.nextSibling);
}
function renderScrub(){
  ensureScrub(); const d = $('#diff'); if (!d) return; const jr = app.page === 'journey'; d.hidden = !jr; if (!jr) return;
  d.innerHTML = diffHtml(app.s);
  const m = $('#marks'); if (m){ const g = geom(); m.querySelectorAll('[data-s]').forEach(b => { if (!b.title){ try{ b.title = 'Step ' + (+b.dataset.s + 1) + ': ' + g.S.nodes[view(+b.dataset.s).info.j].name; }catch(_){} } }); }
  const sc = $('#scrub'); if (sc){ try{ sc.setAttribute('aria-valuetext', 'Step ' + (app.s + 1) + ' of ' + geom().count + ': ' + geom().S.nodes[view(app.s).info.j].name); }catch(_){} }
}
const _raS = renderAll; renderAll = function(a){ const r = _raS.apply(this, arguments); try{ renderScrub(); }catch(e){ if (window.console) console.error(e); } return r; };
(function(){ const _rp = renderPanels; renderPanels = function(){ const r = _rp.apply(this, arguments); try{ renderScrub(); }catch(e){ if (window.console) console.error(e); } return r; }; })();
(function(){ const _dn = drawNarration; drawNarration = function(){ const r = _dn.apply(this, arguments); try{ renderScrub(); }catch(e){ if (window.console) console.error(e); } return r; }; })();
