"use strict";
/* ================= pwa.js (v7): install, offline, update ================= */
const PWA = {reg:null, prompt:null, ver:null, waiting:null};
function pwaSupported(){ return 'serviceWorker' in navigator && /^https?:$/.test(location.protocol); }
function pwaUpdateBar(show){ const b = $('#updbar'); if (b) b.hidden = !show; }
function pwaNet(){ const on = navigator.onLine; const n = $('#netbadge'); if (!n) return; n.hidden = on && !PWA.offlineNote; n.textContent = on ? 'Back online' : 'Offline · everything still works'; n.classList.toggle('off', !on); if (on && PWA.offlineNote){ setTimeout(() => { PWA.offlineNote = false; n.hidden = true; }, 2500); } PWA.offlineNote = !on; }
function pwaWatch(reg){
  const track = w => { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller){ PWA.waiting = w; pwaUpdateBar(true); } }); };
  if (reg.waiting && navigator.serviceWorker.controller){ PWA.waiting = reg.waiting; pwaUpdateBar(true); }
  reg.addEventListener('updatefound', () => track(reg.installing)); track(reg.installing);
}
function bindPwa(){
  window.addEventListener('online', pwaNet); window.addEventListener('offline', pwaNet); if (!navigator.onLine) pwaNet();
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; const b = $('#bInstall'); if (b) b.hidden = false; });
  window.addEventListener('appinstalled', () => { PWA.prompt = null; const b = $('#bInstall'); if (b) b.hidden = true; toast('Installed. It now works offline from your home screen.'); });
  $('#bInstall').addEventListener('click', async () => { if (!PWA.prompt) return; PWA.prompt.prompt(); try{ await PWA.prompt.userChoice; }catch(_){} PWA.prompt = null; $('#bInstall').hidden = true; });
  $('#updGo').addEventListener('click', () => { if (PWA.waiting) PWA.waiting.postMessage('skipWaiting'); else location.reload(); });
  $('#updLater').addEventListener('click', () => pwaUpdateBar(false));
  if (!pwaSupported()) return;
  let reloading = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !PWA.hadController) return; reloading = true; location.reload(); });
  PWA.hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(reg => { PWA.reg = reg; pwaWatch(reg); setInterval(() => reg.update().catch(() => {}), 3600e3); }).catch(() => {});
  navigator.serviceWorker.ready.then(() => { PWA.ready = true; const m = new MessageChannel(); navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.version){ PWA.ver = e.data.version; const v = $('#pwaVer'); if (v) v.textContent = 'offline copy ' + PWA.ver; } }); if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('version'); });
}
