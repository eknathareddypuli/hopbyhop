"use strict";
/* ================= fx4.js (v6): header ribbon, cinematic mode, GIF and vertical export ================= */

/* ---------- header ribbon: the packet as proportional bytes, rewrites flash ---------- */
function ribbonModel(s){
  const o = view(s), p = s > 0 ? view(s - 1) : null, n = o.pk.bytes.length, v6 = !!o.st.v6, H = v6 ? 54 : 34;
  const l4 = o.st.proto === 'tcp' ? 20 : 8, ch = p ? changedList(o, p) : [];
  const segs = [{k:'L2', n:'Ethernet', b:14}, {k:'L3', n:v6 ? 'IPv6' : 'IPv4', b:H - 14}, {k:'L4', n:o.st.proto === 'tcp' ? 'TCP' : o.st.proto === 'udp' ? 'UDP' : v6 ? 'ICMPv6' : 'ICMP', b:l4}, {k:'PL', n:'Payload', b:Math.max(0, n - H - l4)}];
  const m = /\+(\d+) B/.exec(o.st.outer || ''); const outer = o.st.outer ? {k:'OUT', n:'Tunnel wrapper', b:m ? +m[1] : 0, txt:o.st.outer} : null;
  segs.forEach(sg => { const c = ch.filter(x => x.L === sg.k); sg.chg = c.map(x => x.F.l); });
  if (outer){ outer.chg = ch.filter(x => !x.L).length ? ['wrapped or unwrapped'] : []; segs.unshift(outer); }
  return {segs, total:segs.reduce((a, x) => a + x.b, 0), n};
}
function drawRibbon(){
  const el = $('#ribbon'); if (!el) return; const on = app.page === 'journey' && app.view === 'map' && app.fx.rib && !app.story && scene; el.hidden = !on; if (!on) return;
  const m = ribbonModel(app.s), floor = 0.07; let sum = 0; const w = m.segs.map(sg => { const x = Math.max(floor, sg.b / (m.total || 1)); sum += x; return x; });
  el.innerHTML = m.segs.map((sg, i) => `<div class="rseg r${sg.k}${sg.chg.length ? ' chg' : ''}" style="flex-grow:${(w[i] / sum * 100).toFixed(1)}" title="${esc2(sg.n)} · ${sg.b} bytes${sg.chg.length ? ' · changed: ' + esc2(sg.chg.join(', ')) : ''}"><b>${esc2(sg.n)}</b><small>${sg.k === 'OUT' ? '+' : ''}${sg.b} B</small>${sg.chg.length ? `<em>${esc2(sg.chg.slice(0, 2).join(', '))}${sg.chg.length > 2 ? ' +' + (sg.chg.length - 2) : ''}</em>` : ''}</div>`).join('') + `<div class="rtot">${m.n} B</div>`;
}
(function wrapRender(){ const ra = renderAll; renderAll = function(a){ ra.apply(this, arguments); try{ drawRibbon(); }catch(_){} }; })();

