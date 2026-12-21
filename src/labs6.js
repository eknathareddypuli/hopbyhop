"use strict";
/* ============ v11: CIDR lab upgrade: animated bit boundary, "is it inside?" test, subnet map ============ */
const CIDRX = {chk:'10.20.31.5'};
function cidrInside(c, ipStr){
  const a = ip2n(ipStr); if (a === null) return null; const mask = c.prefix === 0 ? 0 : (0xffffffff << (32 - c.prefix)) >>> 0;
  const inside = ((a & mask) >>> 0) === c.netN; const x = (a ^ c.ip) >>> 0; let first = -1; for (let i = 0; i < 32; i++) if ((x >>> (31 - i)) & 1){ first = i; break; }
  return {inside, first: inside ? -1 : first, bits: (a >>> 0).toString(2).padStart(32, '0'), mism: first >= 0 && first < c.prefix ? first : -1};
}
function cidrExtras(){
  const c = cidrInfo(CIDRS.v), box = $('#cdX'); if (!c || !box) { if (box) box.innerHTML = ''; return; }
  const bitsEl = $('#cdBits'); if (bitsEl){ const k = bitsEl.querySelectorAll('i'); k.forEach((e, i) => e.classList.toggle('edge', i === c.prefix - 1 || i === c.prefix)); bitsEl.setAttribute('role', 'img'); bitsEl.setAttribute('aria-label', 'IP address in binary: ' + c.prefix + ' network bits then ' + (32 - c.prefix) + ' host bits'); }
  const np = Math.max(c.prefix, Math.min(30, +($('#cdS') && $('#cdS').value || c.prefix))), cells = Math.min(32, Math.pow(2, np - c.prefix)), per = Math.pow(2, np - c.prefix), step = Math.pow(2, 32 - np), idx = Math.min(per - 1, Math.floor((c.ip - c.netN) / step));
  const r = cidrInside(c, CIDRX.chk), show = Math.min(per, 32);
  let map = ''; for (let i = 0; i < show; i++){ const real = per <= 32 ? i : Math.floor(i * per / show); map += `<i class="${real === idx || (per > 32 && idx >= Math.floor(i * per / show) && idx < Math.floor((i + 1) * per / show)) ? 'me' : ''}" title="${esc(n2ip(c.netN + real * step) + '/' + np)}"></i>`; }
  box.innerHTML = `<p class="cdh"><b>Is an address inside ${esc(c.net)}/${c.prefix}?</b></p><label>Address <input id="cdChk" value="${esc(CIDRX.chk)}" size="16" spellcheck="false" aria-describedby="cdChkR"></label>
    <div class="cdchk" id="cdChkR" role="status">${r ? `<b class="${r.inside ? 'ok' : 'bad'}">${esc(CIDRX.chk)} is ${r.inside ? 'INSIDE' : 'OUTSIDE'}</b>${r.inside ? ' · all ' + c.prefix + ' network bits match' : r.mism >= 0 ? ' · it first differs at bit ' + (r.mism + 1) + ', inside the network part' : ''}<div class="strip bits cdb2">${[...r.bits].map((b, i) => `<i class="${i < c.prefix ? 'ack' : 'fly'}${i === r.mism ? ' miss' : ''}${i % 8 === 7 ? ' oct' : ''}">${b}</i>`).join('')}</div>` : '<b class="bad">Not a valid IPv4 address.</b>'}</div>
    <p class="cdh"><b>The block cut into /${np} subnets</b> <small>${per.toLocaleString()} of them${per > 32 ? ', 32 shown' : ''}; yours is highlighted</small></p><div class="cdmap" aria-hidden="true">${map}</div>`;
  const inp = $('#cdChk'); if (inp) inp.addEventListener('input', () => { CIDRX.chk = inp.value; const p = inp.selectionStart; cidrExtras(); const n = $('#cdChk'); if (n){ n.focus(); try{ n.setSelectionRange(p, p); }catch(_){} } });
}
(function(){
  const _lc = labCidr; labCidr = function(){ _lc.apply(this, arguments); const b = $('#labbody'); if (b && !$('#cdX')){ const d = document.createElement('div'); d.id = 'cdX'; d.className = 'cdx'; b.appendChild(d); } cidrExtras(); b.querySelectorAll('.mactbl').forEach(e => { e.tabIndex = 0; e.setAttribute('role', 'region'); e.setAttribute('aria-label', 'Subnet table'); }); };
  const _cd = cidrDraw; cidrDraw = function(c){ _cd.apply(this, arguments); try{ cidrExtras(); }catch(e){ if (window.console) console.error(e); } };
  LABX.cidr = labCidr;
})();
