# Visitor counter (Cloudflare Worker + D1, free tier)

Counts **unique visitors per tool per day**. One Worker serves every EknathaLabs tool.

## What it stores
`daily(day, tool, n)` forever, and `seen(day, tool, hash)` for under a day (a nightly cron deletes it). The hash is HMAC-SHA256 of `day | tool | IP` with your secret, so it cannot be reversed without the secret and changes every day. No cookie, no user agent, no raw IP.

## Protections
| Threat | Defence |
|---|---|
| Refresh or click spam | Same IP and tool counts once a day; repeats are a database read, not a write |
| Rotating user agents | The user agent is not part of the identity |
| IPv6 rotation inside one home | IPv6 uses the /64 prefix |
| Crawlers, link previews, curl, headless | Client waits 5 s of visible time plus a real (trusted) touch/key/click; server drops known bot user agents; the client skips automated browsers |
| Other websites posting to you | Origin must be `https://*.eknathalabs.com` (set `ORIGINS` to override) |
| Botnet filling your quota | At most `MAX_NEW_PER_MIN` (120) new visitors a minute across all tools; extra get 429 |
| Junk payloads | 200-byte limit, JSON only, tool id must match `[a-z0-9-]{2,24}` (and your `TOOLS` list if set) |
| Privacy | Respects Do Not Track and Global Privacy Control; visitor opt-out in the View menu |

## Deploy (about 10 minutes)
```bash
cd worker
npx wrangler login
npx wrangler d1 create eknathalabs-count        # copy database_id into wrangler.toml
npx wrangler d1 execute eknathalabs-count --remote --file=schema.sql
npx wrangler secret put SECRET                  # paste: openssl rand -hex 32
npx wrangler secret put ADMIN_TOKEN             # paste: openssl rand -hex 24
npx wrangler deploy
```
Then in the Cloudflare dashboard: Worker > Settings > Domains & Routes > add `count.eknathalabs.com` (needs the domain's DNS on Cloudflare; otherwise use the `*.workers.dev` address, it works the same).

Turn it on in the site: edit `config.json` in the repo root and push.
```json
{ "countUrl": "https://count.eknathalabs.com", "tool": "hopbyhop" }
```
`config.json` is never cached by the service worker, so the change takes effect without a rebuild. Leave `countUrl` empty to switch counting off.

## Look at the numbers
```bash
curl -H "Authorization: Bearer YOUR_ADMIN_TOKEN" https://count.eknathalabs.com/admin
```
Public totals for the footer: `GET /stats?t=hopbyhop` returns `{ "today": n, "total": n }`.

## Recommended extra (free)
Cloudflare dashboard > Security > WAF > Rate limiting rule: path `/hit`, 20 requests per minute per IP, block for 10 minutes.

## Other tools
Reuse the same Worker: copy `src/count.js` into the tool, give it its own `tool` id in its `config.json`, and add the id to `TOOLS` in `wrangler.toml`.

## Honest limits
It cannot tell a patient scripted attacker with many IPs from real people, and people who block scripts or use Do Not Track are not counted, so real visitors are probably 10 to 30 percent higher. The number is "unique per day, approximate"; the total adds up daily uniques, so one person visiting on 3 days counts 3 times.
