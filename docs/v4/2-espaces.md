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

## Coverage

From `docs/v4/PAGES.md` (50 rows + new pages). Status: todo · wip · unverified · done · kept · redirect · blocked.
No local database yet: every data page is `unverified` until it is seen at 375 / 1366 with the test accounts.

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
| `/fournisseur/(portal)/articles/[id]` | unverified | Catalogue door, one item: photos first (2 / 4 per row, add / remove), name + kind with unit + price, one save; the rest under «more details» (catalogue, supply, stock, stage, delivery, family, description, French); take out / put back | |
| `/fournisseur/(portal)/articles` | unverified | Catalogue door (suppliers): one-line add (photo, name, kind + unit, price) with x/y quota; photo cards by state tabs, «show more» per 48; named catalogues in a sheet | |
| `/fournisseur/(portal)/commandes/[id]` | todo |  | |
| `/fournisseur/(portal)/clients` (new) | unverified | Bank, third door «my clients»: requests marked «went ahead» | |
| `/fournisseur/(portal)/commandes` | unverified | Requests door, confirmed orders tab: rows | |
| `/fournisseur/(portal)/contacts` | unverified | Requests door, clients tab: to answer / answered / closed; reply with price, delay, note inside the platform; call, WhatsApp, e-mail | |
| `/fournisseur/(portal)/demandes/[id]` | todo |  | |
| `/fournisseur/(portal)/demandes` | unverified | Requests door, team quotes tab: rows with status and quote (amount + words) | |
| `/fournisseur/(portal)/entreprise` | todo |  | |
| `/fournisseur/(portal)/missions/[ref]` | todo |  | |
| `/fournisseur/(portal)/missions` | unverified | Requests door, missions tab (architects): rows | |
| `/fournisseur/(portal)/modeles/[id]` | todo |  | |
| `/fournisseur/(portal)/modeles` | todo |  | |
| `/fournisseur/(portal)` | unverified | Today: completeness % + next step, 3 onboarding steps in sheets, newest requests, 4 door numbers, news | |
| `/fournisseur/(portal)/parrainage` | todo |  | |
| `/fournisseur/(portal)/portfolio` | todo |  | |
| `/fournisseur/(portal)/produits` | unverified | Catalogue door, «reference prices» tab: one-line add of a material; my materials as photo cards, a card opens its sheet (`?prix=`: price form, documents, take off; only that one is rendered); new material proposed in a sheet; price history 20 at a time | |
| `/fournisseur/(portal)/projets` | todo |  | |
| `/fournisseur/(portal)/vitrine` | todo |  | |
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

## Next

- My page & work (vitrine, entreprise, portfolio, projets),
  Pack & account (abonnement, facture, kashf, proforma, parrainage), modeles, the detail pages.
- Then team tasks, then the client space, then the sign-in / sign-up pages.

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

## Owner checklist (decided by the manager, owner to confirm)

- Bank's third door = «my clients» (the requests marked «went ahead»). Confirm.
- Client stages bar = the 8 big stages; the 20 detailed steps fold inside their big stage (tap to open), mapped in
  code, no data change. Confirm.