/* ---------- cinematic mode ---------- */
const CINE = {on:false, tok:0, voice:false, tour:false, paused:false};
const cineSleep = ms => new Promise(r => setTimeout(r, ms));
function cineSpeak(text, tok){
  return new Promise(res => {
    if (!CINE.voice || !('speechSynthesis' in window)){ res(); return; }
    let done = false; const fin = () => { if (!done){ done = true; res(); } };
    try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.98; u.onend = fin; u.onerror = fin; speechSynthesis.speak(u); }catch(_){ fin(); return; }
    setTimeout(fin, Math.min(16000, 1800 + text.split(/\s+/).length * 420));
  });
}
async function cineWaitArrive(tok){ const t0 = performance.now(); while (tok === CINE.tok && Math.abs(app.t - app.s) > 0.001 && performance.now() - t0 < 7000) await cineSleep(80); }
async function cineRun(tok){
  const g0 = geom(); const ti = $('#cinetitle'); ti.innerHTML = `<small>EKNATHALABS · HOP BY HOP</small><h1>${esc2(SC[app.j].short)}</h1><p>${esc2(SC[app.j].sub)}</p>`; ti.classList.add('on'); await cineSleep(2400 / Math.max(1, app.speed / 2)); ti.classList.remove('on'); await cineSleep(500);
  for (let s = 0; s < g0.count; s++){
    if (tok !== CINE.tok) return; while (CINE.paused && tok === CINE.tok) await cineSleep(150); if (tok !== CINE.tok) return;
    stopPlay(); goto(s); await cineWaitArrive(tok); if (tok !== CINE.tok) return;
    const nd = $('#nd' + nodePos(s, g0)); $$('#map .node.cinecur').forEach(n => n.classList.remove('cinecur')); if (nd) nd.classList.add('cinecur');
    const e = storyEntry(s), words = (e.t + ' ' + e.h).split(/\s+/).length;
    if (CINE.voice) await cineSpeak(e.t + '. ' + e.h, tok); else await cineSleep(Math.max(2600, 1400 + words * 240) / app.speed);
    await cineSleep(350);
  }
  if (tok !== CINE.tok) return; const keys = Object.keys(SC), nx = keys[(keys.indexOf(app.j) + 1) % keys.length];
  $('#cineend').innerHTML = `<h2>${app.f !== 'none' ? 'And that is where it breaks' : 'Delivered'}</h2><p>${esc2(SC[app.j].short)} complete.${CINE.tour ? ' Next: ' + esc2(SC[nx].short) + '…' : ''}</p><div><button class="btn" id="ceReplay">Replay</button><button class="btn pri" id="ceNext">Next: ${esc2(SC[nx].short)}</button><button class="btn" id="ceExit">Exit</button></div>`;
  $('#cineend').classList.add('on'); $('#ceReplay').onclick = () => cineStart(); $('#ceNext').onclick = () => cineStart(nx); $('#ceExit').onclick = cineOff;
  if (CINE.tour){ await cineSleep(4200); if (tok === CINE.tok && CINE.tour) cineStart(nx); }
}
function cineStart(j){
  CINE.tok++; const tok = CINE.tok; try{ speechSynthesis.cancel(); }catch(_){ }
  if (j && j !== app.j){ if (app.story) { app.story = false; } setJourney(j); }
  $('#cineend').classList.remove('on'); $('#cinetitle').classList.remove('on');
  if (!CINE.on){ CINE.on = true; document.body.classList.add('cine'); $('#cinebar').hidden = false; }
  if (!app.story){ storyOn(); } else { app.s = 0; app.t = 0; renderAll(false); }
  CINE.paused = false; cineBar(); cineRun(tok);
}
function cineOff(){
  if (!CINE.on) return; CINE.on = false; CINE.tok++; try{ speechSynthesis.cancel(); }catch(_){ } document.body.classList.remove('cine'); $('#cinebar').hidden = true; $('#cineend').classList.remove('on'); $('#cinetitle').classList.remove('on'); $$('#map .node.cinecur').forEach(n => n.classList.remove('cinecur')); if (app.story) storyOff();
}
function cineBar(){ $('#cbVoice').classList.toggle('on', CINE.voice); $('#cbTour').classList.toggle('on', CINE.tour); $('#cbPause').textContent = CINE.paused ? 'Resume' : 'Pause'; $('#cbVoice').disabled = !('speechSynthesis' in window); }

