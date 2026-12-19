"use strict";
/* ================= ui3.js (v9): core screen. breadcrumb and path, what-if chips, story timeline, accordion inspector, pin and compare, mobile sheet and step button ================= */
const ACC = {hdr:true, why:false, raw:false}; let PIN = null;
function ensureCore(){
  const c = $('#center'); if (!c || $('#crumb')) return;
  const mk = (id, cls, after) => { const d = document.createElement('div'); d.id = id; d.className = cls; after.after(d); return d; };
  mk('tline', 'tline', c.querySelector('.stagewrap')); const narr = c.querySelector('.narr'); mk('crumb', 'crumb', c.querySelector('.ctl')); mk('whatif', 'whatif', narr);
  const sr = document.createElement('div'); sr.id = 'sr'; sr.className = 'sr'; sr.setAttribute('aria-live', 'polite'); sr.setAttribute('role', 'status'); document.body.appendChild(sr);
  const fab = document.createElement('button'); fab.id = 'fab'; fab.className = 'fab'; fab.setAttribute('aria-label', 'Next step'); fab.textContent = '▶'; document.body.appendChild(fab);
  const sh = document.createElement('button'); sh.id = 'sheetH'; sh.className = 'sheeth'; sh.innerHTML = '<i></i><span>Inspector</span>'; sh.setAttribute('aria-expanded', 'false'); $('#right').prepend(sh);
}
function crumbHtml(){
  const g = geom(), S = g.S, ord = railOrder(), i = ord.indexOf(app.j), grp = ord.filter(k => SC[k].group === S.group), gi = grp.indexOf(app.j), done = grp.filter(k => (app.prog[k] || {}).done).length, nxt = ord[i + 1];
  return `<nav class="crumbs" aria-label="Where you are"><button data-cr="home">Home</button><span>›</span><button data-cr="grp">${esc(S.group)}</button><span>›</span><b>${esc(S.short)}</b><span>›</span><span>step ${app.s + 1} of ${g.count}</span></nav>
  <div class="pathbar" title="${done} of ${grp.length} in this topic completed"><span>${esc(S.group)}: journey ${gi + 1} of ${grp.length}</span><div class="pbar2" role="progressbar" aria-label="Topic progress" aria-valuemin="0" aria-valuemax="${grp.length}" aria-valuenow="${done}"><i style="width:${Math.round(done / grp.length * 100)}%"></i></div><small>${done}/${grp.length} done</small>${nxt ? `<button class="btn pri" data-next="${nxt}" title="Next in the learning path">Next: ${esc(SC[nxt].short)} →</button>` : ''}</div>`;
}
function whatifHtml(){
  const S = SCN(); if (!S.faults.length) return '';
  return `<span class="wl">What if…?</span><button class="chip ${app.f === 'none' ? 'on' : ''}" data-wf="none">Everything works</button>` + S.faults.map(f => `<button class="chip bad ${app.f === f.id ? 'on' : ''}" data-wf="${esc(f.id)}" title="${esc(f.title)}">${esc(f.label)}</button>`).join('');
}
function tlineHtml(){
  const g = geom(), S = g.S, n = S.nodes.length, pos = nodePos(app.s, g), ret = app.s > g.F, x = i => (n === 1 ? 0 : i / (n - 1) * 100);
  let h = `<div class="tltrack"><i class="tlfill" style="width:${x(pos)}%"></i>`;
  S.nodes.forEach((nd, i) => { const bad = g.f && i === g.F, cur = i === pos, past = i < pos || (ret && i <= g.F); h += `<button class="tln ${cur ? 'cur' : ''} ${past ? 'past' : ''} ${bad ? 'bad' : ''}" style="left:${x(i)}%" data-tn="${i}" aria-label="${esc(nd.name)}${bad ? ' (where it fails)' : ''}"${cur ? ' aria-current="step"' : ''}><i></i><span>${bad ? '✕ ' : ''}${esc(nd.name.length > 14 ? nd.name.slice(0, 13) + '…' : nd.name)}</span></button>`; });
  return h + '</div>' + (ret ? '<small class="tlret">↩ return path</small>' : g.f ? `<small class="tlret bad">✕ fails at ${esc(S.nodes[g.F].name)}</small>` : '');
}
function renderCore(){
  ensureCore(); const jr = app.page === 'journey'; ['tline', 'crumb', 'whatif'].forEach(k => { const e = $('#' + k); if (e) e.hidden = !jr; });
  const sr = $('#sr'); if (!jr){ if (sr) sr.textContent = (PAGES[app.page] || '') + ' page'; return; }
  $('#tline').innerHTML = tlineHtml(); $('#crumb').innerHTML = crumbHtml(); $('#whatif').innerHTML = whatifHtml();
  const g = geom(), nd = g.S.nodes[stepInfo(app.s, g).j]; if (sr) sr.textContent = `${g.S.short}, step ${app.s + 1} of ${g.count}: ${nd.name}. ${narration(app.s)}`;
  const fab = $('#fab'); if (fab){ const last = app.s >= g.count - 1; fab.textContent = last ? '↺' : '▶'; fab.setAttribute('aria-label', last ? 'Restart' : 'Next step'); }
}
/* ---------- accordion inspector + pin and compare ---------- */
const accSec = (k, t, body) => `<details class="acc" data-acc="${k}" ${ACC[k] ? 'open' : ''}><summary>${t}</summary><div class="accb">${body}</div></details>`;
function rawHtml(){
  const o = view(app.s), pk = o.pk, b = pk.bytes; let h = '<div class="hexw">';
  for (let r = 0; r < b.length; r += 16){ let row = '', asc = ''; for (let k = r; k < Math.min(r + 16, b.length); k++){ const reg = pk.regions.find(x => k >= x.s && k < x.e) || {c:'pay'}; row += `<span class="hb ${reg.c}">${h2(b[k])}</span>`; asc += asciiOf(b[k]); } h += `<div class="hrow"><span class="hoff">${r.toString(16).padStart(4, '0')}</span><span>${row}</span><span class="hasc">${esc(asc)}</span></div>`; }
  return h + `</div><p class="hint">${b.length} bytes. ${pk.regions.map(r => esc(r.n) + ' ' + (r.e - r.s)).join(' · ')}</p>`;
}
function pinDiff(){
  if (!PIN || PIN.j !== app.j) return []; const o = view(app.s), out = [];
  const keys = new Set([...Object.keys(PIN.v), ...Object.keys(o.pk.v)]); keys.forEach(k => { const a = PIN.v[k], b = o.pk.v[k]; if (String(a) !== String(b)){ const F = FI(k, o); out.push({k, l:F ? F.l : k, a:a === undefined ? '—' : a, b:b === undefined ? '—' : b}); } }); return out;
}
function pinHtml(){
  if (PIN && PIN.j !== app.j) PIN = null;
  if (!PIN) return `<div class="pinbox"><button class="btn" data-pin="set">📌 Pin this packet</button><span class="hint">Pin it, step somewhere else, and see which header fields differ.</span></div>`;
  const d = pinDiff(); return `<div class="pinbox on"><div class="pinhd">📌 Pinned: <b>${esc(PIN.name)}</b> (step ${PIN.s + 1}${PIN.s === app.s ? ', the one you are on' : ''}) <button class="btn" data-pin="clear">Unpin</button></div>` + (PIN.s === app.s ? '<p class="hint">Step to another device to compare.</p>' : d.length ? `<table class="pintbl"><tr><th>Field</th><th>Pinned</th><th>Now</th></tr>${d.map(r => `<tr><td>${esc(r.l)}</td><td>${esc(r.a)}</td><td class="pinchg">${esc(r.b)}</td></tr>`).join('')}</table>` : '<p class="hint">No header field differs from the pinned packet.</p>') + '</div>';
}
(function wrapInspector(){
  const dp = drawPassport; drawPassport = function(){
    const head = dp(), why = (() => { try{ return drawHow(); }catch(_){ return ''; } })(), docs = docsFor(app.s).slice(0, 6).map(docChip).join('');
    return pinHtml() + accSec('hdr', 'Header', head) + accSec('why', 'Why this happens', why + (docs ? `<div class="chips">${docs}</div>` : '')) + accSec('raw', 'Raw bytes', rawHtml());
  };
})();
(function wrapRender(){ const ra = renderAll; renderAll = function(a){ ra.apply(this, arguments); try{ renderCore(); }catch(e){ if (window.console) console.error(e); } }; })();
function bindCore(){
  ensureCore();
  document.addEventListener('click', e => {
    if (!$('#center') || $('#center').hidden && !e.target.closest('#right')) { /* fallthrough for global controls */ }
    const cr = e.target.closest('[data-cr]'); if (cr){ if (cr.dataset.cr === 'home'){ app.page = 'home'; renderAll(true); } else { const r = $('#rail'), h = r && [...r.querySelectorAll('.rg')].find(x => x.textContent === cr.textContent); if (window.matchMedia('(max-width:860px)').matches) $('#bMenu').click(); if (h){ h.scrollIntoView({block:'start'}); h.classList.add('flash'); setTimeout(() => h.classList.remove('flash'), 1200); } } return; }
    const nx = e.target.closest('[data-next]'); if (nx){ setJourney(nx.dataset.next); return; }
    const wf = e.target.closest('[data-wf]'); if (wf){ setFault(wf.dataset.wf); return; }
    const tn = e.target.closest('[data-tn]'); if (tn){ stopPlay(); goto(nodeFirstStep(+tn.dataset.tn)); return; }
    const pn = e.target.closest('[data-pin]'); if (pn){ if (pn.dataset.pin === 'set'){ const o = view(app.s), g = geom(); PIN = {j:app.j, s:app.s, v:Object.assign({}, o.pk.v), name:g.S.nodes[o.info.j].name + (o.info.dir === 'r' ? ' (return)' : '')}; toast('Pinned. Step to another device to compare.'); } else PIN = null; drawInspector(); return; }
    if (e.target.id === 'fab'){ stopPlay(); const g = geom(); if (app.s >= g.count - 1) goto(0); else goto(app.s + 1); return; }
    const sh = e.target.closest('#sheetH'); if (sh){ const on = document.body.classList.toggle('sheet'); sh.setAttribute('aria-expanded', String(on)); return; }
  });
  $('#ibody').addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.acc) ACC[d.dataset.acc] = d.open; }, true);
}
