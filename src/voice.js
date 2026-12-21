"use strict";
/* ============ v11: narration in English, Telugu and Hindi, Pico the guide, finish celebration and share card ============ */
/* Draft translations of the story captions for three journeys. Journeys without a translation are read in English. */
const TRNS = {
 te:{
  primer:[['మీరు సందేశం రాస్తారు','ఇది కేవలం డేటా. కంప్యూటర్ దీన్ని TCP, IP, ఈథర్నెట్ అనే మూడు కవర్లలో చుడుతుంది.'],['హోమ్ రౌటర్','ఇది బయటి కవర్ తెరిచి, IP చిరునామా చదివి, పాకెట్‌ను కొత్త ఈథర్నెట్ కవర్‌లో పెడుతుంది. మీ ప్రైవేట్ చిరునామాను పబ్లిక్ చిరునామాగా మారుస్తుంది, TTL ను ఒకటి తగ్గిస్తుంది.'],['మధ్యలో ఉన్న రౌటర్లు','అవి IP చిరునామా, TTL మాత్రమే చూస్తాయి. తదుపరి హాప్ కోసం కొత్త ఈథర్నెట్ కవర్ వేసి పంపుతాయి.'],['సర్వర్','ఇది ప్రతి కవర్‌ను ఒక్కొక్కటిగా తెరిచి, మీ సందేశాన్ని వెబ్ ప్రోగ్రామ్‌కు అందిస్తుంది.']],
  web:[['మీ ల్యాప్‌టాప్ ఎవరిని అడగాలో నిర్ణయిస్తుంది','ల్యాప్‌టాప్‌కు ఒక వెబ్ పేజీ కావాలి. సర్వర్ మీ ఇంటి నెట్‌వర్క్‌కు చాలా దూరంగా ఉంది, కాబట్టి నేరుగా అడగదు. తనకు తెలిసిన ఒకే పొరుగువాడైన మీ రౌటర్‌కు పాకెట్ అందిస్తుంది.'],['హోమ్ రౌటర్ పేరు చీటీ మారుస్తుంది','మీ ల్యాప్‌టాప్‌కు ప్రైవేట్ చిరునామా మాత్రమే ఉంది, అది ఇంటర్నెట్‌లో అర్థం కాదు. రౌటర్ తన పబ్లిక్ చిరునామాను పాకెట్‌పై రాసి, ఎవరు అడిగారో గుర్తుపెట్టుకుంటుంది, రిసెప్షనిస్ట్ కాల్స్ నమోదు చేసినట్టు.'],['మీ ISP మళ్లీ అదే చేస్తుంది','ISP వద్ద చిరునామాలు తక్కువ, అందుకే చాలా ఇళ్లు ఒకే చిరునామాను పంచుకుంటాయి. మరో మార్పు, ఖాతాలో మరో నోట్. అందుకే కొన్ని కనెక్షన్లలో ఇంట్లో సర్వర్ పెట్టడం కష్టం.'],['బ్యాక్‌బోన్‌లోకి','ఇప్పుడు పాకెట్ కేవలం సరుకు. రౌటర్ గమ్యం చదివి, ఉత్తమ తదుపరి దారిని ఎంచుకుని ముందుకు పంపుతుంది. లోపల ఏముందో పట్టించుకోదు.'],['ఎక్స్ఛేంజ్ వద్ద అప్పగింత','నెట్‌వర్క్‌లు ఇంటర్నెట్ ఎక్స్ఛేంజ్‌ల వద్ద కలుసుకుని ట్రాఫిక్‌ను అందిస్తాయి. చాలా దూరం, చాలా ఆలస్యం ఇప్పటికే అయిపోయింది.'],['ముందు ద్వారం సర్వర్‌ను ఎంచుకుంటుంది','కంపెనీకి ఒకే చిరునామా వెనుక చాలా సర్వర్లు ఉన్నాయి. లోడ్ బ్యాలెన్సర్ ఆరోగ్యంగా ఉన్నదాన్ని ఎంచుకుని, గమ్యాన్ని దానికి మారుస్తుంది.'],['చేరుకోవడం','సరైన యంత్రం, సరైన తలుపు, వినడానికి సిద్ధంగా ఉన్న ప్రోగ్రామ్. అది జవాబిస్తుంది. ఆ జవాబు అదే దారిలో వెనక్కి వస్తూ, వచ్చేటప్పుడు రాసిన నోట్ల ఆధారంగా ప్రతి మార్పునూ తిరగదీస్తుంది.']],
  dns:[['ప్రశ్న, డౌన్‌లోడ్ కాదు','ఏదైనా లోడ్ కావడానికి ముందు, ల్యాప్‌టాప్ పేరును సంఖ్యగా మార్చాలి. UDP ద్వారా ఒక చిన్న ప్రశ్న పంపుతుంది: ఈ పేరు చిరునామా ఏమిటి?'],['రౌటర్ అడిగినవారిని గుర్తుంచుకుంటుంది','జవాబు తిరిగి రావడానికి రౌటర్ పంపినవారి చిరునామాను మారుస్తుంది, ఎవరు అడిగారో కొద్దిసేపు నోట్ చేసుకుంటుంది.'],['ISP మళ్లీ మారుస్తుంది','క్యారియర్ చేసే రెండో మార్పు. ప్రశ్న ఇంకా కొన్ని డజన్ల బైట్లు మాత్రమే.'],['బ్యాక్‌బోన్ మీదుగా','సాధారణ రూటింగ్. ప్రతి రౌటర్ హాప్ కౌంటర్‌ను ఒకటి తగ్గించి ముందుకు పంపుతుంది.'],['రిసాల్వర్ జవాబిస్తుంది','పబ్లిక్ రిసాల్వర్ పేరును వెతుకుతుంది లేదా తన జ్ఞాపకంలో నుంచి తీసి, మీకు కావాల్సిన చిరునామాను ఇస్తుంది. వెబ్ పేజీకి వెళ్లే అనేక దశల్లో ఇది మొదటిది.']]
 },
 hi:{
  primer:[['आप संदेश लिखते हैं','यह सिर्फ़ डेटा है। कंप्यूटर इसे TCP, IP और ईथरनेट के तीन लिफ़ाफ़ों में लपेटता है।'],['होम राउटर','यह बाहर का लिफ़ाफ़ा खोलकर IP पता पढ़ता है और पैकेट को नए ईथरनेट लिफ़ाफ़े में रखता है। आपका निजी पता सार्वजनिक पते से बदल देता है और TTL एक घटा देता है।'],['बीच के राउटर','वे सिर्फ़ IP पता और TTL देखते हैं। अगले हॉप के लिए नया ईथरनेट लिफ़ाफ़ा लगाकर आगे भेज देते हैं।'],['सर्वर','यह हर लिफ़ाफ़ा एक-एक करके खोलता है और आपका संदेश वेब प्रोग्राम तक पहुँचाता है।']],
  web:[['आपका लैपटॉप तय करता है किससे पूछना है','लैपटॉप को एक वेब पेज चाहिए। सर्वर आपके घर के नेटवर्क से बहुत दूर है, इसलिए वह सीधे नहीं पूछता। वह पैकेट अपने एकमात्र जाने-पहचाने पड़ोसी, यानी आपके राउटर को दे देता है।'],['होम राउटर नाम की पर्ची बदलता है','आपके लैपटॉप के पास सिर्फ़ निजी पता है, जो इंटरनेट पर किसी काम का नहीं। राउटर अपना सार्वजनिक पता पैकेट पर लिखता है और याद रखता है कि किसने पूछा था, जैसे रिसेप्शनिस्ट कॉल दर्ज करता है।'],['आपका ISP फिर वही करता है','ISP के पास पते कम हैं, इसलिए कई घर एक पता साझा करते हैं। एक और बदलाव, बही में एक और नोट। इसी वजह से कुछ कनेक्शनों पर घर में सर्वर चलाना मुश्किल होता है।'],['बैकबोन पर','अब पैकेट सिर्फ़ माल है। राउटर गंतव्य पढ़ता है, अगला सबसे अच्छा रास्ता चुनता है और आगे भेज देता है। अंदर क्या है, इससे उसे मतलब नहीं।'],['एक्सचेंज पर हस्तांतरण','नेटवर्क इंटरनेट एक्सचेंज पर मिलते हैं और ट्रैफ़िक एक-दूसरे को सौंपते हैं। ज़्यादातर दूरी और देरी पीछे रह चुकी है।'],['सामने का दरवाज़ा सर्वर चुनता है','कंपनी के एक ही पते के पीछे कई सर्वर हैं। लोड बैलेंसर एक स्वस्थ सर्वर चुनता है और गंतव्य को उसी पर बदल देता है।'],['पहुँचना','सही मशीन, सही दरवाज़ा, और सुनने वाला प्रोग्राम। वह जवाब देता है, और जवाब उसी रास्ते लौटता है, आते समय छोड़े गए नोट देखकर हर बदलाव को उलटता हुआ।']],
  dns:[['सवाल, डाउनलोड नहीं','कुछ भी लोड होने से पहले लैपटॉप को नाम को संख्या में बदलना होता है। वह UDP पर एक छोटा सवाल भेजता है: इस नाम का पता क्या है?'],['राउटर पूछने वाले को याद रखता है','जवाब सही जगह लौट सके, इसके लिए राउटर भेजने वाले का पता बदलता है और थोड़ी देर के लिए नोट रखता है कि किसने पूछा था।'],['ISP फिर बदलता है','कैरियर का दूसरा बदलाव। सवाल अब भी सिर्फ़ कुछ दर्जन बाइट का है।'],['बैकबोन के पार','सादा रूटिंग। हर राउटर हॉप काउंटर एक घटाकर पैकेट आगे बढ़ा देता है।'],['रिसॉल्वर जवाब देता है','सार्वजनिक रिसॉल्वर नाम खोजता है या अपनी याद से निकालता है, और आपको चाहिए वह पता लौटा देता है। वेब पेज तक पहुँचने के कई चरणों में यह पहला है।']]
 }
};
const VO = {auto: lsGet('hbh-narr', '0') === '1', armed: false, last: '', warned: {}, say: null};
const VLANG = {en:'en-US', te:'te-IN', hi:'hi-IN'};
function trText(jid, k){ const l = TRNS[app.lang]; return l && l[jid] && l[jid][k] || null; }
function narrParts(s){ const o = view(s), tr = trText(app.j, o.info.j); return tr ? {text: tr[0] + '. ' + tr[1], lang: app.lang, tr: true} : {text: (typeof depthNarr === 'function' ? depthNarr(s) : narration(s)), lang: 'en', tr: false}; }
function voPick(code){ if (!('speechSynthesis' in window)) return null; const vs = speechSynthesis.getVoices() || []; const c = code.toLowerCase(); return vs.find(v => v.lang.toLowerCase().replace('_', '-') === c) || vs.find(v => v.lang.toLowerCase().startsWith(c.slice(0, 2))) || null; }
function voStop(){ try{ speechSynthesis.cancel(); }catch(_){} }
function voSay(text, lang, quiet){
  if (!('speechSynthesis' in window)){ if (!quiet) toast('This browser cannot read aloud.'); return false; }
  const code = VLANG[lang] || 'en-US', v = voPick(code);
  if (!v && lang !== 'en'){ if (!quiet || !VO.warned[lang]){ VO.warned[lang] = 1; toast('No ' + (lang === 'te' ? 'Telugu' : 'Hindi') + ' voice is installed on this device, so the text is shown but not spoken.'); } return false; }
  voStop(); const u = new SpeechSynthesisUtterance(text); u.lang = code; if (v) u.voice = v; u.rate = 0.95; try{ speechSynthesis.speak(u); }catch(_){ return false; } return true;
}
function voRead(){ const p = narrParts(app.s); const o = view(app.s), nd = o.g.S.nodes[o.info.j]; voSay((p.tr ? '' : nd.name + '. ') + p.text, p.lang); }
function ensureVoice(){
  if (!$('#bRead')){ const r = $('#bReset'); if (r && r.parentNode){ const b = document.createElement('button'); b.className = 'btn'; b.id = 'bRead'; b.setAttribute('aria-label', 'Read this step aloud'); b.textContent = '🔊 Read'; r.parentNode.insertBefore(b, r.nextSibling); } }
  if (!$('#tcap')){ const c = $('#cap'); if (c && c.parentNode){ const d = document.createElement('p'); d.id = 'tcap'; d.className = 'tcap'; d.hidden = true; c.parentNode.insertBefore(d, c.nextSibling); } }
  if (!$('#bNarr')){ const pop = $('#pop_view'); if (pop){ const b = document.createElement('button'); b.className = 'btn'; b.id = 'bNarr'; b.setAttribute('aria-pressed', String(VO.auto)); pop.appendChild(b); } }
  const n = $('#bNarr'); if (n){ n.setAttribute('aria-pressed', String(VO.auto)); n.textContent = 'Narrate each step: ' + (VO.auto ? 'on' : 'off'); }
}
function paintTcap(){
  ensureVoice(); const t = $('#tcap'); if (!t) return; if (app.page !== 'journey'){ t.hidden = true; return; }
  const p = narrParts(app.s), show = app.lang !== 'en' && p.tr; t.hidden = !show; if (show){ t.lang = app.lang; t.textContent = p.text; }
  const key = app.j + ':' + app.s + ':' + app.lang;
  if (VO.auto && VO.armed && key !== VO.last && app.page === 'journey'){ VO.last = key; voRead(); } else if (!VO.auto) VO.last = key;
}
(function(){ const _dn = drawNarration; drawNarration = function(){ const r = _dn.apply(this, arguments); try{ paintTcap(); }catch(e){ if (window.console) console.error(e); } return r; }; })();

