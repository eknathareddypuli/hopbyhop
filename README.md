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


## v6

- **Header ribbon** (FX > Header ribbon): the packet as proportional byte segments under the map; segments rewritten at the current hop flash and name the fields.
- **Present** (cinematic mode): hands-free story with title card, letterbox, spotlight on the active device, optional browser voice-over and a Tour toggle that rolls into the next journey. Esc exits.
- **Sound**: per-device cues (router tick, NAT clack, firewall thud, LB blip, tunnel whoosh), volume slider, off by default.
- **Export**: Record (WebM), GIF (560x315, 3-3-2 palette, own LZW encoder) and 9:16 (540x960 WebM with title and caption).
- **New journeys**: VLAN trunk + inter-VLAN routing, MPLS L3VPN label swap, anycast DNS, VXLAN EVPN leaf-spine (44 total).
- **New labs**: DNS resolution walk, TLS certificate validation, OSPF shortest path, CIDR/subnet calculator, QoS queues (FIFO vs priority vs WFQ).
- **Challenge mode**: five faulted journeys per game, pick the broken hop then the cause, hints cost points, daily seeded game, best score saved locally.
- Tests: 44 journeys / 868 packets with valid checksums; feature, reduced-motion, lab-logic and challenge suites.


## v7

- **PWA**: install button, offline cache (versioned by a hash of `index.html`), update toast, offline badge, app shortcuts (challenge, labs, build, import) and a share target (`?text=` opens Import). Deploy `index.html`, `sw.js`, `manifest.webmanifest` and `icons/` together. `index.html` still works alone from `file://`, without the service worker.
- **Build your own path**: add, drag and edit devices (host, switch, router, firewall, NAT, load balancer, proxy, tunnel, server), pick TCP/UDP/ICMP and a port, optionally add a drop or MTU fault, run it as a real journey. Share by link (`#b=`) or save on this device.
- **Import real data**: paste `traceroute`, `tracert`, `mtr -r` (replay as a journey, with an automatic "goes silent" fault) or `tcpdump -nn` (flow table, sequence diagram, SYN retransmit, RST, zero-window and retransmit flags). Parsed locally.
- **8 new journeys**: BGP hijack/leak, DNSSEC, SD-WAN, GRE, CGNAT pool exhaustion, HTTP/2 head-of-line blocking, WebSocket, 5G GTP-U (52 total).
- **6 new labs**: spanning tree, DHCP lease, ARP poisoning, loss recovery (SACK), bufferbloat (tail drop vs CoDel), loss vs throughput (Mathis).
- Tests: 52 journeys / 988 packets with valid checksums; lab-logic, builder, import and PWA (offline, update, shortcuts) suites.


## v8

- **Config to journey** (Import): paste `iptables-save`, `nft list ruleset` or a Kubernetes NetworkPolicy. Set a test packet (or pod labels), see the verdict, the rule that decided it and every rule checked in order, then replay it as a journey with a fault at the firewall. Not modelled: NAT tables, interfaces, IPv6, named ports, nft sets by name.
- **Live network**: twelve (up to 48) flows over an ECMP network. Click a link to pull its cable at the current moment; failure detection (BFD / OSPF fast hello / OSPF default) decides how long traffic is black-holed; then the survivor's queue fills. Drag the timeline to rewind; Packet, Router and Server perspectives show the state at that instant.
- **Packet microscope** (lab): serialisation, propagation and bits in flight for a link, drawn to scale. **Cloud egress cost** (lab): NAT, cross-AZ and internet egress with editable list prices.
- **Paths from my real network**: Import > "Use as my internet path" saves your traceroute on this device; the builder gets a "My internet" device that expands to your real hops. Share links carry only the device kind, never your hops.
- **6 new journeys** (58 total): QUIC/HTTP3 (UDP block, MTU, NAT idle), Wi-Fi join, email (port 25, SPF, DMARC), CDN cache, mesh mTLS (authz, expired cert), LEO satellite.
- **Mobile-first**: bottom navigation, compact header with a "..." panel, swipe the map to step, scrollable control chips and diagrams, 40+ px touch targets, safe-area insets.
- Tests: 58 journeys / 1091 packets with valid checksums; plus lab, live, firewall-config, builder, import, PWA and mobile suites.

