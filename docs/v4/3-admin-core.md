# Agent 3, admin frame, kit, speed, clients / projects / worksite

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

## Next

- Look at the frame and kit in the browser (1366 / 375, ar / fr) as soon as the local database is up.
- Manager requests: "keep me signed in" in `middleware.ts` + `logoutAction` (agent 1); "tasks only" landing on `/tache`
  (agent 2, rule to come); `lib/today-queue.ts` double count of pending suppliers (with the Today rebuild).
- Scope B (speed, needs the database), then Scope C.

## Migrations (local only)

None yet.

## Needs from other tracks

- `lib/admin-doors.ts`, `components/AdminDoors.tsx` (now mine, manager 07/12): the new frame doesn't use them. `outils`
  (agent 4) and `tests/admin-v3.test.ts`, `tests/guards.test.ts` still import `lib/admin-doors.ts`; I delete both files once
  agent 4's new `outils` drops the import.
- Agent 2: `components/Shell.tsx` still takes `doors` (type from `lib/admin-nav.ts`, kept for now). The admin no longer
  passes it, so the `doors` prop, `DoorPath/DoorRail/DoorTabs` and `SPACE_MENU` door parts can go when you rebuild Shell.

## Ask the owner

- (none for now: the manager confirmed the door list, 07/12)