/* ---------- Pico the guide ---------- */
function picoSvg(mood){
  const sm = mood === 'cheer' ? 'M30 47 Q40 58 50 47' : 'M33 48 Q40 54 47 48';
  return `<svg class="pico ${mood || ''}" viewBox="0 0 80 84" width="64" height="67" role="img" aria-label="Pico, a friendly packet"><g class="pbod"><rect x="10" y="14" width="60" height="56" rx="12" class="pb1"/><rect x="10" y="14" width="60" height="14" rx="8" class="pb2"/><rect x="18" y="19" width="10" height="4" rx="2" class="pb3"/><rect x="32" y="19" width="10" height="4" rx="2" class="pb3"/><g class="peyes"><circle cx="29" cy="39" r="6" class="pe"/><circle cx="51" cy="39" r="6" class="pe"/><circle cx="30" cy="40" r="2.6" class="pp"/><circle cx="52" cy="40" r="2.6" class="pp"/></g><path d="${sm}" class="pm" fill="none"/><rect x="22" y="70" width="10" height="9" rx="3" class="pb2"/><rect x="48" y="70" width="10" height="9" rx="3" class="pb2"/></g></svg>`;
}
function picoGreeting(){
  const p = LP.id && pathById(LP.id), pr = app.prog || {}, any = Object.keys(pr).some(k => pr[k] && pr[k].max > 0);
  if (p){ const nx = pathNext(p); return `Welcome back! Next on “${p.title}”: ${SC[nx].short}.`; }
  return any ? 'Welcome back! Pick a path below, or search anything with Ctrl K.' : 'Hi, I\'m Pico, a packet. Press Start here and follow me to the server.';
}
function picoRow(){ return `<div class="picorow">${picoSvg('')}<p class="picob" role="note">${esc(picoGreeting())}</p></div>`; }
(function(){ const _lh = learnHomeHtml; learnHomeHtml = function(){ return picoRow() + _lh.apply(this, arguments); }; })();

