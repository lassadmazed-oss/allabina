# Agent 3, admin frame, kit, speed, clients / projects / worksite

> **STOPPED 08/12 (owner's order via the manager: "stop where we are, continue the cleaning, then push updates cleanly").**
> Everything of mine is committed (last: 2c822363). Not finished, for the handover (details under Next):
> F6 step 5 (sheets: approve + send the quote, validated `back`) not started; the money path's client step (29000010
> accepts the offer, then the admin sees it) **after go-live**; the walk as a limited role (technique＠); check-access;
> speed (Scope B). F6 steps 1–4, 4b and the space switch are **done**; 58 415 520 as main admin **proven on the local
> database** (see Ask the owner); the bell fix is in (64622aca).
> **Since 07/12 (owner): one folder.** All work happens in `Desktop\allabina-app` on `v1` (worktrees retired). Commit only
> my own files with `git commit -- <paths>`; never push or deploy; one dev server, the manager's (port 3300).

## F6 proposal, 07/12: the admin 10x simpler (owner's order F; owner's go 07/12, building)

MOCK shots in `Desktop\allabina-v4\shots\3-admin-core\proposal-simple\`:
- `F6-before-after-375.png`: Today, projects list, project file, before and after, with the counts under each.
- `board.png` (6 phones: «توّا», the sheet, «الملفّات», the file, «المزيد», the client), `desk-1366.png` (after) next to
  `before-desk-1366.png`; one PNG per phone screen; sources `phones.html`, `desk.html`, `compare.html`.
- "Before" is the current code rendered with sample data (kit parts + dictionary), framed in the admin shell.

**Rules (my proposal for F, all spaces):**
1. **Home = «توّا».** One list of what waits for me (my role only), most urgent first. Each line: who + what (≤ 3 words) +
   one verb. Only the first line is gold; the others are quiet. Empty = «ما فمّا شي». No hello, no date, no counters.
2. **One person = one file.** The request, the client and the project are one page through the 7 stages (المطلب → التسليم):
   photo, who (call · WhatsApp), the 7 bars, the next-step band with its one gold button, «شنوّة صار» (a short timeline),
   then «كلّ التفاصيل» folded. No tabs.
3. **Every action in a sheet.** The verb opens a sheet over the page: the amount (with its words), at most 2 facts, one gold
   button, one quiet link. Defaults pre-filled, 0 to 3 fields shown, the rest behind «المزيد».
4. **3 doors:** «توّا» · «الملفّات» · «المزيد». Everything rare (catalogue, prices, partners, money, worksites, team,
   publishing, models, settings) is a tile in «المزيد». Nothing is deleted: every current page stays reachable there or
   from inside the file.
5. **Search at the top** (name, phone, ref): the fastest way into any file.
6. **No reading:** labels ≤ 3 words, no sentences, big numbers. Lists show no amounts; where an amount shows, its words stay.
7. **Lists = photo cards**, 2 per row on a phone, 4 on a desktop: photo + stage pill + name + who · city + 7 bars. No
   next-step text on cards (that is «توّا»'s job). Filters: one search + 4 chips.
8. **Desktop = the same, side by side:** the list on one side, the open file on the other. You never change page.
9. **Same rule for the client, architect and partner:** home = my project, its 7 bars, my next step + one button, who is
   with me (call · WhatsApp), «شنوّة صار». 3 doors.

**F5 counts** (measured in headless Chrome at 375 × 812, Arabic; "choices" = taps outside the list items):

| Screen | Words, 1st screen | Choices, 1st screen | Loud buttons | Height | Other |
|---|---|---|---|---|---|
| Today → «توّا» | 140 → 68 (−51%) | 25 → 5 (−80%) | 5 → 1 | 2 screens → 1 | doors 6 → 3 |
| Projects → «الملفّات» | 99 → 51 (−48%) | 12 → 9 (−25%, **miss**) | 1 → 0 | 2 screens → 1 | projects seen 2 → 6 |
| Project file | 128 → 53 (−59%) | 24 → 5 (−79%) | 1 → 1 | 1.2 → 1 | tabs 4 → 0; pages per client 3 → 1 |

- The list misses half on choices: it was already cut in batch 2. What is left is search + 4 chips + the 3 doors + me.
- Main task "approve a quote and send it to the client": today Today → quote page «صادق» → back to the file → «ابعث العرض»
  → offer page (3 fields) → «ابعث» = 4 pages, 4 taps, 3 fields. After: «وافق» → sheet «وافق وابعثو للحريف» = 1 page,
  2 taps, 0 fields (length and validity pre-filled, the message behind «المزيد»). For someone without `citizens.offer` the
  sheet only approves.
- Menu for the super admin: 6 doors + the open door's pages (46 links in all) → 3 doors + 9 tiles.

## Plan

### What is there today (inventory, 07/12)

- 109 admin pages in 45 folders. Mine: 11 sections, 51 pages, about 11 000 lines:
  projets 8 · demandes 3 · citoyens 4 · devis 4 · consultations 2 · metres 3 · missions 2 · montage 2 · suivi 1 · kashf 1 · chantiers 21.
- The frame is the shared `components/Shell.tsx` (also used by the client and partner spaces) plus the V3 "five doors"
  (`components/AdminDoors.tsx`, `lib/admin-doors.ts`). The menu still builds ~46 links (`lib/admin-nav.ts`) and shows them in
  the phone sheet, the doors rail, a path line and a sub-nav row: four ways to move, none of them short.
- Slow spots seen in the code: no `loading.tsx` anywhere (a click shows nothing until the server is done); the layout waits
  for 15 counters + roles + bell + display prefs + other spaces before the first byte; `projets/[id]` and `devis/[id]` chain
  up to 15 awaits.
- `public/pitch/design-proposal.html` (A1–A7) is not in this repo (it is on the owner's other computer). I follow its summary
  in `docs/PLAN.md` («الفضاءات كيما استوديو التصميم»): partners + showcase = one door; packs, ads and team under money;
  "Today" = role sentence + 3 counters + the Saturday payments / partners line; worksite = 3 cards + Friday report + handover.

### A. New admin frame and kit (first, agent 4 builds on it)

- `components/admin/AdminShell.tsx`: the admin leaves `Shell.tsx`.
  - Desktop: a slim dark rail with the 5 doors (3D icon, label, counter) and the account button at the bottom.
  - Phone: a short top bar (back, brand, bell, account) and the 5 doors as a bottom bar (thumb reach).
  - Inside a door: one row of section chips (rare ones behind a "more" chip that opens the sheet).
  - The account sheet holds what is rare: other spaces, display, language, settings pages, log out.
- The 5 doors (`lib/admin-nav.ts`, one map, every admin section has a door, agent 4's too):
  1. **Today** `/admin`: the work queue (+ notifications).
  2. **Clients** (files): suivi, demandes, citoyens, consultations, devis, metres, reponses, offres, projets.
  3. **Worksites**: chantiers, missions, prestataires.
  4. **Partners and showcase**: fournisseurs, candidatures, prospection, abonnements, choix, modeles, publications, montage,
     and the catalogue and prices (materiaux, categories, unites, prix, prix-marche, postes, tarifs, lots, simulateur, hasiba, lbina).
  5. **Money**: finances, factures, depenses, achats, commandes, kashf, packs, publicite, utilisateurs (team).
  - Rare settings (emails, sms, journal, corbeille, outils, compte, notifications) sit in the account sheet.
  - A door shows only if the account may open at least one page in it; its counter is the sum of its pages' counters.
- `components/admin/kit/*`: page header with one main action · compact list/table with inline actions (cards on phones) ·
  filter chips in one row · stat tiles (amount in words under dinars) · card · form rows and inputs · empty state ·
  the in-page sheet for create/edit (closes itself after the action) · skeletons · money · status pill · tabs.
- `app/[locale]/admin/loading.tsx`: an instant skeleton for every admin click.
- Texts in `lib/i18n/v4/admin.ts`, styles in `styles/v4/admin.css` (`ak-` classes). Guide in `docs/v4/admin-kit.md`.

### B. Speed (needs the local database)

- Measure the 20 most-used routes on a production build (`npm run build`, `npx next start -p 3313`, as `admin@labina.test`),
  before and after, tables below.
- Fixes in order: `loading.tsx` · the layout streams (counters in a Suspense part, the frame paints first) · parallel reads
  in `projets/[id]` and `devis/[id]` · `getSession` once per request (`cache`) · middleware only where needed ·
  `staleTimes` and prefetch · select only the columns used, paginate long lists · missing indexes (additive migration).
- Targets: visible response < 100 ms, cached page < 300 ms, cold page < 1 s.

### C. Rebuild my sections with the kit

Order (most used first): Today → projets (+ the project file) → demandes / suivi / citoyens (one client flow) → devis / metres /
consultations → chantiers (21 pages → the worksite as 3 cards, Friday report, handover record; tasks, needs, transport,
reception in sheets) → missions, montage, kashf.
- Steps of the same job merge into one screen; create and edit open in the sheet; each common job ≤ 3 clicks.
- Every screen: 1366 and 375 px, ar and fr, tsc, tests, then a commit.

## Done

- **08/12 · the space switch in the admin bar** (manager 07/12, after agent 2's SpaceFrame; tsc clean, vitest 229 files ·
  3089 tests green; shots of the REAL AdminShell, every streamed part resolved, for an account with a client space that
  has 2 unread: `shots/3-admin-core/f-switch/switch-{closed,open}-{ar,fr}-{375,1366}.png`):
  - With 2+ spaces the pill «الإدارة» ▾ IS the switch: in the phone bar after the logo, under the brand on a computer
    (the brand's small «الإدارة» hides then, not said twice). A red dot when another space has news. One tap opens
    «فضاءاتك» as big rows (the current one dark, unread counts kept). With one space nothing shows. The «المزيد» row stays.
  - Same words and list as the spaces (`t.spaces`, `lib/spaces.ts` via the layout's `spaces` promise); the kit's
    `SheetButton` takes an optional `id` (`#space-chip`, `#space-chip-rail`); the rows are drawn at once (2–3 links).

- **07/12 · F6 step 4b, one request = one file** (8cd46ec, finished in the main folder; tsc clean, vitest green for my
  files; shots of the REAL page code before and after, the database calls answered by one sample request (under study,
  no project, wants to start in February 2027): `shots/3-admin-core/f-request/frame-request{,before}-{ar,fr}-{375,1366}.png`):
  - `/admin/demandes/[id]` reads like the project file: the photo of the kind of work with the client's name and «ref ·
    work · city» on it, «…» (client page, change the status, delete) → who (call · WhatsApp; the name opens the client
    page) → «يحبّ يبدا: فيفري 2027» (gold «قريب» when 3 months away or less; nothing when the client did not say) → the 7
    bars at «المطلب» → one band with one gold action → «شنوّة صار» (the last 5 history lines) → «كلّ التفاصيل» folded
    with everything the page had (the path card, details and their form, offer, choices, documents, history).
  - The band (`components/admin/requests/next.ts`, pure): no project yet and allowed → «اعمل المشروع» (the path card's
    own form, it opens the new project's metre); waiting for a decision and allowed → «قرّر» (the decision form in a
    sheet); otherwise the status move with the forward step chosen first («ابدا الدراسة», «ابعث للقرار»…, the status form
    in a sheet); a request with a project → «افتح المشروع» and no bars. A move never decides (accept/refuse stay with
    `citizens.decide`).
  - The bin: «في السلّة» + «رجّع» still show (TrashBar); «احذف المطلب…» moved into «…».
  - Shared parts: `FileWho` takes an optional `href` (the name as a link), `FileStory` a `text` per line. No shared file
    outside my list touched; no action changed (every form already came back to this page).
  - F5 counts (true 375 px, Arabic; French in brackets): words on the page 241 → 82 (317 → 98), taps on the page 21 → 6,
    loud buttons 3 → 1, page height 2985 → 764 px (3196 → 789). Words on the first screen 104 → 82. Taps on the first
    screen 4 → 6: **miss** (the old first screen was the title and the path card's explanation, its buttons came lower;
    the new one has «…», the client's name, call, WhatsApp, the gold action and «كلّ التفاصيل»).
  - Also touched: `tests/request-project.test.ts` (the create rule is now one `canCreate` for the card and the band).

- **07/12 · F6 step 4, the project file on one page** (tsc clean, vitest 227 files · 3055 tests green; MOCK shots of the
  same sample file before and after: `shots/3-admin-core/f-file/frame-file-{ar,fr}-{375,1366}.png`, before =
  `frame-filebefore-{ar,fr}-{375,1366}.png`):
  - `/admin/projets/[id]` reads top to bottom: the photo with the name and «ref · city · m²» on it (the worksite photo,
    else the photo of its kind of building) and «…» (edit, delete) → who it is for, with call and WhatsApp → the 7 bars →
    the next step with its one gold button → «شنوّة صار» (the last 5 things that happened, newest first) → «كلّ التفاصيل»
    folded.
  - «كلّ التفاصيل» holds the 4 parts (نظرة عامّة, الدراسة والديفي, الحضيرة, المالية), one open at a time; a `?tab=` link
    opens the fold on that part, so every old link and every `back` to `?tab=…#…` still lands in the right place.
  - No page head and no second back: the shell's back (top bar on a phone, path line on a computer) is the only one.
  - «شنوّة صار» is read from the facts the next step already loads (`components/admin/projects/story.ts`, no extra query):
    file opened, request received, metre validated, quote sent / validated, offer sent / accepted / declined, contract
    signed, the last site report, handed over. Call and WhatsApp show only for a real Tunisian number, and the number only
    for who may see the clients (same rule as before: `citizens.read`).
  - F5 counts (true 375 px, Arabic; French in brackets): words 119 → 70 (139 → 82), taps 16 → 5, gold buttons 1 → 1,
    page height 922 → 722 px (corrected 07/12: the first count also measured folded content; it was 1114 → 773). Tabs
    on the first screen 4 → 0. The 5 taps: «…», call, WhatsApp, the gold step, «كلّ
    التفاصيل». The card, the tiles and the status form are one tap away.
  - Also touched: `tests/dossier-projet.test.ts`, `tests/fiche-projet.test.ts`, `tests/metres.test.ts` (they read the
    tab code: the tab is now `open`, null without `?tab=`).

- **07/12 · F6 step 3, «الملفّات»** (tsc clean, vitest 225 files · 3031 tests green; MOCK shots with 6 sample files:
  `shots/3-admin-core/f-files/frame-files-{ar,fr}-{375,1366}.png`, before = `proposal-simple/before-list-375.png`):
  - `/admin/projets` is «الملفّات»: one search (name, ref, client) with «مشروع جديد» as a quiet button beside it, and 4
    chips: «الكلّ» · «مشاريعي» · «تسلّمت» · «الأرشيف» (the 3 tabs and the stage chips are gone; old `?etape=` and
    `?status=` links still filter).
  - A request with no project yet is a file at stage «المطلب» in the same list, newest first (`getOpenRequests`: not
    deleted, not refused or completed, `project_id` null; for `citizens.read`). It opens `/admin/demandes/[id]` (the
    «الملفّات» door stays lit). «مشاريعي» = the projects I lead + the requests given to me.
  - Cards (`components/admin/projects/FileCards.tsx`): photo with the stage on it, the name, who · city, the 7 bars. No
    next step (that is «توّا»), no ref / area / status line, no lead initial (F6 keeps «مشاريعي», drops the initial).
    A request's photo follows its work kind, then its house type (`requestPhoto`).
  - Names wrap, never cut (manager 07/12): `.ak-pc-name`, `.ak-pc-who` and the «توّا» lines lost their clamp/ellipsis.
  - F5 counts (375, Arabic): words on the first screen 99 → 50 (−49%), gold buttons 1 → 0, page height 1496 → 973 px,
    files seen on the first screen 2 → 6. Choices 12 → 13: **miss** (the new-project button is now beside the search
    instead of in the head; what is left is the bars, search, 4 chips and «مشروع جديد»).
  - Also touched: `tests/dossier-projet.test.ts`, `tests/fiche-projet.test.ts` (they described the old cards: stage chips,
    next step and area on the card; now the stage is on the photo and the cards show no numbers).
  - Waits for the database: real requests in the list, «مشاريعي» for requests, the search over both (`unverified`).

- **07/12 · F6 step 2, «توّا»** (tsc clean, vitest 223 files · 3007 tests green; MOCK shots with the same sample work list as the "before":
  `shots/3-admin-core/f-now/frame-today-{ar,fr}-{375,1366}.png`, before = `proposal-simple/before-today-375.png`):
  - `components/admin/today/Now.tsx` draws the home: search (name or ref, opens «الملفّات»), a big number «9 حاجات تستنّاك»,
    one line per thing to do (the whole line is one tap), only the first line dark with the gold verb. What waits on
    someone else is folded («عند غيرك»). Saturday's pay is one line (money people; the amounts are on «كشف»).
  - Every line is ≤ 3 words + one verb: `v4admin.now.what` / `now.go` give a short name to each file step, site line and
    count (the shared dashboard titles are sentences, ar.ts is not mine), with a test that every kind the queue makes has
    one in both languages. `lib/today-queue.ts`: file lines carry their `step` (optional field).
  - Gone from the first screen: hello, date, role sentence, team chips, the 3 counters, the pay card, the partner card
    (its lines are already in the list), the gold «task mode» button (now a quiet link at the bottom). The old numbers
    stay folded at the bottom (`#today-numbers`).
  - F5 counts (375, Arabic, same sample): words on the first screen 140 → 65 (−54%), choices outside the list 25 → 8
    (−68%), gold buttons 5 → 1, page height 1589 → 1157 px.
  - Also touched: `tests/admin-split.test.ts` reads the list from `Now.tsx` now (same check: the list above the numbers).
  - Waits for the database: the real lines of each role, the pay line, the search landing (`unverified`).

- **07/12 · F6 step 1, the frame: 3 doors** (tsc clean, vitest 222 files · 2987 tests green; MOCK shots, the database is not
  up: `shots/3-admin-core/f-frame/frame-{today,more,tile}-{ar,fr}-{375,1366}.png`):
  - Menu = «توّا» · «الملفّات» · «المزيد» (`components/admin/doors.ts`: `NAV_DOORS`, `navDoorOf`, `groupOf`, new
    `buildAdminMenu` → `{doors, groups}`). «الملفّات» opens the first of projects / requests / clients the account has, and
    stays lit on the detail page of any file section (projets, demandes, citoyens, devis, metres, chantiers, missions,
    consultations). No counters on the doors: what waits is a line in «توّا»; the tiles keep their pages' counters.
  - «المزيد» = one sheet (the door and the avatar open it): 6 tiles (clients, sites, partners + showcase, catalogue + prices,
    money, settings), then other spaces, display, language, site, log out. Every page is still in a tile: nothing deleted
    (test: every menu page reachable, the trash once).
  - Inside a tile: the rail shows «المزيد» lit, the tile name and its pages; the phone shows the tile name on top and its
    pages as one chip row. `adminDoorOf` and the six groups stay (agent 4's tests, the tile map).
  - Counts (super admin): first-level menu 6 doors → 3; bottom bar 6 → 3; links in the menu at once 46 → 3 doors, then
    6 tiles in one tap. The clients tile is «الحرفاء» (not «الحرفاء والملفات»: «الملفّات» is a door now).
  - Not changed: `lib/admin-nav.ts` (who sees which page), the old `lib/admin-doors.ts` (tests still import it).

- **07/12 · Scope A, the admin frame and kit** (tsc clean, vitest 208 files · 2816 tests green):
  - `components/admin/AdminShell.tsx` + `AdminNav.tsx`: own frame. Desktop rail = 6 doors (open door's pages under it) + bell +
    account; phone = top bar + chips row of the door's pages + bottom bar of doors. Account sheet = other spaces, settings
    pages, display, language, site, log out.
  - Menu: 6 doors in `components/admin/doors.ts` (pure, tested by the tests above), fed by `adminNavItems` (unchanged rules,
    + "finances" overview and "outils" links). Door map = PLAN summary + agent 4's proposal (catalogue = its own door,
    team accounts in settings).
  - The layout awaits only the session. Counters, bell, role names and other spaces are promises streamed into the frame.
    Display prefs come with the session's profile (one query less).
  - `app/[locale]/admin/loading.tsx`: skeleton on every admin click (inside the admin layout, so a prefetch doesn't carry the
    frame). **To measure in Scope B** (25/11 a root-level loading made prefetches 62 KB).
  - Kit `components/admin/kit/*`: PageHead (+ "more" sheet), Btn, Chips, Tabs (`?tab=`), Stats/Stat, Card/Grid/Section/Facts,
    Table (cards on phones, row link, inline actions, select), BulkForm, Sheet (lazy, back button, closes on URL change,
    `?open=` driven), Field/Input/Select/Textarea/Choice/FormActions, Submit (pending), Empty, Money (+ words), Pill, Count,
    Notice, Steps, Pager, skeletons. Guide: `docs/v4/admin-kit.md`.
  - Tests changed on purpose (the frame is new): `compte-unique`, `display`, `notifs-espace`, `retour`, `vitesse`.
  - Not yet seen in a browser: no local database yet (the admin needs a session). First thing when the database is up.
- **07/12 · «اليوم» (Today) rebuilt with the kit** (commit ccadd18, tsc clean, vitest green):
  - Top: hello + first name, the role, one sentence ("you have N, R wait for your decision"); main action = task mode (/tache).
    The old per-role "quick path" links moved behind "more".
  - The 3 counters (for approval · to do · waiting) ARE the list's filters (`?f=`, a second click shows all); team view chips
    (`?v=`) only when the account sees more than one team.
  - Saturday's pay card (budgets.read): this week, all sites, earned (validated days) / paid / days waiting, amounts in words;
    opens kashf. Partners card (suppliers.read): the partner lines as chips. Both stream in; the list never waits for them.
  - Work list = kit Table (cards on phones), review lines in gold, one button per line. Old dashboard numbers kept, folded.
  - `lib/today-queue.ts` fix: pending partners were counted twice (also inside "packs"); packs now = packs - pending partners.
  - New reads in `components/admin/today/queries.ts` (server-only). Test changed on purpose: `mashrou3-maqboul`.
  - Status: **unverified** (no local database yet, the admin needs a session).
- **07/12 · Keep me signed in (for agent 1), after `git merge v4/base`:**
  - `middleware.ts` setAll: with the `labina-short` mark, the refreshed session cookie is written without a lifetime
    (`sessionOnly`); a deletion (empty value, maxAge 0) is left as it is, or the cookie would never be removed.
  - `logoutAction` deletes `labina-short` after signOut. Tests: `tests/v4-admin-core.test.ts`.

- **07/12 · projets, batch 2** (tsc clean, vitest green except agent 1's ds-b4):
  - List rebuilt with the kit: photo cards (last worksite photo for `sites.all` / `media.publish`, the only ones `/api/files/site`
    lets see it; else the design photo of the building type), name, client · city, 7-step bar, next step, ref · m².
    Tabs in progress / handed over / archive (old `?status=` links still work), stage chips with counts, one search box.
    48 cards a page (full rows of 4 and 2; the manager said 50). Rows and total from the same query, tab sizes as head counts.
  - New project: in the sheet (`?nouveau=1`), its form data read only when the sheet is open; `/projets/nouveau` redirects.
  - Delete moved off the list: it stays on the file (trash bar, `projects.delete`, not for "active").
  - The technical lead is no longer on the card (it is on the file's head). Ask the owner if it must come back.
  - Project file, speed: site access starts with the project read; the head paints at once; the step, the next-step box and
    the open tab stream in parallel (were project → facts → tab). Offers read with the versions. Visual rebuild next.
  - Tests changed on purpose: corbeille-projets, dossier-projet, fiche-projet, droits-etude, tva-contrat.

- **07/12 · the project file rebuilt with the kit** (tsc clean, vitest green; mock shots, no database yet):
  - Head: back to the list, name, ref · city · m², the 7 stages as a strip (names on wide screens, bars only on a phone).
    Rare actions behind "more": only «احذف المشروع…» (projects.delete, not for "active", not when already in the bin).
  - ONE dark band: the next step, how many, at whom, since when, the technical lead, and its one gold button (same target as
    before, `nextHrefOf`). The lead is no longer repeated on the card.
  - Four tabs as kit pills (ids `file-tab-*` kept; shorter French names so the four fit one 375 row: Aperçu · Étude et devis ·
    Chantier · Finances).
  - Overview: 3 tiles (last validated quote · last report · original budget, each by its permission), the card as label →
    value lines with its status pill, «عدّل البطاقة» and the status form on it, requests and other projects folded (kit tables).
  - Study: the study card (current version, prices blocking the send, open the quote, offers), metres (shared), quotes as a kit
    table with «ديفي جديد» in a sheet, offers, architect and missions.
  - Worksite: reports (kit table), phases (shared), delivery (facts), purchases (shared). Money: budget tiles + bar (link to the
    budget page), contract, instalments, payments (shared), documents.
  - Edit the card: in the sheet (`?modifier=1`, form data read only then); delete: in the sheet (`?supprimer=1`, footprint read
    only then, `components/admin/projects/TrashProject.tsx`). `/modifier`, `/supprimer` and `/projets/nouveau` check the
    permission first, then redirect to their sheet (forbidden stays «ممنوع»); the save action's `?err=` goes along.
  - The trash bar shows only in the bin (restore / erase); «احذف…» moved to "more".
  - Kit: `Tabs` items take an `id`; `Steps` takes `bars`. New parts in `components/admin/projects/FileParts.tsx`.
  - The shared cards (MetresCard, ProjectPhases, ProjectPurchases, ContractCard, InstallmentsCard, ClientPaymentsCard,
    ProjectDocuments, ClientOffersList, TrashBar) keep their old look: not my files. `.ak-stack` spaces them.
  - Tests changed on purpose: amount-words (a kit `<Stat amount>` tile carries the words, counted in kit pages only),
    corbeille-projets, dossier-projet, fiche-projet, droits-etude, tva-contrat. New block in `tests/v4-admin-core.test.ts`.

- **07/12 · the manager's review of the file** (96a4ec5): the client's budget is «ميزانية الحريف» / «Budget du client» (the
  adopted budget keeps «الميزانية»); no empty "last report" tile before the first report; the card shows 6 key facts (client,
  place, area, dates, client's budget, method) then «المزيد (n)»; the kind and the status on the card's sub line. The amount in
  words stays everywhere (owner's rule; the manager withdrew that point).

- **07/12 · projects list: the lead and «مشاريعي»** (tsc clean, vitest 2956 green; mock shots `MOCK-projets-lead-ar-*.png`):
  - The technical lead as a 22px initial in the photo's other corner (full name on hover and for screen readers), gold when
    it is me. Read in the same query (`lead:users!projects_technical_lead_id_fkey(full_name)`), no extra trip.
  - «مشاريعي» chip first in the chip row (only when I lead at least one project in this tab): keeps the projects I lead; the
    stage chips then count inside it. Search and pages keep it (`?moi=1`).
  - Bug fixed on the way: the chip, page and "new project" links were built from a URL that already had its `?`
    (`?status=done?status=done&etape=…`). All built from the bare path now (`linkWith`), with a unit test.
  - `withParam` moved to `components/admin/kit/params.ts` (plain TS, so tests can call it); the kit still exports it.

- **08/12 · the bell** (manager's test; shared file, applied by the manager as 64622aca; my test in 2c822363): tapping a
  notification left the window on top of its page (the tap made it read, the "new" list shrank A,B → B, the effect reopened
  it). Now what the window showed in a visit never reopens it; it opens by itself only on the first look of a visit (owner
  21/11, 29/11); a new one mid-task rings (count + a toast, tap = the window, gone after 6 s). Proven before/after in
  headless Chrome on the real component.

- **08/12 · 58 415 520 as main admin, local database** (cc1c0c59): see Ask the owner. Left: CIT-00007 «حساب تجربة 58 415
  520» as `super_admin` (the manager keeps it as a two-space test account).

- **08/12 · the money path, admin half** (manager's walk, real UI on :3300 at 375 px, as «مدير» through the dev
  quick-login; shots `Desktop\allabina-v4\shots\3-admin-core\money-path\01…11`):
  - Walked: MET-00001 → five lines set to 0 (3.3, 3.4, 3.7, 5.3, 9.1: not in a one-storey house) and test prices on four
    (0.1 = 2 500, 1.14 = 15, 7.2 = 180, 9.2 = 120) → saved, 43/43 ready, HT 193 459,322 / TTC 230 216,593 (checked by hand)
    → «صادق على الديفي» → DEV-00002 v1 approved → «حضّر العرض للحريف» → 180 days + a test note → «ابعث العرض» → «بعثت
    العرض. يوصل للحريف في حسابه.» (OFT-00001). The project file then shows stage 4/7 «يستنّى جواب الحريف»; the client's
    printed quote has the right prices.
  - **Not done, after go-live:** the client step (29000010 opens «الديفي والعقد» → accepts → back to the admin for the
    acceptance and the next step, contract and payments). Accepting redirects the client to `/citoyen/chantier`
    (`respondClientOfferAction`).
  - **Local test data changed (not real data):** MET-00001 lines above (0 quantities, test prices), its quote DEV-00002 v1
    (approved), the offer OFT-00001 (sent to the test client 29000010, note «عرض تجربة على الجهاز المحلّي…»), and the extra
    «نهائي» sheet d5757270… the manager's tap made earlier (draft, 0/48).
  - Fixed on the way (2c822363, 229 files / 3098 green): «اعمل الديفي النهائي» only from an approved estimate (a tap on a
    half-filled sheet made that 2nd empty sheet); a sheet opened with «افتح الميتري» counts in the step chips with its quote's
    status (it said «مازال» once approved); the next step at the top of the sheet (what's missing, «0 في الكمّية = البند ما
    يلزمش» which was only in each line's «…», the jump to the first missing line or to «صادق»: on a phone the button sat
    ~15 000 px down); after «صادق», «حضّر العرض للحريف» gold at the top and «افتح إصداراً جديداً» quiet unless refused; no
    2nd offer for a request while one is out.
  - Sent to the manager (shared `components/EstimateParts.tsx` / `versionTotals`): on the internal quote page, lines priced
    only by a sale price show «0,000 د.ت» and their price lands in «ربح الشركة» (reads 35 %, really ~39 %). Also the
    `account_suspended` message for a team account on the SMS-code door (applied by the manager as 8b35f321).

## Next

- **Unfinished at the 08/12 stop (handover):**
  - F6 step 5: action sheets, approve + send the quote first, with a validated `back` on each shared action used (backTo
    pattern; a test that refuses outside URLs). Not started.
  - The money path's client step (above), after go-live.
  - The walk as a limited role (technique＠) on the file and request pages; check-access; speed (Scope B, with timings).
  - The internal quote page's hand-priced lines at «0,000» (manager's shared files).
- Look at the frame and kit in the browser (1366 / 375, ar / fr) as soon as the local database is up.
- Manager requests: "keep me signed in" in `middleware.ts` + `logoutAction` (agent 1); "tasks only" landing on `/tache`
  (agent 2, rule to come); `lib/today-queue.ts` double count of pending suppliers (with the Today rebuild).
- Scope B (speed, needs the database), then Scope C.

## Speed

### Static "before" (07/12, from the code at 44fe6f9; timing comes when the database is up)

- "waits in a row" = statements of the page that wait before the next one starts (one `Promise.all` = one wait). It includes
  `await params`, `await searchParams` and the session (cheap, and the session is shared with the layout by React `cache`), so
  the database round trips in a row are about this number minus 3.
- Layout: 1 wait (the session); menu, counters, bell, roles, spaces stream (Scope A). `getSession` = React `cache` + one
  `Promise.all` of 6 reads. Only `/admin` has a `loading.tsx` (the admin root one, used by every admin page).
- The timed columns are filled by the prod-build run (`npm run build` + `next start -p 3313`), before and after.

| Route | waits in a row | await | Promise.all | direct queries | Suspense | own loading | first visible | full page | server | queries |
|---|---|---|---|---|---|---|---|---|---|---|
| `/admin` | 3 | 7 | 1 | 1 | yes | yes | – | – | – | – |
| `/admin/projets` | 4 | 6 | 0 | 1 | no | no | – | – | – | – |
| `/admin/projets/[id]` | 11 | 15 | 7 | 14 | no | no | – | – | – | – |
| `/admin/projets/[id]/budget` | 4 | 5 | 1 | 4 | no | no | – | – | – | – |
| `/admin/demandes` | 3 | 5 | 0 | 1 | no | no | – | – | – | – |
| `/admin/demandes/[id]` | 4 | 8 | 2 | 7 | no | no | – | – | – | – |
| `/admin/citoyens` | 3 | 5 | 1 | 2 | no | no | – | – | – | – |
| `/admin/citoyens/[id]` | 5 | 8 | 1 | 6 | no | no | – | – | – | – |
| `/admin/suivi` | 3 | 5 | 1 | 0 | no | no | – | – | – | – |
| `/admin/consultations` | 3 | 5 | 0 | 1 | no | no | – | – | – | – |
| `/admin/consultations/[id]` | 4 | 5 | 1 | 1 | no | no | – | – | – | – |
| `/admin/devis` | 3 | 5 | 1 | 2 | no | no | – | – | – | – |
| `/admin/devis/[id]` | 5 | 11 | 1 | 3 | no | no | – | – | – | – |
| `/admin/metres/[id]` | 6 | 8 | 2 | 5 | no | no | – | – | – | – |
| `/admin/chantiers` | 3 | 5 | 0 | 0 | no | no | – | – | – | – |
| `/admin/chantiers/[id]` | 6 | 7 | 2 | 0 | no | no | – | – | – | – |
| `/admin/chantiers/[id]/rapport/[date]` | 5 | 7 | 1 | 0 | no | no | – | – | – | – |
| `/admin/chantiers/[id]/khlas` | 5 | 6 | 1 | 0 | no | no | – | – | – | – |
| `/admin/kashf` | 6 | 9 | 3 | 0 | no | no | – | – | – | – |
| `/admin/missions` | 4 | 6 | 1 | 0 | no | no | – | – | – | – |

All 52 pages, same count: `projets/[id]` worst (11 waits, 14 direct queries, 804 lines), then `chantiers/[id]`, `chantiers/[id]/dossier`,
`chantiers/[id]/histoire`, `devis/[id]/offre`, `kashf`, `metres/[id]`, `montage/[id]` (6 each). No page has its own skeleton yet.

### Targets (manager, 07/12)

- Database waits per page: the session + at most 2 (one `Promise.all`, plus one dependent read only where the data needs it).
- At most 120 KB of RSC per page; long blocks the first screen doesn't need go behind `?tab=` (only the open tab is read).
- Lists: 50 rows, the count from the same query, "more" as a link. Doors, chips and row links are `<Link>` (prefetch).
- Timed on a prod build as admin@ AND a narrow role (chantier@ or achats@): visible < 100 ms, cached < 300 ms, cold < 1 s.

### After, batch 1 (07/12, static: database waits in a row on the main path, session included; free `await params` not counted)

| Route | before | after | what changed |
|---|---|---|---|
| all 19 section folders | no skeleton | own skeleton | `loading.tsx` per section and record, shaped like the page (list, cards, board, file, sheet) |
| layout + `/admin` | 2 role reads | 1 | `getStaffRoleNames()` in `lib/auth.ts`, React `cache`: the frame and Today share one read |
| `/admin/kashf` (site) | 4 | 2 | sites, workers, holders and the ledger in one `Promise.all` (ids from the URL; used only if they are in the lists) |
| `/admin/kashf` (partner) | 3 | 2 | the partner's invoices read with the partner list |
| `/admin/metres/[id]` | 5 | 3 | the path (requests, working sheets, their statuses) read with the table |
| `/admin/devis/[id]` (open quote → sheet) | 3 + 3,000 catalogue rows | 2, no catalogue | the working sheet looked up with the quote; catalogue and library skipped when it redirects |
| `/admin/chantiers/[id]` | 3 | 3 | already flat (session, access, one `Promise.all`) |
| `/admin/projets/[id]` | 5 | – | flattened in its rebuild (next: session → project → facts → open tab) |

Status: **unverified** (timing and payload need the local database).

## Coverage

My 52 rows from `docs/v4/PAGES.md` (07/12). Status: todo · wip · unverified · done · kept · redirect · blocked. `done` needs shots at
375 + 1366 in `Desktop/allabina-v4/shots/3-admin-core/`, no console errors, the side-by-side check, ≤ 1500 DOM and ≤ 120 KB.

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/admin/chantiers/[id]/ahda` | todo | | |
| `/admin/chantiers/[id]/besoin/[need]` | todo | | |
| `/admin/chantiers/[id]/besoin` | todo | | |
| `/admin/chantiers/[id]/dossier` | todo | | |
| `/admin/chantiers/[id]/equipe` | todo | | |
| `/admin/chantiers/[id]/etapes` | todo | | |
| `/admin/chantiers/[id]/histoire` | todo | | |
| `/admin/chantiers/[id]/histoire/photos` | todo | | |
| `/admin/chantiers/[id]/histoire/video` | todo | | |
| `/admin/chantiers/[id]/kashf` | todo | | |
| `/admin/chantiers/[id]/khlas/[wid]` | todo | | |
| `/admin/chantiers/[id]/khlas` | todo | | |
| `/admin/chantiers/[id]` | todo | | |
| `/admin/chantiers/[id]/rapport/[date]` | todo | | |
| `/admin/chantiers/[id]/rapport/[date]/video` | todo | | |
| `/admin/chantiers/[id]/reception/[order]` | todo | | |
| `/admin/chantiers/[id]/taches/[task]` | todo | | |
| `/admin/chantiers/[id]/taches/nouvelle` | todo | | |
| `/admin/chantiers/[id]/transport/[transport]` | todo | | |
| `/admin/chantiers/[id]/transport` | todo | | |
| `/admin/chantiers` | todo | | |
| `/admin/citoyens/[id]/email` | todo | | |
| `/admin/citoyens/[id]` | todo | | |
| `/admin/citoyens/[id]/supprimer` | todo | | |
| `/admin/citoyens` | todo | | |
| `/admin/consultations/[id]` | todo | | |
| `/admin/consultations` | todo | | |
| `/admin/demandes/[id]` | unverified | F6 one page like the project file: photo + client, who (call · WhatsApp), «يحبّ يبدا», 7 bars, one band with one gold action (make the project · decide · status · open the project), «شنوّة صار», the rest folded; status and decision in sheets | shots `f-request/frame-request-*.png` (real page code, sample data); needs local DB |
| `/admin/demandes/[id]/supprimer` | todo | | |
| `/admin/demandes` | todo | | |
| `/admin/devis/[id]/imprimer` | todo | | |
| `/admin/devis/[id]/offre` | todo | | |
| `/admin/devis/[id]` | todo | | |
| `/admin/devis` | todo | | |
| `/admin/kashf` | todo | | |
| `/admin/metres/[id]/import` | todo | | |
| `/admin/metres/[id]/imprimer` | todo | | |
| `/admin/metres/[id]` | todo | | |
| `/admin/missions/[ref]` | todo | | |
| `/admin/missions` | todo | | |
| `/admin/montage/[id]` | todo | | |
| `/admin/montage` | todo | | |
| `/admin` | unverified | «اليوم» rebuilt: hello + sentence, 3 counters = filters, Saturday pay, partners, kit work list (ccadd18) | needs local DB for shots |
| `/admin/projets/[id]/ahda` | todo | | |
| `/admin/projets/[id]/budget/ahda/[rid]` | todo | | |
| `/admin/projets/[id]/budget` | todo | | |
| `/admin/projets/[id]/modifier` | redirect | → the file's edit sheet (`?modifier=1`), after `projects.file`; keeps `?err=` | – |
| `/admin/projets/[id]` | unverified | F6 one page: photo + name, who (call · WhatsApp), 7 bars, next step, «شنوّة صار», the 4 parts folded in «كلّ التفاصيل» (`?tab=` opens one); edit / delete in «…»; speed: photo and name paint with the project, the rest streams | mock shots `f-file/frame-file-*.png`; needs local DB |
| `/admin/projets/[id]/supprimer` | redirect | → the file's delete sheet (`?supprimer=1`), after `projects.delete` | – |
| `/admin/projets/nouveau` | redirect | → `/admin/projets?nouveau=1` (the sheet), keeps `?err=` from the save action | – |
| `/admin/projets` | unverified | photo cards (2/4 per row) with the lead's initial, 3 tabs + «مشاريعي» + stage chips, one search, 48 a page, new project in the sheet; delete on the file ("more") | mock shots `MOCK-projets-lead-ar-*.png`; needs local DB |
| `/admin/suivi` | todo | | |

## Migrations (local only)

- `20270407090000_v4_3_admin_core_project_covers.sql`: view `project_covers` (latest worksite photo per project), security_invoker,
  closed to anon/authenticated. Not applied yet (no local database).

None yet.

## Needs from other tracks

- **Manager (+ agent 1 for the email text): the team's «مطلب جديد» email misses most of the request** (found 07/12, read
  in the code, not run). `on_request_created()` (20261215090000_notifications.sql) queues `request_digest(new)` into
  `notification_emails` at INSERT time, and `lib/notify-emails.ts` sends that frozen payload. But both client paths
  (`lib/actions/board.ts` «ابعث مشروعي», `lib/actions/citizen-portal.ts` «ابدأ مشروعك» / the estimate) call
  `create_housing_request` with type, place, area, level and note only, then write floors, budget, plan, architect,
  work kind (fence / shop), linear metres and `wanted_start` with later UPDATEs. So the email has none of them, and a
  fence or shop request reads as a house. Proposed fix (none of these files is mine):
  1. Migration `2027…_v4_request_digest_fresh.sql`: `create or replace function request_digest(r housing_requests)` adding
     `'wanted_start', to_char(r.wanted_start, 'YYYY-MM')`, plus `create function request_digest_by_id(p_id uuid) returns
     jsonb` = `select request_digest(r) from housing_requests r where r.id = p_id`.
  2. `lib/notify-emails.ts` `deliver()`: for `team:request_new` (and `team:complement`), take the id from `q.link`
     (`/admin/demandes/<uuid>`), call `sb().rpc('request_digest_by_id', { p_id })` and use `{ ...q.payload, ...fresh }`.
     The flush runs in `after()` and in the daily cron, so the action's updates are committed by then.
  3. `lib/notify-email-text.ts` `projectRows()`: a row «يحبّ يبدا» / «Début souhaité» with the month name (same format as
     `components/admin/requests/wanted.ts` `wantedStartLabel`), text keys in `t.notify.email`.

- **Manager, `scripts/check-access.mjs`** (it does not follow redirects): `/projets/nouveau` and `/projets/[id]/modifier` now
  check the right, then redirect to their sheet. Rows to change:
  - line 104 `['/ar/admin/projets/nouveau', …]`: direction/admin/technique now give `→ /ar/admin/projets`; fournisseur
    `forbidden` and anonyme `login` stay.
  - line 510 (technique sees the contract fields on "new project"): check `/ar/admin/projets?nouveau=1` instead.
  - line 415 (direction opens «عدّل البطاقة»): check `${file}?modifier=1` (the form is in the sheet, `inForm` still works).
    Lines 416-417 (ingenieur, commercial → forbidden) stay on `/modifier`. Optional: `${file}?modifier=1` as ingenieur → ok and
    `!inForm(h, 'name="client_name"')`.
  - line 405 (`?tab=demande` as commercial: `project-facts` + `file-head`) and 407 (`?tab=contrat`, no `file-tab-finance`,
    no `file-budget`) still hold: the ids are kept.

- `lib/admin-doors.ts`, `components/AdminDoors.tsx` (now mine, manager 07/12): the new frame doesn't use them. `outils`
  (agent 4) and `tests/admin-v3.test.ts`, `tests/guards.test.ts` still import `lib/admin-doors.ts`; I delete both files once
  agent 4's new `outils` drops the import.
- Agent 2: `components/Shell.tsx` still takes `doors` (type from `lib/admin-nav.ts`, kept for now). The admin no longer
  passes it, so the `doors` prop, `DoorPath/DoorRail/DoorTabs` and `SPACE_MENU` door parts can go when you rebuild Shell.

## Ask the owner

- To confirm (projects list, 07/12, done by the manager's rule): the technical lead as a 22px initial in the card's corner,
  and a «مشاريعي» chip (the projects I lead). Keep both? (The F6 proposal keeps «مشاريعي» and drops the initial.)
- **58 415 520 as the main admin** (owner, 07/12; the live site is the owner's call). **Proven on the local database
  08/12** (the app's own `signInByPhone`, then `openAdminAction`, run against 127.0.0.1; only the browser session was
  stubbed, nobody was signed in):
  1. A client opens his account with the number → `citizen`, role `citoyen`, file CIT-00007, lands on `/ar/citoyen`.
  2. `openAdminAction` with role `super_admin` → `?ok=team_added`. The account becomes `staff`, role `super_admin` only
     (88 permissions, `users.manage` included). The client file stays tied to the account, so the spaces are client +
     admin, and he lands on `/ar/admin`. He gets the `admin_opened` notification, and the audit log has `user.team_add`.
  3. **No SQL needed**: the team page's open form lists every `staff` role, `super_admin` included (`EDITABLE_ROLES` only
     limits per-role permission editing). Only a super admin holds `users.manage`, so only a super admin can do it.
  4. SMS-code login after the switch: refused, and the page says «هذا الحساب موقوف» (`account_suspended`). That message is
     wrong for him: the account isn't stopped, it must use phone + password. The fix was proposed to the manager
     (shared files). If the account was opened by code only, its password is random, so he sets one first (in «معطياتي»,
     before the switch, or with `scripts/set-password.mjs`, typing it himself).
  5. The undo works: `closeAdminAction` → back to `citizen`, role `citoyen`, the file kept, `/ar/citoyen`. Opening
     again works too.
  - Left in the local database: «حساب تجربة 58 415 520» (CIT-00007) as `super_admin`, with a random password nobody knows.
  - He receives every staff notification (all permissions).
  - For the live site: the account must exist there (the one he made on the design site lives only in his browser,
    «مثال: الحساب محفوظ في هالمتصفّح برك»), then a super admin opens it from the team page, as above.

- (none for now: the manager confirmed the door list, 07/12)
