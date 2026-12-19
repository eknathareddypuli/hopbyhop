"use strict";
/* ================= challenge.js (v6): find the broken hop ================= 
   chMake() and chScoreOf() are pure so they can be tested; the page only draws them. */
function chRng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function chPool(){ const out = []; Object.keys(SC).forEach(j => (SC[j].faults || []).forEach(f => { if (f.id !== 'wi' && SC[j].nodes[f.at]) out.push({j, f}); })); return out; }
function chSymptom(j, f){ const m = FMETA[j + '/' + f.id], id = (m && m.sym && m.sym[0]) || ({drop:'timeout', mtu:'big', ttl:'trace', l7:'http'})[f.type] || 'timeout'; const s = SYMPTOMS.find(x => x.id === id); return s ? s.t : 'Something is wrong'; }
function chMake(rng, avoid){
  const pool = chPool().filter(x => !(avoid || []).includes(x.j + '/' + x.f.id)), pick = pool[Math.floor(rng() * pool.length)] || chPool()[0], {j, f} = pick, S = SC[j];
  const others = chPool().filter(x => x.f.label !== f.label), wrong = []; const same = others.filter(x => x.f.type === f.type);
  const src = [...same, ...others]; while (wrong.length < 3 && src.length){ const k = Math.floor(rng() * src.length), c = src.splice(k, 1)[0].f.label; if (c !== f.label && !wrong.includes(c)) wrong.push(c); }
  const opts = [f.label, ...wrong], order = []; while (opts.length){ order.push(opts.splice(Math.floor(rng() * opts.length), 1)[0]); }
  const meta = FMETA[j + '/' + f.id] || {};
  return {j, fid:f.id, title:S.title, symptom:chSymptom(j, f), hop:f.at, hops:S.nodes.map(n => ({n:n.name, z:n.zone, c:n.code})), options:order, correct:f.label, output:f.user || '', cmd:(meta.cmd || [])[0] || '', explain:{t:f.title, b:f.body}};
}
function chScoreOf(wrong, hints){ return Math.max(0, 100 - 20 * wrong - 10 * hints.cmd - 15 * hints.out - 15 * hints.half); }
function chRank(total, rounds){ const p = total / (rounds * 100); return p >= 0.85 ? 'Network sage' : p >= 0.6 ? 'Route detective' : p >= 0.35 ? 'Packet tracker' : 'Packet rookie'; }
const CH = {rounds:5, i:0, total:0, streak:0, results:[], q:null, stage:'hop', wrongHops:[], wrongOpts:[], hints:{cmd:0, out:0, half:0}, wrong:0, seed:0, rng:null, seen:[], best:0, played:0, daily:false};
function chLoad(){ try{ const o = JSON.parse(localStorage.getItem('hbh-ch') || '{}'); CH.best = o.best || 0; CH.played = o.played || 0; CH.bestStreak = o.bestStreak || 0; }catch(_){ } }
function chSave(){ try{ localStorage.setItem('hbh-ch', JSON.stringify({best:CH.best, played:CH.played, bestStreak:CH.bestStreak || 0})); }catch(_){ } }
function chNew(seed, daily){ CH.seed = seed; CH.rng = chRng(seed); CH.i = 0; CH.total = 0; CH.streak = 0; CH.results = []; CH.seen = []; CH.daily = !!daily; chNext(); }
function chNext(){ CH.q = chMake(CH.rng, CH.seen); CH.seen.push(CH.q.j + '/' + CH.q.fid); CH.stage = 'hop'; CH.wrongHops = []; CH.wrongOpts = []; CH.hints = {cmd:0, out:0, half:0}; CH.wrong = 0; CH.half = null; }
function chHop(i){
  if (CH.stage !== 'hop') return; if (i === CH.q.hop){ CH.stage = 'cause'; } else { CH.wrong++; CH.wrongHops.push(i); } drawChallenge();
}
function chCause(label){
  if (CH.stage !== 'cause') return; if (label === CH.q.correct){ const pts = chScoreOf(CH.wrong, CH.hints); CH.total += pts; CH.streak = CH.wrong ? 0 : CH.streak + 1; CH.bestStreak = Math.max(CH.bestStreak || 0, CH.streak); CH.results.push({pts, wrong:CH.wrong, short:SC[CH.q.j].short}); CH.stage = 'done'; }
  else { CH.wrong++; CH.wrongOpts.push(label); } drawChallenge();
}
function chHint(k){ if (k === 'half'){ if (CH.stage !== 'cause' || CH.hints.half) return; CH.hints.half = 1; const bad = CH.q.options.filter(o => o !== CH.q.correct && !CH.wrongOpts.includes(o)).slice(0, 2); CH.wrongOpts.push(...bad); } else CH.hints[k] = 1; drawChallenge(); }
function chFinish(){ CH.played++; CH.best = Math.max(CH.best, CH.total); chSave(); CH.i = CH.rounds; drawChallenge(); }
function chAdvance(){ if (CH.i + 1 >= CH.rounds){ chFinish(); return; } CH.i++; chNext(); drawChallenge(); }
function drawChallenge(){
  const el = $('#chpane'); if (!el) return; chLoad2();
  if (!CH.q){ el.innerHTML = `<h2>Challenge mode</h2><p class="hint">Five broken journeys. Read the symptom, click the device where it breaks, then name the cause. Fewer hints and fewer wrong guesses score more.</p><div class="labctl"><button class="btn pri" id="chStart">Start a game</button><button class="btn" id="chDaily">Daily challenge</button></div><p class="hint">Best score ${CH.best} / ${CH.rounds * 100} · games played ${CH.played}${CH.bestStreak ? ' · best streak ' + CH.bestStreak : ''}. The daily challenge is the same five puzzles for everyone today.</p>`; return; }
  if (CH.i >= CH.rounds){ const rk = chRank(CH.total, CH.rounds); el.innerHTML = `<h2>Game over</h2><div class="chsum"><div class="chbig">${CH.total}<small> / ${CH.rounds * 100}</small></div><div class="chrank">${rk}</div></div><table class="bgt">${CH.results.map((r, i) => `<tr><td>${i + 1}</td><td>${esc2(r.short)}</td><td>${r.wrong ? r.wrong + ' wrong' : 'clean'}</td><td class="${r.pts >= 80 ? 'ok' : ''}">${r.pts}</td></tr>`).join('')}</table><div class="labctl"><button class="btn pri" id="chStart">Play again</button><button class="btn" id="chCopy">Copy result</button></div><p class="hint">Best ever ${CH.best}. ${CH.daily ? 'Daily challenge ' + new Date().toISOString().slice(0, 10) + '.' : ''}</p>`; return; }
  const q = CH.q, done = CH.stage === 'done', cost = chScoreOf(CH.wrong, CH.hints);
  const hint = (k, t, c, used, en) => `<button class="btn" data-hint="${k}" ${used || !en ? 'disabled' : ''}>${t} <small>−${c}</small></button>`;
  el.innerHTML = `<div class="chhead"><span>Round <b>${CH.i + 1}</b> of ${CH.rounds}</span><span>Score <b>${CH.total}</b></span><span>Streak <b>${CH.streak}</b></span><span class="chpts">worth <b>${cost}</b></span></div>
    <h2>${esc2(q.title)}</h2><div class="chsym"><b>Symptom:</b> ${esc2(q.symptom)}</div>
    ${CH.hints.out && q.output ? `<pre class="chout">${esc2(q.output)}</pre>` : ''}${CH.hints.cmd && q.cmd ? `<div class="chcmd">Try: <code>${esc2(q.cmd)}</code></div>` : ''}
    <h3>${CH.stage === 'hop' ? 'Which device is where it breaks?' : 'Where it breaks'}</h3>
    <div class="chhops">${q.hops.map((h, i) => `<button class="chhop ${CH.wrongHops.includes(i) ? 'bad' : ''} ${CH.stage !== 'hop' && i === q.hop ? 'good' : ''}" data-hop="${i}" ${CH.stage !== 'hop' || CH.wrongHops.includes(i) ? 'disabled' : ''}><b>${i + 1}</b>${esc2(h.n)}<small>${esc2(h.z)}</small></button>`).join('')}</div>
    ${CH.wrongHops.length && CH.stage === 'hop' ? `<p class="hint">Not there: that device forwards the packet fine. Look at the symptom again.</p>` : ''}
    ${CH.stage !== 'hop' ? `<h3>${done ? 'The cause' : 'What is wrong there?'}</h3><div class="chopts">${q.options.map(o => `<button class="chopt ${CH.wrongOpts.includes(o) ? 'bad' : ''} ${done && o === q.correct ? 'good' : ''}" data-opt="${esc2(o)}" ${done || CH.wrongOpts.includes(o) ? 'disabled' : ''}>${esc2(o)}</button>`).join('')}</div>` : ''}
    ${done ? `<div class="chexp"><b class="okc">+${chScoreOf(CH.wrong, CH.hints)}</b> ${esc2(q.explain.t)}<p>${esc2(q.explain.b)}</p><div class="labctl"><button class="btn" id="chShow">See it on the map</button><button class="btn pri" id="chNext">${CH.i + 1 >= CH.rounds ? 'Finish' : 'Next round'}</button></div></div>` : `<div class="labctl">${hint('out', 'Show terminal output', 15, CH.hints.out, !!q.output)}${hint('cmd', 'Suggest a command', 10, CH.hints.cmd, !!q.cmd)}${hint('half', '50:50', 15, CH.hints.half, CH.stage === 'cause')}</div>`}`;
}
function chLoad2(){ if (!CH.loaded){ chLoad(); CH.loaded = true; } }
function bindCh(){
  const el = $('#chpane'); chLoad2();
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'chStart'){ chNew((Math.random() * 1e9) | 0, false); drawChallenge(); }
    else if (t.id === 'chDaily'){ const d = new Date(); chNew(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(), true); drawChallenge(); }
    else if (t.dataset.hop !== undefined) chHop(+t.dataset.hop); else if (t.dataset.opt !== undefined) chCause(t.dataset.opt); else if (t.dataset.hint) chHint(t.dataset.hint);
    else if (t.id === 'chNext') chAdvance();
    else if (t.id === 'chShow'){ const q = CH.q; app.page = 'journey'; setJourney(q.j); setFault(q.fid); }
    else if (t.id === 'chCopy'){ const txt = `Hop by Hop challenge: ${CH.total}/${CH.rounds * 100} · ${chRank(CH.total, CH.rounds)}${CH.daily ? ' (daily ' + new Date().toISOString().slice(0, 10) + ')' : ''}\nhopbyhop.eknathalabs.com`; try{ navigator.clipboard.writeText(txt); toast('Result copied'); }catch(_){ toast(txt); } }
  });
}