## v9

**New journeys (16, now 74 in total).** IPv6 autoconfiguration and neighbour discovery, multicast and IGMP, VRRP failover, TLS inspection and pinning, 802.1X and RADIUS, zero-trust access, Kubernetes Service data path (kube-proxy and conntrack), Azure UDR/NVA/NSG, GCP VPC peering limits, Direct Connect failover, gRPC over HTTP/2 (flow control, GOAWAY), MQTT, CoAP, SIP and RTP, Kerberos, IPsec/IKEv2. Topics that already had a journey (WireGuard, DNS over HTTPS, MPLS L3VPN, Transit Gateway, PrivateLink, Application Load Balancer, MTU black hole, SYN flood, DNS poisoning) were not duplicated.

**New labs (12, now 29).** BBR vs CUBIC, ECMP/LACP hashing, BGP path selection, OSPF/IS-IS areas, EVPN MAC mobility, DDoS (SYN flood, cookies, amplification), port scanning, DNS cache poisoning, WebRTC ICE, NTP offset and delay, "Why is it slow?", and a guided packet-capture tour. Each lab is a pure model function plus a small renderer, and the models are deliberately simple.

**Import.** `ss -tan`, `ip addr` / `ip route` and `conntrack -L` are detected and annotated (accept-queue overflow, CLOSE-WAIT leaks, no default route, UNREPLIED floods, NAT'd flows and so on). Each has a sample button.

**Interface.**
- Home screen with four doors (follow a packet, break something, learn a protocol, use your own data) and a quiet looping hero animation. It shows on a first visit with no deep link; `?home=1` forces it and the brand button returns to it.
- Command palette on Ctrl/Cmd K: journeys, failures, labs, pages and RFCs. `?` opens the shortcut sheet.
- Header grouped into three popovers (Journey, View, Export). On phones they flatten into the existing "more" panel.
- Lab picker with search, category and level filters, and a "visited" note. It collapses once you pick a lab.
- Breadcrumb, a "Next in path" button and a per-topic progress bar; "What if...?" chips for each failure; a story timeline under the map with fault markers and click to jump.
- Inspector Header / Why / Raw bytes accordion, plus pin and compare for header fields.
- Colour-blind safe mode (View menu): palette plus icons and patterns. Contrast of the new components was checked in the dark, light and high-contrast themes.
- Mobile: bottom-sheet inspector, a one-hand floating step button, and a short landscape layout.
- Three-spot first-run tour (once), and a footer with version, offline status and the repository link.

**Honest limits.** Not tested on real phones or with real screen-reader audio. English only. Models are simplified. Several vendor and RFC links are not link-checked.


### v9.1
- **Tools** (Challenge, Build, Import, Live, Labs, Why is it failing?, PCAP, Traceroute) moved from the bottom of the journey rail to a dropdown at the top right of the header; on phones it opens as a full-width sheet with 48 px rows. The active page is highlighted.
- The old header "Tools" menu (TLS, Fragment, Traffic, ...) is now called **Probes**.
- Removed the "Source on GitHub" link from the footer. Added caution notes (Import, Build, Why is it failing?, PCAP viewer, SYN-flood and DNS-poisoning labs, footer).

## v10

**Learning paths (10).** Start here (2 min), Troubleshoot like an SRE, AWS and hybrid, Azure and Google Cloud, Kubernetes, Security, Routing and WAN, Modern application protocols, Real incidents, Interview prep. Every one of the 95 journeys belongs to at least one path. Home shows a Continue card, a progress ring per path, and a path bar with Next appears over the journey. The "Start here" button is the first thing on the home screen.

**Check yourself.** Each journey ends with a 3-question quiz (next hop, a device's job, where a fault stops), generated from the journey's own data, new questions on "Try new questions", best score remembered on the device. It opens once when you reach the last step.

**Challenge coaching.** After 2 wrong guesses a hint appears (layer), after 3 the part of the path, after 4 two wrong hops are ruled out. Coaching is free and does not change the score.

**Glossary on hover or focus.** About 85 terms, first occurrences only, never inside code, buttons or links. Keyboard focus shows the tip; Escape closes it. View menu: "Explain terms on hover".

**Real incidents (10 postmortems).** Facebook 2021, YouTube/Pakistan 2008, Verizon leak 2019, Dyn 2016, Let's Encrypt root 2021, Rogers 2022, Microsoft WAN 2023, Slack 2021, Cloudflare 2020, CenturyLink 2018. Each is animated at 3 to 5 hops, with the failure switch and a link to the operator's own write-up. They are simplified models, not packet captures.

**Feel.** Packets have a personality (TCP deliberate, UDP with a speed streak and no retry echo, ICMP pulsing). Nodes breathe gently while idle. View menu gets Sound on/off and Effects auto/full/lite; "auto" drops to lite on weak devices (measured frame rate, 2 cores or less, low memory). Reduced-motion users get none of the extra motion.

**Accessibility.** Audited with axe-core in dark, light and high-contrast themes at desktop and phone width on five pages. Fixed: primary button contrast, missing h1, list/progressbar ARIA, map role, label names, heading order. One rule remains by design: "label in name" on SVG hops (the label contains all visible text but axe reads it without spaces). See docs/ACCESSIBILITY.md for the manual screen-reader script. axe cannot replace a real screen reader; none was available when this was built.

**Link check.** `node tools/linkcheck.js` (Node 18+, internet needed) checks every external link in the built page and exits 1 on dead links.

## v11 — teach, don't just show

- **Depth dial: Story / Engineer / Expert** (press `D`, or `?dp=0|1|2`). Story hides bytes, checksums and RFC detail and narrates each hop from the journey's story text. Engineer is the default. Expert adds field-level detail and checksums.
- **Scrub the timeline.** Chapter marks and a spoken value on the scrubber, a 0.25x slow-motion speed, and a "What changed" ribbon under it that lists exactly which header fields changed between hops.
- **Misconception cards (12).** "Most people think..." with a wrong vs right animation under each journey that busts one (TTL, NAT, ARP, PMTUD, DNS TTL, TCP RTO, the padlock, anycast, BGP, ClusterIP, security groups, UDP). Animations stop in lite mode.
- **11 new journeys (95 total):** a zero-to-hop primer; TCP RTO, zero-window and close; TLS 1.3 handshake; QUIC loss recovery; Kubernetes ndots and eBPF kube-proxy replacement; AWS 2021, Cloudflare 2019 and Google 2019 incident post-mortems. All appear in the learning paths.
- **Debug sessions** (Tools > Debug sessions). 9 captures: read the packets, pick the fault, then watch it animate. Progress is stored locally (`hbh-dbg`).
- **CIDR lab upgrade.** "Is this address inside the block?" with the first mismatching bit, plus a subnet bar.
- **Narration and captions.** A "Read" button speaks the caption using the browser's built-in speech. English, Telugu and Hindi captions exist for the primer, web and dns journeys. **The Telugu and Hindi text is a draft and needs native-speaker review. Whether a Telugu or Hindi voice is heard depends on the voices installed on the device**; if none exists you get the text and a notice.
- **Pico**, a small guide who greets you on Home, and a **completion card**: finish a learning path to get a confetti moment (not shown under reduced-motion or lite) and a downloadable 1200x630 PNG with your name.
- Sound stays opt-in (Sound toggle); the completion and debug-solved cues use it.

## Visitor count (optional)
Footer shows an anonymous, bot-resistant "visitors (unique per day, approximate)" number from your own Cloudflare Worker. Off until you deploy `worker/` and set `countUrl` in `config.json`; see `worker/README.md`. One request a day per browser, only after 5 s on the page and a real interaction; no cookie; skipped for Do Not Track, Global Privacy Control, automated browsers and the "Count my visit" switch in the View menu.
