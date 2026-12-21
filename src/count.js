/* Anonymous visitor count. Off until config.json has {"countUrl":"https://count.example.com"}.
   Sends one tiny request per browser per day, only after the page has been visible for 5 s AND a real touch/key/click happened.
   No cookie, no IP or user agent stored (see worker/index.mjs). Skipped for Do Not Track, Global Privacy Control, automated browsers and the opt-out switch. */
const CNT = {url: '', tool: 'hopbyhop', on: false, optout: lsGet('hbh-nocount', '0') === '1', total: null, today: null, visibleMs: 0, touched: false, sent: false};
function cntSkip(){ return CNT.optout || navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true || navigator.webdriver || location.protocol === 'file:' || !navigator.onLine; }
function cntDay(){ return new Date().toISOString().slice(0, 10); }
function cntPaint(){
  const v = document.getElementById('visits'); if (v){ v.textContent = CNT.total != null ? CNT.total.toLocaleString() + ' visitors (unique per day, approximate)' : ''; v.hidden = CNT.total == null; }
  const b = document.getElementById('bCnt'); if (b){ b.setAttribute('aria-pressed', String(!CNT.optout)); b.textContent = 'Count my visit: ' + (CNT.optout ? 'off' : 'on'); }
}
async function cntStats(){
  try{ const r = await fetch(CNT.url + '/stats?t=' + CNT.tool, {mode: 'cors', credentials: 'omit'}); if (!r.ok) throw 0; const j = await r.json(); CNT.total = +j.total || 0; CNT.today = +j.today || 0; lsSet('hbh-cnt', JSON.stringify({t: CNT.total, d: cntDay()})); }
  catch(_){ try{ const c = JSON.parse(lsGet('hbh-cnt', 'null')); if (c) CNT.total = c.t; }catch(__){} }
  cntPaint();
}
async function cntSend(){
  if (CNT.sent || cntSkip() || lsGet('hbh-counted', '') === cntDay()) return; CNT.sent = true;
  try{ const r = await fetch(CNT.url + '/hit', {method: 'POST', mode: 'cors', credentials: 'omit', keepalive: true, headers: {'content-type': 'text/plain'}, body: JSON.stringify({t: CNT.tool})}); if (r.ok) lsSet('hbh-counted', cntDay()); }catch(_){ CNT.sent = false; }
  cntStats();
}
function cntArm(){
  let last = document.hidden ? 0 : Date.now();
  const tick = () => { if (!document.hidden){ const n = Date.now(); CNT.visibleMs += n - last; last = n; } else last = 0; if (CNT.visibleMs >= 5000 && CNT.touched) cntSend(); };
  document.addEventListener('visibilitychange', () => { last = document.hidden ? 0 : Date.now(); });
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, e => { if (e.isTrusted) CNT.touched = true; }, {passive: true, once: false}));
  setInterval(() => { if (!CNT.sent) tick(); }, 1000);
}
async function cntInit(){
  let cfg = {}; try{ if (location.protocol !== 'file:'){ const r = await fetch('config.json', {cache: 'no-cache'}); if (r.ok) cfg = await r.json(); } }catch(_){}
  const u = String(cfg.countUrl || '').replace(/\/+$/, ''); if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u)) return;
  CNT.url = u; CNT.tool = /^[a-z0-9-]{2,24}$/.test(cfg.tool || '') ? cfg.tool : 'hopbyhop'; CNT.on = true;
  const pop = document.getElementById('pop_view');
  if (pop && !document.getElementById('bCnt')){ const b = document.createElement('button'); b.className = 'btn'; b.id = 'bCnt'; b.setAttribute('aria-pressed', 'true'); pop.appendChild(b); b.addEventListener('click', () => { CNT.optout = !CNT.optout; lsSet('hbh-nocount', CNT.optout ? '1' : '0'); cntPaint(); toast && toast(CNT.optout ? 'Your visits are not counted.' : 'Your visit may be counted (once a day, anonymous).'); }); }
  if (typeof drawFooter === 'function') drawFooter();
  cntPaint(); cntStats(); cntArm();
}
