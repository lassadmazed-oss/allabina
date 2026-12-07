# Agent 2, client space / partner space / team tasks

Branch `v4/2-espaces`, dev port 3312. Inventory done 07/12 from the code (50 routes). No local database yet, so every screen
is checked by `tsc` and tests until the manager's Docker is ready; then by browser at 1366 / 375, ar + fr, with the test accounts.

## Plan

### What exists today (short)

- **Client** (`citoyen`, 11 space pages + 5 sign-in pages): batch 1 from `feature/espaces` is already in the base (merged into `v1`
  as `c0f5e3b`): five doors with counters, home = news card + 3 numbers + stages bar, quote by big blocks, accept → worksite,
  worksite = stages + last reports + payments statement + project manager. Still partial: contract (ref + date only), weekly
  report (shows daily reports), photos door (count only, no gallery), choices door (old board page + account card under it).
  Looks: old `components/ui` kit + `.v2-space`. Sign-in pages already use the public design (`AuthShell`), so they stay.
- **Partner** (`fournisseur`, 22 portal pages + sign-up/confirm): 6 to 11 links depending on the kind (supplier 11, architect 9,
  bank 6). Three separate "steps" lists (home, vitrine, wizard), `vitrine` is 880 lines, `entreprise` repeats half of `vitrine`,
  `produits` and `articles` are two catalogues, `projets` and `portfolio` are the same code. Client requests (`partner_leads`)
  are phone/email only, statuses `new`/`seen`. No referral link (form only), no WhatsApp field, no photo in the one-line item,
  no `unit` / `draft` on `partner_articles`. Pro-forma exists but only reachable from vitrine.
- **Team tasks** (`tache`, board + 8 screens): a "task" is only a permission check (`lib/tache.ts`); only T1 (photo) and T2
  (feedback published) write anything, every other screen is links into `/admin`. No stored task, a "tasks only" account still
  lands in the full admin, and the preset picker's "alone" mode strips role permissions.

### New structure

**One frame for the three spaces** (`components/espaces/*`, styles in `styles/v4/espaces.css`, scope `.es`):
design tokens (yellow `#F6C324`, ink `#14171A`, ground `#f7f5ef`, Readex Pro / IBM Plex Sans Arabic), a slim top bar
(brand, space name, bell, spaces switch, FR/AR, account), **five door cards** with their 3D icon and live counter (a rail on
desktop, a 5-tab bar on phones), one main action per screen, photo-led cards, 2 per row on phones / 4 on desktop, link-based
tabs (hidden tabs never render), and an in-page **sheet** for side trips (forms open in it, the page stays).
`components/Shell.tsx` stays untouched until agent 3's `AdminShell` is in `v4/base` (the admin still uses it); my layouts
move to the new frame now.

**Partner space: five doors** (labels per kind; every old page keeps its URL, as a tab or a sheet of its door):

| # | Supplier | Architect / interior architect | Bank | Counter |
|---|---|---|---|---|
| 1 | Today (اليوم) | Today | Today | profile completeness % |
| 2 | Requests: clients · team RFQs · confirmed orders | Requests: clients · missions | Requests: clients | new + waiting |
| 3 | Catalogue (one-line add, reference prices as a tab) | My designs (`modeles`) / collections | My clients (accepted requests) | items x / y |
| 4 | My page & work (3-step onboarding, photos of work) | My page & work (portfolio) | My page | photos x / y |
| 5 | Pack & account (pack, pro-forma, invoices, statement, referral link, legal details, WhatsApp) | same | same | days left |

- Today: completeness % with the next hint, the 3 onboarding steps (details + logo → hours + location → photos of work,
  each opens in a sheet), the newest requests with photos, nothing repeated from the bell.
- Requests: tabs New / Replied / Confirmed; the reply (price, delay, note) is sent in the platform and notifies the client;
  phone and WhatsApp stay as quick buttons.
- Catalogue: add in one line (photo, name, unit, price), the x / y quota, the grid of my items with their cover.
- My page & work: the merged `vitrine` + `entreprise` identity, and "my work" photos. Room for **"my photos"** (upload many,
  tag each one) for the coming "أفكار" feature: a slot in this door, nothing built.
- Pack & account: the current pack, pro-forma from here, invoices + statement, the personal referral link to copy/share.

