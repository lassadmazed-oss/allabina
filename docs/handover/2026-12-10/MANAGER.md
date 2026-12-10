# Handover 10/12/2026: from the first computer to the other computer

The owner's words (10/12/2026, ~14:45): *«we will continue this work on another computer, stop here, push all cleanly,
the list needs to be converted to the other computer too, very detailed»*.

This folder holds everything needed to continue:

- **this file**: the state of the live site and the database, what was done today, the full list of what is left
  (with ready-to-send briefs), the working rules and the gotchas;
- **agent-1.md … agent-5.md**: each work chat's own note (what it did, the exact state of its unfinished work, how
  to test).

> The repo is PUBLIC. Nothing here (and nothing you add) may contain a key, a token, a password, a database URL or a
> person's phone number / private e-mail. Secrets live only in `.env*` files (gitignored) and in Vercel/GitHub settings.

## 0. For the AI agent on the other computer: your first 10 minutes

You are taking over from a «manager» chat that ran 5 work chats on the first computer. You do not need the owner to
explain anything: it is all here.

1. Read this whole file, then skim the 5 agent notes in this folder (each says what it finished, what it left, and
   how to test).
2. `git fetch origin` → compare `origin/v1` with `https://www.allabina.site/api/version`. If the other developer pushed
   after this note, read their commits before touching anything.
3. Set up the local environment (§6): env files from the owner, Docker + local DB, **re-seed** (the first computer's
   local DB ended the day almost empty), dev server on :3300, then `npx tsc --noEmit` and `npx vitest run` must pass.
4. Ask the owner the 3 questions of §2, in plain words, in one short message.
5. Start with §3 task #1 (e-mails not received) once the owner answers; meanwhile task #2 (admin speed) needs no
   answer. For an unfinished piece, take its files from the branch `wip/2026-12-10` (§4) and finish it: tests, one
   screen, AR + FR, then commit by path.
6. Follow §5 (rules) every time you push or touch the live database.

---

## 1. Where things stand (10/12/2026 ~14:50)

| What | State |
|---|---|
| Live site | `https://www.allabina.site/api/version` shows the commit. Before this handover: `49bd96ae`. This handover's push (see §1.1) publishes on top. |
| Publishing | A push to GitHub `lassadmazed-oss/allabina` branch **v1** publishes by itself (GitHub Actions «نشر تلقائي»: typecheck + tests, then Vercel prod). Never also run `scripts/release-ci.mjs` by hand (double builds = double cost). |
| Live database (schema `v1`) | **179/179 migrations applied**, last = `20270417110000_payment_notices.sql`. Backups taken before each change today are on the first computer only (`Desktop\allabina-v4\db-backups\…`). |
| Unfinished code | Pushed to the branch **`wip/2026-12-10`** (does NOT publish). See §4. |

### 1.1 What the final push of 10/12 contains (all tested: tsc 0, full vitest green, production build OK)

Published today, in order:

1. **SMS codes** (live 12:25, `7ce2be8b` as hotfix `9c93ea6a`): a late SMS still works (a new «resend» no longer kills
   the code already on its way); after 30 s the code screen offers «ما وصلكش الكود؟» (WhatsApp the team, sign in
   with password).
2. **Packs, the owner's rules** (live 13:10–13:23, `d422444a` + migrations A `20270417090000` and B
   `20270417090100`): welcome months on a partner's FIRST subscription (Essentiel 2, Pro 3, Premium 4, after the
   paid months; agencies free during them), Premium unlimited (photos, articles, catalogues → NULL = unlimited) with
   its seat + 1 agency included, extra agencies 30 DT/month (Pro: each; Premium: beyond the first). Prices unchanged
   (99/199/299, −20 %/year).
3. **Sales decks + PDFs** with the new rules and right prices; in-app deck shots AR + FR.
4. **Home «قصص النجاح»** (published stories as cards, real counters) + animations in «شركاؤنا» and the stories
   (per-card reveal, seamless strip loop, press zoom, pause off screen, nothing under «less motion»).
5. **Gmail sign-in** (live 14:12, `1180daa4` as hotfix `49bd96ae`, follow-ups `09c0d9be`, `e8f0f1a2`): 61 of ~75
   live accounts were created with the phone, so their sign-in e-mail is a phone alias (`…@allabina.invalid`,
   `…@citoyen.labina.invalid`); typing the real Gmail + password always said «wrong». Now: typed e-mail → else the
   accounts whose FILE e-mail matches (client or company file, exact match) → their sign-in e-mail, password decides
   (≤ 3 auth calls). Also: a company/architect made with the e-mail can sign in with the phone written on its file.
