#!/usr/bin/env node
/* Link checker for Hop by Hop. Needs Node 18+ and internet access. No dependencies.
   Usage:  node tools/linkcheck.js [index.html]
   Collects every external URL in the built page (docs, RFCs, vendor pages, postmortems),
   checks each once, and exits 1 if any are dead (404, 410, DNS failure, timeout).
   403/429 are reported as "blocked", which usually means bot protection, not a dead link. */
const fs = require('fs'), path = require('path');
const file = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const urls = new Set((html.match(/https?:\/\/[^\s'"`)<>\\,;]+/g) || []).map(u => u.replace(/[.\]}]+$/, '')));
const rfcs = new Set(); let m;
for (const re of [/\bDR\((\d{2,5})/g, /\bR\((\d{2,5})\)/g, /['"]rfc(\d{2,5})['"]/g]) while ((m = re.exec(html))) rfcs.add(m[1]);
rfcs.forEach(n => urls.add('https://www.rfc-editor.org/rfc/rfc' + n));
const skip = /^https?:\/\/(www\.w3\.org\/(2000\/svg|1999\/xlink)|localhost|127\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|example\.|.*\.example\.|eknathalabs\.com)/;
const list = [...urls].filter(u => !skip.test(u) && !/\$\{/.test(u) && u.length > 12).sort();
const ua = {'user-agent': 'Mozilla/5.0 (compatible; hopbyhop-linkcheck)'};
async function one(u){
  for (const method of ['HEAD', 'GET']){
    try{
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      const r = await fetch(u, {method, redirect: 'follow', headers: ua, signal: c.signal}); clearTimeout(t);
      if (r.ok) return {u, s: 'ok', c: r.status};
      if (method === 'HEAD' && (r.status === 405 || r.status === 403 || r.status === 501)) continue;
      return {u, s: r.status === 403 || r.status === 429 ? 'blocked' : 'dead', c: r.status};
    }catch(e){ if (method === 'GET') return {u, s: 'dead', c: String(e.cause && e.cause.code || e.name)}; }
  }
}
(async () => {
  console.log('Checking', list.length, 'links from', file);
  const out = []; let i = 0;
  await Promise.all(Array.from({length: 6}, async () => { while (i < list.length){ const r = await one(list[i++]); out.push(r); if (r.s !== 'ok') console.log(r.s.toUpperCase().padEnd(8), r.c, r.u); } }));
  const n = k => out.filter(r => r.s === k).length;
  console.log(`\nok ${n('ok')}  blocked ${n('blocked')}  dead ${n('dead')}`);
  process.exit(n('dead') ? 1 : 0);
})();
