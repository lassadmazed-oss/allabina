# Agent 1, public pages

Branch `v4/1-public`, port 3311. New texts in `lib/i18n/v4/public.ts` (`dict.v4public`), new public styles in `styles/ds*`.

**NEXT:** the order F proposal is sent (section below), waiting for the owner's go. The icon sprite is out of the page (home 1404 → 1051 elements, «Side-by-side pass»). Now page by page against the design twins at 375 and 1366: list each difference, fix, re-shoot (choix / partenaires / modeles ≤120 KB; connexion `kept` only if it truly matches). Then the leftovers: /partenaires?zone caching, premium architects showing 0 projects, emails in the new style. When the manager says «database ready»: shoot the real home with real partners, the priced /projet, and fill the `unverified` rows.

## Plan

### Inventory (07/12/2026)

**A. Pages with no twin in the design folder.** Batch 6 (07/12) re-dressed them with classes borrowed from other designed pages
(the legal hero, `ct-way` cards, the wizard hero). They read as the old pages in new paint: icon-only, text-heavy, no photos,
several equal buttons.

| Route | What it is for | Who | What's wrong today |
|---|---|---|---|
| `/projet` | the visitor's project: what they picked in the catalogue, priced, then "send it" (sign up) | visitor without an account | wizard hero + long recap; the total and the one action ("send it to us") are not the obvious thing; no photo of the house or the pieces |
| `/projet/[token]` | read-only share link of a client's board ("he and his wife pick together") | family of a client | same block as above; nothing says "this is someone's choice, start your own" |
| `/offres` | housing offers for sale | visitor | **hidden** (`HOUSING_OFFERS_VISIBLE = false`, owner 21/11). Rebuilt light, stays hidden |
| `/application` | install the app (ads land here) | visitor from Facebook/Instagram ads | 3 icon cards + 2 instruction cards + help box; the install button is not the first thing on a phone |
| `/professionnels` | a craftsman sends their profile to the team (not a pack, not public) | tradesmen, drivers | long legal-style page, form far down, ~320 lines |
| `/interdit` | "this door is not yours" | anyone who hits a closed space | icon tile on dotted ground; fine but bare |
| `[...introuvable]` + `not-found.tsx` | 404 | anyone | same as above; no way forward except home |

**B. Designed pages (ported from `allabina desing`).** To compare side by side at 1366/375, ar/fr, once the local database runs.

| Group | Routes | Twin |
|---|---|---|
| Client path | `/`, `commencer`, `simulateur` (+ `consultation`, `imprimer`), `choix` (+ `[ref]`, `[ref]/devis`), `modeles` (+ `[slug]`) | index, commencer, simulateur, choix, catalogue, devis, modeles |
| Partners | `partenaires` (+ `[ref]`), `architectes` (+ `f`), `annuaire`, `packs` (+ `m/[audience]`), `pro`, `publicite` | partenaires, partenaire, architectes, architecte, annuaire, packs, pro, publicite |
| Understand | `methodes` (+ `[code]`), `etapes`, `prix`, `brique-par-brique`, `financement`, `comment-ca-marche`, `presentation`, `realisations` (+ `[slug]`) | methodes, methode-bloc/-traditionnel, etapes, prix, brique-par-brique, financement, comment-ca-marche, presentation, realisations, realisation |
| Account & legal | `connexion`, `contact`, `conditions`, `confidentialite` (+ the auth screens used by `citoyen/inscription`, `fournisseur/inscription`: `components/ds/auth`) | connexion, inscription, contact, conditions, confidentialite |

Known leftovers (`docs/PLAN.md`, 07/12):
1. `connexion`: "keep me signed in on this device" was dropped from the port because the session always stays. The design has it.
2. Home page ~3300 DOM elements (budget 1500).
3. `choix` (catalogue), `partenaires`, `modeles` ~210 KB (budget 120 KB).
4. `/partenaires?zone=…` is rendered on every request.
5. Architects in the supplier `premium` pack show 0 projects.
6. Notification emails: old layout, no amount in words.

**C. Emails.** `lib/email-templates.ts` (layout + partner/pack/team mails) and `lib/notify-email-text.ts` / `lib/weekly-email.ts`
(notification text). All kinds in `EMAIL_KINDS`.

### New structure (the rules I apply to every no-twin page)

- One photo-led hero (real photo from `public/ds/images/px`), one title, one line, **one main button**. Secondary things go in a
  "more" row or a sheet.
- Compact cards: 2 per row on phones, 4 on desktop, each with a photo or a 3D icon from `public/ds/icons/ai`.
- Amounts: big number + `.ds-words` under it.
- Server components; the only client code is what already exists (install prompt, account hint, sheet runtime).
- New shared bits go in `components/ds/v4/*`, their CSS in `styles/ds-v4.css`, texts in `dict.v4public`.

Per page:
- **404 / interdit**: one screen, photo on the side (desktop) or top (phone), title, one main button (home or "my space" in the
  browser), and 4 quick doors (start a project, catalogue, partners, contact) as photo tiles.
- **application**: phone-first: the install button is the hero's main action (Android: install / APK; iPhone: the 3 Safari steps in
  a sheet). Benefits become 4 photo tiles. Help = one line with the phone.
- **professionnels**: hero with a worksite photo and the 3 steps inline; the form right under it, short (required fields first,
  "more about you" folded). Same action, same field names.
- **projet**: a "your house" card with the model photo, the total in big with words, the pieces as compact photo rows grouped by
  category, and one sticky action "send it to us". Empty state = photo tiles of catalogue categories.
- **projet/[token]**: same board, read-only, with the owner's name and one action "start your own project".
- **offres**: rebuilt with the same card as `modeles`, stays hidden.

### Order

1. `connexion` keep-me-signed-in (small, visible, no database needed to code).
2. 404 + interdit (seen from every broken link).
3. `projet` + `projet/[token]` (client path).
4. `application` (ads land there), then `professionnels`, then `offres`.
5. Speed: home DOM, catalogue/partners/models weight, `/partenaires?zone` cache, premium architects.
6. Emails.
7. Side-by-side pass on every designed page (needs the local database), fix what's off, then the measurement table and
   `warm:pages` on a local production build.

## Coverage

Copied from `docs/v4/PAGES.md` (manager, 07/12 evening). Status: todo / kept / wip / done / redirect / blocked / unverified.
Shots: `C:\Users\Med Saief Allah\Desktop\allabina-v4\shots\1-public` (`<page>-<lang>-<width>.png`; design twins in `design`).
Element counts include header and footer, on the dev server. KB is measured on a production build (pending).

