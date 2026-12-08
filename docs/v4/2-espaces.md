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

## F6 proposal, 07/12 (owner's order F; the owner said go the same evening: built, see «Order F built»)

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

## Order F built, 07/12 (owner's go: "Yes, build them")

The three homes are now the real pages, in the shapes shared with the admin (agent 3, rule 9). One view per home, used by
the real page AND by the dev-only `/fournisseur/apercu/f` with sample data (so the MOCK shots are the shipped markup):
`components/espaces/partner/PartnerHome.tsx`, `components/espaces/client/ClientHome.tsx`; shared parts in
`components/espaces/HomeParts.tsx` (house, 7 bars, band + `BandButton`, `WithMe`, `Waiting`, `WhatHappened`, `MoreSheet`,
`NewsSheet`); the rules as pure functions in `components/espaces/homes.ts` (tested: `tests/v4-espaces-homes.test.ts`).

What a person sees:
- **Partner (supplier, bank)**: 3 doors at the bottom: الطلبات · سلعتي وصفحتي (bank: صفحتي) · الحساب. Home = «الطلبات»:
  one dark band with one gold button (the client who waits → «جاوب» opens the reply sheet; else the page's next step,
  the first item, a pack; when all is done «صفحتك تخدم» + a quiet «شوفها»), the requests still to answer, «الكلّ (n)».