6. **E-mail required everywhere** (agent 4: `06cbae82`, `713ebeab`, `4c40483d`, `969c194d`, + `c4df38f7`):
   required at every sign-up (client full + phone door + simulator gate, company wizard, logged-out company form,
   invited prospect, architect), server checks too (`lib/email-check.ts`), and a **forced «أكمل إيميلك» sheet** in the
   client, partner and architect spaces for accounts with no e-mail (no close/Esc; gmial→gmail hint; filled = never
   again; one person = one e-mail for all his spaces; staff never blocked). Admin: «Sans e-mail» tile/chip.
7. **«نسيتها؟» for every account kind** (agent 2: `68296823`, `a8a7ba38`): phone or Gmail as identifier; the code
   goes only to a real e-mail on the account (outbox), never to an alias; works for clients, phone-made companies,
   e-mail-made companies/architects, staff.
8. **SMS + e-mail after a payment** (agent 1: `29db71d9`, migration `20270417110000_payment_notices.sql` applied on
   live 14:32): a client's payment on his project, a pack invoice marked paid, AL LABINA paying a partner → SMS
   (WinSMS, ≤2 Arabic segments) + e-mail (outbox kinds `payment.client|pack|partner`), never blocks the payment, one
   per payment (`sms_log.dedupe_key`), nothing on cancel. Workers' pay: NOT covered.
9. **Admin search finds PAGES** (agent 1: `4d421847` + the manager's index of the other PC's pages): all admin pages
   and ~20 actions, instant (no network), Arabic/Tunisian/French words, 1 typo allowed, Ctrl+K or «/».
10. **/admin/sms** (agent 2: `2e300691`, `ecedfa40`): last 20 SMS, masked numbers, WinSMS reference, what became of
    each code.
11. **Speed** (agent 5): globals.css split (−16 % CSS on every page), story photos AVIF (~−28 %), browser cache 7 days
    for published story photos, first 3 wall photos first, GPS never stored in site photos (raw uploads re-encoded,
    1600 px max), photo width/height/blur columns (`20270417100000_photos_tailles.sql`) + a nightly backfill cron
    (03:30, ≤100 photos), the cached sign-in twin `/connexion/porte` for visitors (prerender verified in a production
    build).
12. Smaller: sign-up agencies follow the chosen pack (`55b118ba`), «Mois offerts» column in the accountant CSV
    (`21cce5a9`), /tache empty states with 3D icons (`87436bb4`), FR invoices at 375 (`e5854b7d`).

### 1.2 Facts found today (keep them)

- **SMS works.** WinSMS history shows every AL LABINA SMS «Success». The WinSMS account is SHARED with the owner's
  other project (sender «MAZED», ~95 % of the volume): the credit goes mostly there. Live `sms_settings`: enabled,
  sender «AL LABINA», daily cap 100, per phone 3/h and 6/day, per IP 10/h. A blocked number is reset by deleting
  only that phone's DEAD `phone_codes` rows of the last 24 h (done once today for a client, with the owner's OK).
- **E-mail sending works on our side**: Hostinger SMTP accepts every message (each gets a Message-ID); 139 sent in
  30 days, 1 failure (08/12, connection). Domain records are correct: MX Hostinger, SPF `include:_spf.mail.hostinger.com`,
  DKIM CNAMEs `hostingermail-a/b/c`, DMARC `p=quarantine`. Senders used: `finance@`, `commercial@`, `administration@`,
  `architecte@` and the default sender, all `@allabina.site`.
- Most accounts sign in with a phone alias (see §1.1-5). Real e-mails live on the client/company FILES.
- The owner works over a phone hotspot (~700 ms round trip): every extra round trip in the admin costs ~0.7 s.

---

## 2. Open questions for the owner (blocking)

1. **E-mails «not received»** (owner, 10/12): our server sends them and Hostinger accepts them, so they either land
   in **Gmail Spam** or are **blocked after acceptance**. Check in Gmail: search `from:allabina.site in:anywhere`.
   - In Spam → improve trust: one consistent sender (the authenticated mailbox, departments as Reply-To), a plain
     text part (already there), `List-Unsubscribe` header on notices, fewer links/images; mark «Not spam».
   - Nowhere → open the Hostinger webmail of the sending mailbox and look for «Mail delivery failed» bounces (they
     give the exact reason), and check the Hostinger email «sending limits / outgoing spam» status in hPanel.
2. **Gmail sign-in, real test**: sign out, sign in on allabina.site «بالإيميل» with the Gmail of an account made
   with the phone + its password. Work chats may not type passwords (folder rule), so this test is the owner's.
