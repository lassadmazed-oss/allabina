# Agent 5 (speed): handover, 10/12/2026

Stopped on the owner's order (via the manager) at about 14:45. All finished, tested work is committed on `v1`. Nothing of mine is left uncommitted.
The file `components/ds/auth/RedeemFormDs.tsx` shows as modified in `git status`, but it isn't mine. I left it alone.

The job: make allabina.site fast without changing its looks, data or access checks.
For each fix:
- before/after numbers;
- pinned by a test;
- `npx tsc --noEmit` and the full `npx vitest run` before the commit;
- one commit per fix, by path.

Since 10/12 midday there is one extra rule: only one heavy check (tsc / vitest / build) at a time across all chats.

---

## 1. What I committed today (10/12), oldest first

Each commit message has the details and numbers.

| Time | Hash | What |
|---|---|---|
| 00:05 | `f2bab399` | P1: the partner home and company file start their reads with the company's state, not after it |
| 00:06 | `a239a360` | C1: the client's project cards load in 2 rounds, with no read per project |
| 00:06 | `3830b29e` | C2: «مشروعي» starts the chooser's cards as soon as the client's requests are known |
| 00:06 | `155c4cc6` | C3: the papers count takes its requests from the request cache |
| 00:06 | `6e914f98` | C4: the choices counter reads the cart with its pieces counted, in one call |
| 00:51 | `8e8b210f` | Only the first screen's fonts are preloaded (Readex + Plex 400: 55 KB instead of 125) |
| 00:51 | `11165661` | 3D icons shown at 35 px or less list only the 64/128 files (shorter HTML and RSC payload) |
| 01:08 | `413c16ab` | The first home page's 167 rules (23 KB) leave `app/globals.css` for `styles/v4/home-legacy.css` |
| 01:19 | `55bdb266` | globals.css split, section A: 56 dead `.lbina-*` rules move out |
| 01:26 | `0a967162` | globals.css split, section B: the StoryShow rules (`.story-*`) go to `styles/v4/story-legacy.css` |
| 09:55 | `bd03e203` | globals.css split, section C: the old simulator form's rules (`.sim-*`, `.wiz-*`) go to `styles/v4/sim-legacy.css` |
| 11:47 | `29469370` | globals.css split, section D: the HomeDesk calculator band (`.calc-*`) goes to `home-legacy.css` |
| 11:50 | `bbb5a46d` | globals.css split, section E: 29 rules for classes no code writes any more are removed |
| 13:25 | `0f6cb0b0` | #4 sign-in: visitors with no session get a cached twin, `/connexion/porte` (see §3) |
| 13:26 | `b1915ba8` | U1: `site_media.width/height/blur`, filled at upload and by a small backfill cron. Migration `20270417100000_photos_tailles.sql`, LIVE since 13:11 (the manager applied it, sha1 936067b4…) |
| 13:26 | `4f91596d` | U2 + U4: site photos never store GPS. A raw upload is rewritten without EXIF/XMP/IPTC, turned upright and capped at 1600 px |
| 13:26 | `3a236a30` | S3: published story photos are kept 7 days by the browser (`immutable`); the CDN stays at 1 day |
| 13:27 | `5ceb7f05` | S4: `/realisations`: the first 3 photos of the top wall row load first (`fetchPriority`) |
| 13:52 | `62849bb6` | Photo-sizes cron: once a day at 03:30 (`30 3 * * *`), up to 100 photos per call within ~40 s, instead of every 10 minutes |
| 13:58 | `6901febc` | S2: success-story photos come as AVIF where the browser takes it, WebP otherwise (see §3) |

Measured numbers from today's last fixes, all on the local site:
- **S2 AVIF.** Four published photos at 320 and 640 px: WebP 116,784 B → AVIF 83,921 B, **−28%**. Per photo it saves 24–36%. One small, simple photo was 2,264 → 2,320 B at 320 px, about the same.
- **U1 backfill.** 11 of 11 local photos sized (10 landscape, 1 portrait). Each blur data URL is 119–167 characters.
- **S3.** A published photo answers with `Cache-Control: public, max-age=604800, immutable, s-maxage=86400, stale-while-revalidate=86400`. An unpublished one answers with `private, max-age=86400, immutable`.
- **S4.** `/ar` and `/fr/realisations`: of the 11 wall photos, 3 load at high priority and 8 at low.
- **#4.**
  - Opened directly, the twin shows the SMS door, has no `next`, and is noindex.
  - With `Host: allabina.test`, `/ar/connexion?next=…` is rewritten to the twin, and `next` is filled into the form field and the links in the browser.
  - On `localhost` the live page is served, with quick login.