| Route | Status | What changed | Proof |
|---|---|---|---|
| `/` (home) | unverified | Order F: hero = title + gold «احسب داري» + quiet «مشروع آخر»; the question line, contract sentence, «تعرّف على فريقنا» and badges folded into a band before «فريقنا». «شركاؤنا»: 2nd section = the design's #shuraka (real published partners only, /partenaires order, 8 desktop / 6 phone); cards reveal and lift, solid «كلّ الشركاء», join banner with a gold button (owner via agent 4, 08/12) | F shots pending; earlier sample shots `home-shuraka/`; needs the database for real cards and photo KB |
| `/[...introuvable]` | done | Door screen: photo + 404 mark, one button, 4 door tiles; icon sheet loads lazily | introuvable-ar-375/1366, introuvable-fr-375; 182 el; only the expected 404 status |
| `/annuaire` | todo | | |
| `/application` | done | Photo hero, one install button that knows the phone, 4 photo cards, 2 step cards, help line | application-ar-375/1366, application-fr-375/1366; 874 el; 0 console errors; no overflow |
| `/architectes/f/[key]` | todo | | |
| `/architectes/filtre` | todo | | |
| `/architectes` | todo | | |
| `/brique-par-brique` | todo | | |
| `/choix/[ref]/devis` | todo | | |
| `/choix/[ref]/devis/suite` | todo | | |
| `/choix/[ref]` | todo | | |
| `/choix/f/[key]` | todo | | |
| `/choix/filtre` | todo | | |
| `/choix` | unverified | Side-by-side 08/12: shell matches choix.html; chips, cards and basket are data. Closed loop (07/12): «ابدأ مشروعك» in «مشروعي» (picks, no house yet) opens the start of the estimate; picks stay | |
| `/commencer/f/[key]` | todo | | |
| `/commencer/filtre` | todo | | |
| `/commencer/maison` | unverified | New (order F): one-screen calculator, the estimate (total, words, finish level) and the «ابعثلنا» sheet (name, phone, governorate; no password); 13 other questions behind «المزيد»; bare = resumes an unfinished project | shots pending; needs the database for figures and the send |
| `/commencer` | todo | Layout not rebuilt yet. Closed loop (07/12): its wizard answers now last 30 days in the browser. Order F: the 7-kind chooser behind «مشروع آخر» (`?nouveau=1`); the header goes to `/commencer/maison` | |
| `/commencer/suite` | unverified (citizen cases) | New (closed loop): «ابدأ مشروعك» for someone with a project goes to the next unfinished step (`lib/ds/journey-resume.ts`); nothing to resume = the normal start | needs the database, and agent 3's middleware line (Needs) |
| `/comment-ca-marche` | todo | | |
| `/conditions` | todo | | |
| `/confidentialite` | todo | | |
| `/connexion` | kept | Keep me signed in added; sign-in sets the header's «has account» hint itself (unverified: needs the database). Side-by-side 08/12: matches connexion.html at 375 and 1366; back link named on phones. «ادخل بكود SMS» card shows only with SMS codes on (unverified) | side/app-connexion-ar-375/1366, -fr-375 vs side/design-connexion-375/1366; 0 errors, 0 overflow |
| `/contact` | todo | | |
| `/etapes` | todo | | |
| `/financement` | todo | | |
| `/interdit` | done | Door screen: structure photo + shield, one button, contact link | interdit-ar-375/1366; 128 el; 0 errors |
| `/methodes/[code]` | todo | | |
| `/methodes` | todo | | |
| `/modeles/[slug]` | todo | | |
| `/modeles` | unverified | Side-by-side 08/12: shell matches modeles.html (hero, list, CTA); every other section is data | side/app-modeles vs side/design-modeles-375 |
| `/modeles/s/[band]` | todo | | |
| `/offres` | todo | | |
| `/packs/m/[audience]` | todo | | |
| `/packs` | todo | | |
| `/ (home)` | todo | | |
| `/partenaires/[ref]` | todo | | |
| `/partenaires/f/[key]` | todo | | |
| `/partenaires/filtre` | todo | | |
| `/partenaires` | unverified | Side-by-side 08/12: shell matches partenaires.html; cards and map are data. Weight suspect: `hay` carries each full presentation | side/app-partenaires vs side/design-partenaires |
| `/presentation` | todo | | |
| `/prix` | todo | | |
| `/pro` | todo | | |
| `/professionnels` | done | Photo hero, one CTA, trades as a 15-chip picker, optional fields folded | professionnels-ar-375/1366; 976 el; 0 errors; no overflow |
| `/projet/[token]` | unverified | Same new board, read only: house photo, owner, total in words, one button «start mine too» | needs a shared token (database) |
| `/projet` | unverified | Rebuilt: photo hero with the house line, big total in words, one button; picks as photo cards (2/4 per row) with remove/change; open families as doors; «how it adds up» + closing card; sticky total bar on phones. Empty state: hero + catalogue button + family doors | projet-empty-ar-375/1366, projet-empty-fr-375 (real route, no DB: empty state); projet-sample-ar-375/1366, projet-sample-fr-1366 (sample data, temporary route, not committed); 865 el; 0 errors; no overflow. Sticky bar: `projet-scroll/` (viewport shots while scrolling, ar and fr 375: every card fully visible at some point, the bar back in the flow at the end) |
| `/publicite` | todo | | |
| `/realisations/[slug]` | todo | | |
| `/realisations` | todo | | |
| `/simulateur/consultation` | todo | | |
| `/simulateur/imprimer` | todo | | |
| `/simulateur/k/[kind]` | todo | | |
| `/simulateur` | todo | Layout not rebuilt yet. Closed loop (07/12): answers last 30 days; «another kind / another project» links always start fresh | |
| `/simulateur/r/[key]` | todo | | |

## Done

- **Keep me signed in (`connexion`)**: the design's checkbox is back, checked by default. Unchecked: the session cookies are
  rewritten as browser-session cookies (gone when the browser closes) and a `labina-short` marker is set.
  `lib/ds/login-action.ts` wraps the unchanged `loginAction`; pure helpers in `lib/ds/remember.ts`; test `tests/v4-public.test.ts`.
  Two source tests updated to the wrapper (`auth-mazed`, `ds-b4`). Not yet clicked through: needs the local database.