3. **Rotate** the tokens that were pasted in chats earlier (Vercel token, the other project's keys).

---

## 3. What is left: the full list, with briefs

Priority order as the owner left it. Each line says who had it on this computer; the agent notes give the exact state.

| # | Task | State | Owner of the work here |
|---|---|---|---|
| 1 | **E-mails not received** (deliverability) | needs the owner's answer (§2.1), then a fix | manager |
| 2 | **Admin is slow** (clicks, opening, page changes; owner on a 700 ms hotspot) | measuring started; no fix yet | agent 5 (see agent-5.md) |
| 3 | **Account settings for company, architect, staff** like the client's (change password, e-mail, phone with SMS code, data) | in progress, see agent-3.md and `wip/2026-12-10` | agent 3 |
| 4 | **Double-submit guard on payments** (one click = one payment = one SMS) | code + migration `20270417120000_payment_once.sql` in `wip/2026-12-10`, NOT applied on live (it replaces the money function `record_payment`: 7 → 8 args with `p_request uuid default null`; `request_key` uuid + unique index on `client_payments` and `payments`). Before applying: dry-run on live in `begin … rollback`, owner's yes (money logic), then apply, then push its code. Agent 1 says the old 7-arg calls keep working (default), so it can go before the code. | agent 1 |
| 5 | Reset: «code by SMS» for a phone that has an account; «agent calls me» route for companies with no client file | not started / see agent-2.md | agent 2 |
| 6 | Photos: U3 (variants made once at upload, WebP+AVIF), S1 exact `sizes` from width/height, /partenaires page weight (HTML 173→251 KB) | planned | agent 5 |
| 7 | Workers' pay SMS (not asked yet by the owner) | not started | — |

### Found by the QA walk after the handover (agent 4, 10/12 ~15:10, local DB)

Today's features walked together: client/company with no e-mail → forced sheet → spaces (PASS), pack page wording
(PASS), client payment + pack invoice paid → one payment row, `payment.client` / `payment.pack` outbox rows, one
payment SMS when SMS is on (PASS), admin page search (PASS), /admin/sms (PARTIAL). Fixed and pushed: `4f2e9829`
(a refused «Enregistrer» on the e-mail sheet followed by a good one within ~1 s did nothing). Left for here:

| # | Issue | Fix suggested |
|---|---|---|
| 8 | `components/NavProgress.tsx`: when a page refuses a submit itself (`preventDefault`) on a server-action form, the form still locks for 1.5 s, and a good tap in that time is dropped silently (also possible on the sign-up forms of `AuthRuntime`). | No lock when `event.defaultPrevented`, or unlock at once when no next-action request starts. |
| 9 | `/admin/sms` (`app/[locale]/admin/sms/page.tsx`): doesn't read `sms_log.template`, so a payment SMS looks like a lost code («—»); the «24 h N / 100» box counts payment SMS too (the real daily cap, `codeFlow → codesToday`, counts codes only); a payment SMS sent just after a code to the same number can show that code's fate. | Select `template`, show the kind, match codes only for `template='code'`, count only codes in the box. |
| 10 | `lib/sms.ts` `SMS_DEFAULTS.sender` is `'MAZED'` (the other project's sender). Live has an `sms_settings` row with «AL LABINA», so live is fine; the default only shows when that row is missing (local DBs show MAZED). | Default to «AL LABINA». |
| 11 | The branch `wip/2026-12-10` (agent 2's «code by SMS» reset) turns 2 tests red until it is finished: `tests/turnstile.test.ts` (4 widgets on /citoyen/mot-de-passe, expected 3) and `tests/v4-signed-in-hint.test.ts` (`lib/actions/citizen-portal.ts`). | Finish the piece and update those pins with it. |

### Ready-to-send briefs

**Admin speed (top after e-mails).** *Owner: «when I click a button, open something or route between pages it's
still slow, especially the admin workflow; the whole admin is slow».* Measure in a PRODUCTION build with network
emulation (Chrome `Network.emulateNetworkConditions` latency 700 ms, down 1.4 Mbit, up 0.7), quick login as the
admin test account, LOCAL DB. Flows: dashboard → list → file → back; tabs inside a file; approve a partner; record a
payment; admin search; sidebar links. Per click: requests, SEQUENTIAL round trips, RSC/HTML bytes, server ms, time to
first visible change. Fix by the numbers: `loading.tsx` skeletons per admin segment, pending state on every button
(`useFormStatus`), no redirect chains, no double fetch after server actions, sidebar prefetch, `Promise.all` instead
of waterfalls, no per-request auth round trip in middleware when the JWT can be verified locally, trim big RSC props.
Report before → after per flow; one commit per fix.

**Account settings (agent 3's task).** *Owner: «in the architect account or any other account, I want them to have
stuff like the client: changing password, change email, change its phone number or data, and the other missing
stuff, clean».* Build «حسابي / Mon compte» in the company space, the architect space and for staff, at the level of
the client's settings: password (current + new), e-mail (the same e-mail may be shared by the person's own spaces:
no «already used» refusal), phone (= the LOGIN identity: reuse the client's phone-change flow with SMS code and the
alias update, `lib/actions/citizen-account.ts`, `lib/phone-login.ts`), profile data. One code path shared with the
client's actions. One screen at 1366 + 375, AR + FR, 3D AI icons only. Rights tests.

---

## 4. Unfinished code: the branch `wip/2026-12-10`

Everything that was NOT finished and tested on this computer was saved as ONE snapshot commit on the branch
`wip/2026-12-10` (on top of the v1 that was pushed). It does **not** publish. To continue a piece:

```
git fetch origin
git log --stat origin/wip/2026-12-10 -1        # see the files
git checkout origin/wip/2026-12-10 -- <the files of the piece you continue>
```

Read the agent note of that piece first (it lists its files and what is missing). Never merge the whole snapshot
into v1 blindly: it mixes several unfinished pieces.

---

## 5. Working rules (they prevented real damage today)

1. **One folder, one branch**: all work in the app folder on `v1`. No worktrees. Commit ONLY your own files
   (`git commit -m … -- <paths>`, or stage only your hunks); never `git add -A`.
2. **Before every push**: `git fetch` and look at what the other computer pushed; merge it first (dry run with
   `git merge-tree --write-tree HEAD origin/v1`), test in a clean copy (tsc + full vitest; `next build` when routing,
   middleware or server actions changed), scan the diff for secrets, push the exact tested hash to `refs/heads/v1`.
   The other computer pushes to v1 too.
3. **Migrations before their code**: the production build STOPS (site unchanged) if any file in `supabase/migrations`
   is not applied on live (`scripts/check-migrations.mjs`). So: back up live (`pg_dump -n v1 -Fc`), dry-run the file on
   live inside `begin … rollback`, apply with `ALLOW_REMOTE_MIGRATE=1 node scripts/migrate-schema.mjs <prod env file>`
   (it retargets `public` → `v1` and refuses to touch `public`), THEN push its file. A migration that must come AFTER
   its code (example today: Premium limits → NULL, which the old code read as 0) stays uncommitted until that code
   is live.
4. **Live DB changes** need the owner's yes, except safe additive ones that were dry-run on live and backed up (owner,
   10/12: «the push and work should be clean on the live website; if yes just push»). Never give the owner untested SQL.
5. **Work chats** use the LOCAL database only (Docker), never production keys or live data, and never type passwords
   (quick login only). Temporary test data is marked «تجربة» and deleted after.
6. **One heavy check at a time** on a computer (tsc ~2 GB, the dev server grows to 4+ GB): before tsc / vitest / a
   build, check that none is already running. When the dev server hangs, it is almost always memory: restart it.
7. **Compact pages**: every app page fits one screen at 1366×768 and 375×812; photo-led sections; AI 3D icons only
   (never hand-drawn SVG); AR + FR always.
8. **SMS cost money and the WinSMS account is shared** with «MAZED»: keep texts ≤ 2 Arabic segments (70 chars each),
   one SMS per event.

---

## 6. Starting on the other computer

1. Clone/pull `lassadmazed-oss/allabina`, branch `v1`.
2. Put the env files in place (not in git): `.env` (local DB), `.env.local`, and the production env file only for
   the person who applies live migrations.
3. Local DB: Docker Desktop, then `npm run db:start` (Supabase local). If it starts empty: `npx supabase migration
   up`, `node scripts/env-local.mjs`, then the seeds (`seed-demo`, `seed-models`, `seed-examples`, `seed-ads-test`).
4. Dev server: `npm run dev` on :3300, with `NODE_OPTIONS=--max-http-header-size=65536` (Edge with many localhost
   cookies otherwise answers HTTP 431). First page loads compile slowly.
5. Checks: `npx tsc --noEmit`, `npx vitest run` (321 files / 4,002 tests pass at the time of this note).
   On 10/12 the first computer's LOCAL test database ended the day nearly empty (31 accounts, 0 projects, requests,
   invoices, payments, stories, site photos), probably after a Docker restart: on any machine, re-seed before testing
   (step 3). The live database is not affected.
6. Screenshots made today live on the first computer (`Desktop\allabina-v4\shots\…`), not in git.