---

## 2. Admin speed (the manager's top priority since ~13:50): no measurements yet

**There are no admin numbers at 700 ms round trip yet.** I wrote the measuring tool (appendix A) but could not run it on a production build. There were three reasons:
1. **No usable production build.**
   - The build in the speed folder is from 11:54 and is incomplete: `.next/prerender-manifest.json` is missing, so `next start` fails with ENOENT.
   - The folder is the virtualized `C:\Users\Med Saief Allah\AppData\Local\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Local\allabina-speed`, seen from inside the Claude app as `%LOCALAPPDATA%\allabina-speed`. It is a plain copy (not git), and its `node_modules` links to the main folder. Its `.env` / `.env.local` point at the local database (127.0.0.1) only.
   - A new build needs ≥ 5 GB of free RAM and no other heavy check (manager's rule). Free RAM was 1.3–2.2 GB at 13:40–14:20. It was 10.3 GB at the last reading (~14:40), but then the stop order came. I started no build.
   - The manager's production server on :3302 was down.
2. **The local database was emptied** by another chat at about 13:30–14:00. At ~14:30 it had:
   - 0 projects, requests, invoices, payments, site photos and success stories;
   - 31 sign-in accounts left, `admin@labina.test` among them;
   - all stored photo variants gone.

   Admin lists measured on that would be almost empty and would understate page weights. Before measuring, ask the owner or manager whether to reseed. `npm run seed:demo` (`scripts/seed-demo.mjs`) and the other `seed:*` scripts exist. Someone emptied it on purpose (there is an untracked `tests/tache-empty-1012.test.ts`), so ask first.
3. Measuring on the dev server (:3300) would give the round-trip *pattern* but not real times: dev has no prefetch, compiles pages on demand, and its RSC payloads are bigger.

### What I read in the code (no change made)
- `app/[locale]/admin/layout.tsx` awaits only `requireStaff`. The menu with counters, role names, bell and "other spaces" are started together and handed to `AdminShell` as promises, so the frame streams.
- `loading.tsx` exists at the admin root and in many segments (abonnements, achats, achats/[id], candidatures, categories, chantiers, chantiers/[id], choix, citoyens, citoyens/[id], …). There are 112 admin `page.tsx` files, and **coverage has not been checked one by one.**
- The admin sidebar (`components/admin/AdminNav.tsx`) uses `next/link` with the default prefetch. In a production build, links in view are prefetched up to their `loading.tsx`, so a click can show the skeleton at once. If the click comes before that prefetch has arrived (likely at 700 ms), nothing changes until the server answers. A pending sign on links (`useLinkStatus`, Next 15.3+) would cover that.
- `AdminSearch.tsx` links use `prefetch={false}`.
- `middleware.ts` calls `supabase.auth.getClaims()` on every request. supabase-js checks the token locally only when the project uses asymmetric JWT signing keys. With the legacy shared secret, it falls back to `getUser()`, one server→Supabase Auth call per request. **Check the live project's JWT key type** (Supabase dashboard → JWT keys); it is a server-side cost, not a client round trip.
- **Quick login is off in production builds** (`lib/dev-login.ts`: `NODE_ENV` must be `development`, the database local and the request on localhost). To measure a production build without typing a password: use quick login on the dev server :3300 in the measuring browser. The `localhost` cookie then also works on the production port, since cookies don't depend on the port. The tool in appendix A does exactly that.
- **Agent 1 is working in the admin search** right now: `components/admin/AdminSearch.tsx`, `styles/v4/admin-search.css`, `lib/i18n/v4/admin-search.ts`, one prop in `components/admin/AdminShell.tsx`, maybe one field in `components/admin/doors.ts`, plus new files. I told them I'm not editing AdminShell or doors. If an admin-speed fix needs those files, message Agent 1 first.

### The manager's plan for admin speed (not started)
Measure first. Then fix by what the numbers show, one commit per fix:
- `loading.tsx` skeletons per admin segment (instant feedback);
- a pending state on every button and form (`useFormStatus`);
- no redirect chains;
- server actions that don't cause a second fetch (no `revalidatePath` + `router.refresh()` double trip);
- prefetch for sidebar links;
- `Promise.all` instead of query waterfalls;
- no per-request auth round trip in middleware if the JWT can be checked locally;
- smaller RSC props.

The goal: every admin click shows feedback in under 100 ms, and a page change costs at most one round trip, with a small payload. Report before → after per flow: ms at 700 ms RTT, round trips, KB.

---

## 3. Known risks

- **#4 `/connexion/porte` twin**:
  - The manager verified that it prerenders in a production build (`export const dynamic = 'error'`).
  - Middleware rewrites `/connexion` to the twin only for GET requests with no session, with no query other than `next`, and when the Host is **not** local (`LOCAL_HOST` in `middleware.ts`). So on localhost you always see the live page. To see the twin locally: `curl -H "Host: allabina.test" "http://localhost:<port>/ar/connexion?next=%2Far%2Fcitoyen"`.
  - The page path differs between server (`/connexion/porte`) and browser (`/connexion`). `lib/back.ts` lists both so the back arrow and the bare layout agree, which avoids a hydration mismatch.
  - `/api/code-door` is an open GET returning only `{code: true|false}`, `private, no-store`. It is the named exception in `tests/tranche2.test.ts`.
  - Not yet measured on live after shipping.
- **U1**: the migration is live. Saving the size after an upload logs a failure and never breaks the upload. The cron is daily at 03:30. The 96 live photos should all be sized on the first night.
- **U2 / U4**: if sharp cannot read an uploaded site photo, the upload is now **refused** as a wrong file type; before, it was stored as is. A photo over 1600 px or carrying metadata is re-encoded (JPEG q80 mozjpeg / WebP q80 / PNG). Watch for owner reports of refused photos.
- **S3**: published story photos are `immutable` for 7 days in browsers. A photo taken out of a story stays visible for up to 7 days to someone whose browser already had it (1 day at the CDN). The content behind one URL never changes (one id per photo row).
- **S2**:
  - An AVIF size is encoded on its first request (sharp `avif({ quality: 50, effort: 4 })`) and then stored as `<path>.wN.avif`, like the WebP/JPG variants, and removed with the photo. The first visitor of each photo and width pays that encoding once; U3 would move it to upload time.
  - On live, the first AVIF store widens each photo bucket's allowed types with `image/avif`. This goes through `ensureBucket` → `widenBucket`, the same mechanism used on 30/11. Uploads are still checked in code against `UPLOAD_RULES`, which has no AVIF. The only direct browser uploads are the citizen/project document buckets, not photo buckets.
  - Markup: `<AvifPicture>` = `<picture style="display:contents">` + `<source type="image/avif">` with the same widths and `sizes`, around the unchanged `<img>`. The story runtime's shimmer now looks past the `<picture>`.
  - Verification limits:
    - The story pages' before/after shots differ by 0.01–0.46% of pixels (AR+FR, 375/1366).
    - On `/realisations` the compare was spoiled by the wall's own motion and lazy loading. The first story card looks identical side by side.
    - A fair one-load check (unwrap the pictures and compare boxes and pixels): at 375 px on the story page, no box moved and 0.00% of pixels changed, but 6 images had not loaded yet. It could not finish for the other pages because the local data was emptied mid-check.
    - Before/after shots and comparisons were kept only in my temporary scratch folder.
- **Full vitest at 13:51**: 3899 passed, 8 failed.
  - Two were mine: pins on the files route's `?f=` line. I fixed them before committing S2, and the 7 affected files pass 128/128.
  - The other 6 come from Agent 1's admin search work in progress: `admin-pages` ×4, `admin-search` ×1, and `company.test.ts`, which fails because the new `AdminSearch.tsx` uses `localStorage`.
  - `tsc` passed.

---

## 4. What's left, in the manager's order

1. **Admin speed**: measure (appendix A), then fix, as in §2.
2. **U3: photo variants made at upload.** In `storeUpload` (`lib/storage.ts`), after a site photo is stored, make the WebP + AVIF widths the pages use (320 / 640 / 960; the gallery uses 1280) inside `after()`. Then no visitor pays the first encoding. Use `storeVariant` and the same `resize()` settings as the files route.
3. **S1: exact sizes**, now that U1's columns are live. On the story pages, use `site_media.width/height` for the real aspect ratio and `blur` as the placeholder. When they are null, keep today's behaviour exactly.
4. **`/ar/partenaires` grew from 173 to 251 KB**: say in one line which block grew. Not looked at yet.
5. Live "after" measurement for #4 once it ships. Confirm the CSS bytes saved by sections C/D/E once live.
6. Later: the `.safhati` CSS. Skipped on purpose: `.space-shell`.

---

## 5. How to measure (the tools I used)

All my scripts drive **headless Edge over the DevTools protocol** (no Puppeteer). Edge path: `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`. Each script uses a throwaway profile folder.

- **Page shots** (AR+FR, 375 and 1366 px). Set real device metrics, navigate, wait for the `load` event and fonts, then capture the full page (capped at 3200 px tall at 375, 2200 at 1366). For a compare:
  - force `content-visibility: visible` and add `is-in` to `[data-reveal], [data-animate]`, so every section paints;
  - emulate `prefers-reduced-motion: reduce` and pause CSS animations, so moving walls don't spoil the compare;
  - set lazy images to eager and wait until every `img` is complete.

  Compare two shots pixel by pixel with sharp: count pixels where any channel differs by more than 24.
- **Fair markup compare in one load**: shoot the page as served, then in the same page replace every `<picture>` with its `<img>` (the old markup), wait for images, and shoot again. Compare every element's box under `<body>` (to 0.1 px) and the pixels.
- **Bytes per image format**: `curl -s -o /dev/null -w "%{size_download} %{content_type}" "http://localhost:3300/api/files/site/<id>?w=640&f=avif"`, and the same without `&f=avif`, for each photo and width.
- **Admin at 700 ms**: appendix A.
- In Git Bash, set `MSYS_NO_PATHCONV=1` before passing page paths like `/ar/admin`, or they become `C:/Program Files/Git/ar/admin`.

---

## Appendix A: admin click measurement at 700 ms RTT

What it does:
1. Starts headless Edge.
2. Signs in with quick login on the dev server (:3300, local DB, the `admin` test account), without throttling.
3. Turns on `Network.emulateNetworkConditions`: latency 700 ms, 1.4 Mbit/s down, 0.7 up.
4. Walks the steps on the **production** port.

For each step it prints:
- the time to the first visible change;
- the time to the URL change;
- the time until settled (no request for 1.5 s);
- the number of requests and of sequential "waves" (a request that starts after an earlier one in the same click finished = one more trip);
- the document/RSC/action KB and all KB;
- the request chain with start→end offsets.

It waits 2.5 s before each click, so link prefetch can happen as it would for a person reading.

Run: `MSYS_NO_PATHCONV=1 node adm700.mjs <prod-port> <tag> adm-steps.json` (writes `adm700-<tag>.json`). Run it against a production server (`next start`) built from `v1` HEAD, with the local database seeded.

Not yet written: steps for actions (approve a partner, record a payment) and the admin search typing step (`{ "type": { "into": "<search input selector>", "text": "…" } }` is supported). Actions change local data; agree on the test rows first.

`adm-steps.json`:

```json
[
 { "name": "1 dashboard, full load", "go": "/ar/admin", "expect": "/ar/admin$" },
 { "name": "2 sidebar → requests list", "click": "a[href=\"/ar/admin/demandes\"]", "expect": "/ar/admin/demandes$" },
 { "name": "3 list → a request file", "click": "main a[href^=\"/ar/admin/demandes/\"]:not([href$=\"/supprimer\"])", "expect": "/ar/admin/demandes/[0-9a-f-]{36}" },
 { "name": "4 back to the list", "back": true, "expect": "/ar/admin/demandes$" },
 { "name": "5 sidebar → projects list", "click": "a[href=\"/ar/admin/projets\"]", "expect": "/ar/admin/projets$" },
 { "name": "6 list → a project file", "click": "main a[href^=\"/ar/admin/projets/\"]:not([href=\"/ar/admin/projets/nouveau\"]):not([href$=\"/supprimer\"]):not([href$=\"/modifier\"])", "expect": "/ar/admin/projets/[0-9a-f-]{36}" },
 { "name": "7 project tab → budget", "click": "main a[href$=\"/budget\"]", "expect": "/budget" },
 { "name": "8 project tab → contract (ahda)", "click": "main a[href$=\"/ahda\"]", "expect": "/ahda" },
 { "name": "9 sidebar → partners list", "click": "a[href=\"/ar/admin/fournisseurs\"]", "expect": "/ar/admin/fournisseurs$" },
 { "name": "10 list → a partner file", "click": "main a[href^=\"/ar/admin/fournisseurs/\"]:not([href$=\"/email\"])", "expect": "/ar/admin/fournisseurs/[0-9a-f-]{36}" },
 { "name": "11 sidebar → finances", "click": "a[href=\"/ar/admin/finances\"]", "expect": "/ar/admin/finances$" },
 { "name": "12 logo → dashboard", "click": "a.ak-brand, a.ak-top-brand", "expect": "/ar/admin$" }
]
```

`adm700.mjs` (never run yet: check it on the first use):

```js
// Admin clicks over a phone-hotspot link (manager 10/12: ~700 ms RTT, 1.4 Mbit/s down, 0.7 up), on a PRODUCTION server.
// Sign-in: quick login on the dev server (:3300, local DB, admin test account), the localhost cookie then works on any port.
// node adm700.mjs <port> <tag> [steps.json]  → per step: first visible change, URL change, settled, requests (sequential waves), bytes
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const DIR = path.dirname(fileURLToPath(import.meta.url))
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const CDP = 9336
const [port, tag, stepsFile] = process.argv.slice(2)
const BASE = `http://localhost:${port}`
const LAT = Number(process.env.LAT ?? 700)
const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--remote-debugging-port=${CDP}`, `--user-data-dir=${path.join(DIR, 'edge-adm-profile')}`, 'about:blank'], { stdio: 'ignore' })
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 80 && !targets; i++) { await pause(250); targets = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json()).catch(() => null) }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const waiting = new Map()
const events = []
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id) } else if (m.method) events.push({ ...m, at: Date.now() }) })
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(expression.slice(0, 80) + ' → ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value }
await send('Page.enable'); await send('Network.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false })

async function loaded(timeout = 120000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout && !events.some((e) => e.method === 'Page.loadEventFired' && e.at >= t0 - 50)) await pause(100)
}

// 1. sign in (no throttling): quick login, admin account
events.length = 0
await send('Page.navigate', { url: 'http://localhost:3300/ar/connexion' })
await loaded()
await js(`(async () => { for (let i = 0; i < 200 && !document.querySelector('form input[name="account"][value="admin"]'); i++) await new Promise((r) => setTimeout(r, 300)); document.querySelector('form input[name="account"][value="admin"]').form.querySelector('button[type="submit"]').click(); return true })()`)
for (let i = 0; i < 400; i++) { await pause(300); const href = await js('location.href').catch(() => ''); if (/\/admin/.test(href)) break }
console.log('signed in →', await js('location.pathname'))

// 2. throttle
await send('Network.emulateNetworkConditions', { offline: false, latency: LAT, downloadThroughput: (1.4e6 / 8), uploadThroughput: (0.7e6 / 8) })
await send('Network.setCacheDisabled', { cacheDisabled: false })

const steps = stepsFile ? JSON.parse(fs.readFileSync(stepsFile, 'utf8')) : [{ name: 'dashboard (full load)', go: '/ar/admin' }]
const results = []

// requests seen since `since`, with their timing
function requestsSince(since) {
  const req = new Map()
  for (const e of events) {
    if (e.at < since) continue
    const p = e.params || {}
    if (e.method === 'Network.requestWillBeSent') req.set(p.requestId, { url: p.request.url, method: p.request.method, type: p.type, start: e.at, rsc: !!(p.request.headers?.RSC || p.request.headers?.rsc), action: !!(p.request.headers?.['Next-Action'] || p.request.headers?.['next-action']), redirectFrom: p.redirectResponse ? p.redirectResponse.status : null })
    else if (e.method === 'Network.responseReceived' && req.has(p.requestId)) Object.assign(req.get(p.requestId), { status: p.response.status, mime: p.response.mimeType, headersAt: e.at })
    else if (e.method === 'Network.loadingFinished' && req.has(p.requestId)) Object.assign(req.get(p.requestId), { end: e.at, bytes: p.encodedDataLength })
    else if (e.method === 'Network.loadingFailed' && req.has(p.requestId)) Object.assign(req.get(p.requestId), { end: e.at, failed: p.errorText })
  }
  return [...req.values()].filter((r) => !/^data:|^blob:/.test(r.url))
}

// "waves": a request that starts after an earlier one in this click has finished is one more trip in the chain
function waves(list, t0) {
  const sorted = [...list].sort((a, b) => a.start - b.start)
  let n = 0, frontier = -Infinity
  for (const r of sorted) { if (r.start > frontier + 30) { n++ } ; frontier = Math.max(frontier, r.end ?? r.start) }
  return n
}

for (const step of steps) {
  await pause(step.wait ?? 2500) // let prefetch for links in view finish first, like a person reading the page
  const before = await js('location.pathname + location.search').catch(() => '')
  // watch the page: first DOM change, URL change
  await js(`(() => { window.__m = { first: 0, url: 0, at: 0 }; const from = location.pathname + location.search; const ob = new MutationObserver(() => { if (window.__m.at && !window.__m.first) window.__m.first = performance.now() }); ob.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-busy', 'data-pending', 'disabled', 'class'] }); const tick = () => { if (location.pathname + location.search !== from && !window.__m.url) window.__m.url = performance.now(); if (!window.__m.url) requestAnimationFrame(tick) }; requestAnimationFrame(tick); return true })()`).catch(() => null)
  const t0 = Date.now()
  let how = ''
  if (step.go) { how = 'navigate'; events.length = 0; await send('Page.navigate', { url: BASE + step.go }); await loaded() }
  else if (step.back) { how = 'back'; await js('(window.__m.at = performance.now(), history.back(), true)') }
  else if (step.click) {
    how = 'click'
    const ok = await js(`(() => { const all = [...document.querySelectorAll(${JSON.stringify(step.click)})].filter((e) => e.offsetParent !== null || e.getClientRects().length); const pool = all.length ? all : [...document.querySelectorAll(${JSON.stringify(step.click)})]; const el = pool[${step.nth ?? 0}]; if (!el) return null; window.__m.at = performance.now(); el.click(); return el.getAttribute('href') || el.textContent.trim().slice(0, 40) })()`)
    if (!ok) { console.log(`SKIP ${step.name}: nothing matches ${step.click}`); continue }
    how += ' ' + ok
  } else if (step.type) {
    how = 'type'
    await js(`(() => { const el = document.querySelector(${JSON.stringify(step.type.into)}); el.focus(); window.__m.at = performance.now(); return true })()`)
    await send('Input.insertText', { text: step.type.text })
  }
  // settle: URL as expected (if given) and no request in flight for 1.5 s
  const deadline = Date.now() + (step.timeout ?? 90000)
  let quietSince = Date.now()
  while (Date.now() < deadline) {
    await pause(150)
    const list = requestsSince(t0)
    if (list.some((r) => !r.end)) quietSince = Date.now()
    const href = await js('location.pathname + location.search').catch(() => '')
    const urlOk = !step.expect || new RegExp(step.expect).test(href)
    if (urlOk && Date.now() - quietSince > 1500) break
  }
  const m = (await js('window.__m').catch(() => null)) || {}
  const list = requestsSince(t0)
  const lastEnd = Math.max(0, ...list.map((r) => r.end ?? 0))
  const settled = lastEnd ? lastEnd - t0 : null
  const docBytes = list.filter((r) => r.type === 'Document' || r.rsc || r.action || /_rsc=/.test(r.url)).reduce((s, r) => s + (r.bytes || 0), 0)
  const allBytes = list.reduce((s, r) => s + (r.bytes || 0), 0)
  const after = await js('location.pathname + location.search').catch(() => '')
  const row = {
    step: step.name, how, from: before, to: after,
    firstChange: m.first && m.at ? Math.round(m.first - m.at) : null,
    urlChange: m.url && m.at ? Math.round(m.url - m.at) : null,
    settled, requests: list.length, waves: waves(list, t0),
    docKB: +(docBytes / 1024).toFixed(1), allKB: +(allBytes / 1024).toFixed(1),
    chain: list.sort((a, b) => a.start - b.start).map((r) => `+${r.start - t0}→${r.end ? '+' + (r.end - t0) : '…'} ${r.action ? 'ACTION ' : r.rsc || /_rsc=/.test(r.url) ? 'RSC ' : ''}${r.type ?? ''} ${r.status ?? ''}${r.redirectFrom ? ' (redirect ' + r.redirectFrom + ')' : ''} ${((r.bytes || 0) / 1024).toFixed(1)}KB ${r.url.replace(BASE, '').replace(/^http:\/\/localhost:\d+/, '').slice(0, 110)}`),
  }
  results.push(row)
  console.log(`\n■ ${row.step} [${row.how}] ${row.from} → ${row.to}\n  first change ${row.firstChange ?? '-'} ms · URL ${row.urlChange ?? '-'} ms · settled ${row.settled ?? '-'} ms · ${row.requests} requests in ${row.waves} waves · doc/RSC ${row.docKB} KB · all ${row.allKB} KB`)
  for (const c of row.chain.slice(0, 14)) console.log('    ' + c)
  if (row.chain.length > 14) console.log(`    … ${row.chain.length - 14} more`)
}
fs.writeFileSync(path.join(DIR, `adm700-${tag}.json`), JSON.stringify(results, null, 1))
ws.close(); edge.kill()
```
