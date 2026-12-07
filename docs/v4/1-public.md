# Agent 1, public pages

Branch `v4/1-public`, port 3311. New texts in `lib/i18n/v4/public.ts` (`dict.v4public`), new public styles in `styles/ds*`.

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
| `/choix` | todo | | |
| `/commencer/f/[key]` | todo | | |
| `/commencer/filtre` | todo | | |
| `/commencer` | todo | | |
| `/comment-ca-marche` | todo | | |
| `/conditions` | todo | | |
| `/confidentialite` | todo | | |
| `/connexion` | wip | Keep me signed in added; sign-in now sets the header's «has account» hint itself (unverified: needs the database); side-by-side with connexion.html pending | connexion-ar-375/1366; 787 el (dev quick-login panel included); 0 errors |
| `/contact` | todo | | |
| `/etapes` | todo | | |
| `/financement` | todo | | |
| `/interdit` | done | Door screen: structure photo + shield, one button, contact link | interdit-ar-375/1366; 128 el; 0 errors |
| `/methodes/[code]` | todo | | |
| `/methodes` | todo | | |
| `/modeles/[slug]` | todo | | |
| `/modeles` | todo | | |
| `/modeles/s/[band]` | todo | | |
| `/offres` | todo | | |
| `/packs/m/[audience]` | todo | | |
| `/packs` | todo | | |
| `/ (home)` | todo | | |
| `/partenaires/[ref]` | todo | | |
| `/partenaires/f/[key]` | todo | | |
| `/partenaires/filtre` | todo | | |
| `/partenaires` | todo | | |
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
| `/simulateur` | todo | | |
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

## Next

- Waiting for the local database (manager) to check pages in the browser and measure them.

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
- **Manager (`lib/actions/**`, `lib/phone-login.ts`)**, staying signed in (order C): every other action that creates a session
  and then redirects should also set the header hint, or the first page after it shows «sign in» on cached pages (same cause
  as the login fix above). One line after the successful sign-in:
  `(await cookies()).set(HINT_COOKIE, '1', hintOptions(false))` (from `lib/ds/remember.ts`). The places: sign-up and
  re-sign-ins in `lib/actions/citizen-portal.ts` (lines 141, 312, 379, 482), `lib/actions/auth.ts` (122, 252),
  `lib/actions/account.ts` (48), `lib/phone-login.ts` (108, 123, 138). Optional: `logoutAction` deletes `labina-hint` too
  (today the next page clears it, after one extra `/api/session` call).
- **Manager or agent 3 (`lib/supabase.ts`, `authClient`)**, staying signed in: its `setAll` writes refreshed session cookies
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
