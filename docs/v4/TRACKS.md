# V4: who works where. OUT OF DATE since 08/12/2026: kept for history only

> **Stop: don't follow this file.** The rules today are in `CLAUDE.local.md` at the root of this folder:
> - one folder for everyone (`Desktopllabina-app`, branch `v1`), with no worktrees, no `v4/*` branches and no ports 3310–3314;
> - one test site on :3300, run by the manager;
> - commits by path, never a push.
>
> The manager (the «صفحة اللبنة» chat) gives each agent its pages. Ask it with SendMessage. The table "Folders, branches, ports" and the "Your files" lists below are history.


The manager is the Claude chat open in the `allabina desing` folder (the one that wrote `v4-agents/*.md`). It builds this base, merges every track into `v4/base`, runs the checks, and publishes only when the owner says "سجل وانشر".

## The bar (owner, 07/12 evening). Read it before every step

The owner checked progress. After the first hour, 6 of the app's 210 pages had been touched. He is sure the work is much bigger than the tracks think, especially in three places:
- the design of the **whole** website;
- how slow the admin is;
- the admin's design.

His request, in his words (translated):
- "Design every page we did not design, or that I did not finish designing."
- "Keep our simplified style and the modern feel. Not just apply it: a complete change. Aggressive, a complete change to match the new direction, but smart. Real change."
- For the admin: "the first look should be super simple and compact, less hassle. The functionality should be simpler too, and the routing is so slow."

1. **Don't assume.** Before you change a page, open it in the browser and read its code. Know:
   - what every button and link does;
   - who sees the page (roles);
   - every data state: empty, one, many, error.

   After the change, click every button and link again. "tsc passes" and "tests pass" prove nothing about design or speed.
2. **Prove it, don't claim it.** A page is `done` only with all of these:
   - screenshots at 375 px and 1366 px in Arabic, plus French for one page per batch, saved in `C:\Users\Med Saief Allah\Desktop\allabina-v4\shots\<your folder>\` (outside git, so the manager can check them);
   - no console errors;
   - a side-by-side check against its twin in the design folder (`allabina desing`, read only), or against the closest designed page if it has no twin;
   - at most 1500 DOM elements and 120 KB of data.
3. **Before every next step:**
   - re-read the owner's request (above) and your brief;
   - check the step you just did against them;
   - write in your log what is verified and what isn't;
   - only then move on.
4. **"Already ported" is not "done".** A page ported earlier counts as `kept` only after the side-by-side check proves it meets this bar. Otherwise it is `todo`. The known leftovers in your log are your work too, for example the home page at 3300 DOM elements and the 210 KB pages.
5. **Aggressive means rethinking the page's job, not repainting it.** Each page gets:
   - one job and one main action;
   - photo-led sections with real photos;
   - compact grids: 2 per row on phones, 4 on desktop;
   - side trips in the in-page sheet;
   - about half the text.

   Never dress the old layout in new classes. Never copy the old site's layout or wording.
6. **The whole scope, not a sample.** `docs/v4/PAGES.md` lists all 210 pages by track. Copy your section into your log as `## Coverage` and keep it current. You are finished only when every row is `done`, `kept` or `redirect`.
7. **Speed in numbers.** For each route, keep a before/after table in your log:
   - first visible response;
   - full page;
   - server time;
   - number of queries.

   Admin targets: visible in under 100 ms, cached page under 300 ms, cold page under 1 s.
8. **While there is no local database:**
   - build everything that doesn't need it;
   - write the code for the rest and mark it `unverified`, never `done`;
   - when the database arrives, your first job is to verify every `unverified` row.
9. **Report after each batch.** Send the manager one message: "batch N: these rows → done (shots in …), these unverified, next: …". The manager looks at the shots before merging.
10. **Plans are finished. Build.** No more planning-only stretches. Commit per page or per small batch.

## Owner's orders, 07/12 night (passed on by agent 3, confirmed by the manager). Quality, not speed