/* ---------- GIF encoder (3-3-2 palette, LZW) ---------- */
function gifLzw(idx, minCode){
  const clear = 1 << minCode, eoi = clear + 1, out = []; let next = eoi + 1, size = minCode + 1, dict = new Map(), buf = 0, cnt = 0;
  const emit = c => { buf |= c << cnt; cnt += size; while (cnt >= 8){ out.push(buf & 255); buf >>>= 8; cnt -= 8; } };
  emit(clear); let pre = idx[0];
  for (let i = 1; i < idx.length; i++){
    const c = idx[i], key = (pre << 8) | c, hit = dict.get(key);
    if (hit !== undefined){ pre = hit; continue; }
    emit(pre);
    if (next === 4096){ emit(clear); dict = new Map(); next = eoi + 1; size = minCode + 1; }
    else { if (next >= (1 << size)) size++; dict.set(key, next++); }
    pre = c;
  }
  emit(pre); emit(eoi); if (cnt > 0) out.push(buf & 255);
  return out;
}
function gifEncode(frames, W, H){
  const b = []; const w16 = v => b.push(v & 255, v >> 8 & 255), str = s => { for (const ch of s) b.push(ch.charCodeAt(0)); };
  str('GIF89a'); w16(W); w16(H); b.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) b.push(Math.round((i >> 5) * 255 / 7), Math.round(((i >> 2) & 7) * 255 / 7), Math.round((i & 3) * 255 / 3));
  b.push(0x21, 0xff, 11); str('NETSCAPE2.0'); b.push(3, 1, 0, 0, 0);
  frames.forEach(f => {
    b.push(0x21, 0xf9, 4, 0x04); w16(Math.max(2, Math.round(f.ms / 10))); b.push(0, 0);
    b.push(0x2c); w16(0); w16(0); w16(W); w16(H); b.push(0);
    const px = f.data, idx = new Uint8Array(W * H); for (let i = 0, j = 0; i < idx.length; i++, j += 4) idx[i] = (px[j] & 0xe0) | ((px[j + 1] & 0xe0) >> 3) | (px[j + 2] >> 6);
    const lz = gifLzw(idx, 8); b.push(8); for (let i = 0; i < lz.length; i += 255){ const ch = lz.slice(i, i + 255); b.push(ch.length, ...ch); } b.push(0);
  });
  b.push(0x3b); return new Uint8Array(b);
}
function wrapText(ctx, text, x, y, maxW, lh, maxLines){
  const words = text.split(/\s+/); let line = '', n = 0;
  for (const w of words){ const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line){ ctx.fillText(line, x, y); y += lh; line = w; if (++n >= maxLines - 1) { break; } } else line = t; }
  if (line) ctx.fillText(line, x, y);
}
const REC2 = {last:null};
async function recordMedia(fmt, vert){
  if (app.page !== 'journey' || app.view !== 'map'){ toast('Switch to the Map view to record'); return; }
  const gif = fmt === 'gif'; if (!gif && (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)){ toast('Recording is not supported in this browser'); return; }
  const btn = gif ? $('#bGif') : vert ? $('#bVert') : $('#bRec'); if (document.body.classList.contains('recording')) return; document.body.classList.add('recording'); const label = btn.textContent; btn.classList.add('on'); btn.textContent = 'Recording…';
  const W = gif ? (vert ? 270 : 560) : vert ? 540 : 960, H = gif ? (vert ? 480 : 315) : vert ? 960 : 540, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d', {willReadFrequently:gif});
  let rec = null, chunks = [], fin = null; const frames = [];
  if (!gif){ const stream = cv.captureStream(12); const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)); rec = new MediaRecorder(stream, mime ? {mimeType:mime} : {}); rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); }; fin = new Promise(r => { rec.onstop = r; }); }
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--panel').trim() || '#151a29', fg = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#d6deef';
  stopPlay(); ovStop(); const wasZoom = app.zoom; app.zoom = 'fit'; app.s = 0; app.t = 0; renderAll(false); if (rec) rec.start(); startPlay();
  let alive = true, last = performance.now(); const T0 = last, maxF = gif ? 160 : 1e9;
  while (alive && performance.now() - T0 < 90000 && frames.length < maxF){
    const mapH = vert ? Math.round(H * 0.5) : H, img = new Image(); const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgFrame(W, mapH));
    await new Promise(r => { img.onload = r; img.onerror = r; img.src = url; });
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, vert ? Math.round(H * 0.22) : 0, W, mapH);
    if (vert){ const e = storyEntry(app.s); ctx.fillStyle = '#f0b24a'; ctx.font = `700 ${gif ? 15 : 26}px sans-serif`; wrapText(ctx, SC[app.j].short, 16, gif ? 28 : 50, W - 32, gif ? 18 : 30, 2); ctx.fillStyle = fg; ctx.font = `600 ${gif ? 12 : 22}px sans-serif`; wrapText(ctx, e.t, 16, Math.round(H * 0.76), W - 32, gif ? 16 : 28, 2); ctx.font = `${gif ? 10 : 17}px sans-serif`; ctx.globalAlpha = .8; wrapText(ctx, e.h, 16, Math.round(H * 0.76) + (gif ? 36 : 62), W - 32, gif ? 14 : 24, gif ? 5 : 6); ctx.globalAlpha = 1; }
    ctx.fillStyle = 'rgba(128,128,128,.75)'; ctx.font = `${gif ? 9 : 12}px sans-serif`; ctx.fillText('hopbyhop.eknathalabs.com', 10, H - 10);
    const now = performance.now(); if (gif){ frames.push({data:ctx.getImageData(0, 0, W, H).data, ms:Math.min(600, now - last)}); }
    last = now; await new Promise(r => setTimeout(r, gif ? 40 : 60)); alive = app.playing || app.t !== app.s;
  }
  await new Promise(r => setTimeout(r, 300)); let blob;
  if (gif){ if (frames.length) frames[frames.length - 1].ms = 1500; blob = new Blob([gifEncode(frames, W, H)], {type:'image/gif'}); }
  else { rec.stop(); await fin; blob = new Blob(chunks, {type:'video/webm'}); }
  app.zoom = wasZoom; renderAll(false);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hopbyhop-${app.j}${vert ? '-9x16' : ''}.${gif ? 'gif' : 'webm'}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  btn.classList.remove('on'); btn.textContent = label; document.body.classList.remove('recording'); REC.last = REC2.last = {size:blob.size, frames:frames.length, fmt, vert}; toast('Saved ' + a.download);
}

function bindFx4(){
  $('#bGif').addEventListener('click', () => recordMedia('gif', false)); $('#bVert').addEventListener('click', () => recordMedia('webm', true));
  $('#bCine').addEventListener('click', () => CINE.on ? cineOff() : cineStart());
  $('#cbVoice').addEventListener('click', () => { CINE.voice = !CINE.voice; if (!CINE.voice){ try{ speechSynthesis.cancel(); }catch(_){ } } cineBar(); });
  $('#cbTour').addEventListener('click', () => { CINE.tour = !CINE.tour; cineBar(); });
  $('#cbPause').addEventListener('click', () => { CINE.paused = !CINE.paused; if (CINE.paused){ try{ speechSynthesis.pause(); }catch(_){ } } else { try{ speechSynthesis.resume(); }catch(_){ } } cineBar(); });
  $('#cbExit').addEventListener('click', cineOff);
  document.addEventListener('keydown', e => { if (CINE.on && e.key === 'Escape'){ cineOff(); e.stopImmediatePropagation(); } }, true);
  const v = $('#fxVol'); if (v){ v.value = Math.round((app.fx.vol == null ? 0.7 : app.fx.vol) * 100); v.addEventListener('input', () => { app.fx.vol = +v.value / 100; saveFx(); }); v.addEventListener('change', () => { if (app.fx.snd) sfx('d:nat'); }); }
  $$('#fxPop [data-fx="rib"]').forEach(c => c.addEventListener('change', drawRibbon));
}