/* ---------- finish celebration and share card ---------- */
function celeSeen(id){ try{ return !!JSON.parse(lsGet('hbh-cele', '{}'))[id]; }catch(_){ return false; } }
function celeMark(id){ try{ const o = JSON.parse(lsGet('hbh-cele', '{}')); o[id] = new Date().toISOString().slice(0, 10); lsSet('hbh-cele', JSON.stringify(o)); }catch(_){} }
function celeCard(p, name){
  const W = 1200, H = 630, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1020'); g.addColorStop(1, '#1f3f9f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 3; x.strokeRect(24, 24, W - 48, H - 48);
  x.fillStyle = '#7f97f0'; x.font = '600 26px system-ui, sans-serif'; x.fillText('PATH COMPLETE', 80, 120);
  x.fillStyle = '#fff'; x.font = '700 62px system-ui, sans-serif';
  const words = p.title.split(' '); let line = '', y = 210; words.forEach(w => { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > 760 && line){ x.fillText(line, 80, y); y += 74; line = w; } else line = t; }); x.fillText(line, 80, y);
  x.fillStyle = '#d6e2ff'; x.font = '400 30px system-ui, sans-serif'; x.fillText(pathJ(p).length + ' journeys · ' + new Date().toISOString().slice(0, 10), 80, y + 64);
  if (name){ x.fillStyle = '#fff'; x.font = '600 34px system-ui, sans-serif'; x.fillText(name.slice(0, 40), 80, y + 128); }
  x.fillStyle = '#d6e2ff'; x.font = '400 26px system-ui, sans-serif'; x.fillText('Hop by Hop · free, offline, no sign-up', 80, H - 90); x.fillStyle = '#7f97f0'; x.font = '600 26px system-ui, sans-serif'; x.fillText('hopbyhop.eknathalabs.com', 80, H - 52);
  /* Pico */
  x.save(); x.translate(850, 150); x.scale(4.4, 4.4); x.fillStyle = '#7f97f0'; x.beginPath(); x.roundRect(10, 14, 60, 56, 12); x.fill(); x.fillStyle = '#4b619b'; x.beginPath(); x.roundRect(10, 14, 60, 14, 8); x.fill(); x.beginPath(); x.roundRect(22, 70, 10, 9, 3); x.fill(); x.beginPath(); x.roundRect(48, 70, 10, 9, 3); x.fill();
  x.fillStyle = '#fff'; [29, 51].forEach(cx => { x.beginPath(); x.arc(cx, 39, 6, 0, 7); x.fill(); }); x.fillStyle = '#0b1020'; [30, 52].forEach(cx => { x.beginPath(); x.arc(cx, 40, 2.6, 0, 7); x.fill(); }); x.strokeStyle = '#0b1020'; x.lineWidth = 2.2; x.beginPath(); x.moveTo(30, 47); x.quadraticCurveTo(40, 58, 50, 47); x.stroke(); x.restore();
  return c;
}
function celeShow(id){
  const p = pathById(id); if (!p || $('#cele')) return; celeMark(id); const nx = PATHS.find(q => q.id !== id && pathState(q).done < pathState(q).total);
  const d = document.createElement('div'); d.id = 'cele'; d.className = 'cele'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'celeH');
  const conf = reduced ? '' : Array.from({length: 28}, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * .18}s;--r:${(i * 53) % 360}deg;--c:${['#7f97f0', '#00ff9c', '#ffd400', '#ff4d5e', '#4dd8ff'][i % 5]}"></i>`).join('');
  d.innerHTML = `<div class="conf" aria-hidden="true">${conf}</div><div class="celec">${picoSvg('cheer')}<h2 id="celeH" tabindex="-1">Path complete: ${esc(p.title)}</h2><p>You followed ${pathJ(p).length} journeys. Nice work.</p><label>Your name on the card (optional, stays on this device) <input id="celeName" maxlength="40" autocomplete="off"></label><div class="labctl"><button class="btn pri" id="celeDl">Download card (PNG)</button>${nx ? `<button class="btn" data-lp-start="${nx.id}" id="celeNext">Next path: ${esc(nx.title)}</button>` : ''}<button class="btn" id="celeClose">Close</button></div></div>`;
  document.body.appendChild(d); try{ sfx('done'); }catch(_){} const h = $('#celeH'); if (h) h.focus();
  const close = () => { d.remove(); document.removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape'){ e.stopPropagation(); close(); } else if (e.key === 'Tab'){ const f = [...d.querySelectorAll('button,input')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); } } };
  document.addEventListener('keydown', key, true);
  d.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'celeClose') close();
    else if (t.id === 'celeDl'){ const nm = ($('#celeName').value || '').trim(); const cv = celeCard(p, nm); cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'hopbyhop-' + p.id + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'); }
    else if (t.id === 'celeNext'){ close(); } });
}
function celeCheck(){
  if (app.page !== 'journey' || !LP.id) return; const p = pathById(LP.id); if (!p) return; const st = pathState(p);
  if (st.total > 0 && st.done >= st.total && !celeSeen(p.id) && app.s >= geom().count - 1) setTimeout(() => celeShow(p.id), reduced ? 200 : 900);
}
const _raV = renderAll; renderAll = function(a){ const r = _raV.apply(this, arguments); try{ ensureVoice(); paintTcap(); celeCheck(); }catch(e){ if (window.console) console.error(e); } return r; };
(function(){ const _pb = pathBarHtml; pathBarHtml = function(){ let h = _pb.apply(this, arguments); const p = LP.id && pathById(LP.id); if (h && p){ const st = pathState(p); if (st.done >= st.total) h += '<button class="btn" data-cele="' + p.id + '">Your card</button>'; } return h; }; })();
function bindVoice(){
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { VO.armed = true; }, {once: true, passive: true}));
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'bRead'){ VO.armed = true; voRead(); }
    else if (t.id === 'bNarr'){ VO.auto = !VO.auto; VO.armed = true; lsSet('hbh-narr', VO.auto ? '1' : '0'); if (!VO.auto) voStop(); ensureVoice(); if (VO.auto) voRead(); }
    else if (t.dataset.cele){ celeShow(t.dataset.cele); }
  });
  if ('speechSynthesis' in window) try{ speechSynthesis.onvoiceschanged = () => {}; speechSynthesis.getVoices(); }catch(_){}
}
