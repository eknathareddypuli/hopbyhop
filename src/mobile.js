"use strict";
/* ================= mobile.js (v8): mobile-first behaviour ================= */
const MQ = matchMedia('(max-width:860px)');
function mnavSync(){ document.body.dataset.pg = app.page; const n = $('#mnav'); if (!n) return; n.querySelectorAll('[data-mp]').forEach(b => { const k = b.dataset.mp, on = k === 'journey' ? app.page === 'journey' : k === 'menu' ? $('#rail').classList.contains('open') : app.page === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }
const _raM = renderAll; renderAll = function(a){ const r = _raM.apply(this, arguments); mnavSync(); return r; };
function bindMobile(){
  $('#mnav').addEventListener('click', e => { const b = e.target.closest('[data-mp]'); if (!b) return; const k = b.dataset.mp;
    if (k === 'menu'){ $('#rail').classList.toggle('open'); mnavSync(); return; } $('#rail').classList.remove('open'); stopPlay(); if (typeof lvStop === 'function') lvStop(); app.page = k; renderAll(false); window.scrollTo({top:0, behavior:reduced ? 'auto' : 'smooth'}); });
  $('#bMore').addEventListener('click', () => { const o = document.body.classList.toggle('mopt'); $('#bMore').setAttribute('aria-expanded', o ? 'true' : 'false'); });
  $('#bMenu').addEventListener('click', () => setTimeout(mnavSync, 0));
  document.addEventListener('click', e => { const rail = $('#rail'); if (MQ.matches && rail.classList.contains('open') && !e.target.closest('#rail') && !e.target.closest('#bMenu') && !e.target.closest('#mnav')){ rail.classList.remove('open'); mnavSync(); } });
  /* swipe on the map: left = next step, right = previous */
  const st = $('#stage'); let sx = 0, sy = 0, sT = 0;
  st.addEventListener('touchstart', e => { if (e.touches.length !== 1) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; sT = Date.now(); }, {passive:true});
  st.addEventListener('touchend', e => { if (!MQ.matches || app.page !== 'journey' || !e.changedTouches.length) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Date.now() - sT < 600 && Math.abs(dx) > 70 && Math.abs(dy) < 45){ stopPlay(); goto(app.s + (dx < 0 ? 1 : -1)); try{ navigator.vibrate && navigator.vibrate(8); }catch(_){} } }, {passive:true});
  MQ.addEventListener && MQ.addEventListener('change', () => { document.body.classList.remove('mopt'); mnavSync(); });
  const wrap = () => document.querySelectorAll('svg.labchart, svg.cseq').forEach(v => { if (v.parentNode.classList && v.parentNode.classList.contains('svgscroll')) return; const w = document.createElement('div'); w.className = 'svgscroll'; v.parentNode.insertBefore(w, v); w.appendChild(v); });
  if (window.MutationObserver) ['labspane', 'livepane', 'importpane', 'buildpane'].forEach(id => new MutationObserver(wrap).observe($('#' + id), {childList:true, subtree:true}));
  mnavSync();
}