- **V4 kit** (`components/ds/v4/kit.tsx`, `photos.ts`, `styles/ds-v4.css`): `Photo` (avif + webp from `public/ds/images`),
  `PhotoTile` / `TileGrid` (the home page's project-card language, compact: 2 per row on phones, 4 on desktop), `doorTiles`
  (start, models, catalogue, partners) and `DoorScreen` (photo on one side on desktop, a photo band on phones).
- **404** (`not-found.tsx` → `components/ds/v4/NotFoundV4.tsx`, still loaded only when a page is really missing): construction
  photo with «404» and the gold mark, one main button (home, or "my space" when signed in), "contact us" as a link, and the 4
  door tiles for visitors. 174 elements. Checked at 1100 and 375 px, ar and fr, no horizontal scroll.
- **Proof tool** (07/12, outside git): `shoot.mjs` in my scratchpad drives headless Chrome (throwaway profile): full-page PNG,
  element count, console errors, horizontal overflow, document size. Shots go to `allabina-v4/shots/1-public/`, design
  twins to `shots/1-public/design/` (from the read-only design folder, file URLs).
- **interdit**: same door screen (structure photo, shield), one button (my space / sign in), contact link. Checked ar/fr.
- `lib/ds/runtime.ts`: `$` / `$$` accept a missing parent instead of throwing (a missing section stopped every animation).
- **application**: phone first. Dark photo hero (finished villa) under the see-through header, with **one** button that knows
  the phone (`components/ds/v4/InstallV4.tsx`): Android = APK download, iPhone = jump to the Safari steps, desktop = the install
  prompt when Chrome offers it, inside Facebook/Instagram = "copy the link", installed = "installed". Then 4 photo cards
  (what's inside), the 2 step cards with your phone first, and one help line with the phone number. Same texts and same APK.
  Checked at 1366 and 375 (Android emulation picks the APK), no horizontal scroll; 874 elements with header and footer.
- **professionnels**: photo hero (engineer and worker over a plan), one button down to the form, the 3 steps in one line.
  The trades **are** the picker now: 15 chips with 3D icons (radio `craft`) instead of a dropdown, "other" opens its field
  (CSS `:has`). Required first (trade, name, phone, what you do), the rest folded under "more about you" (still submitted).
  Same field names, same action, same anti-spam. Link to `/pro` for companies. Checked ar 375 and fr 1366, no overflow,
  ~970 elements with header and footer.
- **projet + projet/[token]** (`components/ds/v4/BoardV4.tsx`, old `components/ds/b6/DsBoard.tsx` removed): one job, «what my house
  costs with my choices, and send it». Photo hero by house type (villa, house, flat, shop), the house in one line with «edit»,
  the grand total big in yellow with its words, and **one** button («create my account and continue», same `next` as before).
  Picks are photo cards (partner cover, family chip, amount + words, unit price + words, remove ×, «change»): 2 per row on
  phones, 3 on tablets, 4 on desktop. Families not chosen yet are small doors to `/choix?categorie=…`. «How it adds up»: base
  (structure, finishing works) + choices = total, per m², the colour bar, tax note and disclaimer; on desktop the closing card
  with the same button sits next to it; on phones a sticky bar keeps the total and the button. Empty: same hero with «open the
  catalogue» and the family doors. Same redirects (citizen → own board, SMS gate before any computing), same flash, same
  staff note, same unpick action. Shared link: same board read only, owner's name, architect link, one button to `/commencer`.
  No more `start.css` / `wizard.css` on these pages. Checked with sample data (temporary route) at 375 and 1366; the real
  route shows its empty state without the database. `unverified` until real boards are opened.
- The old `components/NotFoundView.tsx` / `components/NotFoundDs.tsx` are no longer used (not my files to delete: manager).
- **Phone menu (owner's order D, 07/12 night)**, commit bff061c: the tile icons in the menu sheet were lazy images inside a
  grid track. A lazy image that has not loaded yet has no size, and `.ic3d {width:100%;height:100%}` cannot resolve in an auto
  track, so Chrome drew the 300×300 broken-image box with its border: the «broken icons and lines». The menu icons are now
  `eager` (`components/PublicHeader.tsx`) and `.mm-ic` / `.mm-dot` are blocks (`styles/ds-extra.css`), so even an icon that
  fails stays 40 px. Proof at 375, ar and fr, after a fresh load, after navigating, and with an icon forced to fail:
  `shots/1-public/menu/`.
- **Staying signed in (owner's order C, 07/12 night)**: read the whole path (login form → `lib/ds/login-action.ts` →
  `loginAction` → middleware → `lib/auth.ts getSession` → header `components/HeaderAccount.tsx` → `/api/session`). What holds:
  the session cookie is written for 400 days by `@supabase/ssr` (login and every refresh in the middleware); the box is checked
  by default and its fields reach the server; unchecked = browser-session cookies, and agent 3's middleware keeps them that way
  on refresh (d703fee); `getSession` never deletes cookies (a failed check only answers «not signed in» for that request).
  **Found and fixed**: the public pages are cached and the header learns the account in the browser only when the readable
  hint `labina-hint` is there. The middleware sets it on the request *after* sign-in, but the page the sign-in sends you to is
  fetched by Next internally and its `Set-Cookie` is thrown away (`set-cookie` is in `actionsForbiddenHeaders`,
  `next/dist/server/app-render/action-handler.js`, Next 15.5.29). So right after signing in, a cached page showed «sign in»
  and «sign up». Now the sign-in itself sets the hint, with the middleware's exact options (30 days, or browser-session when
  unchecked): `hintOptions` in `lib/ds/remember.ts`, test in `tests/v4-public.test.ts` (it also pins the middleware's options so
  the two cannot drift). **Unverified**: the click-through on a production build (checked → close the browser → reopen →
  still in, header shows the name; then unchecked → out) waits for the local database. What the code cannot show is under
  «Ask the owner» (production auth settings) and «Needs» (other sign-in paths).

- **Closed loop, app side (owner's order B, 07/12 night)**. Map below («Closed loop: where each piece lands»). Fixed in my files:
  1. **Answers survive closing the tab.** Both wizards (`SimWizard`: house estimate; `PlanWizard`: quote on plan) kept their
     answers in `sessionStorage`, which the browser wipes when the tab closes. Now `localStorage` through
     `lib/ds/wizard-memory.ts` (stored with the time, forgotten after 30 days like the project and basket cookies; «start
     again» clears it). Test `tests/v4-wizard-memory.test.ts`.
  2. **«ابدأ مشروعك» resumes.** New `app/[locale]/commencer/suite` (dynamic, noindex) + pure `resumeTarget` in
     `lib/ds/journey-resume.ts`: citizen with a draft board and a confirmed house → step 5 «ابعثلنا» with the board
     (`?travaux=construction&projet=1`, picks attached); shop board, board with picks but a suggested house, or a carried
     estimate → «مشروعي» in their space; visitor with a carried house or picks → `/projet` (house, total, picks, one button);
     nothing → the normal start. It works the moment agent 3 adds one middleware line (Needs). Every link that means «another
     kind / another project / work out my house» now carries `?nouveau=1`, so it can never bounce back: simulator step bar
     «1 مشروعك», «نوع آخر», «مشروع آخر»; `/projet` «احسب دارك»; the catalogue's «ابدأ مشروعك» when no house is known.
     One old pinned link in `tests/parcours-unique.test.ts` updated to `startNew`.
  3. **No restart at step 5.** `/projet` sent a visitor with a worked-out house but no picks to `nouvelle?projet=1`. The sign-up
     only opens a board when there are picks (`adoptVisitorBasket`), so step 5 found no board and asked type and area again.
     Now the same rule as the catalogue: picks → the board path; house without picks → step 5 with the house in the URL
     (`sendQuery`), estimate recomputed there.
  Same for the on-plan wizard: its step «مشروعك» and «مشروع آخر» now go to `/commencer?nouveau=1`.
  Tests: `tests/v4-public.test.ts` (resume rules, the links, the `/projet` rule, no `sessionStorage` in the wizards). Full
  suite 2870/2870, `tsc` clean. Two pinned links in `tests/parcours-unique.test.ts` updated to `startNew`.
  **Proven without the database** (dev server, 07/12): `/ar/commencer/suite` with no cookie → 200, the normal start; with a
  carried house (`labina-projet`) → 307 `/ar/projet`; `/fr/commencer/suite` with only picks (`labina-panier`) → 307
  `/fr/projet`; a broken carry cookie → 200, the normal start; `noindex, nofollow`; `/ar/commencer?nouveau=1` → 200. On-plan
  wizard (`/ar/commencer?type=immeuble`): typed a city, closed the tab, opened a new tab (empty `sessionStorage`): the city
  field came back from `localStorage` (`{at, v}`), no console errors. **Unverified** until the database: the citizen cases of
  the resume page, the house wizard (the simulator shows its «closed» screen without the database), and walking the loop
  end to end, reading each row.

- **Home «شركاؤنا» (order E, 07/12).** The design's 2nd section (#shuraka, `partners-home.css` ported by hand with
  `:where(.ds)` on every rule, `styles/ds/partners-home.css`) right after the hero, `components/ds/home/HomeShuraka.tsx`:
  photo, logo on the photo's edge, name (latin names: first word big, like the design), trade with its 3D icon, city;
  featured = yellow border + «شريك مميّز». Card → `/partenaires/<ref>`, «كلّ الشركاء» → `/partenaires`, «عندك شركة؟» → `/pro`.
  Who shows (`lib/ds/home-partners.ts`, pure): published partners from the same cached directory as `/partenaires`
  (`publicDirectory`, no extra query when `/partenaires` is warm), never a name ending «(مثال)»; order featured → paying
  (`is_free === false`, higher pack first) → newest (the ref number, `frn-0032` > `frn-0025`, refs are sequential).
  Photo = the partner's cover, else the first catalogue piece with a photo (like `/partenaires`); a free partner without
  any photo is left out; a featured or paying one stays with its trade icon in the photo's place (the banner pack promises
  «شعارك بين شركاء اللَّبنة»). Count = the admin's `partners_count` (0 = no section), capped at 8; 7th and 8th hidden on
  phones; fewer than 4 → the real ones + the «عندك شركة؟» card, else a «عندك شركة؟» link under the grid.
  The old logo strip (`HomePartnersDs`, under the team) is folded in: removed with its carousel script (`lib/ds/runtime.ts`)
  and its CSS (`styles/ds-extra.css`); the home no longer reads `publicHasBanks` (the design's lead names no banks).
  Photos: `/api/files` srcset with `sizes` = the real card width (`SHURAKA_SIZES`: 50vw−23 / 50vw−36 / 25vw−26 / 284px).
  Texts: `v4public.home` (ar, fr as the manager wrote them; trades from `t.partners.trades`).
  Note: with more than 8 paying partners, the home shows the first 8 by the order above; the others stay on `/partenaires`.
  The owner's 24/11 rule «partners after the team» is replaced by this newer order; «واجهة الشركاء» (pieces) stays under the team.
  Tests: new `tests/v4-home-partners.test.ts`; updated `accueil`, `accueil-equipe` (order), `partenaires-nombre`,
  `sans-banniere`, `audit-0612` (home has no bank wording now), `textes-fr`, `vitesse` (the home's one Promise.all).
  Full suite 2960/2960 (220 files), `tsc` clean.
  **Proof without the database** (temporary sample route with 8 local photos, deleted before the commit), shots in
  `shots/1-public/home-shuraka/`: `shuraka-sample-ar|fr-375|1366` (8 cards desktop, 6 phone, featured first),
  `shuraka-few-ar-375|1366` (2 cards + the join card), `shuraka-zero-fr-375` (join card only), `shuraka-icon-ar-*` (a paying
  partner without a photo), `home-ar-375|1366` (the real home: no database → the join card only). All 200, 0 console errors,
  0 overflow. Side by side with the design shots (`pn/shuraka-1366.jpg`, `-375.jpg`): same grid, card, logo, badge, head
  and «كلّ الشركاء» placement; the app has no «مثال» badges by order. DOM: sample 1045 (375) / 1085 (1366) with 8 cards;
  real home 1406 / 1446 with the join card only, so with 8 cards about 1550: **over the 1500 bar, to cut in the
  side-by-side pass**. Links clicked in the browser: «كلّ الشركاء» → `/ar/partenaires` (200), «عندك شركة؟» → `/ar/pro`
  (200), the featured card → `/fr/partenaires/frn-0032`; every card href read from the page (ar and fr, 8 each) is
  `/partenaires/<ref>`. Partner pages answer 500 without the database (the page throws on a failed read, by design).
  **Unverified**: real cards, real photo widths and KB (needs the database).

- **Resume proven on the dev server (08/12, manager's step b).** The middleware line (agent 3, ff47cb4) rewrites
  `/commencer` to `/commencer/suite`; the suite page then sends the visitor on. Read from the response (headers + body), not
  the status alone (`scratchpad/resume.sh`):

  | Case | Result |
  | --- | --- |
  | `/ar/commencer` + basket cookie (`labina-panier`) | rewrite → `/ar/commencer/suite` (`x-middleware-rewrite`), body = the suite page (`noindex`), which answers 307 → `/ar/projet` |
  | `/ar/commencer` + carry cookie (`labina-projet`) | same: rewrite → suite → 307 `/ar/projet`; fr: 307 `/fr/projet` |
  | `/ar/commencer`, no cookie | 200, no rewrite, the cached start page (`index, follow`), h1 «تحبّ تبني، تكمّل ولا تجدّد؟» |
  | `/ar/commencer?nouveau=1` + basket | 200, no rewrite, the fresh start page (`index, follow`) |
  | `/ar/commencer?utm_source=x` + basket | rewrite → `/ar/commencer/suite?utm_source=x` → 307 `/ar/projet` |
  | extra: broken basket cookie | rewrite → suite, nothing to resume → the normal start rendered by the suite page (`noindex`), 200 |

  Shots: `resume-carry-ar|fr-375|1366` (lands on `/ar|fr/projet`), `resume-empty-ar|fr-375|1366` (the start page from the
  suite). 0 console errors, 0 overflow; DOM 806/808 (projet), 931 (start).
  **Bug found by the shots, fixed:** a visitor who worked out a house but picked nothing landed on `/projet` showing
  «مازلت ما اخترت شي» (the empty catalogue screen), the house forgotten, no send button. So the B rule «house without
  picks → step 5 with the house» was unreachable. Now `/projet` shows the board when a house was carried, even with no
  picks (house line, total, «أنشئ حسابي وكمّل» → step 5 with the house in the URL, «كيفاش تتحسب»), and `BoardV4` hides the
  empty «اختياراتي» list (the categories still to choose stay). Also: a hero that is the last section was covered by the
  footer's −40px top (phone, empty state): it now keeps 80px (96px desktop) at the bottom. Totals read 0 without the
  database (no prices): **unverified** until then. Test in `tests/v4-public.test.ts`.
- **Start month (manager's step c, 08/12).** `lib/ds/plan-start.ts`: the on-plan wizard's «وقتاش تحبّ تبدا؟» → `wanted_start=YYYY-MM`
  in the «ابعثلنا» link (`carry()`), with `wantedStartMonths()`: «في أقرب وقت» = this month, «خلال 3 شهور» = +3, «خلال 6 شهور» =
  +6, «مازلت نخمّم» = no param. The answer stays in the note too. Agent 2's step-5 field reads it. Test in
  `tests/v4-public.test.ts` (each value passes `parseWantedStart`). Full suite 2983/2983, `tsc` clean.
- **Icon sprite out of the page (side-by-side pass, 08/12).** The design's 67 icons were inline in every public page
  (`svg.sprite`, 359 elements, in the HTML and again in the page data). Now one cached file, `public/ds/sprite.svg`
  (28,981 bytes, served as `image/svg+xml`), and every icon is `<use href="/ds/sprite.svg?v=e22a833aa0#i-x">` through
  `iconHref()` (`components/ds/sprite-url.ts`; `?v=` = first 10 of the file's sha1, so a new sprite gets a new link).
  The header keeps only the brick-wall pattern inline (`DsSpriteDefs`, 8 elements: `url(#bricks-dark)` is used in the page).
  `AuthShell` keeps the full sprite: agent 2's sign-in pages (`citoyen/entrer/*`, `mot-de-passe`) and `SignupForm` still
  use `#i-…` and are not mine. The French arrow rule is now `use[href$='#i-arrow']`. Touched: `Ico` (light.tsx), the runtime
  (phone-menu toggle and the sheet's 3 buttons), `ArchitectPick`'s sheet arrow, and the 9 app pages + 20 components with
  direct links.
  **Measured (dev server, no database):** home `/ar` 1404 → **1051** elements at 375 (1091 at 1366); HTML 426,165 →
  364,196 bytes (−62 KB, dev mode); every public page loses the same 351 elements. **Checked in the browser:** 0 blank icons
  among the visible ones (home ar 77 at 375 / 92 at 1366, fr 77, /presentation 36), phone menu icon menu → close → menu,
  French: 14 arrows flipped, the 6 inside `.arrow-swap` left as the design has them; the sheet's back arrow drawn and
  flipped in French, close drawn; `/ar/connexion` and agent 2's `/ar/citoyen/mot-de-passe` draw (its raw `#i-arrow` too).
  0 console errors, 0 overflow. Shots: `shots/1-public/sprite/` (home-ar-375|1366, home-fr-375, presentation-ar-375).
  Test `tests/v4-sprite.test.ts` (file = sprite, version = hash, no `#i-` left in my files, every icon id exists, header
  without symbols); 7 tests moved to the new links (`app-shell`, `auth-mazed`, the arrow rule in 5). Full suite 2991/2991, `tsc` clean.

## Side-by-side pass

### Home `/` (08/12): element count, section by section (375, dev server, same script `scratchpad/dom3.js`)

| Part | Design `index.html` | App (no database) |
| --- | --- | --- |
| Icon sprite (inline `svg.sprite`, every public page) | 347 | 359 → **8** (now `/ds/sprite.svg`, done 08/12) |
| Header + phone menu | 74 + 34 | 75 + 36 |
| Hero / ribbons | 64 / 122 | 64 / 122 |
| «شركاؤنا» | 126 (8 sample cards) | 20 (join card only; about 126 with 8 partners) |
| Projects / phases / journey / team / CTA | 105 / 79 / 106 / 51 / 29 | 106 / 82 / 106 / 51 / 29 |
| «طرق البناء» / «لبنة بلبنة» / old partners strip / «واجهة الشركاء» | 122 / 178 / 273 / 1051 | not on the app home / needs the database / folded into «شركاؤنا» / needs the database |
| Footer | 122 | 128 |
| Scripts (dev mode) | 2 | 159 |
| **Total** | **2906** | **1404 → 1051** |

The port matches the design section for section; the weight is the design's own. With the database the app home also gets
«لبنة بلبنة» and «واجهة الشركاء», so it will pass 1500. The one cut that changes nothing on screen: **the icon sprite out of
the page** (`<use href="/ds/sprite.svg?v=…#i-x">`, one cached file): −359 elements and about −32 KB of HTML (twice that with the
page data) on every public page. Done 08/12 (entry in «Done», 1404 → 1051), as planned: `public/ds/sprite.svg` generated from `components/ds/sprite.generated.ts` (a test
keeps them equal); `Ico` and the 71 direct `#i-…` links in my files point to it; a tiny inline `<defs>` stays for
`url(#bricks-dark)` and `url(#lg-gold)`; the French arrow rule becomes `use[href$='#i-arrow']`; `AuthShell` keeps the inline
sprite for agent 2's sign-in pages (`citoyen/entrer/*`, `mot-de-passe`) and `SignupForm`, which are not mine.

### connexion, modeles, partenaires, choix (08/12, dev server, no database)

Same script on both sides (`scratchpad/sections.js`: elements per top-level section). Design served on localhost:5500.
Shots in `shots/1-public/side/` (`design-*` and `app-*`, 375 and 1366; connexion also in French).

| Page | Design 375 (elements) | App 375, no database | Verdict |
| --- | --- | --- | --- |
| `connexion` | 386 (stage 282: login + SMS + reset + code views) | 787, of which ~400 is the dev-only quick-login box | **Matches** screen for screen at 375 and 1366 (header, hero art, segmented phone/e-mail, password, «خلّيني داخل», «ادخل», «أنشئ واحد», help line, pro link). Two parts differ by design: the «ادخل بكود SMS» card shows only when SMS codes are on (admin setting, **unverified** until the database), and the quick-login box exists on the dev machine only. |
| `modeles` | 1517 (hero 50, list 625, architects 50, inside 166) | 492 (hero 25, list 45) | Shell matches (hero, list, «عجبك نموذج؟»). Everything else is data: the hero fan, the facts, the cards, «شكون رسم», «أفكار للداخل». **Unverified.** The design itself is over 1500 at 375. |
| `partenaires` | 1262 (hero 62, body 580) | 699 (hero 36, body 252) | Shell matches (hero, groups, filters, «عندك شركة؟»); the cards and the map are data. **Unverified.** |
| `choix` | 1370 (hero 111, body 624) | 487 (hero 46, body 41) | Shell matches (hero, body); the category chips, cards and basket are data. **Unverified.** |

**Fixed:** on phones the design hides «رجوع للموقع» with `display: none`, which leaves the back link with no name for a
screen reader. The words are now hidden only from the screen (`styles/ds-extra.css`; `auth.css` stays the design's
copy). Same 38 px circle, name read in the page tree, no overflow. Test `tests/v4-side.test.ts`.

**The 120 KB budget (data per page) cannot be measured without rows.** Dev-mode HTML today, empty: connexion 268 KB,
modeles 171, partenaires 178, choix 183 (dev scripts included, not comparable to a production build). What will weigh, from
the code, to measure first when the database is up:
- `partenaires`: every partner is sent to the browser, each with `hay`, the search text built from name, tagline, **the
  full presentation**, trade, address, perk and tags. With long presentations this is likely most of the page.
- `modeles`: every published model is sent (short keys, gallery ids, cost per stage at the cheap and dear ends).
- `choix`: 12 cards per page, rendered on the server; bounded by the page size.

Design `modeles.html` at 1366 crashes headless Chrome (twice, even with the capture capped at 6000 px); its 375 shot is
fine. The shoot script now stops cleanly when Chrome dies instead of hanging.

## Order F proposal: the visitor's path, home → «ابعثلنا» (08/12; owner's go 07/12 23:20 «Yes, no password»: built, see «Order F build»)

Measured on the dev server at 375 px (phone), Arabic, house path («بناء دار»), a visitor with no account, every default accepted.
Words = words visible on the first screen; taps = taps to move on (typing not counted). Same measuring script for before and
after (`scratchpad/measure.js`). Shots in `shots/1-public/f-path/` (`before-*`, `after-*`). The simulator panes can't open
without the database (they show «قيد التحضير»), so their questions are counted from the code (`SimWizard.tsx`) and the
first-screen count comes from the design twin `simulateur.html`, which the app ports as is. Step 5 needs an account: counted
from the code (agent 2's page).

**Before (today):**

| # | Screen | Page | Words on first screen | Gold buttons | Questions | Taps to move on |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Home | `/` | 44 (+ the install banner) | 2 (both to `/commencer`) | 0 | 1 |
| 2 | Pick a project | `/commencer` | 43 | 1 (the header's «ابدأ مشروعك», on the page it opens) | 1 (7 cards) | 1 |
| 3 | Simulator pane 1 «المشروع» | `/simulateur` | 70 (design twin), 5.4 screens tall | 1 | 5: presets, type, governorate, area, floors | 1 |
| 4 | Pane 2 «الأشغال الكبرى» | same | — | 1 | 4: walls, foundation, ready-mix, method | 1 |
| 5 | Pane 3 «الثانوية» | same | — | 1 | 2 (5 controls): plumbing, 4 extras | 1 |
| 6 | Pane 4 «التشطيبات» | same | — | 1 | 5: finish level, floors, windows, doors, scope | 1 |
| 7 | Estimate | same (`#resultat`) | — | 2 («اختار التشطيبات», «ابعث») | 0 | 1 |
| 8 | Sign-up | `/citoyen/inscription` | 42 | 1 | 6: first name, last name, phone, governorate, password, password again (+ email) | 1 |
| 9 | Step 5 «ابعثلنا» | `/citoyen/demandes/nouvelle` | (needs an account) | 1 | 8: type, area, governorate, city, plan y/n (+ file), architect y/n (+ which), budget, note; + start month (coming) | 3 (2 required radios + send) |

Totals: **5 pages, 9 screens, 30 questions (31 with the start month), 11 taps**, 42–70 words per first screen. The governorate
is asked 3 times (wizard, sign-up, step 5); type and area twice. The optional catalogue detour adds 2 pages (`/choix`, `/projet`).

**After (proposal, mock shots `after-1-home`, `after-2-calc`, `after-3-result`, `after-4-send`):**

| # | Screen | Page | Words on first screen | Gold buttons | Questions | Taps |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Home: title, «احسب داري», quiet link «مشروع آخر» | `/` | 9 | 1 | 0 | 1 |
| 2 | Calculator: type (دار / فيلا / عمارة), area, floors; quiet «المزيد» | `/commencer` (house by default) | 15 | 1 «احسب» | 3 | 1 |
| 3 | Estimate: the total in figures and words, finish level (default «متوسّط»), quiet «بدّل» | same page | 18 | 1 «ابعثلنا» | 1 (pre-chosen) | 1 |
| 4 | Send sheet over the estimate: name, phone, governorate | same page (sheet) | 5 of its own | 1 «ابعث» | 3 | 1 |

Totals: **2 pages, 4 screens, 6 questions (+1 pre-chosen), 4 taps**, 9–18 words per first screen, each question asked once.

| F5 count | Before | After | Cut |
| --- | --- | --- | --- |
| Pages | 5 (7 with the catalogue) | 2 | −60 % |
| Screens | 9 | 4 | −56 % |
| Questions | 30 | 6 (+1 pre-chosen) | −80 % |
| Taps to send | 11 | 4 | −64 % |
| Words on a first screen | 42–70 | 9–18 | −60 to −85 % |
| Gold buttons per screen | up to 2 | 1 | |

**Nothing is deleted (fold or hide):**
- The 13 other simulator questions (presets, walls, foundation, ready-mix, method, plumbing, the 4 extras, floors, windows,
  doors, scope) move behind «المزيد» on the calculator, the same panes in a sheet. The finish level picks their defaults
  (the simulator already links level → floors, windows, doors: `LEVEL_LINK`).
- `/commencer`'s 7 project kinds: «احسب داري» goes straight to the house; the others (fence, shop, building, factory,
  extension, existing) stay one tap away behind «مشروع آخر» (today's page).
- The home's lead paragraph, «تعرّف على فريقنا», the photo counter and the 3 badges leave the first screen only (they stay
  lower on the home).
- Step 5's city, plan, architect, budget, note and start month become optional («زيد تفاصيل» in the sheet, or later in the
  client space); the team calls the client anyway.
- Sign-up: one name field; no password repeat; email stays optional behind «المزيد».
- The catalogue (`/choix`, `/projet`) stays as an optional detour from «بدّل».

**What it needs from others (not built until the owner says go):**
- Owner decision (security): send from the sheet with name + phone, no password typed there. The account gets its password
  later (SMS code where it is on, or «اختار كلمة سرّ» in the client space). Today a password is required to sign up.
- Agent 3 / manager (auth and actions): one action that creates the account and the request together from the sheet; the
  `gate_estimate` setting (account before the estimate) would have to move to the send step.
- Agent 2: step 5 with only the governorate required, the rest optional.
- Agent 1 (me): home hero, the one-screen calculator, the estimate, the send sheet; port to the design files after the go.

## Order F build (08/12, commit 02661b9 in the worktree, now in `allabina-app` v1)

What a person sees:
1. **Home**: the title, one gold «احسب داري» → `/commencer/maison?nouveau=1`, and a quiet «مشروع آخر» → `/commencer?nouveau=1`
   (the 7 kinds). The question line, the contract sentence, «تعرّف على فريقنا» and the 3 badges moved unchanged to a light band
   just before «فريقنا» (`HomeIntro`). The photo counter stays in the hero (the slideshow needs it). The «بناء دار» card opens
   the calculator too.
2. **Header** «ابدأ مشروعك» (bar and phone menu) → `/commencer/maison`. Opened bare, it still sends someone with an unfinished
   project to the next step, as `/commencer` did (`lib/ds/resume-state.ts`, shared with `/commencer/suite`). Manager approved
   08/12. `?nouveau=1` (the home links) always gives the calculator.
3. **Calculator** (`components/ds/calc/HouseCalc.tsx`): دار / فيلا / دوبلكس, the area slider, floors أرضي / +1 / +2 / +3, «احسب».
   «المزيد» opens the 13 other simulator questions with the admin defaults (governorate, walls, foundation, plumbing, the 5
   extras, finish level, floors, windows, doors), the method (when there is more than one), the stage (when more than one), the
   start month, and a link to the full simulator with the same answers. Answers kept 30 days in the browser.
4. **Estimate** (same page): «دارك · 150 م² · أرضي + 1», the total, the total in words with the tax label, the finish level
   (3 links that recompute; the level picks its floors, windows and doors as in the simulator), «بدّل», «ابعثلنا», and the note
   with a link to the detailed estimate in the simulator. Computed with the send action's own `estimateInputs` + `runEstimate`,
   so the figure shown is the figure sent.
5. **Sheet «ابعثلنا»** (`components/ds/calc/EstimateSendSheet.tsx`, on the manager's contract): name, phone, governorate
   (pre-filled from the site's governorate in «المزيد»), the start month if answered; honeypot + Turnstile. Codes on: the code
   in the same sheet, «عاود ابعث الكود», an expired code → the form again with what was typed. A known number: «عندك حساب
   بهالنمرة. ادخل» → sign-in → back to the same estimate, answers kept. Signed-in client: one line (name · phone, «بدّل» →
   profile) and the governorate only if the profile has none.
6. **gate_estimate on** (smart calculator off, as the simulator): the sheet takes the total's place; the total shows in the
   client space after sending.

Deviations from the approved mock (for the owner):
- «عمارة» became «دوبلكس»: a building is not priced per m² (the simulator has no building type). Buildings stay one tap away
  under «مشروع آخر» (quote on plan).
- The photo counter stays in the hero (the mock had none).
- No «زيد تفاصيل» in the sheet (manager: the action ignores those fields). City, plan, architect, budget and note stay in the
  client space.

Home «شركاؤنا» (owner's two asks, relayed by agent 4, 08/12):
- The cards appear one after another as the section scrolls in and lift under the mouse (static when the phone asks for less
  motion).
- «كلّ الشركاء» is a solid dark button with a yellow arrow, full width on phones.
- «عندك شركة؟ اعرضها معانا» became a dark banner at the end of the section: what a company gets (the same promise as `/pro`:
  a page in its name, its work in photos, clients who order through AL LABINA), 3 points and a gold «اعرض شركتك» → `/pro`.
  Under 4 partners the join card in the grid stays too.

Proven: `tsc` clean; vitest 228 files / 3067 tests (new `tests/v4-calc.test.ts`, 17; 7 older tests moved to the new hero,
header and banner). Pictures: pending (shared dev server). Waits for the test database: the real figures (admin prices), the
send (account + request + redirect), the code flow, a known number, the signed-in line, the gate, and the partners with real
photos. All `unverified`.

## Order F on the test database (08/12, :3300, seeded local database)

All pictures and numbers retaken after the manager fixed :3300. Until then the server was missing Tailwind's utility classes
because it was started from the design folder.

Walked for real:
- **Visitor, 375**: home «احسب داري» → calculator (دار, 120 m², أرضي) → «احسب» → estimate **179 294 د.ت** with the words →
  «ابعثلنا» → test name, new test number, صفاقس → «ابعث» → account opened without a password, request created (DEM-00003
  in the browser; two more test clients, 29000098 and 29000097, from headless Chrome).
- **Known number** (29000099 again): the sheet says «عندك حساب بهالنمرة. ادخل», and the typed name, number and governorate
  stay in place.
- **Signed-in client** (29000001, dev quick-login): the sheet shows one line «باسمك: مواطن (تجربة) · 29 000 001 · بدّل»
  and nothing else to fill in. «ابعث» → DEM-00007 in 2.2 s.
- The request page shows the band 168 536,471 to 190 051,765 د.ت. The estimate's 179 294 is exactly its middle, so the
  figure shown and the figure sent come from the same run.
- The anti-spam limit works: a fourth visitor send from this machine within the hour got «وصلتنا برشا طلبات من نفس الجهاز».
- SMS codes and the estimate gate are both off in this database (`sms_settings`: enabled false, gate_estimate false), so
  there is no code step. With no WinSMS key on this machine, a code could not leave it anyway.
- Dev-only snag: in headless Chrome the visitor send stayed busy after the request was saved, because Fast Refresh
  (files being saved in the shared folder) aborted the in-flight response. The rows were written each time. The same
  send in the normal browser moved on in about 2 s.

| Page | Elements | KB (dev) | Errors | Overflow |
| --- | --- | --- | --- | --- |
| `/ar/commencer/maison?nouveau=1` (calculator), 375 and 1366 | 451 | 183 | 0 | 0 |
| `/fr/commencer/maison?nouveau=1`, 375 | 450 | 180 | 0 | 0 |
| `/ar/commencer/maison?type=maison&area=120&floors=1` (estimate), 375 and 1366 | 502 | 194 | 0 | 0 |
| `/fr/…` (estimate), 375 | 502 | 191 | 0 | 0 |
| `/ar/connexion`, 375 and 1366 | 790 | 286 | 0 | 0 |
| `/ar` (home), 375 | 2870 | 1000 | 0 | 0 |

The home figures come from the dev server (`next dev` adds a lot). The 1500-element and 120 KB targets still need a production build.

Pictures, `shots/1-public/f-real/`: `calc-*`, `est-*`, `sheet/sheet-ar-375.png`, `sheet/sheet-fr-375.png`,
`more/more-ar-375.png`, and the walk in `walk/`: 1 estimate, 2 sheet filled, 3 known number (375), 4 signed-in sheet,
5 signed-in request landed (desktop). The full-page estimate shot shows the header halfway down the page: that is the
capture (the header is fixed); in a browser it sits at the top.

Still not walked: the code flow (codes on) and the gate (`gate_estimate`): both need `sms_settings` changed in the shared
database (manager).

## Login and spaces (08/12, the manager's 3 items)

1. `/connexion`: the line above the title said «فضاء الحريف» to everyone. It now says «ادخل لفضائك» / «Accédez à votre
   espace». Desktop only (on phones that line is hidden by design). Before → after: `connexion-ar-1366.png` →
   `spaces/kick-after-ar-1366.png` (crops: `spaces/kick-before-ar-1366.png` → `spaces/kick-after-ar-1366.png`).
2. After signing in: an account with 2 or more spaces (client, company, team) and no screen to return to → «فضاءاتك»
   (`/connexion/espaces`, the same list as «إنت داخل أصلاً», title «فضاءاتك»). One space, or a screen to return to: as before.
3. The header «فضائي» (and the forbidden and not-found pages) → the same «فضاءاتك» for 2+ spaces, otherwise the space as before.

On :3300 (dev quick-login, no password typed): client 29000001 → `/ar/citoyen`, `/ar/connexion/espaces` → `/ar/citoyen`,
the header name chip → `/ar/citoyen`; admin → `/ar/admin`, same for both links. The seed has no account with 2+ spaces,
so the list itself waits for one (asked the manager). Shared files (manager's go needed): `lib/actions/auth.ts`,
`lib/header-account.ts`, `lib/back.ts` (`/connexion/espaces` with the sign-in pages: no header, skipped by the back arrow
once signed in). vitest 229 files / 3089 tests, `tsc` clean on source.

## Closed loop: where each piece lands (07/12, from the code; to be walked on the local database)

| Step | What the person gives | Where it is kept | Survives closing the tab |
| --- | --- | --- | --- |
| 1 مشروعك (`/commencer`) | the kind (house, fence, shop, or on plan) | the URL | yes, now (wizards remember the last kind's answers) |
| 2 المعطيات (`/simulateur?kind=…`, `SimWizard`) | type, area, floors, method, region, the smart-calculator choices (`h_…`) or the old options (`opt_…`) | browser `localStorage` `alb-sim-<kind>` = `{at, v: {hs or bs, len, shop, step}}`, 30 days | **yes, since 07/12** (was `sessionStorage`) |
| On plan (`/commencer?type=…`, `PlanWizard`) | governorate, city, surface, floors, budget, plan yes/no, the other answers | `localStorage` `alb-devis-<kind>` = `{at, v: {s, step, done}}`, 30 days; the recap in the URL | **yes, since 07/12** |
| 3 التقدير (`/simulateur?type&area&floors&method&stage&h_…#resultat`) | nothing new: the estimate is computed on the server from the URL | the URL | the answers yes (step 2); the result is recomputed |
| 4 التشطيبات: «اختار التشطيبات» (`startChoicesAction`) | the house as estimated | visitor: cookie `labina-projet` (httpOnly, 30 days) = `{work_kind, housing_type, area_m2, floors, construction_method, space_kind, stage, estimate_choices}`; citizen: `client_projects` draft | yes |
| Catalogue «زيد لمشروعي» (`pickArticleAction`) | a piece | visitor: cookie `labina-panier` (httpOnly, 30 days) = article ids; citizen: `client_project_choices (project_id, article_id, quantity)` | yes |
| «مشروعي» (`/projet`, catalogue sheet) | nothing: both cookies read and priced with today's prices | — | yes |
| Sign-up / sign-in (`adoptVisitorBasket` → `ensureDraft`, `lib/board-draft.ts`) | name, phone, password | `citizens`, `users`; the cookies become `client_projects` (draft, `details_confirmed=true` when an estimate was carried, `completion_stage`, `estimate_choices`, `construction_method`) + `client_project_choices`; both cookies cleared | yes. **Gap**: with an estimate but no picks, no board is opened (Needs 2) |
| 5 ابعثلنا, board path (`/citoyen/demandes/nouvelle?travaux=construction&projet=1` → `sendBoardAction`) | governorate, city, plan yes/no + file, architect yes/no + which, budget, note | `housing_requests` (`citizen_id`, `housing_type`, `governorate_code`, `area`, `description` = note, `floors`, `city`, `has_plan`, `has_architect`, `architect_id`, `budget_amount`, `simulation_id` → `housing_simulations` = estimate recomputed with the same stage and choices, `model_id`; shop: `work_kind`, `space_kind`); plan file → `application_documents`; `client_projects` → `status='sent'`, `sent_at`, `request_id`, `sent_snapshot = {house, method, lines[], totals, architect, model, tax_mode}`; contact = the citizen's `full_name` and `phone` through `citizen_id` | — |
| 5 ابعثلنا, estimate path (`…nouvelle?travaux=construction&type=…&area=…` → `depositRequestAction`) | same answers | same `housing_requests` columns + `simulation_id`; **no board link: picks already in a draft board are left behind** (Needs 3) | — |
| Not asked anywhere | **start date** | nothing (Needs 4) | — |

## Next (stopped here on the owner's word, 08/12 evening)

Done and committed: 2934d562 (login and spaces), dacd7727 (the chooser's «رجوع للموقع» goes to the site).
The «فضاءاتك» chooser works on :3300: client 29000001 got a test company through the app's own «سجّل شركتك»
(«شركة تجربة الفضاءات», pack «من بعد»). The chooser shows «الحريف» → /ar/citoyen and «الشركة» → /ar/fournisseur.

Not finished:
1. Pictures of the «فضاءاتك» chooser (375 and 1366).
2. The header «فضائي» for that 2-space account, and the landing on «فضاءاتك» through the real login form (it needs the demo
   password typed, so the owner's go).
3. The SMS code flow and the estimate gate: switch them on in the local database from the admin settings screen, walk
   them, say where the dev code shows, switch them off again.
4. The console error «An unknown error occurred when fetching the script» on every page of :3300: source and owner not found yet.
5. Retake pictures of the other public pages on the fixed :3300 (only /connexion, the calculator, the estimate, the sheet
   and the home at 375 were retaken).
6. Reply to agent 4 about the home «شركاؤنا» (banner, animation, «كلّ الشركاء»), once seen on screen with real data.
7. Home on a production build: elements and KB against the 1500 / 120 KB targets (dev shows 2870 elements, 1000 KB).
8. The side-by-side pass; leftovers: `/partenaires?zone` caching, premium architects showing 0 projects, emails in the new style.

Test data left in the local database: clients 29000099, 29000098, 29000097 (one request each), an extra request on
29000001, and the test company on 29000001.

## Pages: elements and KB (before → after)

Filled in once the local database runs (`npm run build`, `npx next start -p 3311`).

## Migrations (local only)

None yet.

## Needs from other tracks

- **Agent 3 (`middleware.ts`)**, done by agent 3 (d703fee, merged 07/12), for "keep me signed in": when the request has the cookie `labina-short`
  (`SHORT_SESSION_COOKIE` in `lib/ds/remember.ts`), write the refreshed session cookies without a lifetime. In the
  `setAll` of the middleware's `createServerClient`:
  `response.cookies.set(name, value, request.cookies.has(SHORT_SESSION_COOKIE) ? sessionOnly(options) : options)`.
  Without it, an unchecked sign-in becomes a normal 400-day session after the first token refresh (about 1 hour).
- **Manager (`lib/actions/auth.ts`, `logoutAction`)**, optional: delete `labina-short` on sign-out. Done by agent 3 (d703fee).
- **Manager (`lib/actions/**`, `lib/phone-login.ts`)**, done by the manager (6afa06f, `lib/signed-in-hint.ts markSignedIn`), staying signed in (order C): every other action that creates a session
  and then redirects should also set the header hint, or the first page after it shows «sign in» on cached pages (same cause
  as the login fix above). One line after the successful sign-in:
  `(await cookies()).set(HINT_COOKIE, '1', hintOptions(false))` (from `lib/ds/remember.ts`). The places: sign-up and
  re-sign-ins in `lib/actions/citizen-portal.ts` (lines 141, 312, 379, 482), `lib/actions/auth.ts` (122, 252),
  `lib/actions/account.ts` (48), `lib/phone-login.ts` (108, 123, 138). Optional: `logoutAction` deletes `labina-hint` too
  (today the next page clears it, after one extra `/api/session` call).
- **Closed loop (order B), what the app side can't do alone.** Exact shapes; the map is above.
  1. **Agent 3 (`middleware.ts`)**: send «ابدأ مشروعك» to the resume page when there is something to resume. In
     `cachedTwin`, before `const keys = FILTERED[page]`:
     `if (page === 'commencer' && [...params.keys()].every(outside) && (signedIn || request.cookies.has(BASKET_COOKIE_NAME) || request.cookies.has(CARRY_COOKIE_NAME))) return to('commencer/suite')`.
     A rewrite: the address stays `/commencer`, new visitors keep the cached page, `?nouveau=1` (a param) always gets the
     normal start. `/commencer/suite` is built and tested (`app/[locale]/commencer/suite/page.tsx`).
  2. **Manager (`lib/board-draft.ts`, `adoptVisitorBasket`)**: when the basket is empty but an estimate was carried, still
     open the board, so the estimate is never left in a cookie after sign-up:
     `if (ids.length === 0) { if (await readCarried()) await ensureDraft(citizenId); return 0 }`. (My `/projet` already
     avoids the trap; phone-code and client-link sign-ins go through the same function.)
  3. **Manager (`lib/actions/citizen-portal.ts`, `depositRequestAction`, estimate path)**: if the citizen has a draft board
     with available picks, the picks must go with the request: write the house from the estimate into the draft (as
     `saveBoardAction` does) and send through the board (`sendBoardAction`'s snapshot + `request_id`), or at least set
     `client_projects.status='sent', request_id, sent_snapshot` on that draft. Today a visitor who picked pieces and then
     pressed «ابعث مطلبك توّا» on the estimate gets a request without them.
  4. **Start date** («وقتاش تحبّ تبدا؟», owner's order: «+ start date + note»):
     - agent 3, additive migration `2027…_v4_admin_request_start.sql`:
       `alter table housing_requests add column wanted_start date null check (wanted_start is null or wanted_start = date_trunc('month', wanted_start)::date);`
       (the first day of the month the client wants to start; null = «I don't know yet»); show it on the admin request
       page and in the new-request email;
     - manager: `sendBoardAction` and `depositRequestAction` read `wanted_start` (`YYYY-MM`, this month to +24 months) and
       write `wanted_start: '<YYYY-MM>-01'`;
     - the on-plan wizard already asks «when do you want to start» (`start`: `m3`… in `PlanWizard`) but it only reaches the
       request as text inside the note; once the column exists I map it to `wanted_start` in the link to step 5;
     - agent 2 (`citoyen/(espace)/demandes/nouvelle`): the field (a month list + «ما نعرفش بعد»), and on the same screen
       the contact line (name and phone from the account, «بدّل» → profile) and the picks as a list (name, firm, amount),
       not only their count. The note is already there (`description`).
- **Manager or agent 3 (`lib/supabase.ts`, `authClient`)**, done by the manager (6afa06f), staying signed in: its `setAll` writes refreshed session cookies
  for 400 days even when `labina-short` is there. It refreshes only outside the middleware (`/api/*` routes such as
  `/api/session`), so it is rare, but an unchecked sign-in could then survive closing the browser. Same line as the
  middleware: `store.set(name, value, store.has(SHORT_SESSION_COOKIE) && value ? sessionOnly(options) : options)`.

## Ask the owner

- **Staying signed in on the live site** (order C): the live site does not have V4 yet, and its code already keeps the session
  for 400 days, so if you get signed out there the cause is probably a setting in the **production** Supabase project, which I
  must not open. Please check in the Supabase dashboard → Authentication → Sessions: «Time-box user sessions» and «Inactivity
  timeout» should both be off (0); and in Authentication → JWT: expiry 3600 s, refresh token reuse interval 10 s (same as
  local). Also: on which phone or browser, and after how long, did it sign you out?

## Notes

- Baseline (07/12, before any change): `tsc` clean; vitest 2814/2816. The 2 failures are 5-second timeouts in
  file-walking tests (`guards`, `vitesse`) while four tracks build at once. They pass alone.