- **Architect**: doors مشاريعي · تصاميمي وصفحتي · الحساب. Home = the mission in hand: the house photo (by project kind),
  the mission's title, type · governorate · m² · floors (never the client's name, `partnerView`), the 7 bars of the file,
  the band («سلّم: <kind>» + «ارفع», or «مهمّة جديدة» + «جاوب»; the team's turn → a quiet «شوف»), the team member who
  follows the project (call · WhatsApp), «يستنّاوك (n)» (missions sent + client requests), «الكلّ (n)» + «⋯», «شنوّة صار».
  No mission → the partner home under the title «مشاريعي».
- **Client**: the space moves into the same frame (the old `Shell` stays for the admin). Doors مشروعي · اختياراتي · حسابي.
  Home «مشروعي»: the house («دارك في <town>», m², floors), the 7 bars (المطلب → التسليم, from `getFileSteps`), one band
  (nothing sent → «ابدأ» to `/commencer`, or «ابعث» when the board has picks; the quote ready → gold «شوفو» to the offer
  page; new site photos → gold «شوفهم»; delivered → «قلّنا رأيك»; the team's turn → quiet «شوفو»), the project lead
  (call · WhatsApp), «شنوّة صار» (the client's last 3 notifications), «⋯».
- **Frame (`lean`)**: no back arrow on a door's own page (`FrameBack`; it stays on every page under a door); the language
  is in the account sheet; the bell's «see all» opens the news sheet on the home (`?nouvelles=1`). The tab bar spreads
  any number of doors (`grid-auto-columns`).

Fold, never delete (where each thing of the old first screens went):
- Partner «اليوم» (`/fournisseur`): the page's % → «⋯» (bar, opens the next step's sheet); the 3 onboarding steps → the
  band («كمّل» opens the step sheet, the sheets still render on the home); newest requests → the home's rows; news + «mark
  all read» → the news sheet; «my public page» → «⋯». The address `/fournisseur` is the new home (nothing redirects).
- Partner doors 2–5: Catalogue + My page → «سلعتي وصفحتي» (`articles` and `produits` get a «صفحتي» tab; `PageTabs` gets a
  first «سلعتي» / «تصاميمي» tab; `modeles` gets `PageTabs`); Pack → «الحساب» (`parrainage` under it); missions, team
  quotes, orders, clients → under door 1 (`also`) and in «⋯» with their counts.
- Client «تقدّم مشروعي»: the 3 figures (budget · paid · progress) → «صور الورشة» (`chantier`, above the stages); the
  news card → the band («n صور جداد») + «شنوّة صار»; the site stage strip → stays on «صور الورشة»; «اقتراحي وتجربتي» card →
  its own page `/avis` (under «حسابي», and in «⋯»); «add your e-mail» → one quiet line under the band.
- Client doors «الديفي والعقد» · «صور الورشة» · «اقتراحي وتجربتي» → under «مشروعي» / «حسابي» (`also`) and in «⋯».

Old tests that described the five doors were moved to the new places, each keeping its guard: `app-shell`,
`espaces-client` (3 doors, the home's shapes, the figures on «صور الورشة»), `design-system-v2` (IqtirahiCard on `/avis`,
linked from the home), `email-apres-code` + `recuperation` (the e-mail line), `missions` (missions under door 1),
`notifs-espace` + `notifs-maqrouwa` (the news sheet keeps the space and the in-app link), `retour` (both layouts on
`SpaceFrame lean`, `FrameBack`). `phase4`: the client home's new read of the request is also bound to the session's
citizen id.

F5 after (headless Chrome, 375 × 812, Arabic, first screen, sample data; shots `MOCK-B-*`): partner 23 → 12 taps,
85 → 41 words, 5 → 3 doors, 1 gold; architect 19 → 12 taps, 83 → 59 words, 1 gold; client → 9 taps, 41 words, 1 gold,
5 → 3 doors. French 45 / 67 / 48 words. No sideways scroll at 375 or 1366, no console errors.
Proven on screen: the views and the frame with sample data. Waits for the test database: the real pages (`/fournisseur`
as supplier / bank / architect, `/citoyen` at each stage), the band chosen from real data, the news sheet, the reply sheet.

## Pages under the tabs, 07/12 (manager: "build them for real, same shapes as the homes")

Batch 1, the client's quote (`/citoyen/demandes/[id]/offre/[offre]`): 3 screens → 1. On top, `OfferView`
(`components/espaces/client/OfferView.tsx`, also rendered by the dev-only `/fournisseur/apercu/f?p=offer`): «الديفي
متاعك», both amounts with their words, the duration, valid until, the team's word, ONE gold «نوافق» and a quiet «عندي
ملاحظات». Each opens its sheet on the same page (accept: the summary + «نعم، نقبل العرض»; remarks: the note + send), so
accepting is 2 taps with no page load. Under it, «الديفي بالتفصيل» = the full quote as it prints (unchanged). The old
addresses `?etape=accepter` · `?etape=remarques` (the C2 page's buttons, e-mails) open the same sheet on arrival.
Same action, same rule (`respondClientOfferAction`, `canRespond`), nothing a client can do changed. `SheetOpen` gained
an `id`. Tests moved: `offre-client`, `offre-duree`, `devis-ttc`, `amount-words` read `OfferView` where the markup went.
F5 after (375 × 812, ar, sample data): 7 taps, 66 words, 1 gold; the sheet open: 2 gold (open + confirm). Before: the
same top then a separate accept screen (a page load) and a separate remarks screen. French 80 words; 1366 fine; no
sideways scroll, no console errors. Shots `MOCK-F-offer-375-ar`, `MOCK-F-offer-sheet-375-ar`, `MOCK-F-offer-375-fr`,
`MOCK-F-offer-1366-ar`. Waits for the test database: a real offer (sent, accepted, declined, expired), the confirm.

Batch 2, «الديفي والعقد» (`/citoyen/devis`, `DevisView`, also `/fournisseur/apercu/f?p=devis`): the final amount first
on a soft gold with its words, then without tax and the tax (words), the duration; ONE gold «نوافق» and a quiet «عندي
ملاحظات» open the SAME sheets as the offer page (`OfferSheets`, split out of `OfferView`): 2 taps, no page change (before:
each went to the offer page's own screen). A quiet «الديفي بالتفصيل» link to the full quote. The big parts: a table →
one bar per part (share %, amount + words; 2 columns on a computer). The contract under it. «مطالبي» (requests,
notifications, simulations, `RequestsBlock`) was the bottom half of the page → a sheet from «⋯» (`?demandes=1`, read
only when asked) and also a row in the home's «⋯»; «مطلب جديد» → «⋯». No quote yet: one band (quiet: the request; or
gold «مطلب جديد» when there is none). The lede line is gone (the pill says the status). Same action, same rule.
F5 after (375, ar, sample data): 9 taps, 111 words (the 4 parts' amounts in words make most of them), 1 gold; French
114; no sideways scroll, no console errors. Shots `MOCK-F-devis-375-ar`, `MOCK-F-devis-375-fr`, `MOCK-F-devis-1366-ar`.
Waits for the test database: real quotes, the requests sheet on real rows, the no-quote bands.

«فضاءاتك» (owner, 07/12 night: "how to access the spaces … it don't make any sense"): the yellow pill in the frame's bar
(«فضاء الحريف», «فضاء المعماري»…) looked like a button and did nothing; the switch was only in the bar on a computer and
inside the account sheet on a phone. Now, with more than one space, the pill IS the switch (a button with ▾ and a red
dot when another space has unread news) and opens «فضاءاتك» as big rows; on a phone the brand's words give it room.
With one space it stays a label. The bar's switch (computer) and the account sheet's stay. Shots (`&multi=1` in the
mock): `MOCK-F-spaces-client-375-ar`, `MOCK-F-spaces-sheet-375-ar`, `MOCK-F-spaces-architect-375-ar`,
`MOCK-F-spaces-client-375-fr`, `MOCK-F-spaces-client-1366-ar`, `MOCK-F-spaces-one-375-ar` (one space: unchanged).
08/12: a team account with at least one task screen also gets «مهامي» (`/tache`) in «فضاءاتك», after its spaces
(`tasksLink`, `lib/spaces.ts`; not a SpaceKey, so the landing and the bells are unchanged). 225f42f.

## Step 5 «ابعثلنا», 08/12 (owner's go 07/12 23:35: "Yes, only what's missing"; in Desktopllabina-app, v1)

The page is a loader (`demandes/nouvelle/page.tsx`: the same reads) + `SendView` (`components/espaces/client/`,
also the dev-only `/fournisseur/apercu/f?p=send&k=guided|house|cloture|amenagement|immeuble|kinds`).
- On top, ONE line of what we know («منزل فردي · 180 م² · أرضي + 1 · البناء بالبلوك · الأشغال الكبرى · صفاقس», + «يبدا
  مارس 2027» when the link brings the month) with «بدّل»: a sheet holding the same fields (the house link, the
  governorate, the month). The line follows the fields as they change (`KnownLine`).
- Then only what is missing: the governorate if the file, the estimate and the link all lack it; «عندك بلان؟» and
  «عندك معماري؟» always for a house (rule of 23/11); «عندك بلان؟» on a plan kind; the month if the link has none.
- «زيد تفاصيل» (closed): city, plan file, which architect (+ «شوف المعماريين»), budget, note. A required field left
  empty in a closed sheet or fold opens it, so the browser shows what is missing.
- Same field names, same actions (`depositRequestAction`, `sendBoardAction` from «مشروعي»), no server rule changed.
Before → after (guided house, 375 ar): before, 9 questions on the page (governorate, city, has_plan, plan file,
has_architect, architect, budget, month, note) over ~3 screens. After: 2 (plan, architect) when the month comes in
the link, 3 when it does not (the estimate's «ابعث مطلبك» link has no month today), the rest one tap away; 16 taps
and 93 words on the first screen, 1 gold, page 1007px. Nothing known (`&k=house`): 6 questions (type, area,
governorate, plan, architect, month). Fence / fit-out with the size and governorate known: 1 (the month).
On-plan: 3 (governorate, has_plan, month). French 100 words; 1366 fits one screen; no sideways scroll, no console
errors. Shots `MOCK-send-*` (+ `-full`, `-change` = the «بدّل» sheet, `-more` = the fold open).
**Proven on the test database (:3300, 08/12):** a visitor estimates a house (`/simulateur`), presses «ابعث مطلبك»,
signs in as 29000001, lands on «ابعثلنا» with the known line, answers plan + architect, sends → `DEM-00004`
(`?ok=request_deposited`, Sfax, 180 m², 2 floors, both answers saved) → listed for the team in `/admin/demandes` as
«مطلب جديد». Shots `REAL-step5-1-estimate…`, `-2-send…`, `-3-sent…`, `-4-admin-requests-1366-ar`.
**Proven, a partner's answer reaches the client:** 29000001 asks the architect `cabinet@` from its public page
(`/partenaires/frn-0003`, `?ok=consult_sent`); the architect's home says «مواطن تجربة يستنّى جوابك» → «جاوب» opens the
request's sheet → price 4 500, 10 days → `?ok=reply_sent`; the client's bell and news show «جاك ردّ على مطلبك: مكتب
العمارة المتوسّطية (تجربة) — 4 500,000 د.ت · المدّة 10 يوم» (`lead_replied`). Shots `REAL-lead-1…4`.
`fournisseur@` could not be used: its company has no pack, so it is not public (rule: active + pack) and no client can
reach it; giving a pack is the team's call. Same action and notice for every partner kind.
Also fixed on the way: 7 partner forms set `encType` on a server action (React's dev console error on every partner
page): removed, def8c708.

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
| `/citoyen/(espace)/demandes/[id]/offre/[offre]` | unverified | Order F: 3 screens → 1; «نوافق» and «عندي ملاحظات» open their sheets on the page (old `?etape=` addresses open them on arrival); the full quote below | `MOCK-F-offer-375-ar`, `MOCK-F-offer-sheet-375-ar`, `MOCK-F-offer-375-fr`, `MOCK-F-offer-1366-ar` |
| `/citoyen/(espace)/demandes/[id]` | todo |  | |
| `/citoyen/(espace)/demandes/nouvelle` | done | Step 5: one known line + «بدّل», only what is missing, the rest under «زيد تفاصيل»; same fields and actions | `MOCK-send-*`; real: `REAL-step5-1…4` (DEM-00004 seen by the team) |
| `/citoyen/(espace)/devis` | unverified | Order F: final amount first, «نوافق» / «عندي ملاحظات» open the offer page's sheets here, the parts as bars, «مطالبي» in a sheet from «⋯» | `MOCK-F-devis-375-ar`, `MOCK-F-devis-375-fr`, `MOCK-F-devis-1366-ar` |
| `/citoyen/(espace)` | unverified | Order F: «مشروعي» home (house, 7 file bars, one band, project lead, «شنوّة صار», «⋯»); the space in `SpaceFrame lean` with 3 doors | `MOCK-B-client-375-ar`, `MOCK-B-client-site-375-ar`, `MOCK-B-client-375-fr`, `MOCK-B-client-1366-ar` |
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
| `/fournisseur/(portal)` | unverified | Order F (07/12, owner's go): the home is «الطلبات» (supplier, bank) or «مشاريعي» (architect, the mission in hand on top); one band, the requests to answer, «الكلّ», «⋯» holds the rest; 3 doors. `MOCK-B-partner-*`, `MOCK-B-architect-*`. Before order F: Today. Compact: no tiles and no meter (the % and the numbers are on the doors). The 3 onboarding steps sit in one row of small cells, each opening its sheet, with the next step said once under them. Then the 4 newest requests (a row opens its sheet on Requests) and the news | `MOCK-today-375-ar`, `MOCK-today-375-fr`, `MOCK-today-1366-ar` |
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

**STOPPED (08/12 evening, owner via the manager: "stop where we are, continue the cleaning, then push updates
cleanly").** Unfinished, nothing of it is written:
- «ابعثلنا»: the estimate's range shows millimes («168 536,471 د.ت», and its words with millimes, which also make the page
  long at 375). Show it in whole dinars as agent 1 did for the estimate's total (55c570d: `Math.round`, the figure and
  its words): `SendView` recap (`recap.estimate.low/high`) and `attached.simulation`.
- On HOLD (manager): the partner's reply. The live site (v1 on GitHub, another developer, deployed 08/12) built the same
  feature in `20270402090000_espace_partenaire.sql` (statuses new/seen/answered/declined; reply_price, reply_days,
  reply_note, replied_at, replied_by, quantity). Mine (`20270402100000_v4_espaces_partenaires.sql`: replied/won/lost,
  reply_delay_days, closed_at) must not go live as it is; the reply part is to be rebuilt on the live design.
- Still `unverified` on the test database: the offer page, «الديفي والعقد», «فضاءاتك» with a real 2-space account.

**NEXT (08/12):** step 5 «ابعثلنا» is done and proven on the test database. Next: the `unverified` rows on the test
database (offer, devis, «فضاءاتك» with a 2-space account), then, same
shapes (one gold, actions in sheets, old routes → their sheet or tab): demandes/[id], chantier; then the partner tabs missions/[ref], modeles, portfolio/projets, abonnement. Once the test database is up, every `unverified` row first.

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

- «How to access the spaces … it don't make any sense» (owner, 07/12 night). Mine is done: the space pill is the
  switch (below). Not mine, for the manager to route:
  - `/connexion` (one login for everyone) says «فضاء الحريف» on top, for partners and staff too.
  - The landing is by `users.kind` only (`loginAction`, `homeOf`): a staff member who is also a client always lands in
    the admin. With 2+ spaces, `/connexion` could show «فضاءاتك» (as `AlreadyInDs` already does when signed in).
  - Admin (`AdminShell`): «فضاءاتك الأخرى» is buried in the «المزيد» sheet; the same pill-as-switch would fit there.
  - `/tache` is in no «فضاءاتك» list (`lib/spaces.ts`): done by me 08/12 (225f42f) for the client and partner frames;
    the admin's list (`AdminShell`, agent 3) could add the same `tasksLink(session, locale, label)`. The public header has
    no list (only «فضائي»).

- `lib/notifications.ts` (not mine): the `lead_replied` line shows «4 500,000 د.ت» with no words, where every amount
  should show its words; a notice line may not have room, so: words, or the amount without millimes?
- `components/NotificationCenter.tsx` (shared): on a first look with new notices it opens by itself, also over the
  page's own news sheet (`?nouvelles=1`, the bell's «شوف الكلّ»), so the client sees the same list twice. It could skip
  the pop-up when the address already opens the news.
- Test data (manager): `fournisseur@labina.test` has no pack, so it is not public and gets no client requests; give it
  one in the seed if the partner reply should be tested with a supplier too.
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

- Order F (07/12): the client home's bars are the file's 7 stages (المطلب → التسليم, the same as the team's); the site's
  big stages stay on «صور الورشة». Confirm.

- Bank's third door = «my clients» (the requests marked «went ahead»). Confirm.
- Client stages bar = the 8 big stages; the 20 detailed steps fold inside their big stage (tap to open), mapped in
  code, no data change. Confirm.
