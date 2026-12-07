# Agent 4, admin partners / catalogue / money / messages / settings

Branch `v4/4-admin-areas` · port 3314 · my files: the 36 sections listed in `TRACKS.md`, `components/admin/areas/**`, `styles/v4/admin-areas.css`, `lib/i18n/v4/adminAreas.ts`.

## Plan

### The map in one look

**57 pages → 17 screens (30 %).** 2 of the 17 are print documents. The other 40 addresses stay alive as thin redirects to a tab or an open sheet, because notifications stored in the database, emails, the Friday cron and the Today list point at them.

| # | Screen (URL kept) | Replaces | Door |
|---|---|---|---|
| 1 | **Partners board** `/admin/fournisseurs` | fournisseurs, prospection, abonnements, candidatures, prestataires, prospection/import, choix (queue) | Partners & showcase |
| 2 | **Partner file** `/admin/fournisseurs/[id]` = `/admin/prospection/[ref]` (one component, two URLs) | fournisseurs/[id], fournisseurs/[id]/email, prospection/[ref] | Partners & showcase |
| 3 | **Pitch** `/admin/prospection/presentation` (full screen, now records "pack shown") | prospection/presentation | Partners & showcase |
| 4 | **Partners weekly report** `/admin/prospection/rapport` | rapport, ouverture | Partners & showcase → more |
| 5 | **Showcase** `/admin/publications`: posts · ads · models · listings | publications, publicite, modeles, modeles/[id], offres, offres/[id] | Partners & showcase |
| 6 | **Money** `/admin/finances`: this month · packs & banners · invoices · project money | finances, factures, depenses, packs, packs/factures/[id] | Money |
| 7 | Invoice document `/admin/factures/[id]` (print) | factures/[id] | Money |
| 8 | **Purchases** `/admin/achats`: my next steps · requests · orders | achats | Money |
| 9 | **Purchase file** `/admin/achats/[id]` = `/admin/commandes/[id]` (one file, step strip request → validate → order → receive → invoice → pay) | achats/[id], commandes/[id] | Money |
| 10 | Purchase order document `/admin/commandes/[id]/imprimer` (print) | commandes/[id]/imprimer | Money |
| 11 | **Catalogue & prices** `/admin/materiaux`: to handle · materials · price lists · calculators · settings | materiaux, materiaux/nouveau, prix, prix-marche ×3, postes ×2, tarifs, lots, categories, unites, choix (categories), simulateur, hasiba, lbina | Catalogue & prices |
| 12 | **Material card** `/admin/materiaux/[id]` (blocks fold into tabs) | materiaux/[id] | Catalogue & prices |
| 13 | **Team** `/admin/utilisateurs` (a person's rights open in a sheet) | utilisateurs, utilisateurs/[id] | Settings |
| 14 | **Settings** `/admin/outils`: log · trash · sending | outils, journal, corbeille ×3, emails, sms | Settings |
| 15 | **My account** `/admin/compte` (URL fixed: temporary-password gate) | compte | under the user's name |
| 16 | **Notifications** `/admin/notifications` (the bell's "see all") | notifications | bell |
| 17 | **Client answers** `/admin/reponses`, until agent 3 folds it into the Files door | reponses | Files (agent 3) |

### Rules for every screen

- **One main action per screen**, in the kit's page header. Everything else is a row action, a sheet or "more".
- **Side trips open in the sheet**: log a call, invite, email, subscribe, approve, reject, mark paid, new material, edit a row, purge.
  - Deep links open the list with the sheet already open: `?open=<id>` (and `?sheet=<kind>`).
  - So `modeles/[id]`, `offres/[id]`, `utilisateurs/[id]`, `corbeille/[id]` and the email page become redirects.
- **Tabs come from the URL** (`?tab=`), and only the active tab is rendered and queried.
- **Lists:** 50 per page, compact rows, inline actions, filter chips in one row.
- **Amounts:** every dinar amount keeps its amount in words (`.ds-words`). Tables use the compact form.
- **Photos lead.** Partner logos and work photos on the board and on file headers, material photos in the catalogue, ad images in the showcase, post previews. Icons only from `public/ds`.
- **Budget:** at most 1500 DOM elements and 120 KB of data per page.
- **Texts:** derja + French in `lib/i18n/v4/adminAreas.ts`. New queries and actions go in new files under `components/admin/areas/**` (shared `lib/*-queries.ts` and `lib/actions/**` stay untouched).
- **Permissions are not changed by this track.** Every screen keeps the same `requireStaff(…, perm)` gates. A tab or button that needs a right the person doesn't have is not shown, rather than shown disabled.

### 1. Partners as one flow (most used: prospection daily, fournisseurs and abonnements daily to weekly)

**The 5 steps**, computed from data that exists today (one new additive view, see Migrations):

| Step | From the CRM (`partner_prospects.stage`) | From the company (`suppliers`, subscriptions, `pack_invoices`) |
|---|---|---|
| 1 candidate | new, qualified | signed up, `pending`, no pack asked |
| 2 contacted | contacted, meeting | n/a |
| 3 pack shown | agreed, invited, or the new `pack_shown_at` is set | `requested_pack` set, request waiting |
| 4 paying | review (signed up through the invite) | request approved, invoice `issued`, not paid |
| 5 live | active | supplier `active` + running subscription (free pack shows "live · free") |
| exits chip | postponed, refused | rejected, suspended, cancelled, ended |

- Renewal ("ends in ≤ 30 days") is a flag on live partners, not a 6th step.
- The step is computed, never typed. This also fixes 2 bugs found in the audit:
  - the CRM stage `active` never moved when the company was activated;
  - pending companies are counted twice on Today.

**Screen 1, Partners board** (`/admin/fournisseurs`)
- **Top: "to handle" strip**, one tile each with its count and photo; a tile opens a filtered list or the item's sheet:
  - pack requests;
  - overdue next steps (today invisible);
  - partner articles to publish (the `choix` queue);
  - craftsmen applications.
- **Then the 5 steps as tabs**, with counts. Each row shows:
  - logo, name, trade, region;
  - the 5-step strip with the current step lit;
  - next step and its date, owner.
- **Main action:** "Add a company". It opens a sheet with the duplicate check and creates the CRM card. The separate "add supplier" form goes.
- **More:**
  - import (sheet);
  - bulk-assign an owner (select mode);
  - weekly report;
  - labs & inspection offices (today's `prestataires`, a compact list with edit in a sheet).
- **Badge** = pack requests + overdue next steps + articles + applications.

**Screen 2, Partner file** (`fournisseurs/[id]`, and `prospection/[ref]` renders the same component)
- **Header:** logo/photos, name, phone and WhatsApp, the 5-step strip.
- **One main button that changes with the step:**
  - Log a call (1, 2)
  - Show the pack (2): opens the pitch, which records it
  - Invite (3)
  - Approve the pack (3): the request's existing one-click approve, which activates, subscribes and invoices
  - Mark paid (4)
  - nothing at 5, only "renew" when it ends
- **Below, 3 short blocks:**
  - one contact log, merging `partner_followups` and `partner_prospect_contacts` in one timeline (read both, write to the matching one);
  - pack and invoices;
  - what they sell (articles, products).
- **Sheets:** contact, stage/next step, invite, email (today a separate page), subscribe, reject, cancel subscription.
- **More:**
  - identity
  - branches
  - categories/regions (24 checkboxes)
  - perk and map pin
  - directory entry
  - price history
  - price requests
  - emails sent

**Screen 3, Pitch**
- Stays full screen (shared with `/tache/commercial`).
- New: a "this is the pack I showed" button on each pack, which writes `pack_shown_*` and moves the step.

**Screen 4, Partners weekly report**
- The Friday report; launch readiness (`ouverture`) becomes its first section.
- The URL is kept because the Friday cron emails it.

**Redirects:**

| Old | New |
|---|---|
| `prospection` | `fournisseurs` with the same filters |
| `abonnements` | `fournisseurs?todo=packs` |
| `candidatures` | `fournisseurs?todo=applications` |
| `prestataires` | `fournisseurs?more=labs` |
| `prospection/import` | `?sheet=import` |
| `prospection/ouverture` | `rapport#ouverture` |
| `fournisseurs/[id]/email` | `fournisseurs/[id]?sheet=email` |

### 2. Money (finances is the door's home; achats daily)

**Screen 6, Money** (`/admin/finances`)
- **Tiles:** collected this month (pack invoices by `paid_on`), invoiced this month, still due, active ads (live, not test).
- **Tab "Packs & banners"** (default):
  - running subscriptions joined with their invoice;
  - banners and live ads in one table: partner, pack or space, end date, invoice state.
  - Clicking a row opens the invoice in a sheet: print, mark paid, cancel with a reason.
- **Tab "Invoices":** today's `factures` list as filters (state, month, search) + the CSV export. The 20-column CSV, the `FAC-YYYY-NNNNN` numbering and the withholding rule are kept exactly.
- **Tab "Project money"** (`budgets.read`):
  - open projects' budget / committed / paid;
  - the expense ledger (today's `depenses`), with a month filter;
  - "add a direct expense" in a sheet.
- **More:** pack prices and pack settings (today's 527-line `packs` page), split into 3 sheets: packs · billing details · emails & launch offer.
- **Redirects:**
  - `factures` → `?tab=invoices`
  - `depenses` → `?tab=projects`
  - `packs` → `?sheet=packs`
  - `packs/factures/[id]` stays a redirect

**Screen 7, Invoice document** (`factures/[id]`): unchanged as a printable legal document. Its actions also live in the Money sheet.

**Screen 8, Purchases** (`/admin/achats`)
- **"My next steps" first**, filtered by the person's rights:
  - goods requests and transports to decide (`#besoins` and `#transports` anchors kept);
  - requests to validate;
  - orders to receive;
  - supplier invoices to pay.
- **Then tabs:** Requests · Orders, 50 per page.
- **Main action:** "New request".

**Screen 9, Purchase file** (`achats/[id]`; `commandes/[id]` opens the same file at its order step)
- **Step strip:** request → validate → order → receive → invoice → pay.
- Only the current step's form is open. Quotes, catalogue prices and documents fold behind "more".
- Delivery, supplier invoice and payment are recorded in sheets. Supplier invoices stay append-only and payments cancel-only.

**Screen 10, Purchase order document:** unchanged.

### 3. Catalogue & prices: one door, 5 tabs (screen 11, `/admin/materiaux`)

1. **To handle** (badge):
   - supplier price offers;
   - materials waiting for approval;
   - materials with no reference price.
   - Each row opens a sheet: approve or refuse an offer **and** make it the reference price in the same step (today that needs 2 pages), or approve or refuse a material.
2. **Materials:** the photo list with a "reference" filter (replaces the `prix-marche` reference table). "New material" opens in a sheet.
3. **Price lists:** 3 switchable views, edits in sheets:
   - work items, with the per-m² amounts (`nisab`) as extra columns;
   - labour & equipment rates;
   - public `/prix` rows.
4. **Calculators:** `simulateur`, `hasiba`, `lbina` as 3 views sharing one "published / closed" strip and one test box. Reset to defaults goes behind more.
5. **Settings:** categories, units and conversions, lots, choice categories (moved from `choix`). All edits in sheets.

**Screen 12, Material card** (`materiaux/[id]`)
- Kept, since notifications link to it.
- The 12 stacked blocks become tabs: card · prices & offers · sellers · documents.

**Redirects:**
- `prix` → `?tab=todo`
- `prix-marche`, `postes`, `postes/nisab`, `tarifs` → `?tab=prices&list=…`
- `categories`, `unites`, `lots` → `?tab=settings&s=…`
- `simulateur`, `hasiba`, `lbina` → `?tab=calc&c=…`
- `materiaux/nouveau` → `?sheet=new`
- `prix-marche/[id]` and `nouveau` → the sheet

**Also:**
- The `lots` usage count stops loading every `estimate_items` row: a grouped count instead.
- Who sees what is unchanged:
  - 4 roles see catalogue settings read-only today;
  - the Settings tab hides for them, since there is nothing they can do there.

### 4. Messages & showcase (screen 5, `/admin/publications`)

- **Posts** (default, daily for admins):
  - tabs review · queue · published · refused;
  - "accounts" moves to more.
  - Previews are lazy, one image per card.
- **Ads:**
  - requests list (new / contacted / closed) with status + note inline;
  - live ads with their photo, show/hide.
  - "New ad" and "space price" open in sheets.
- **Models:**
  - architects' proposals to publish or refuse (badge);
  - the published models.
  - A model opens in a sheet (`modeles/[id]` → `?tab=models&open=<id>`).
  - The 7 home-page counters that sat on `modeles` move to more.
- **Listings** (`offres`, hidden from the public today): behind more, until the owner decides.
- **Emails and SMS are settings, not daily messages:** they go to Settings → Sending (super_admin only, like today). The email on/off switch and team email move there from pack settings.
- **Notifications:** the bell is agent 3's. The page stays as the compact "see all" list (screen 16).
- **Client answers** (`reponses`) are about clients, not partners: they belong in the Files door. Until agent 3 takes them into `suivi`, I keep a compact list (screen 17).

### 5. Settings

**Screen 13, Team** (`/admin/utilisateurs`)
- One row per member: photo/initials, name, role chip, "adjusted" tag, status.
- **A row opens the person's sheet:**
  - role presets: one tap = exactly that role;
  - the 10 permission groups as on / partial / off, with a group opening only to tick its rights;
  - an **Exceptions** list (+added / −removed, each with ×);
  - "back to role";
  - sites they belong to;
  - suspend / remove.
- **Main action:** "Add member". It opens a sheet: phone lookup first, email + password as an option inside it.
- **More:** the role matrix (12 roles × 78 rights), and the 8 task presets.
- `utilisateurs/[id]` → `?open=<id>`. The `name="grant"` boxes stay inside a form, so `check:access` keeps passing.

**Screen 14, Settings** (`/admin/outils`)
- **Log:** `audit_logs` with filters (who, what, when), 50 per page, links to the record.
- **Trash:** one list with a type chip (projects · clients · requests).
  - Restore is a row action.
  - Purge opens a sheet that shows what will go before the final confirm.
  - `corbeille/[id]` and `corbeille/projet/[id]` → `?tab=trash&purge=…`
- **Sending:** emails + SMS (super_admin).
- Today's "tools" link list goes, because the new menu lists the doors directly. Its search box moves to the menu, if agent 3 wants it.

**Screen 15, My account:** unchanged URL and gate. Opened from the user's name in the header.

### Each common job in 3 clicks or fewer

| Job | Clicks |
|---|---|
| Approve a pack request | Partners (1) → "pack requests" tile, row's Approve (2) → confirm in sheet (3) |
| Log a call with a prospect | Partners (1) → the company (2) → Log a call, save in sheet (3) |
| Mark a pack invoice paid | Money (1) → the row, sheet opens (2) → Mark paid (3) |
| Decide a supplier price and make it the reference | Catalogue (1) → To handle row (2) → "Approve + reference" (3) |
| Approve and schedule a post | Showcase (1) → post (2) → Approve & schedule (3) |
| Validate a purchase request | Money → Purchases (1) → "My next steps" row (2) → Validate (3) |
| Change a member's role | Settings → Team (1) → row (2) → role chip, save (3) |
| Restore something from the trash | Settings (1) → Trash (2) → Restore (3) |

### What each test account should see (checked on every screen before commit)

| Account | Partners & showcase | Money | Catalogue & prices | Settings |
|---|---|---|---|---|
| `admin@` (admin) | everything; can act | everything | everything | log + account (no team, sending or trash: super_admin rights) |
| `finance@` (resp_financier) | partners read-only; showcase: models read-only | project money (acts), purchases (validate, goods, transports), invoices read-only | read-only, no calculators | log + account |
| `achats@` (resp_achats) | partners: acts on everything; no showcase | invoices (mark paid), pack settings, purchases (request, order, receive), project money read-only | to handle (decides prices), materials read, price lists read | account |
| `commercial@` (agent_commercial) | partners read-only (CRM view); showcase: models and listings (acts), ads read-only | invoices tile read-only | materials read, no prices | account |

`direction@` (super_admin) is also checked once per screen, since team, sending and trash are only theirs.

### Order of building (after "kit is in v4/base" and `git merge v4/base`)

1. **Partners:** view + board + partner file + pitch record + redirects.
2. **Money:** finances home + invoice sheet, then purchases + purchase file.
3. **Catalogue & prices:** the door, then the material card.
4. **Showcase & messages:** publications hub, notifications list, client answers.
5. **Settings:** team + rights sheet, settings hub, account.

**After each screen:**
- 1366 and 375 px, ar and fr, signed in as the 4 accounts;
- `npx tsc --noEmit` plus the related tests (31 test files touch my sections; I update each one to the new behaviour, I never delete one);
- commit.

## Inventory (audit of 07/12, read only, on `v1`)

Who: **all 7** = super_admin, admin, resp_financier, resp_technique, ingenieur, resp_achats, agent_commercial. **P3** = super_admin, admin, resp_achats (all partner write rights). **SA** = super_admin. Use is a guess from nav badges, notifications that link in, Today items and `PLAN.md`.

### Partners (11 pages)
| Route | For | Opens / acts | Use | Wrong today |
|---|---|---|---|---|
| fournisseurs | approval queue + list of companies | all 7 / P3 | weekly | add form duplicates the CRM; no badge |
| fournisseurs/[id] | one company: status, identity, pack, invoices, scope, products, prices, emails | all 7 / P3 | daily–weekly (most-linked page) | 9 stacked cards; subscribe and email leave the page; a second contact log |
| fournisseurs/[id]/email | write an email | P3 | rare | a page for a sheet |
| prestataires | soil labs and inspection offices (not partners) | all 7 / SA, A, resp_technique | rare (5 rows) | every row an open form; belongs to projects |
| candidatures | craftsmen applications | all 7 / P3 | weekly (badge, email) | not part of the partner flow; no search |
| prospection | partner CRM: 10 stages, filters, week tiles | all 7 / P3 | **daily** (500 + 50 target) | 6 rows of controls before the first company; overdue steps never reach Today |
| prospection/[ref] | one prospect: log, stage, script, invite, checklist, card | all 7 / P3 | **daily** | 10 cards; duplicates fournisseurs/[id] |
| prospection/import | CSV import | P3 | rare | a page for a sheet |
| prospection/ouverture | launch readiness + goals | all 7 | rare | repeats rapport |
| prospection/presentation | pitch deck + pack offers | all 7 | weekly | records nothing |
| prospection/rapport | Friday report (cron emails it) | all 7 | weekly | repeats the week tiles |

### Packs, ads, showcase (8 pages)
| Route | For | Opens / acts | Use | Wrong today |
|---|---|---|---|---|
| packs | pack setup + 16-field settings + last 30 emails | all 7 / P3 | rare | 4 header buttons; billing, email and pricing mixed |
| packs/factures/[id] | redirect for old links | n/a | n/a | n/a |
| abonnements | pack requests, follow-up, running subscriptions | all 7 / P3 | daily–weekly (badge, Today, notification) | long scroll; note form repeated on every row |
| publicite | ad requests, ads, space prices | all 7 / P3 | weekly | 3 long cards; ads carry no amount |
| publications | social posts: review, queue, published, refused, accounts | SA, A | **daily** (first in nav) | heavy cards; accounts tab mixed with work |
| reponses | clients' answers to price offers | citizens.read / SA, A | daily for sales | belongs to client files; same list on 3 other pages |
| offres | housing listings (hidden from the public) | citizens.read / SA, A, commercial | unused | n/a |
| offres/[id] | one listing | same | unused | n/a |

### Catalogue & prices (19 pages)
| Route | For | Opens / acts | Use | Wrong today |
|---|---|---|---|---|
| materiaux | material list with reference/indicative price | all 7 / SA, A, RT | daily–weekly (Today) | pending queue hidden behind a filter |
| materiaux/[id] | full material card, 12 blocks | all 7 / various | daily–weekly (notification) | 576 lines of scrolling |
| materiaux/nouveau | one form | SA, A, RT | rare | a page for a sheet |
| prix | supplier offers to decide | 6 (not commercial) / P3 | daily–weekly (badge) | can't make an offer the reference here |
| prix-marche ×3 | public `/prix` rows + reference table | SA, A, RT, achats | rare | 3 pages for ~19 rows |
| postes | work-item price library | 6 / SA, A, RT | monthly | n/a |
| postes/nisab | per-m² amounts per item | SA, A, RT | monthly | same list again on another page |
| tarifs | day rates per trade/region, equipment | 6 / SA, A, RT | rare (2 real rates) | overlaps postes |
| lots | the 14 work lots | all 7 / SA, A, RT | rare | loads every estimate line to count |
| categories | material category tree | all 7 / SA, A, RT | rare | read-only for 4 roles |
| unites | units and conversions | all 7 / SA, A, RT | rare | per-material list repeats the card |
| choix | partner articles to publish + choice categories | all 7 / P3 | weekly (badge) | queue belongs with partners |
| simulateur | settings of `/commencer` | SA, A, RT | rare | 3 calculators, 3 switches |
| hasiba | settings of the construction calculator, own price list | SA, A, RT | rare | a 3rd price source |
| lbina | settings of "brick by brick" | SA, A, RT | rare | same |
| modeles | house models + architects' proposals | SA, A, RF, RT, commercial / SA, A, commercial | weekly (badge) | 7 home-page counters inside |
| modeles/[id] | one model | same | weekly (notification) | a page for a sheet |

### Money (8 pages + CSV route)
| Route | For | Opens / acts | Use | Wrong today |
|---|---|---|---|---|
| finances | door home: budget tiles, pack invoices due, links | any staff | daily glance | no income, no ads, no packs; links card repeats the menu |
| factures | partner pack invoices only | all 7 / P3 (mark paid) | weekly + monthly CSV | 8 tiles, 9 wide columns |
| factures/[id] | printable invoice + mark paid / cancel | all 7 / P3 | weekly | keep as document |
| depenses | project expense ledger | 6 / SA, A, RF (direct expense) | rare | no month filter; big form |
| achats | purchase inbox: goods, transports, requests, orders | 6 / per step | **daily** (badge, notifications) | 2 tables of 200 rows, no "my next step" |
| achats/[id] | one request: 8 cards | 6 / per step | **daily** | 688 lines; quotes and prices overlap |
| commandes/[id] | one order: lines, deliveries, invoices, payments | 6 / per step | weekly | second half of achats/[id] |
| commandes/[id]/imprimer | printed order | 6 | weekly | keep as document |

### Messages (3 pages)
| Route | For | Opens / acts | Use |
|---|---|---|---|
| emails | sending status, sender per role, last 40 | SA | rare |
| sms | login-by-code settings, counts, last 40 (each SMS costs) | SA | rare |
| notifications | the person's own inbox behind the bell | any staff | daily via the bell |

### Settings (8 pages)
| Route | For | Opens / acts | Use | Wrong today |
|---|---|---|---|---|
| utilisateurs | team, add member, role matrix (~850 boxes) | SA | rare (4 active staff) | 3 permission screens, 2 add-member flows |
| utilisateurs/[id] | one person's 78 rights | SA | rare | role can't be changed here; buttons twice |
| compte | name, email, password | all staff incl. field; the temporary-password gate | rare but forced | a menu slot for one form |
| journal | last 150 audit rows | SA, A, RF | rare | no filter, no paging, no links |
| corbeille | deleted projects, clients, requests | SA | rare (test clean-up) | no limit on queries |
| corbeille/[id] | purge a client (confirm) | SA | rare | a page for a confirm |
| corbeille/projet/[id] | purge a project (confirm) | SA | rare | same |
| outils | the "tools" door: search + 4 link groups | any staff | weekly | repeats the menu and recomputes its 15 badges |

## Coverage

From base `docs/v4/PAGES.md` (57 rows). "Skeleton" = a `loading.tsx` shaped like the screen (`components/admin/areas/Skeletons.tsx`: board, file, money, tabs, list, form, doc), so every click answers at once.

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/admin/abonnements` | todo | Skeleton. Pack requests are now on the board (`?todo=packs`) and approved in the partner file; the page stays until Money (screen 6) takes its renewals list and the reminder e-mails, so no step is lost. |  |
| `/admin/achats/[id]` | todo | Skeleton. |  |
| `/admin/achats` | todo | Skeleton. |  |
| `/admin/candidatures` | redirect | → `/admin/fournisseurs?todo=applications` after the session check; `statut` → `etat` (status chips); each application decided in a sheet (`?open=<id>`). | `forwardHref` tested; check:access rows below. |
| `/admin/categories` | todo | Skeleton. |  |
| `/admin/choix` | todo | Skeleton. |  |
| `/admin/commandes/[id]/imprimer` | todo | Skeleton. |  |
| `/admin/commandes/[id]` | todo | Skeleton. |  |
| `/admin/compte` | todo | Skeleton. |  |
| `/admin/corbeille/[id]` | todo | Skeleton. |  |
| `/admin/corbeille` | todo | Skeleton. |  |
| `/admin/corbeille/projet/[id]` | todo | Skeleton. |  |
| `/admin/depenses` | todo | Skeleton. |  |
| `/admin/emails` | todo | Skeleton. |  |
| `/admin/factures/[id]` | todo | Skeleton. |  |
| `/admin/factures` | todo | Skeleton. |  |
| `/admin/finances` | todo | Skeleton. |  |
| `/admin/fournisseurs/[id]/email` | todo | Skeleton. Kept as its own page for now: it is the compose screen shared with the client file (`DirectEmailPage`); the partner file opens it from "more". |  |
| `/admin/fournisseurs/[id]` | unverified | Screen 2, the partner file (same screen as `prospection/[ref]`): head with the step's one main action, the 5-step strip, 3 blocks (what happened, pack & invoices, what it sells), daily sheets (call with the script, stage, invite, approve the pack), 13 rare sections as `?open=` sheets, account controls (verify, suspend, refuse with reason) in "more". Skeleton. | No local DB yet. tsc clean; 2872 tests green; `tests/v4-admin-areas-file.test.ts` (18): both addresses, same door, same back link, card-only and account-only cases. |
| `/admin/fournisseurs` | unverified | Screen 1, the Partners board: CRM + approval queue + pack requests + applications in one list; tabs = the 5 steps (+ out of the flow); 4 "to handle" tiles (pack requests, late, no contact 7 days, applications); search; Filters sheet (stage, trade, governorate, owner, source); bulk assign; "add a company" sheet; "a partner with an account, directly" and pitch/report/opening/import/articles/labs behind "more". Skeleton. | No local DB yet. tsc clean; 2854 tests green; `tests/v4-admin-areas-board.test.ts` (15) runs the board rules on rows. |
| `/admin/hasiba` | todo | Skeleton. |  |
| `/admin/journal` | todo | Skeleton. |  |
| `/admin/lbina` | todo | Skeleton. |  |
| `/admin/lots` | todo | Skeleton. |  |
| `/admin/materiaux/[id]` | todo | Skeleton. |  |
| `/admin/materiaux/nouveau` | todo | Skeleton. |  |
| `/admin/materiaux` | todo | Skeleton. |  |
| `/admin/modeles/[id]` | todo | Skeleton. |  |
| `/admin/modeles` | todo | Skeleton. |  |
| `/admin/notifications` | todo | Skeleton. |  |
| `/admin/offres/[id]` | todo | Skeleton. |  |
| `/admin/offres` | todo | Skeleton. |  |
| `/admin/outils` | todo | Skeleton. |  |
| `/admin/packs/factures/[id]` | todo | Skeleton. |  |
| `/admin/packs` | todo | Skeleton. |  |
| `/admin/postes/nisab` | todo | Skeleton. |  |
| `/admin/postes` | todo | Skeleton. |  |
| `/admin/prestataires` | todo | Skeleton. |  |
| `/admin/prix-marche/[id]` | todo | Skeleton. |  |
| `/admin/prix-marche/nouveau` | todo | Skeleton. |  |
| `/admin/prix-marche` | todo | Skeleton. |  |
| `/admin/prix` | todo | Skeleton. |  |
| `/admin/prospection/[ref]` | unverified | The CRM card's address of the partner file (screen 2): same component, the CRM's actions come back here. Skeleton. | Same as `fournisseurs/[id]`. |
| `/admin/prospection/import` | todo | Skeleton. |  |
| `/admin/prospection/ouverture` | todo | Skeleton. |  |
| `/admin/prospection` | redirect | → `/admin/fournisseurs` after the session check; keeps groupe, moi, categorie, wilaya, responsable, source, statut, ok/err; `retard=1` → `todo=late`; `p` → `page`. Week numbers live in the Friday report. | `forwardHref` tested; check:access rows below. |
| `/admin/prospection/presentation` | todo | Skeleton. |  |
| `/admin/prospection/rapport` | todo | Skeleton. |  |
| `/admin/publications` | todo | Skeleton. |  |
| `/admin/publicite` | todo | Skeleton. |  |
| `/admin/reponses` | todo | Skeleton. |  |
| `/admin/simulateur` | todo | Skeleton. |  |
| `/admin/sms` | todo | Skeleton. |  |
| `/admin/tarifs` | todo | Skeleton. |  |
| `/admin/unites` | todo | Skeleton. |  |
| `/admin/utilisateurs/[id]` | todo | Skeleton. |  |
| `/admin/utilisateurs` | todo | Skeleton. |  |

### check:access rows (for the manager to add)

Redirected pages answer staff with a 307 after the session check, so `check-access.mjs` reads `→ <path>` for staff; outsiders keep `forbidden` / `login`.

```js
// helper next to ALL_STAFF / only():
const to = (path) => Object.fromEntries(STAFF.map((s) => [s, `→ ${path}`]))
// replace the two rows (181, 179):
['/ar/admin/prospection', { ...to('/ar/admin/fournisseurs'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
['/ar/admin/candidatures', { ...to('/ar/admin/fournisseurs'), fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }],
// new: the board's views
['/ar/admin/fournisseurs?todo=applications', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
['/ar/admin/fournisseurs?todo=packs', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
['/ar/admin/fournisseurs?groupe=architectes&statut=meeting', { ...ALL_STAFF, fournisseur: 'forbidden', anonyme: 'login' }],
```

## Done

- 07/12: audit of the 57 pages, the map above, the menu proposal below. Map approved by the manager for the owner.
- 07/12: the partner flow's rules, before the kit:
  - `components/admin/areas/partners/flow.ts`: `partnerFlowOf()` gives step 1–5 or exit, `waiting` (pack request / invoice), `visible`, `free`, `renewal`. The 10 CRM stages map onto the 5 steps, with no data change.
  - Migration `20270402100004` (written, **not applied**: no local database yet): `pack_shown_*` on the CRM card + view `v4_partner_flow`.
  - `tests/v4-admin-areas-flow.test.ts`: 23 tests, including SQL ↔ TS parity of the stage map, additive-only, and closed to the public key. `tsc` clean.
- 07/12 (after `git merge v4/base`): skeletons on all 57 routes; **screen 1, the Partners board** (`/admin/fournisseurs`, unverified: no DB yet); `prospection` and `candidatures` now redirect to it. Nothing the old lists did is lost:
  - CRM list: groups, "mine", late, search, its 4 filters + stage (Filters sheet), bulk assign (same action, same `back`), add a company, 50 a page, newest first (same import order). The week's numbers: the Friday report ("more").
  - Approval queue: pending accounts are step 1–3 with "pack requested: <pack>" and "e-mail not confirmed"; rejected / suspended are under "out of the flow". "New supplier" form: "more" → "a partner with an account, directly" (`suppliers.file`).
  - Applications: `?todo=applications`, status chips, the decision in a sheet.
  - Moved test assertions (same checks, new files): confirmation-email, droits-fins, partenaires-refus, crm, crm-semaine, prospects, vitesse (the logo goes through `fileImage`). New: `tests/v4-admin-areas-board.test.ts`.
- 07/12: **screen 2, the partner file** (unverified: no DB yet). `fournisseurs/[id]` and `prospection/[ref]` both render `components/admin/areas/partners/PartnerFile.tsx`; it reads the card from the account or the account from the card, so a card alone, an account alone, or both read the same way. Nothing the two old pages did is lost:
  - CRM card: stage + next step, call log (last 4, all in "more"), attempts counter, call script (now on top of the call sheet), invitation (link, copy, WhatsApp, e-mail), referrer, likely doubles, card form, branches, directory, link to an account, quotes (see and ask).
  - Account: status / verified / e-mail pills, verify, activate, suspend, refuse with reason, details form, perk + map pin, categories and zones, products, price history, e-mails, leads count, branches, the pack card (subscribe, notes, subscriptions, cancel), and the pack approval (same form as the requests list).
  - The main action follows the step: call → invite → approve the pack / open the account → invoice paid → renew; out of the flow → its way back.
  - Moved test assertions (same checks, new files): confirmation-email, crm, crm-devis, crm-semaine, devis-direct, droits-fins, fourou, missions, parrainage, partenaires-refus, prospects, shuraka, textes-fr. New: `tests/v4-admin-areas-file.test.ts`.

## Next

**NEXT after restart:** `git merge v4/base`, then fix the Partners board width at 375 and 320 (the manager's review of `MOCK-partners-board-375.png`):
1. find why the page is wider than 375 (`document.documentElement.scrollWidth` must be 375 on the page alone); the chips scroll inside their own row, the search row and the 4 tiles fit, also at 320;
2. a list card ≤ 96px tall on the phone: name, type, one status line, the lead;
3. "select all" (bulk) behind "⋯";
4. re-shoot board, file (card) and file (account) at 375 and 1366, ar and fr, inside the real frame (top bar and bottom bar): on the local DB when the manager says "database ready", else the mock tool in `shots/4-admin-areas/_mock-tools/` (copy the test into `tests/`, run `npx vitest run --config <that folder>/vitest.mock.config.mjs` with `MOCK_OUT` set, delete it after; never commit it). Write each shot's `scrollWidth` and DOM count here.
Then screen 3.

- 07/12 night, after the compact kit (`git merge v4/base`, ecb754c): the board's search is the kit's `Search` (keeps every filter), the Filters button beside it; `admin-areas.css` phone block moved to the kit's breakpoint (< 1024px) with its numbers (padding 8/10, gaps 6); the door-name kickers are gone. Mock render at 375 (no DB, sample rows): board 373 elements, file card 167, file account 109.
- Screen 3, the pitch: record "pack shown" (`pack_shown_*`, the migration's columns) from the pitch, so a card moves to step 3 when the pack is shown.
- Screen 6, Money: its packs & banners table takes the abonnements renewals list and reminder e-mails; then `abonnements` → redirect.
- Then Purchases, Catalogue, Showcase & messages, Settings.
- When the local database is up: apply `20270402100004` locally, check the view against the seed (step counts per tab), then screenshots at 375 / 1366 for every unverified screen, DOM and KB, 4 roles.

## Migrations (local only)

- `20270402100004_v4_4_admin_areas_partner_flow.sql`: **written, not applied yet** (no local database). Apply locally once the manager's Docker database is up.
  - `partner_prospects.pack_shown_code` (→ `packs.code`; packs are keyed by code, not id), `pack_shown_at`, `pack_shown_by`, all nullable, with a pair check. PLAN.md already planned "the pack shown to the prospect".
  - View `v4_partner_flow` (`security_invoker`, revoked from anon/authenticated): one row per company (CRM card and/or account) with `flow_n` / `flow_step` or `flow_exit`, `waiting`, `visible`, `free`, `renewal_on`, owner and next step, plus `email_unconfirmed`, `coverage` and `source` (the old lists' flag and filters). The board reads every row once, renders 50.
  - Additive only.
- Maybe an index for the log filters (`audit_logs (created_at desc, actor)`), if it measures slow.

## Needs from other tracks

**Agent 3: the menu (`lib/admin-nav.ts`, `lib/admin-doors.ts`).** My proposal for how my sections fit the doors, following PLAN's A-series ("partners and showcase one door; packs and ads under money"):

| Door | Home | Inside (from my sections) | Door badge |
|---|---|---|---|
| Partners & showcase | `/admin/fournisseurs` | partners board, partner files, pitch, weekly report, showcase (`/admin/publications`) | pack requests + overdue next steps + articles + applications + posts to do + ad requests + model proposals |
| Money | `/admin/finances` | money (packs, banners, invoices, project money), purchases `/admin/achats` | purchases waiting (today's achats badge) + invoices due |
| Catalogue & prices | `/admin/materiaux` | everything in tab form | prices to decide + materials pending |
| Settings (in "more" or under the user's name, not a door) | `/admin/outils` | team, log, trash, sending; my account | none |

- `reponses` belongs to the Files door; `notifications` to the bell; `prestataires` (labs & offices) is reached from the Partners board's more, and could also be linked from the project file.
- All old segments (`prospection`, `abonnements`, `candidatures`, `prestataires`, `packs`, `factures`, `depenses`, `commandes`, `prix`, `prix-marche`, `postes`, `tarifs`, `lots`, `categories`, `unites`, `choix`, `simulateur`, `hasiba`, `lbina`, `modeles`, `offres`, `publicite`, `emails`, `sms`, `journal`, `corbeille`, `utilisateurs`) must map to the right door, so the door stays lit after a redirect lands.
- Which doors each role sees: Partners & showcase for anyone with `suppliers.read` or `media.publish`; Money for `budgets.read`, `purchases.read` or `suppliers.invoices`; Catalogue for `catalog.read` or `prices.read`.
- PLAN says "team under finance". I read "team" there as team payments (Saturday's pay line, agent 3's). I put staff accounts in Settings. Agent 3 / owner: say if you read it differently.

**Agent 3: the admin kit.** Beyond the list in the brief, my screens need:
- URL-driven tabs (`?tab=`) that render only the active tab, server side;
- a sheet that can be **open on first render** from the URL (`?open=` / `?sheet=`) and closes by dropping the param, so deep links from notifications land on an open sheet;
- a row "select mode" for bulk actions (bulk-assign an owner);
- a small step-strip component, unless the kit has one: I'll build `components/admin/areas/FlowStrip` and agent 3 can lift it.

**Manager** (answered 07/12):
- `scripts/check-access.mjs` is the manager's. I keep the exact new rows for my redirects in this log (section "check:access rows", added as each redirect lands), and the manager adds them when merging.
- `lib/today-queue.ts` goes to agent 3, who owns Today. The manager passed on the double count of pending suppliers (lines ~111 and 116, plus `countPackFollowup`). I don't edit it.
- Confirmed: my server-only queries and actions live under `components/admin/areas/**`, each starting with `import 'server-only'`. Shared `lib/*-queries.ts` and `lib/actions/**` stay untouched.

**Agent 2:** none so far. `/tache/commercial` reuses the pitch component; I keep its props unchanged.

## Ask the owner

**Decided by the manager for the owner (07/12).** The rule: simplify by folding or hiding; never delete, never change rights or data. Every removal waits in the checklist below, which the owner ticks at review.

| # | Question | Decision now |
|---|---|---|
| 1–2 | Rights for `commercial@` (log calls, move stages) and `finance@` (mark pack invoices paid) | No change: today's role matrix stays. Checklist. |
| 3 | Ad income | "Live ads × space list price", labelled **estimated**. No new table. |
| 4 | Live on the free pack | Keep today's behaviour. Checklist. |
| 5 | CRM stages | The UI shows the 5 steps + exits; the 10 stored stages map onto them. No data change. |
| 6–7 | Housing listings (`offres`), banner slogan, `bandeau` space | Off the menu and the main screens; routes and data kept. I keep them reachable from a "more" item, so nothing the team might still use is lost. Checklist. |
| 8 | Two calculators, hasiba's own price list | Keep both; hasiba keeps its list. Checklist: should hasiba read catalogue prices? |
| 9–10 | `tarifs`, `prix-marche` reference table, `unites` per-material conversions | Folded into catalogue tabs, behind "more" when rare. Checklist. |
| 11 | Team | Presets + exceptions first; the full matrix in an "advanced" sheet; email + password creation behind "more"; the 8 task presets kept. Checklist. |
| 12 | Expenses page, `ouverture` | Expenses become a Money tab; `ouverture` goes behind "more" (in the weekly report). Checklist. |

New owner-level questions go to the manager first, who decides them the same way or bundles them for the owner.

### Owner checklist: remove?

Nothing below is removed. Each item is already hidden or folded, and waits for the owner's tick at review.

- [ ] Give `agent_commercial` the CRM rights (`suppliers.followup`: log a call, move a stage, invite)?
- [ ] Give `resp_financier` the right to mark pack invoices paid (`suppliers.invoices`)?
- [ ] Should "live" need a paid invoice (today the free pack goes live at once)?
- [ ] Remove the housing listings (`offres`, hidden from the public since PLAN §12.1)?
- [ ] Remove the banner slogan approval (strip hidden; its notification lands on nothing) and the `bandeau` ad space?
- [ ] Should hasiba read the catalogue's reference prices instead of its own list?
- [ ] Remove the day rates per trade (`tarifs`: 2 real rates, work items already carry labour prices)?
- [ ] Remove the `prix-marche` reference table (it repeats the materials list with a filter)?
- [ ] Remove the per-material conversions list in `unites` (it repeats the material card)?
- [ ] Remove the full role matrix (12 roles × 78 rights) once presets + exceptions prove enough?
- [ ] Remove "email + password" member creation (phone lookup covers it)?
- [ ] Remove the 8 task presets on a person's rights?
- [ ] Remove the standalone expenses view (now a Money tab) and the links card on Money?
- [ ] Remove `ouverture` (launch readiness) after launch?
- [ ] Merge the stored CRM stages qualified / meeting / review into the 5 steps in the data too?
