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

## Done

- Inventory of the 50 routes (above).

## Next

- The frame and kit, then the partner layout with its five doors.

## Migrations (local only)

Planned, additive only, none written yet:
- partner: `partner_leads` reply columns (`reply_price`, `reply_delay_days`, `reply_note`, `replied_at`) + statuses
  replied / won / lost; `partner_articles.unit_code` + `draft` status; `suppliers.referral_code`, `suppliers.whatsapp`.
- tasks: `user_tasks`; `site_needs` (material, quantity, unit, links, statuses); `site_transports` links;
  `site_weekly_reports`; review step for posts.

## Needs from other tracks

- Agent 3 / manager: when `AdminShell` is in `v4/base`, `components/Shell.tsx` can go (or stay as a thin wrapper); tell me.
- Manager: a "tasks only" account must land on `/tache` after sign-in: `homeOf()` (`lib/auth.ts`) and the login redirect
  (`lib/actions/auth.ts`) belong to agent 3 / the manager. I'll send the exact change when gap 1 is ready.

## Ask the owner

- Banks have no catalogue: is "my clients" (accepted requests) the right third door for a bank?
- 20 stages or 8 on the client's stages bar? (data, not code, already asked in `docs/PLAN.md`)
