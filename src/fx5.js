"use strict";
/* ================= fx5.js (v10): packet personality, idle breathing, motion budget, quick sound and effects toggles ================= */
const LITE = {mode:lsGet('hbh-lite', 'auto'), on:false, fps:0};
function liteDecide(mode, fps, cores, mem){ return mode === '1' || (mode === 'auto' && ((cores || 8) <= 2 || (mem || 8) <= 2 || (fps > 0 && fps < 26))); }
function liteApply(){
  LITE.on = liteDecide(LITE.mode, LITE.fps, navigator.hardwareConcurrency, navigator.deviceMemory); document.body.classList.toggle('lite', LITE.on);
  const b = $('#bLite'); if (b) b.textContent = 'Effects: ' + ({auto:'auto' + (LITE.on ? ' (lite)' : ''), '1':'lite', '0':'full'})[LITE.mode];
}
function liteProbe(){
  if (LITE.mode !== 'auto' || reduced || navigator.webdriver) return;
  setTimeout(() => { let n = 0, t0 = 0; const tick = ts => { if (!t0) t0 = ts; n++; if (ts - t0 < 1200) requestAnimationFrame(tick); else { LITE.fps = n / ((ts - t0) / 1000); liteApply(); } }; requestAnimationFrame(tick); }, 3500);
}
function sndSync(){ const b = $('#bSnd'); if (b){ b.setAttribute('aria-pressed', String(!!app.fx.snd)); b.textContent = 'Sound: ' + (app.fx.snd ? 'on' : 'off'); } }
/* a protocol keeps its personality on the map: TCP is deliberate, UDP leaves a streak and never retries, ICMP pulses like an echo */
function protoOf(v){ return v.icmpType !== undefined ? 'icmp' : v.udpCk !== undefined ? 'udp' : 'tcp'; }
const _dpbF5 = drawPacketBody; drawPacketBody = function(o){ const r = _dpbF5.apply(this, arguments); const p = $('#pkt'); if (p && o && o.pk && o.pk.v) p.dataset.proto = protoOf(o.pk.v); return r; };
const _reF5 = retransEcho; retransEcho = function(){ const p = $('#pkt'), pr = p && p.dataset.proto; if (pr === 'udp' || pr === 'icmp') return; return _reF5.apply(this, arguments); };
function bindFx5(){
  liteApply(); liteProbe(); sndSync();
  document.addEventListener('click', e => {
    const t = e.target; if (!t.closest) return;
    if (t.id === 'bLite'){ LITE.mode = ({auto:'1', '1':'0', '0':'auto'})[LITE.mode]; lsSet('hbh-lite', LITE.mode); liteApply(); if (LITE.mode === 'auto') liteProbe(); toast('Effects: ' + ({auto:'automatic', '1':'lite (fewer animations)', '0':'full'})[LITE.mode]); }
    else if (t.id === 'bSnd'){ app.fx.snd = app.fx.snd ? 0 : 1; saveFx(); fxUI(); sndSync(); if (app.fx.snd) sfx('tick'); }
  });
  document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.fx === 'snd') setTimeout(sndSync, 0); });
}