**Team tasks**: `/tache` = T0 board (the user's own tasks with their sites, the preset picker for managers), each task one
screen with its own small action, no admin menus. Then the six gaps, one commit each, in the brief's order:
1. `user_tasks` (person × task × optional site) + "tasks only" accounts land on `/tache`; presets only add.
2. need → purchase → truck chain (quantity, unit, material, bought / on the way / arrived, links between them).
3. the Friday site report (`site_weekly_reports`).
4. "send to manager" (review status + notification).
5. visit result in one tap (reuses `partner_prospect_contacts`).
6. the metre queue (reuses the "Today" queue logic).

**Client space**: keep batch 1's five doors and logic; rebuild every screen in the new frame: home (news card with photo,
3 numbers with amounts in words, stages bar), quote by big blocks (cards with %), worksite (stages, weekly reports,
payments, manager), a real photo gallery in the photos door, choices & account as one screen with room for **"my boards"**
(أفكار), feedback ★. The request pages (`demandes/*`) move under the quote door in the same style.

### Order

1. The frame and kit (`components/espaces`, CSS) → 2. partner space (five doors, then requests reply, one-line item,
referral link, WhatsApp) → 3. team tasks (screens, then gaps 1–6) → 4. client space → 5. `check:access`, all tests,
1366 / 375 ar + fr with the test accounts once the database is up.

### Where new code lives (TRACKS.md: shared `lib/actions/**` and `lib/*-queries.ts` are read only)

- new server actions and queries for a space: `app/[locale]/<space>/_lib/*.ts` (private folders, not routes);
- shared space code: `components/espaces/**`;
- texts: `lib/i18n/v4/espaces.ts` (`dict.v4espaces`); styles: `styles/v4/espaces.css`.

## F6 proposal, 07/12 (owner's order F; waiting for the owner's go)

