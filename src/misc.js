"use strict";
/* ============ v11: "Most people think..." misconception cards, animated wrong vs right ============ */
const MISC = [
  {id:'ttl', j:'ping', topic:'TTL', think:'TTL is a timer: the packet dies after 64 seconds.', truth:'TTL is a hop counter. Every router subtracts 1, so 64 means "at most 64 routers". Time does not matter.', kind:'count',
    w:{st:['R1','R2','R3','R4'], vals:['64 s','63 s','62 s','61 s'], still:true, sub:'A clock ticking, however far the packet got'}, r:{st:['R1','R2','R3','R4'], vals:['64','63','62','61'], hi:[1,2,3], sub:'One less at every router'}},
  {id:'nat', j:'web', topic:'NAT', think:'The website sees my laptop\'s address, 192.168.1.10.', truth:'The router swaps in its own public address on the way out. Websites never see your private address.', kind:'swap',
    w:{st:['Laptop','Router','Internet','Server'], vals:['192.168.1.10','192.168.1.10','192.168.1.10','192.168.1.10'], sub:'Same source address all the way'}, r:{st:['Laptop','Router','Internet','Server'], vals:['192.168.1.10','203.0.113.5','203.0.113.5','203.0.113.5'], hi:[1], sub:'The router rewrites it'}},
  {id:'arp', j:'arp', topic:'Broadcast', think:'An ARP broadcast reaches every computer on the internet.', truth:'A broadcast stays inside its own network. The first router does not forward it.', kind:'stop',
    w:{st:['PC','Switch','Router','Far host'], vals:['who-has?','who-has?','who-has?','who-has?'], sub:'Crosses every device'}, r:{st:['PC','Switch','Router','Far host'], vals:['who-has?','who-has?','stops','never sees it'], stopAt:2, sub:'Stops at the router'}},
  {id:'pmtud', j:'pmtud', topic:'Big packets', think:'A packet that is too big is simply cut into pieces.', truth:'With the Don\'t Fragment bit set (almost always), the router drops it and sends back an ICMP "too big". If that message is blocked, the connection hangs.', kind:'loss',
    w:{st:['Host','R1','R2','Server'], vals:['1500','1500','1500','1500'], sub:'Arrives in pieces, nobody notices'}, r:{st:['Host','R1','R2','Server'], vals:['1500 B','1500 B','MTU 1400','resend 1360'], lossAt:2, retry:true, sub:'Dropped, then resent smaller after ICMP'}},
  {id:'dnsttl', j:'dnsttl', topic:'DNS changes', think:'When I change a DNS record the whole world sees it at once.', truth:'Resolvers keep the old answer until its TTL runs out. Lower the TTL before a change, not after.', kind:'stop',
    w:{st:['Browser','Resolver','Auth server'], vals:['new IP','new IP','new IP'], sub:'Everyone asks the source'}, r:{st:['Browser','Resolver','Auth server'], vals:['old IP','old IP (TTL 300 s)','new IP'], stopAt:1, sub:'The cache answers; the source is never asked'}},
  {id:'tcp', j:'tcp_rto', topic:'TCP', think:'TCP never loses data.', truth:'The network loses packets all the time. TCP notices the missing acknowledgement and sends the data again.', kind:'loss',
    w:{st:['Client','R1','R2','Server'], vals:['seg 7','seg 7','seg 7','ack 8'], sub:'Every packet arrives'}, r:{st:['Client','R1','R2','Server'], vals:['seg 7','seg 7','lost','ack 8'], lossAt:2, retry:true, sub:'Lost, timer fires, sent again'}},
  {id:'padlock', j:'tlsmitm', topic:'The padlock', think:'The padlock means the website is safe and honest.', truth:'It means your connection is encrypted to whoever holds a valid certificate for that name. It says nothing about whether the site is trustworthy.', kind:'plain'},
  {id:'anycast', j:'anycast', topic:'One address', think:'One IP address means one server in one place.', truth:'With anycast the same address is announced from many sites, and routing sends you to the nearest one.', kind:'plain'},
  {id:'bgp', j:'bgpleak', topic:'BGP', think:'BGP always picks the fastest path.', truth:'BGP picks by policy and AS-path length, not speed or load. A short but slow or wrong path can win, which is how leaks and hijacks spread.', kind:'plain'},
  {id:'clusterip', j:'k8sdp', topic:'ClusterIP', think:'A Kubernetes Service IP is a real interface that a machine owns.', truth:'It is a virtual address. kube-proxy rules (or eBPF) rewrite it to a pod address, so nothing answers on it and ping often fails.', kind:'swap',
    w:{st:['Client pod','Node','Service','Backend'], vals:['10.96.0.10','10.96.0.10','10.96.0.10','10.96.0.10'], sub:'A machine owns the address'}, r:{st:['Client pod','Node','Service','Backend'], vals:['10.96.0.10','10.244.1.7','10.244.1.7','10.244.1.7'], hi:[1], sub:'Rewritten on the node'}},
  {id:'sg', j:'sgnacl', topic:'Security groups vs NACLs', think:'A security group and a network ACL do the same job.', truth:'Security groups are stateful (replies are allowed automatically). NACLs are stateless, so you must allow the return traffic yourself.', kind:'plain'},
  {id:'udp', j:'dns', topic:'UDP', think:'UDP is the careless protocol, so nothing serious uses it.', truth:'DNS, QUIC (so HTTP/3), WireGuard and most video use UDP. It leaves reliability to the application, which can do it better for its own needs.', kind:'plain'},
];
const MA = {W: 360, H: 118, X: [44, 132, 220, 308]};
function maPanel(kind, side, e){
  const c = e[side === 'w' ? 'w' : 'r'] || {}, st = c.st || [], n = st.length, xs = n === 3 ? [50, 180, 310] : MA.X, bad = side === 'w', col = bad ? 'var(--dim)' : 'var(--ok)';
  const sx = i => xs[i], last = n - 1, stop = c.stopAt !== undefined ? c.stopAt : last;
  let s = `<svg class="ma ${bad ? 'bad' : 'good'}" viewBox="0 0 ${MA.W} ${MA.H}" role="img" aria-label="${esc((bad ? 'Common belief: ' : 'What happens: ') + (c.sub || ''))}">`;
  s += `<line x1="${xs[0]}" y1="58" x2="${xs[last]}" y2="58" class="maln"/>`;
  st.forEach((nm, i) => {
    const dim = c.stopAt !== undefined && i > c.stopAt, hi = (c.hi || []).includes(i), lost = c.lossAt === i;
    s += `<g class="mast ${dim ? 'dim' : ''} ${hi ? 'hi' : ''} ${lost ? 'lost' : ''}"><rect x="${sx(i) - 20}" y="44" width="40" height="28" rx="6"/><text x="${sx(i)}" y="62" text-anchor="middle" class="man">${esc(nm.length > 7 ? nm.slice(0, 7) : nm)}</text>`;
    if (c.vals && c.vals[i] !== undefined) s += `<text x="${sx(i)}" y="34" text-anchor="middle" class="mav ${hi ? 'mhi' : ''}" style="animation-delay:${i * 1.1}s">${esc(c.vals[i])}</text>`;
    if (lost) s += `<text x="${sx(i)}" y="92" text-anchor="middle" class="maxx">✕</text>`;
    if (c.stopAt === i) s += `<text x="${sx(i)}" y="92" text-anchor="middle" class="maxx">✋</text>`;
    s += '</g>';
  });
  const endX = c.still ? sx(0) : sx(stop), dur = c.retry ? 9 : 7;
  s += `<circle r="6" cy="58" class="madot ${c.still ? 'still' : ''} ${c.lossAt !== undefined ? 'lose' : ''}" style="--x0:${sx(0)}px;--x1:${endX}px;--xl:${c.lossAt !== undefined ? sx(c.lossAt) : endX}px;animation-duration:${dur}s" fill="${col}"/>`;
  if (c.retry) s += `<circle r="6" cy="58" class="madot retry" style="--x0:${sx(0)}px;--x1:${sx(last)}px;animation-duration:${dur}s" fill="${col}"/>`;
  s += `<text x="${MA.W / 2}" y="${MA.H - 6}" text-anchor="middle" class="mac">${esc(c.sub || '')}</text></svg>`;
  return s;
}
function miscFor(jid){ return MISC.filter(m => m.j === jid); }
function miscCardHtml(m){
  const anim = m.kind !== 'plain' && m.w && m.r;
  return `<article class="mcard"><b class="mh">${esc(m.topic)}</b><div class="mcols"><div class="mcol bad"><span class="mtag">Most people think</span><p>${esc(m.think)}</p>${anim ? maPanel(m.kind, 'w', m) : ''}</div><div class="mcol good"><span class="mtag">What really happens</span><p>${esc(m.truth)}</p>${anim ? maPanel(m.kind, 'r', m) : ''}</div></div></article>`;
}
function ensureMisc(){
  if ($('#lmisc')) return; const q = $('#lquiz'); if (!q || !q.parentNode) return;
  const d = document.createElement('details'); d.id = 'lmisc'; d.className = 'lquiz lmisc'; d.hidden = true; q.parentNode.insertBefore(d, q.nextSibling);
}
function drawMisc(){
  ensureMisc(); const d = $('#lmisc'); if (!d) return; const l = miscFor(app.j); d.hidden = app.page !== 'journey' || !l.length; if (d.hidden) return;
  const open = d.open && d.dataset.j === app.j; d.dataset.j = app.j;
  d.innerHTML = `<summary>Most people think… <span class="lqs">${l.length} common mistake${l.length > 1 ? 's' : ''} about this topic</span></summary><div class="lqb">${l.map(miscCardHtml).join('')}</div>`; d.open = open;
}
const _raMisc = renderAll; renderAll = function(a){ const r = _raMisc.apply(this, arguments); try{ drawMisc(); }catch(e){ if (window.console) console.error(e); } return r; };
