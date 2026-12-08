# Hop by Hop — hopbyhop.eknathalabs.com
Follow one packet across the network: real bytes, real checksums, every rewrite explained. Single file, offline, no backend, nothing uploaded.

## What is inside
- 22 journeys: internet, DNS, ping/traceroute, AWS (NAT, Transit Gateway, peering, PrivateLink, ALB), Kubernetes (Service, NodePort, Ingress, NetworkPolicy), API gateway, firewall rule trace, attack replays (ARP spoofing, SYN flood, DNS poisoning), hybrid VPN and cross-region, incident replays (BGP leak, MTU black hole, stale DNS).
- 50+ faults, each with the real commands that confirm it.
- "Why is it failing?" symptom finder and fault library.
- PCAP viewer (pcap / pcapng, decoded in the browser, checksum verification, conversation ladder).
- Traceroute decoder, sequence view, layer focus, PNG export, EN/TE/HI, light/dark, mobile layout.

## Deploy (GitHub Pages)
1. Push `index.html` and `CNAME` to repo `eknatha/hopbyhop` (branch main, root).
2. Settings → Pages → deploy from main. DNS: CNAME `hopbyhop` → `eknatha.github.io`.

## Develop
`src/`: style.css, data.js + data2.js (journeys, faults, docs registry, command metadata), engine.js (packet model), pages.js (Why page, PCAP viewer), ui.js, template.html.
`node build.js` concatenates them into `index.html`.
Add a journey: add an entry to `SC` in data2.js (nodes, faults), and optional `FMETA` commands. Animation, X-ray, bytes and docs follow automatically.
Docs links must come from official sources only (see `DOCS`).

## Added in this release
- **Azure** journeys (VNet peering, NSG, Load Balancer, Application Gateway + WAF, hub-spoke firewall) and an **OpenStack Neutron** floating-IP path, each with fault scenarios.
- **PCAP replay**: load captures taken at several points and replay one packet across them as a journey (matched by TCP seq/ack, UDP payload, ICMP id/seq; hop order from TTL).
- **Simple / Detailed** mode (key `d`): Simple shows only what changed at each hop in plain language; Detailed shows every header field, the hop table and the bytes.
- **Three themes** (Dark, Light, High contrast; follows OS preference), softer dark palette.
- Packet trail, progressive labels and level-of-detail zoom, tasteful fault ripples, animated TTL/progress/changed values (all respect reduced motion).

## Motion and interaction (v3)
- Packet layers peel, slide and re-stack as headers change; latency physics makes slow links look slow; queue view on routers (with tail-drop on drops); zone-crossing sweep; eased camera with bullet time and hover parallax.
- **Handshake** (SYN, SYN-ACK, ACK, plus TLS and retransmit timers when a fault drops the SYN) and **Stream** (TCP slow start, many segments in flight) buttons on TCP journeys.
- **FX menu**: latency physics, queues, camera effects, sound (off by default), ambient demo (key `a`, or `#amb=1`).
- Guided tour on first visit (replay from FX), scrubber markers for NAT, tunnels, faults and the return path, live animated traceroute, glass panels, illustrated empty and error states.
- The address bar stays clean on load; it only shows non-default state after you interact. The Share button copies the full link.

## v4 additions
- **Story mode** (header button or `S`): full-screen narrated tour of the current journey with chapter captions and Auto/Back/Next. Hand-written stories for web, dns, ping, aws, k8s, api, quic, wg, dhcp, netfilter, cdn, cftun; other journeys use an automatic caption.
- **What if…** tab: TTL, MTU and DROP-vs-REJECT sliders with live outcomes and a replay on the map.
- **Explode** (`E`): pulls the header stack apart with labelled layers.
- **Layers view**: swimlane timeline of what happens at L7/L4/L3/L2 at every step; click a cell to jump.
- **Device card**: hover a device to see its table.
- **World view**: dot-matrix map with live day/night shading, the packet's path and a time-of-day slider (web, dns, ping, cftun, cdn).
- Zone atmosphere (FX menu), confetti-free completion bloom.
- 11 new journeys: QUIC, WireGuard, BGP flap, DoH, DHCP, service mesh, GCP Cloud NAT, GCP external LB, Cloudflare Tunnel, CDN cache, Linux netfilter.


## v5 — animation pass

- **Packet character**: squash/stretch by device weight, NAT split-flap, firewall rule scan, shatter-on-drop, retransmit echoes (TCP), TTL countdown + ICMP spark. FX toggle `chr`.
- **Data in motion**: ambient traffic (`t`), MTU fragmentation (Frag), TLS 1.3 choreography (Handshake on :443), failure detective (why page).
- **Camera & transitions**: zone wipes, change-link line to the inspector, journey morph, View Transitions where supported.
- **Teaching**: watch-a-field chips, Race (request vs reply), Compare (web vs QUIC, etc.).
- **Polish**: motion tokens `--ease-out/--ease-spring/--ease-in`, `--d-fast/med/slow` (140/280/520 ms), number roll, sliding tab underline, intro build, WebM recording (Record).
- **Protocol labs**: TCP window, MAC learning + ARP, BGP convergence, load balancing. Logic is pure; animation only draws it.
- **IPv6 / NAT64** journey: header flips 40 B -> 20 B mid-path; v6 pseudo-header checksums verified.
- Reduced motion: static markers, no fx3 elements, instant labs.
- Tests: 40 journeys / 796 packets, 0 bad checksums.