Dev-only page `/fournisseur/apercu/f` (`?p=partner`, `?p=client`, `?p=client&at=site`), built from the real kit and the
home shapes shared with the admin (agent 3, rule 9): `components/espaces/HomeParts.tsx` (house photo, 7 bars +
«المرحلة n من 7», ONE dark «الخطوة الجاية» band with ONE gold button, who is with me (call · WhatsApp), «شنوّة صار»).
`SpaceFrame lean` (off for every real page): no back arrow on a door's home, the language moves into the account sheet.
`LeadList waiting` (no «جديد» pill in a list of waiting ones) and `rowsFrom` (the band's request is not listed twice).
Shots in `shots/2-espaces/`: `MOCK-before-partner-{today,requests}-375-{ar,fr}`, `MOCK-F-partner-*`, `MOCK-F-client-*`.

**F5 counts** (headless Chrome, 375 × 812, Arabic, first screen; taps = every link/button/field on it, frame included):

| Screen | Taps | Gold | Words | Doors | Pages |
|---|---|---|---|---|---|
| Partner home: Today → Requests home | 19 → 10 (−47%) | 0 → 1 | 83 → 30 (−64%) | 5 → 3 | 26 → 3 doors (+ sheets) |
| Partner Requests → Requests home | 23 → 10 (−57%) | 1 → 1 | 85 → 30 (−65%) | | |
| Architect home: Today → «مشاريعي» (the project being designed) | 19 → 10 | 0 → 1 | 83 → 58 | 5 → 3 | missions + requests + designs + page fold into 3 doors |
| Client home → «مشروعي» | before: needs the database (old shell) | → 1 | → 42 | 5 → 3 | 16 → 3 doors + sign-in |

- Architect (`?p=architect`): home = the house being designed (photo, 7 bars «المرحلة 2 من 7 · الدراسة»), the band
  «سلّم التصميم الأوّلي» + «ارفع», the team engineer (call · WhatsApp), «يستنّاوك (2)» (a new mission, a client request),
  «شنوّة صار». Doors: مشاريعي (missions + client requests) · تصاميمي وصفحتي (designs, portfolio, page) · الحساب.
  Before = the partner Today, measured on the supplier version (same page and frame for an architect).
- Partner main task, reply to a request: Today → Requests door → «جاوب على الأحدث» → 3 fields → send (3 taps, 2 pages) →
  «جاوب» on home → 3 fields → send (2 taps, 1 page). The reply sheet keeps its 3 fields (price, delay, note).
- Client main task, accept the quote: «الديفي» door → the offer row → the offer page → «نوافق» (3 taps, 3 pages) →
  «شوفو» → «نوافق» in a sheet (2 taps, 1 page).
- French mirrors (34 / 50 words); no sideways scroll at 375 or 1366; no console errors.

**Forms that ask twice (owner, 07/12: "a lot of forms are repeating stuff")**, on the client's way to «ابعثلنا»:
- name + phone: the simulator's consultation form asks the phone even when signed in (agent 1); «ابعثلنا» now reads them
  from the account (done, step 5).
- governorate: the smart calculator, «ابدأ مشروعك», the profile, then a field again on «ابعثلنا» (prefilled).
- budget and «عندك بلان؟»: «ابدأ مشروعك», then fields again on «ابعثلنا» (prefilled).
- the architect: chosen on the board or the architect's page, then «عندك معماري؟» + a list again on «ابعثلنا».
- when to start: the on-plan quote (`start`), the consultation (`start_when`), «ابعثلنا» (`wanted_start`, carried by the
  link since agent 1's fd0bbcd).
- Proposed for «ابعثلنا» after go: what is known shows as one line with «بدّل»; only the unknown is asked (start month,
  plan yes/no, architect yes/no when not chosen); city, plan file, budget and note behind «المزيد». Guided house path:
  9 questions today → 1 to 3.

## Coverage

From `docs/v4/PAGES.md` (50 rows + new pages). Status: todo · wip · unverified · done · kept · redirect · blocked.
No local database yet: every data page is `unverified` until it is seen at 375 / 1366 with the test accounts.
Until then the proof is one static shot per page type at 375 (+1366, +fr) with sample data, from the dev-only mock
`/fournisseur/apercu?p=…` (404 outside development), which renders the real kit, rows, tabs and sheets: `MOCK-*`.

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/citoyen/(espace)/avis` | todo |  | |
| `/citoyen/(espace)/chantier` | todo |  | |
| `/citoyen/(espace)/demandes/[id]/chantier` | todo |  | |
| `/citoyen/(espace)/demandes/[id]/complement` | todo |  | |
| `/citoyen/(espace)/demandes/[id]/offre/[offre]` | todo |  | |
| `/citoyen/(espace)/demandes/[id]` | todo |  | |
| `/citoyen/(espace)/demandes/nouvelle` | todo |  | |
| `/citoyen/(espace)/devis` | todo |  | |
| `/citoyen/(espace)` | todo |  | |
| `/citoyen/(espace)/profil` | todo |  | |
| `/citoyen/(espace)/projet` | todo |  | |
| `/citoyen/entrer/code` | todo |  | |
| `/citoyen/entrer/email` | todo |  | |
| `/citoyen/entrer` | todo |  | |
| `/citoyen/inscription` | todo |  | |
| `/citoyen/mot-de-passe` | todo |  | |
| `/fournisseur/(portal)/abonnement/facture/[id]` | todo |  | |
| `/fournisseur/(portal)/abonnement/kashf` | todo |  | |
| `/fournisseur/(portal)/abonnement` | todo |  | |
| `/fournisseur/(portal)/abonnement/proforma` | todo |  | |
| `/fournisseur/(portal)/articles/[id]` | unverified | Catalogue door, one item. Compact: the title is the item and the head holds only its state pill. Photos come first (2 / 4 per row; add in a sheet; remove on the photo). Then name, kind with unit, price and one save; the rest is under «more details». «See it live» and take out / put back are at the bottom | MOCK shots `shots/2-espaces/MOCK-item-375-ar.jpg` |
| `/fournisseur/(portal)/articles` | unverified | Catalogue door (suppliers). Compact: «add» in the head opens the one-line add sheet (photo, name, kind + unit, price; x/y quota). One tab row (states + reference prices). Photo cards 2 / 4 per row, «show more» per 48. Named catalogues in a sheet at the bottom | MOCK shots `shots/2-espaces/MOCK-catalogue-375-ar.jpg` (+ fr) |
| `/fournisseur/(portal)/commandes/[id]` | todo |  | |
| `/fournisseur/(portal)/clients` (new) | unverified | Bank, third door «my clients»: requests marked «went ahead», as rows; a row opens its sheet (`?lead=`) | same list as `MOCK-requests-375-ar` |
| `/fournisseur/(portal)/commandes` | unverified | Requests door, confirmed orders tab: rows, under the single tab row | tabs as `MOCK-requests-375-ar` |
| `/fournisseur/(portal)/contacts` | unverified | Requests door, clients tab. Compact: one tab row (to answer / answered / closed + team quotes, orders or missions). Requests as rows (6+ on the first screen). A row opens its sheet (`?lead=`) with the message, call / WhatsApp / e-mail and the reply form already open (price, delay, note); it is sent inside the platform | `MOCK-requests-375-ar`, `MOCK-requests-sheet-375-ar` (+ fr) |
| `/fournisseur/(portal)/demandes/[id]` | todo |  | |
| `/fournisseur/(portal)/demandes` | unverified | Requests door, team quotes tab: rows with status and quote (amount + words), under the single tab row | tabs as `MOCK-requests-375-ar` |
| `/fournisseur/(portal)/entreprise` | unverified | My page door, tab «Company file». Compact: the head has the «checked / not checked» pill. One form with five fields (contact person, WhatsApp, e-mail, tax id, payment terms) and one save, through the new `saveBusinessAction`, which writes only those five; a new tax id or e-mail sends it back to the team's check. Suppliers get a «what I sell and where I deliver» row that opens its sheet (`SupplierScope`, same actions). Name, phone, address and about: one row leading to «My page», never a second form. Form and rows sit side by side from 1100 px | `MOCK-company-375-ar`, `MOCK-company-375-fr`, `MOCK-company-1366-ar` |
| `/fournisseur/(portal)/missions/[ref]` | todo |  | |
| `/fournisseur/(portal)/missions` | unverified | Requests door, missions tab (architects): rows, under the single tab row | tabs as `MOCK-requests-375-ar` |
| `/fournisseur/(portal)/modeles/[id]` | todo |  | |
| `/fournisseur/(portal)/modeles` | todo |  | |
| `/fournisseur/(portal)` | unverified | Today. Compact: no tiles and no meter (the % and the numbers are on the doors). The 3 onboarding steps sit in one row of small cells, each opening its sheet, with the next step said once under them. Then the 4 newest requests (a row opens its sheet on Requests) and the news | `MOCK-today-375-ar`, `MOCK-today-375-fr`, `MOCK-today-1366-ar` |
| `/fournisseur/(portal)/parrainage` | todo |  | |
| `/fournisseur/(portal)/portfolio` | todo |  | |
| `/fournisseur/(portal)/produits` | unverified | Catalogue door, «reference prices» tab. Compact: «add» in the head opens the add-material sheet. Materials are photo cards; a card opens its sheet (`?prix=`: price form, documents, take off; only that one is rendered). Price history 20 at a time. «Propose a material» is at the bottom, in a sheet | MOCK shots `shots/2-espaces/MOCK-prices-375-ar.jpg` |
| `/fournisseur/(portal)/projets` | todo |  | |
| `/fournisseur/(portal)/vitrine` | unverified | My page door, tab «My page». Compact: state pill + publish (or «open my page») in the head. Tabs My page / My work / Company file. The card in one row («edit» opens the card sheet). Photos 2 / 4 per row (add many in a sheet, remove on the photo, cover marked, upsell when full). Rows under it: about & hours, catalogue, designs, pack, branches, slogan, each in its sheet. Every old field has a place: field map below | `MOCK-page-375-ar`, `MOCK-page-375-fr`, `MOCK-page-1366-ar` |
| `/fournisseur/confirmer` | todo |  | |
| `/fournisseur/inscription` | todo |  | |
| `/fournisseur/inscription/verifier` | todo |  | |
| `/tache/achats` | todo |  | |
| `/tache/besoins` | todo |  | |
| `/tache/commercial` | todo |  | |
| `/tache/devis` | todo |  | |
| `/tache/histoires` | todo |  | |
| `/tache/khlas` | todo |  | |
| `/tache` | todo |  | |
| `/tache/photo` | todo |  | |
| `/tache/rapport` | todo |  | |

## Done

- Inventory of the 50 routes (above).
- Frame and kit (`components/espaces`): slim bar, five doors with counters (rail / tab bar), account sheet, page
  sheet (`?embed=1`), kit. Partner layout on it, labels per kind. tsc clean. **Not yet seen in a browser.**
- Batch 1 (partner Today + Requests door), unverified: see Coverage.
- Batch 2 (Catalogue door: articles, articles/[id], produits), unverified: see Coverage.
  - The sheet can be opened by the address (`<Sheet param>`): only the one heavy form asked for is rendered (DOM budget).
  - The partner space no longer reads the clients' tables in its own files (§10.3, `tests/citizens.test.ts`, which
    batch 1 broke): the request query and the `lead_replied` lookup moved to `components/espaces/server/` (server-only),
    same fields the shared `getLeads` always showed.
  - The dev-only preview route `/fournisseur/apercu` is removed (shots kept in `shots/2-espaces/frame-preview-*`).
- Batch 3 (the owner's compact bar of 07/12): frame, Today, Requests, Catalogue redone; My page (vitrine) rebuilt.
  - Frame: top bar 52px, outer padding 12px, gaps 8px, title 1.25rem (20px measured), one short lead line, no kicker.
  - A request opens in a sheet from its row (`?lead=`), with the reply form already open.
  - Rows sit two per line on wide screens.
  - Lead lines were cut to one short line in both languages.
  - The dev-only mock is back, inside the `(espace)` group (so the retour test sees it in a space), at
    `/fournisseur/(espace)/apercu`: `notFound()` outside development.
  - Measured on the mock at 375: no console errors, no sideways scroll, DOM 290–370 nodes. The first screen holds the
    main action and 4+ items on Today, Requests, Catalogue, prices and My page.
  - Tests changed on purpose (old structure): `safhati` (StayForm page checks became sheet and form checks: every form
    posts a session-guarded action, the Flash says the result; the quick-add field ids now live in the Catalogue's add sheet),
    `sans-banniere` (slogan row + sheet gated by the strip), `vitesse-12` (photo grids), `admin-split` (no tiles on Today).
- Batch 3, the manager's four fixes (after `git merge v4/base`, which also fixed ds-b4):
  - Same news twice: the same words + reference + link make one line with ×N (`components/espaces/notices.ts`,
    `tests/v4-espaces-notices.test.ts`). The mock's news are now two different events.
  - Requests' main action: «reply to the newest» opens the newest waiting request in its sheet. «Mark all read» moved
    behind «more» under the list.
  - One measure: completeness % only, on the Today door (it counts more than the 3 steps: items and the team's
    approval). The page has no second count; its cells say which step is done.
  - No cut text: the head gives its line the whole width and never cuts it. Every lead line was measured in the real head at
    375 in ar and fr (none wraps); `tests/v4-espaces-leads.test.ts` keeps them ≤ 52 characters with no «…».
    The company's own line on its card wraps instead of being cut.
- Batch 4a fixes (3913d5b): door badges are 16px at the icon's corner and carry a number only where something waits
  (Requests: waiting; Pack: days left, only at ≤ 15 days). Completeness % sits on Today, quotas (8 / 25, 6 / 10) on
  their own pages. One mock source tells one story. «More» is a real small secondary button. The dev «N» is hidden in
  the shots. The Company file lost its «My page» row; the hint is its head line.

## Next

**Order after the restart (manager, 07/12, order F in base `docs/v4/TRACKS.md`, rules F1–F6):**
`git merge v4/base` and read order F → finish step 5 (below) → F proposal: MOCK shots before → after of (a) the
partner's Requests home with 3 doors (Requests home, Items + page, Account; Today folded into «more») and (b) the client's
one «مشروعي» page with sheets, plus the F5 counts (pages, buttons, words on the first screen, fields, taps to finish), sent
to the manager → rebuild only after the owner says go (fold, never delete: Today's route redirects, removals on the
checklist).

**NEXT after restart:** finish step 5 (owner order B, «ابعثلنا» `app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx`).
Done and committed (WIP): `components/espaces/client/send.ts` (`startOptions`, `startPreset`, `picksToSend`),
`components/espaces/client/SendPicks.tsx` (photo, name, qty · firm, price today + words, 4 then «see the rest»), words
`v4espaces.send` (ar/fr). Still to do, in the page:
1. citizen select `governorate_code, full_name, phone`;
2. from the estimate (`estimate && !draft`): `getMyBoard(session.citizenId)`; picks =
   `picksToSend(draft ?? estimateBoard, draft ? null : estimate.input.area)`, replacing `lines` and the `send-choices`
   paragraph with `<SendPicksList>` (keep `{j.noFinishes}` when there are none);
3. in all four forms, before submit: the `wanted_start` select (`startOptions(t.v4espaces.send.months)`, first option
   «ما نعرفش توّا» value "", `defaultValue={startPreset(sp.wanted_start)}`), then the read-only contact line
   (name + `displayPhone(phone)`, «بدّل» → `/citoyen/profil`);
4. tsc, `tests/v4-espaces-send.test.ts`, full vitest; shots 375/1366 (real ones once the DB is ready); twin diff vs the
   design's send view in `wizard.js` (there: name/phone inputs, start as 4 pills; here, by the manager's order: a
   read-only contact line and a month list); commit; report to the manager. Then projets / portfolio.

- My page & work: projets / portfolio (My work, `addProjectPhotosAction`),
  Pack & account (abonnement, facture, kashf, proforma, parrainage), modeles, the detail pages.
- Then team tasks, then the client space, then the sign-in / sign-up pages.

- Company file (entreprise), unverified: see Coverage. `saveBusinessAction` (`_lib/actions.ts`, tested in
  `tests/v4-espaces-company.test.ts`) replaces the shared `saveCompanyAction` on this page. That one stays in
  `lib/actions/portal.ts` (not mine, unchanged) and nothing of mine calls it now.

## Migrations (local only)

- `20270402100000_v4_espaces_partenaires.sql`: `suppliers.whatsapp`, `suppliers.referred_by_supplier`;
  `partner_leads` reply columns (`reply_price`, `reply_delay_days`, `reply_note`, `replied_at`, `closed_at`) and
  statuses widened to new / seen / replied / won / lost. (The item's unit comes from its category: no new column.)
- planned, tasks: `user_tasks`; `site_needs` (material, quantity, unit, links, statuses); `site_transports` links;
  `site_weekly_reports`; review step for posts.

## Needs from other tracks

- Done by the manager: notification kind `lead_replied` (payload company, price?, delay_days?; link /citoyen/projet).
  The partner's reply action already sends it.
- Manager: a "tasks only" account must land on `/tache` after sign-in: `homeOf()` (`lib/auth.ts`) and the login redirect
  (`lib/actions/auth.ts`) belong to agent 3 / the manager. I'll send the exact change when gap 1 is ready.
- Agent 1 / manager: `tests/ds-b4.test.ts` fails on `components/ds/v4/NotFoundV4.tsx` (a 'use client' file importing
  `components/ds/parts`); it came with v4/base (00c4409). Not mine, not touched.

## My page & work door: field map (before the merge)

Door «My page» = three tabs: **My page** (`/vitrine`), **My work** (`/projets` suppliers, `/portfolio` architects; banks
have none), **Company file** (`/entreprise`). Every field and action of the old screens, and where it lives now.
«S-card» = the «my card» sheet, «S-about» = the «about us» sheet (both on `/vitrine`). Same columns, one place each.

| Old screen · field or action | Action (unchanged unless noted) | Lives now |
| --- | --- | --- |
| vitrine · page state pill, state hint, 3 steps bar | — | My page head: state pill + one-line hint; the 3 onboarding steps stay on Today |
| vitrine · «see my page» | link | My page head (when live) |
| vitrine · thanks after a pack request: pro-forma link, WhatsApp the team, period, payment | links | My page, top note (when a pack is requested) |
| vitrine · free level line + «upgrade» | link | My page head note |
| vitrine · logo add / change / remove | `uploadPartnerLogoAction`, `removePartnerLogoAction` | S-card, top (also Today step 1) |
| vitrine · name, governorate, phone, address | `savePartnerPageAction` | S-card |
| vitrine · kind (locked after approval) + supplier category radios | `savePartnerPageAction` | S-card |
| vitrine · tagline, tags (chips, suggestions) | `savePartnerPageAction` | S-card |
| vitrine · map pin | `savePartnerPageAction` | S-card (also Today step 2) |
| vitrine · photos: add one (+ caption), remove, cover = first, «over the pack» marks, quota x/y | `uploadPartnerPhotoAction` → now `addWorkPhotosAction` (many at once, same limit), `removePartnerPhotoAction` | My page, photo grid 2 / 4 per row (the room for «my photos» + tags later) |
| vitrine · photos upsell (bigger packs) | PackStudio «photos» | My page, under the grid |
| vitrine · quick item (name, kind, price) | `quickArticleAction` | Catalogue door one-line add (`quickItemAction`, + photo). My page shows «N items on your page» → Catalogue |
| vitrine · 5 latest items with price + words | — | Catalogue door (all items) |
| vitrine · architect «designs» link | link | My page, same card |
| vitrine · pack studio (choose pack, period, payment, confirm = save card + request) | `publishPartnerPageAction` | My page main action «publish my page» (PackStudio dialog) when no pack; current pack + «change» → Pack door |
| vitrine · launch offer line | — | inside PackStudio, as before |
| vitrine · live preview of the directory card + 3 items «quote» preview | client `LivePreview` | My page: the card itself, rendered from saved data (cover, logo, name, kind, place, tagline, tags, items count) |
| vitrine · side «save» / «publish» buttons | — | S-card save; «publish» in the head |
| vitrine · architect specialties, experience, order number | `savePartnerProfileAction` | S-about |
| vitrine · architect zones, mission types, availability | `savePartnerProfileAction` | S-about |
| vitrine · presentation, opening hours, maps link, website | `savePartnerProfileAction` | S-about (presentation, hours, maps also in Today steps 1–2) |
| vitrine · French name, tagline, presentation | `savePartnerProfileAction` | S-about |
| vitrine · branches list, add (label, governorate, address, phone, hours, maps), remove, branch price line | `addPartnerBranchAction`, `removePartnerBranchAction` | My page, «branches» card; add in a sheet (companies and banks only, as before) |
| vitrine · banner slogan (status, refuse reason, save) | `saveBannerSloganAction` | unchanged: hidden while `BANNER_STRIP_VISIBLE` is false; same card when it comes back |
| vitrine · stay-on-screen toast (`StayForm`) | `stayPartnerPageAction` | replaced by the spaces' pattern: sheet + flash (`?ok=`). Each sheet holds one form, so nothing typed elsewhere is lost |
| entreprise · company name, phone, governorate, address, presentation | `saveCompanyAction` (writes all 9 fields) | S-card / S-about (same columns). The page now saves only its own fields with `saveBusinessAction` (new, `_lib/actions.ts`) |
| entreprise · contact person, e-mail, tax id, payment terms | `saveCompanyAction` → `saveBusinessAction` | Company file |
| entreprise · verified / not verified pill (changing tax id, e-mail resets it, as before) | — | Company file head |
| entreprise · categories I sell, delivery zones (add / remove) | `saveMyCategoriesAction`, `saveMyZoneAction`, `removeMyZoneAction` | Company file (suppliers) |
| (new) WhatsApp number | `saveBusinessAction` | Company file (also Today step 1) |
| projets · reference project: title, title FR, supply mode, governorate, year, summary; delete | `createPartnerProjectAction`, `deletePartnerProjectAction` | My work: project photo cards; add in a sheet; a card opens its sheet (`?projet=`) |
| projets · project photos: add (+ caption), remove | `uploadProjectPhotoAction` → `addProjectPhotosAction` (new, many at once, same limit), `removeProjectPhotoAction` | the project's sheet |
| portfolio · collections: name, name FR, category; delete | `createCollectionAction`, `deleteCollectionAction` | My work (architects): «collections» sheet |
| portfolio · project: title, title FR, collection, governorate, year, area, roles, summary; delete | `createPartnerProjectAction`, `deletePartnerProjectAction` | My work: add sheet; the project's sheet |
| portfolio · quotas (collections, projects, photos per project) | — | My work head |

Nothing is removed. `saveCompanyAction`, `quickArticleAction`, `uploadPartnerPhotoAction`, `uploadProjectPhotoAction`
and `stayPartnerPageAction` stay in `lib/actions` (shared; the admin and tests use some of them); the partner pages no
longer call them.

## Owner checklist (decided by the manager, owner to confirm)

- Bank's third door = «my clients» (the requests marked «went ahead»). Confirm.
- Client stages bar = the 8 big stages; the 20 detailed steps fold inside their big stage (tap to open), mapped in
  code, no data change. Confirm.
