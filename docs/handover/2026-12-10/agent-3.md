# Agent 3 — handover, 10/12/2026

Branch `v1`, folder `Desktop\allabina-app`. Everything below was committed by path. Nothing was pushed (pushing is the
manager's job). This note itself is not committed: the manager commits the notes.

## 1. What I did today (commits)

Home page «شركاؤنا» (partners) and «قصص النجاح» (success stories), the owner's priority of the day:

| Hash | Time | What |
|---|---|---|
| `b5ef6540` | 00:11 | Public partners page `/partenaires`: «شركاؤنا» split into families, with a strip of the partners' real work |
| `9e2e44cf` | 00:44 | Home «شركاؤنا»: families with tabs, a strip of real work, no repeating logo rows |
| `16f0834f` | 01:08 | Request for prices (supplier): his own message reads «رسالتي / Mon message», not «عرضي / Mon offre» |
| `ce4323a2` | 01:17 | Home «شركاؤنا»: one section per family, stacked, instead of tabs (owner: «separate sections») |
| `c68eb1a3` | 11:40 | «صفحتي» (company space) on one screen again at 1366 and 375, AR and FR |
| `3ec5517a` | 11:54 | Home «شركاؤنا»: animations per part (each family reveals on its own, counters count up, hairline draws, the work strip drifts) |
| `c70822bb` | 13:10 | Home «قصص النجاح» section right after «شركاؤنا» (part A) |
| `c5eedb7a` | 13:36 | Part B: seamless strip loop, the partners total counts up, 60 ms steps, press = hover on phones |
| `b51a7e0a` | 13:41 | Stories: the photo fade pauses off screen; on phones the row of stories comes in whole (no blank peeking card) |

### The home «قصص النجاح» section, in short

- Files: `components/ds/home/HomeNijah.tsx` (server component), `lib/ds/home-stories.ts` (pure helpers, unit-tested),
  `styles/v4/home-stories.css`, wiring in `app/[locale]/page.tsx` (right after `<HomeShuraka …/>`), and the count-up and
  fade observers in `lib/ds/runtime.ts`.
- Data: the published stories, from the same cached read and order as `/realisations` (`publicStories(60)`: newest first;
  there is no "featured" flag in the data), the admin's count (`model_settings.stories_count`), 6 at most. Hidden at 0.
  1–2 stories also get a «مشروعك يكون القصّة الجاية» card to `/commencer`.
- Card: the story's own cover (srcset `?w=320/640/960`, lazy), title, governorate, type, m², levels, the time from the
  first photo to the last. With 2+ photos, a slow cross-fade that runs only while the card is on screen.
- Counters (only real numbers, shown from 2 stories): published stories, m² built (sum of the projects' areas; dropped
  when 0), governorates. They count up when seen and keep a fixed width (CLS 0).
- Section id is `nijah` and classes are `nj-*` on purpose: `#stories` still has old rules in `app/globals.css`.
- The reveal system hides `[data-up]` with `transform`, so card hovers use `translate` (not `transform`).

### Local test data

- The 4 test stories I seeded (PRJ-0010..0013 «(تجربة قصص)») are **deleted**, with their photos and the resized copies
  the image route had saved. There are 0 published stories locally now, so the home hides «قصص النجاح». To see the
  section again, publish a story through the admin (project with photos marked for the story).
- The 22 «تجربة» partner photos are **kept** (agent 1 needs them). Delete only when the manager says so.

## 2. Account settings («حسابي / Mon compte») for company, architect and staff — NOT DONE

The owner's order (via the manager, ~13:50): company, architect and staff accounts get the client's settings: change
password, change e-mail, change phone number (SMS code), name and data, one clean screen at 1366 + 375, AR + FR.

### State

- **Nothing is committed.** One small change is on this PC only, **uncommitted, not yet run through tsc/vitest**:
  `lib/citizen-account.ts`. `loginPasswordMatches(loginEmail, password)` is extracted, and `passwordMatches(phone,
  password)` now calls it with the phone's alias. It behaves the same for clients. Nothing else uses the new function
  yet. If this PC's working tree is not carried over, redo it: it's 10 lines.
- I had read the code and sent the manager a plan with one open question (below). I hadn't written any page or action yet.

### Facts found (so you don't have to look again)

- The **architect space is the company space** (`/fournisseur`, trade `architecte`), so one page covers company +
  architect: `app/[locale]/fournisseur/(portal)/compte/page.tsx` (to create).
- Menu: `components/espaces/SpaceFrame.tsx` already takes an `extra` prop (links in the account sheet). Pass
  `extra={[{ href: `${base}/compte`, label: … }]}` from `app/[locale]/fournisseur/(portal)/layout.tsx`. No need to touch
  SpaceFrame or the 3 doors (order F).
- **Staff** already have «حسابي» at `/admin/compte` (`app/[locale]/admin/compte/page.tsx` + `lib/actions/account.ts`,
  password only, 12 characters minimum, in the admin menu via `lib/admin-nav.ts`). Pinned by `tests/account.test.ts`
  (it lists the files that use the action, and the order "current password checked before updateUserById") and by
  `tests/rbac.test.ts` (`changeStaffPasswordAction` must call `requireStaff(locale, undefined, { allowTemporary: true })`).
  A temporary-password user is sent to this page from everywhere (`lib/auth.ts`), so keep it working at every step.
- **Sign-in identity** = `auth.users.email`:
  - a phone account signs in as `tn<8 digits>@citoyen.labina.invalid` (`phoneAlias` / `isPhoneAlias` in `lib/citizens.ts`);
  - locally, all 10 staff and all 10 company accounts sign in with a real e-mail, and all 11 clients by phone. A company
    that signs up by phone signs in by phone (see `lib/phone-login.ts`).
- `users` columns: id, kind, full_name, email, phone, locale, status… No unique index on `users.email` or `users.phone`.
  `citizens.phone` is unique.
- Company data already has editors. Link to them, don't copy them:
  - `/fournisseur/entreprise` (contact person, company e-mail, WhatsApp, tax id, payment terms);
  - `/fournisseur/vitrine` («صفحتي»: name, phone, address, governorate…).
- The client's settings to reuse (I built them on 08/12):
  - page `app/[locale]/citoyen/(espace)/profil/page.tsx`;
  - actions `lib/actions/citizen-account.ts`, helpers `lib/citizen-account.ts`;
  - runtime `components/espaces/client/SettingsRuntime.tsx`;
  - CSS `styles/v4/client-settings.css` (scoped to `.cst`, works inside any `.es` frame);
  - texts `lib/i18n/v4/settings.ts`.

### Planned design (sent to the manager)

1. New `lib/my-account.ts` (server-only):
   - `loginOf(userId)` → `{ email, byPhone, phone }`, from `sb().auth.admin.getUserById` + `users.phone`;
   - `phoneUsedElsewhere(phone, userId)`: another account's `users.phone`, or a client file whose `user_id` isn't his;
   - `emailUsedElsewhere(email, userId)`: another account; his own spaces may share the e-mail.
   - **Don't** reuse `phoneTaken(phone, citizenId, userId)` with a missing or non-uuid citizen id: `.neq('id', …)` errors,
     the data comes back null, and the number would look free.
2. New `lib/actions/my-account.ts`. A hidden `space` field picks the gate:
   - `requireSupplier(locale)` for company;
   - `requireStaff(locale)` for staff, plus `{ allowTemporary: true }` for the password action only;
   - identity always from the session; every update `.eq('id', session.userId)`.
   - Actions:
     - details (name; the contact e-mail only when the account signs in by phone);
     - password: current + new + again. Staff kind → `STAFF_PASSWORD_MIN` (12); others → `PASSWORD_LIMITS` (8–72). Set
       `app_metadata: { temp_password: false }` like the staff action, then sign in again with the new password (same
       as the client's);
     - phone: request / resend / cancel / confirm, the client's exact flow: `requestCode`, `verifyCode`, `codeFlow`,
       `humanCheck` (Turnstile), and `keepPhoneChange` / `readPhoneChange` / `clearPhoneChange`. Pass
       `session.userId` in the cookie's id slot; it is only compared.
       - On confirm, phone-sign-in account: move the auth alias first (`updateUserById({ email: phoneAlias(new),
         email_confirm: true })`), then `users.phone`, then his own client file (`citizens.phone`,
         `phone_verified_at`). Roll the alias back if the `users` update fails.
       - On confirm, e-mail-sign-in account: `users.phone` only.
       - Audit without the numbers.
3. Move the client page's `Row` and `Pass` into a shared file (e.g. `components/espaces/settings/SettingsParts.tsx`) and
   import them in both pages, so there is one code path.
   - `tests/client-settings.test.ts` pins `(['len', 'num', 'abc'] as const)` in the client page: point that test at the
     shared file.
   - `SettingsRuntime` hard-codes the «8 حروف» length rule, and a test requires its `RULES` line to equal the sign-up's
     (`AuthRuntime`). For staff (12), don't show the 8-character rule, or add a separate label.
4. Company page `/fournisseur/compte`: four cards like the client's (details | password, phone | «بيانات الشركة» with
   links to `/fournisseur/entreprise` and `/fournisseur/vitrine`). 3D AI icons only (`Ai`: avatar, key, phone, mail,
   shop).
5. Staff: upgrade `/admin/compte` to the same rows (name, password, phone), keeping the temporary-password banner and
   flow.
6. Extra words: a new file `lib/i18n/v4/account-settings.ts` (AR + FR). Avoid the shared `lib/i18n/ar.ts` / `fr.ts`.

### Open question (asked to the manager, no answer yet)

On an **e-mail-sign-in** account (all staff and partners today), changing the e-mail changes the **sign-in**.
- Proposal: current password + an 8-digit code sent to the NEW address, then switch the auth e-mail and `users.email`.
- This needs:
  - a new `account_codes` purpose (a migration). The check today is 'activation' | 'reset'. Reusing 'reset' is NOT safe:
    the password-reset flow would accept that code;
  - one e-mail template.
- Agent 2 is changing `lib/actions/auth.ts` (e-mail sign-in); don't edit it.
- `lib/emails.ts` and `lib/email-templates.ts` have someone else's open changes. Coordinate before touching them.
- Until then: show the sign-in e-mail read-only with a «talk to us» line.

### Tests still to write

- Rights:
  - each action reads the account only from the session;
  - the company actions gate on `requireSupplier`, the staff ones on `requireStaff`;
  - staff cannot change another staff's password here: no user id is ever read from the form.
- Order of checks:
  - current password before `updateUserById`;
  - `humanCheck` before `requestCode`;
  - the number checked as free before the code goes;
  - the alias rolled back on a failed save.
- Pages: field names, both languages, the menu link.

## 3. Known risks

- The uncommitted `lib/citizen-account.ts` change exists only on this PC (see above).
- PC memory: several `tsc` / `vitest` runs at once starved the dev server (:3300 took 5–10 min per page).
  Rule from the manager: one heavy check at a time.
- At my last full run, 3 tests were red from other agents' open work, not mine:
  - `tests/commercial-deck.test.ts` (`/pitch/fr/home.webp`);
  - `tests/publications.test.ts` and `tests/vitesse.test.ts` (they read `app/api/files/[kind]/[id]/route.ts`, modified,
    not mine).
- The public stories read is cached 5 minutes (`lib/public-cache.ts`). A change made straight in the database (not
  through the app) shows on the home only after that.

## 4. How to test what I committed

- Targeted tests (light):
  `npx vitest run tests/home-nijah.test.ts tests/v4-home-partners.test.ts tests/v4-calc.test.ts tests/histoires-show.test.ts tests/histoires-nombre.test.ts tests/safhati-one-screen.test.ts`
- Then `npx tsc --noEmit` and the full `npx vitest run`, one at a time.
- On the shared dev server: http://localhost:3300/ar and http://localhost:3300/fr.
  - «شركاؤنا» comes right after the hero. Each family appears as it reaches the screen, the numbers count up, and the
    «من خدمة شركائنا» strip drifts and stops under the mouse or a finger.
  - «قصص النجاح» shows only when at least one story is published.
  - Check at 1366×768 and 375×812.
  - With "prefers-reduced-motion: reduce" (browser devtools, Rendering), everything shows at once, still, with final
    numbers.
- My scratch scripts (shots, animation and CLS checks) were in the session scratchpad. They may be cleared; they're not
  needed to use the work.