**A. All spaces on phones: "a lot more compact, less bullshit, simpler workflow".** This covers the admin, client, architect and seller/partner spaces. The bar for every space page at 375 px:
- The first screen shows the page's main action plus at least 4 real items (cards or rows).
- No hero blocks and no explanatory paragraphs: at most 1 short line under the title.
- Title at most 1.3rem, outer padding at most 12px, gaps 8px, 2 cards per row.
- Rare actions go behind "more". Never the same information twice on one screen.
- This applies to pages already built too. Redo them before building more.

**B. Closed loop: never lose what the visitor did.** The journey: simulator (1 مشروعك → 2 المعطيات → 3 التقدير → 4 التشطيبات) → partner catalogue → "زيد لمشروعي" → basket «مشروعي» → "ابدأ مشروعك".
- The answers and the picks survive leaving the site and closing the tab.
- "ابدأ مشروعك" from the basket goes back into the project, at its next unfinished step (normally 5 ابعثلنا), with the picks attached. It never starts from zero.
- The send step shows and sends everything: answers + estimate + picks + contact.
- The admin request file shows all of it.

**C. Login kept.** Log in with "keep me signed in" ticked, close the browser, reopen: the header and the person's space must show them signed in.

**D. Phone menu broken.** 6 of 8 tile icons show as broken images, and thin outline lines cross the whole menu (owner's screenshot).

**E. Home page: the second section is our partners.** Partner cards with photo or logo, trade and city, linking to the partners page. Only FATISKA is real; the others stay marked as examples.

**Who does what, in this order:**

| Agent | Order |
|---|---|
| 1 public | D (menu) → C (login, read and fix the code now, prove it on a production build when the database is up) → B, app side (the loop, the data saved on the request) → E (home partners section) → then the side-by-side pass |
| 2 spaces | A on every page already built (partner Today, requests, catalogue), then keep building with A applied from the start |
| 3 admin core | A on the kit and the frame first (agent 4 inherits them; tell the manager when it's done so it gets merged), then B's admin side (`demandes/[id]` shows answers + estimate + picks, reading the shape agent 1 writes in its log), then continue |
| 4 admin areas | A on screens 1–2 in its own CSS now; merge v4/base when the manager says the compact kit is in; continue |

## Owner's order F, 07/12 late (typed in agent 3's chat, confirmed by the manager): "10 or 100 times easier"

The owner's words: "even the admin… i want much much much simpler user experience… 10 or 100 time easier to manage, less text, less button, less options over all and less pages, something super compact… i need a big change… my problem is the overwhelming feeling that i get when i use them". It covers EVERY space: admin, client workflow, architect, partners. A on its own is not enough; this asks for a real cut.

**The rules (agent 3 refines them with its admin proposal; the manager keeps this list the single source):**
- **F1, one screen = one job.** One gold button per screen. At most 2 quiet links next to it; everything else goes behind «⋯».
- **F2, no reading.** No intro paragraphs, no hints, no kickers, no help text under fields (errors only). Labels of 3 words or fewer. A number beats a sentence.
- **F3, fewer pages.** Each object (request, project, partner, piece, lead) has ONE page. Create, edit, delete and details open in a sheet over the page or list, never as a new page. At most 5 doors per space.
- **F4, fewer options.** Sensible defaults are pre-chosen. A form shows only the 3–5 fields needed now; the rest go behind «المزيد». Filters: one search plus at most 4 chips.
- **F5, measure, don't claim.** For every screen you redo, write before → after in your log: pages, buttons, words on the first screen, form fields, and taps to finish the main task. The target is at least half of each.
- **F6, show before you rebuild.** First send the manager your radical proposal: MOCK shots of your 2 most-used screens, before and after, plus the F5 counts. The manager puts all four tracks on one page for the owner, and the owner says go. Until then, finish your current A/B work.
- Still true: fold or hide, never delete. Every removal goes on the owner checklist.

**Who proposes what:**
- agent 3: the admin frame + Today + projects;
- agent 4: partners board + catalogue;
- agent 2: client space + partner/architect Today and requests;
- agent 1: the visitor's path from home to «ابعثلنا», counting steps and taps.

## Folders, branches, ports

| Agent | Folder (git worktree) | Branch | Dev server |
|---|---|---|---|
| manager | `C:\Users\Med Saief Allah\Desktop\allabina-v4\base` | `v4/base` | 3310 |
| 1 public pages | `C:\Users\Med Saief Allah\Desktop\allabina-v4\1-public` | `v4/1-public` | 3311 |
| 2 client / partner / team tasks | `C:\Users\Med Saief Allah\Desktop\allabina-v4\2-espaces` | `v4/2-espaces` | 3312 |
| 3 admin frame + speed + clients/projects/worksite | `C:\Users\Med Saief Allah\Desktop\allabina-v4\3-admin-core` | `v4/3-admin-core` | 3313 |
| 4 admin partners/catalogue/money/settings | `C:\Users\Med Saief Allah\Desktop\allabina-v4\4-admin-areas` | `v4/4-admin-areas` | 3314 |

- **Your chat's folder.** If your chat opened somewhere else (for example `allabina desing`), move it into your folder with the change-directory tool (`mcp__ccd_directory__change_directory`). Until your turn ends, use absolute paths.
  - Never write in `allabina desing`: it publishes itself to a public GitHub repo.
  - Never write in `Desktop\allabina-app` either: it's the owner's clean copy of `v1`.
- **Dev server.** Run it with the `.claude/launch.json` entry that has your port (`v4-1-public` … `v4-4-admin-areas`). If your chat still lives in `allabina desing`, use the entry with the same name in that folder's launch file.
- **Getting the others' work.** When the manager says so, run `git merge v4/base` in your folder. That's how you receive the others' work (for example the admin kit). Never merge another agent's branch directly.

## Questions go to the manager, not the owner

The owner asked the manager to answer the agents. Send any question about coordination, files, ownership or technical choices to the manager with SendMessage (the «صفحة اللبنة» chat in `allabina desing`).

Only the owner's own decisions go to the user: money, real data, removing a feature, design taste.

**Never leave anyone waiting.** Send owner-level questions to the manager too. The manager decides them, or bundles them, so you don't block. The rule while simplifying:
- fold or hide, never delete;
- never change rights or stored data;
- list every proposed removal under **"Owner checklist: remove?"** in your log; the owner ticks the whole list once, at review.

## Your files (everything else is read only for you)

**Agent 1, public pages:**
- every route under `app/[locale]/` that is not `admin`, `citoyen`, `fournisseur` or `tache`, including `connexion`, `inscription`, `projet`, `offres`, `application`, `professionnels`, `interdit` and `[...introuvable]`
- `styles/ds/*`, `styles/ds-b*`, `styles/ds-extra.css`
- `components/ds/**`, `lib/ds/**`, `components/PublicHeader.tsx`, `components/SiteFooter.tsx`
- the email templates
- `lib/i18n/v4/public.ts`

**Agent 2, spaces:**
- `app/[locale]/citoyen/**`, `app/[locale]/fournisseur/**`, `app/[locale]/tache/**`
- `components/Shell.tsx` (after agent 3's change only the client and partner spaces use it)
- `components/client/**`, and new files under `components/espaces/**`
- `styles/v4/espaces.css`, `lib/i18n/v4/espaces.ts`

**Agent 3, admin core:**
- `app/[locale]/admin/layout.tsx`, `app/[locale]/admin/page.tsx`, `app/[locale]/admin/loading.tsx`
- these sections: `projets`, `demandes`, `citoyens`, `devis`, `consultations`, `metres`, `missions`, `montage`, `suivi`, `kashf`, `chantiers`
- `components/admin/**` except `components/admin/areas/**`
- `lib/admin-nav.ts`, `lib/auth.ts`, `lib/actions/auth.ts`, `lib/rbac.ts`, `lib/today-queue.ts`, `middleware.ts`, `next.config.mjs`
- `lib/admin-doors.ts` and `components/AdminDoors.tsx`: delete them once nothing imports them
  - `lib/today-queue.ts` counts pending suppliers twice (found by agent 4).
- `styles/v4/admin.css`, `lib/i18n/v4/admin.ts`

**Agent 4, admin areas:**
- these sections, with their `loading.tsx` files: `fournisseurs`, `prestataires`, `candidatures`, `prospection`, `reponses`, `offres`, `packs`, `abonnements`, `publicite`, `publications`, `choix`, `categories`, `materiaux`, `lots`, `postes`, `prix`, `prix-marche`, `tarifs`, `unites`, `hasiba`, `lbina`, `modeles`, `simulateur`, `finances`, `factures`, `depenses`, `achats`, `commandes`, `emails`, `sms`, `notifications`, `utilisateurs`, `compte`, `journal`, `corbeille`, `outils`
- `components/admin/areas/**`. Server-only queries and actions may live here too, each starting with `import 'server-only'`.
- `styles/v4/admin-areas.css`, `lib/i18n/v4/adminAreas.ts`

**The manager only:**
- `lib/i18n/ar.ts`, `lib/i18n/fr.ts`, `lib/i18n/index.ts`
- `app/[locale]/layout.tsx`, `app/globals.css`, `components/ui*`
- `lib/actions/**` and `lib/*-queries.ts`: they are shared, so add new functions in new files inside your own area instead of changing these
- `package.json`, `supabase/config.toml`, `docs/PLAN.md`, `scripts/check-access.mjs`, this file
  - For check-access: put the new rows your redirects need in your log, and the manager adds them.

If you need any of these changed, write it under "Needs from other tracks" in your log and tell the user. Don't edit.

## Texts and styles

- **New texts** go only in your own `lib/i18n/v4/<track>.ts` (Arabic object, then the French object with the same keys). Read them as `dict.v4public`, `dict.v4espaces`, `dict.v4admin` or `dict.v4adminAreas`.
  - Existing texts in `ar.ts` / `fr.ts` can be read, never edited.
  - If an old text is wrong for your new page, make a new key in your file.
- **New styles** go only in your `styles/v4/<track>.css`. It is already imported in your layouts. Agent 1 keeps using `styles/ds*`.

## Logs

Your log is `docs/v4/<your folder>.md`, with the sections Plan / Done / Next / Migrations / Needs / Ask the owner. Commit it with your work. The manager reads all four.

## Database and test accounts

- **Status (07/12 evening):** this PC has no Docker yet, so there is no local database. The manager is setting it up (WSL + Docker Desktop + `npm run db:start`) and will message you when it's ready.
- **Until then:** do the parts that don't need a database: inventory, plan, code, `npx tsc --noEmit`, `npx vitest run` on your files.
- **Never point at the live database** to get around this.
- **When it's ready:**
  - run `node scripts/env-local.mjs` in your folder; it writes your `.env.local` from the local database;
  - sign in with the quick-login buttons on `localhost` (test accounts in `docs/PLAN.md` «التشغيل»: `direction@`, `admin@`, `technique@`, `achats@`, `finance@`, `ingenieur@`, `commercial@`, `chefprojet@`, `chantier@`, `architecte@`, `fournisseur@`, `cabinet@`, `banque@labina.test`, citizens `29 000 001` / `29 000 002`).
- **Migrations:** one shared local database, so additive only.
  - Name them `supabase/migrations/2027MMDDHHMMSS_v4_<track>_<what>.sql`, with a timestamp later than every existing file.
  - List each one in your log.

## Client space batch 1 (`feature/espaces`)

That work lives on the owner's other computer and is not on GitHub yet. Agent 2: start with the partner space and the team tasks, and do the client space last. The manager will merge `feature/espaces` into `v4/base` as soon as it's pushed, and tell you.
