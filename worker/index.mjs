/* Hop by Hop visitor counter: a Cloudflare Worker with a D1 database.
   Counts unique visitors per tool per day. Stores no IP address, no cookie, no user agent.
   Endpoints:
     POST /hit             body {"t":"hopbyhop"}  -> 204 (counted, or already counted today, or ignored)
     GET  /stats?t=tool    -> {"today":n,"total":n}                (public, cached 60 s)
     GET  /admin           -> per tool per day, last 90 days       (needs  Authorization: Bearer <ADMIN_TOKEN>)
   Env: DB (D1), SECRET (random string), ADMIN_TOKEN, optional ORIGINS (comma list), TOOLS (comma list), MAX_NEW_PER_MIN. */

export const DEFAULT_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*eknathalabs\.com$/;
export const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|phantom|puppeteer|playwright|selenium|lighthouse|pingdom|uptime|monitor|curl|wget|python|java\/|go-http|axios|node-fetch|okhttp|scrapy|httpclient|libwww/i;
const TOOL_RX = /^[a-z0-9-]{2,24}$/;

export const dayOf = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
export const minuteOf = (ms = Date.now()) => Math.floor(ms / 60000);

/* IPv4: whole address. IPv6: /64 prefix, because one home gets a whole /64 and rotating inside it must not inflate the count. */
export function ipKey(ip){
  if (!ip) return '';
  if (!ip.includes(':')) return ip;
  let g;
  if (ip.includes('::')){ const [a, b] = ip.split('::'), A = a ? a.split(':') : [], B = b ? b.split(':') : []; g = [...A, ...Array(Math.max(0, 8 - A.length - B.length)).fill('0'), ...B]; }
  else g = ip.split(':');
  return g.slice(0, 4).map(x => (parseInt(x || '0', 16) || 0).toString(16)).join(':');
}

export async function hashVisitor(secret, day, tool, ip){
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(day + '|' + tool + '|' + ipKey(ip))));
  return [...sig.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function originOk(origin, env){
  if (!origin) return false;
  const list = (env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return list.length ? list.includes(origin) : DEFAULT_ORIGIN.test(origin);
}
export function toolOk(t, env){
  if (!TOOL_RX.test(t || '')) return false;
  const list = (env.TOOLS || '').split(',').map(s => s.trim()).filter(Boolean);
  return list.length ? list.includes(t) : true;
}

const cors = origin => ({'access-control-allow-origin': origin, 'vary': 'origin', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400'});
const resp = (status, origin, body, extra) => new Response(body === undefined ? null : body, {status, headers: {...(origin ? cors(origin) : {}), 'cache-control': 'no-store', ...(extra || {})}});

/* The decision: pure, so it is testable with an in-memory store. Returns a reason string. */
export async function handleHit(req, env, store, now = Date.now()){
  const origin = req.headers.get('origin') || '';
  if (!originOk(origin, env)) return {status: 403, why: 'origin'};
  if (BOT_UA.test(req.headers.get('user-agent') || '') || !(req.headers.get('user-agent') || '')) return {status: 204, why: 'bot-ua', origin};
  if (req.headers.get('sec-gpc') === '1' || req.headers.get('dnt') === '1') return {status: 204, why: 'dnt', origin};
  const len = +(req.headers.get('content-length') || 0); if (len > 200) return {status: 413, why: 'size', origin};
  let body; try{ const txt = await req.text(); if (txt.length > 200) return {status: 413, why: 'size', origin}; body = JSON.parse(txt); }catch(_){ return {status: 400, why: 'json', origin}; }
  const tool = body && body.t; if (!toolOk(tool, env)) return {status: 400, why: 'tool', origin};
  const ip = req.headers.get('cf-connecting-ip') || ''; if (!ip) return {status: 204, why: 'noip', origin};
  const day = dayOf(now), h = await hashVisitor(env.SECRET, day, tool, ip);
  if (await store.seen(day, tool, h)) return {status: 204, why: 'dup', origin};            /* read only: repeat clicks cost no write */
  const max = +(env.MAX_NEW_PER_MIN || 120);
  if ((await store.bump(minuteOf(now))) > max) return {status: 429, why: 'cap', origin};  /* botnet guard: bounds writes per minute */
  if (await store.add(day, tool, h)) return {status: 204, why: 'counted', origin};
  return {status: 204, why: 'dup', origin};
}

export function d1Store(DB){
  return {
    async seen(day, tool, h){ return !!(await DB.prepare('SELECT 1 FROM seen WHERE day=?1 AND tool=?2 AND h=?3').bind(day, tool, h).first()); },
    async bump(min){ const r = await DB.prepare('INSERT INTO cap(minute,n) VALUES(?1,1) ON CONFLICT(minute) DO UPDATE SET n=n+1 RETURNING n').bind(min).first(); return r ? r.n : 1; },
    async add(day, tool, h){
      const r = await DB.prepare('INSERT OR IGNORE INTO seen(day,tool,h) VALUES(?1,?2,?3)').bind(day, tool, h).run();
      if (!r.meta || !r.meta.changes) return false;
      await DB.prepare('INSERT INTO daily(day,tool,n) VALUES(?1,?2,1) ON CONFLICT(day,tool) DO UPDATE SET n=n+1').bind(day, tool).run(); return true;
    },
    async stats(tool, day){ const t = await DB.prepare('SELECT COALESCE(SUM(n),0) AS n FROM daily WHERE tool=?1').bind(tool).first(); const d = await DB.prepare('SELECT n FROM daily WHERE tool=?1 AND day=?2').bind(tool, day).first(); return {today: d ? d.n : 0, total: t ? t.n : 0}; },
    async admin(){ return (await DB.prepare("SELECT day,tool,n FROM daily WHERE day >= date('now','-90 day') ORDER BY day DESC, tool").all()).results; },
    async cleanup(day){ await DB.prepare('DELETE FROM seen WHERE day < ?1').bind(day).run(); await DB.prepare('DELETE FROM cap WHERE minute < ?1').bind(minuteOf() - 120).run(); },
  };
}

export default {
  async fetch(req, env){
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    if (req.method === 'OPTIONS') return originOk(origin, env) ? resp(204, origin) : resp(403, '');
    const store = d1Store(env.DB);
    if (url.pathname === '/hit' && req.method === 'POST'){ const r = await handleHit(req, env, store); return resp(r.status, r.origin || '', undefined, {'x-hbh': r.why}); }
    if (url.pathname === '/stats' && req.method === 'GET'){
      if (origin && !originOk(origin, env)) return resp(403, '');
      const t = url.searchParams.get('t'); if (!toolOk(t, env)) return resp(400, origin);
      return resp(200, origin, JSON.stringify(await store.stats(t, dayOf())), {'content-type': 'application/json', 'cache-control': 'public, max-age=60'});
    }
    if (url.pathname === '/admin' && req.method === 'GET'){
      const a = req.headers.get('authorization') || ''; if (!env.ADMIN_TOKEN || a !== 'Bearer ' + env.ADMIN_TOKEN) return resp(401, '');
      return resp(200, '', JSON.stringify(await store.admin()), {'content-type': 'application/json'});
    }
    return resp(404, '');
  },
  async scheduled(_e, env){ await d1Store(env.DB).cleanup(dayOf()); },
};
