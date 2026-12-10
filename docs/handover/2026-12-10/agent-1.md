# Agent 1: handover, 10/12/2026

Folder `Desktop\allabina-app`, branch `v1`. Tasks came from the manager chat. This note is not committed (the manager commits the notes).

## Commits today (mine, this afternoon)

| Hash | What |
|---|---|
| `56eb0815` | In-app sales deck (/admin/prospection/presentation): today's page shots, 13 in Arabic + 13 in French (public/pitch/, public/pitch/fr/), components/CommercialDeck.tsx, tests/commercial-deck.test.ts. |
| `4d421847` | Admin search finds PAGES too: every admin page and its main actions (AR, Tunisian, FR), recent pages, instant. lib/admin-pages.ts, lib/admin-pages-server.ts, components/admin/AdminSearch.tsx, AdminShell.tsx, lib/i18n/v4/admin-search.ts, styles/v4/admin-search.css, tests/admin-pages.test.ts. Includes the fix for the «reading 'then'» crash on /tache (the `pages` promise is optional and adopted with Promise.resolve). The manager later added 6 other-PC pages to the index. |
| `29db71d9` | «وصلنا خلاصك / Paiement reçu»: SMS + e-mail right after (1) a client's payment on his project, (2) a pack invoice marked paid, (3) AL LABINA paying a partner. Its migration `20270417110000_payment_notices.sql` was applied on live by the manager at 14:32 before the commit. |

Earlier commits today on admin search and the sales decks are in `git log`; the list above is what I am sure of from this afternoon.

### What 29db71d9 does (for whoever touches payments next)
- `lib/sms-send.ts`: one sender for notices, reusing the codes' WinSMS call (`sendViaWinSms` and `onDevMachine` are now exported from `lib/phone-codes.ts`; the codes behave as before). Rules: `sms_settings.enabled` off → no SMS; live switch on → WinSMS; dev machine → a `dev` line in sms_log only. Every send is one `sms_log` line (failures show in /admin/sms), keyed by `sms_log.dedupe_key` (unique), so one payment = one SMS.
- `lib/payment-notice-text.ts`: the SMS texts (Arabic ≤ 2 parts, French 1 plain part; amount in DT, reference, site host). `lib/payment-notices.ts`: `notifyClientPayment`, `notifyPackPaid`, `notifyPartnerPayment`; each re-reads the rows (cancelled/not paid → nothing) and never throws.
- E-mail: 3 outbox kinds `payment.client`, `payment.pack`, `payment.partner`, AR + FR templates in `lib/email-templates.ts`; no address → skipped.
- Called with `after()` in `lib/actions/projects.ts` (addClientPaymentAction), `lib/actions/partners.ts` (markPackInvoicePaidAction, only when the update really turned the invoice paid), `lib/actions/expenses.ts` (recordPaymentAction). Nothing on cancel. Workers' pay: not done (not asked yet).

## UNFINISHED: double-submit guard (NOT committed, on purpose)

**Goal (manager's order):** a double-clicked client payment or partner payment must record ONE payment, so one SMS/e-mail. Today two clicks, a retry or a re-sent form record it twice, and each sends its notice.

**State:** done and tested locally, NOT committed. The manager decided not to apply the migration today (it replaces the money function `record_payment`). The work goes to branch `wip/2026-12-10` with the manager.

**Do not commit the code without the migration being live first:** the code inserts `client_payments.request_key` and calls `record_payment` with `p_request`. Without the migration on live, every client and partner payment would fail.

### The 6 files, migration included (all mine, nothing else in them)
1. `supabase/migrations/20270417120000_payment_once.sql` (new). sha1 `851546735ebb3505…` (an earlier version `4e5c5266…` was replaced; only its last two rights lines differ).
   - `client_payments.request_key uuid` + unique index `client_payments_request_key_idx` (where not null).
   - `payments.request_key uuid` + unique index `payments_request_key_idx` (where not null).
   - `drop function record_payment(uuid, date, numeric, text, text, text, uuid)` and `create function record_payment(…, p_request uuid default null)`. The body is the one from `20261118090000_gestion.sql` (checked identical to the local DB), plus: after the invoice row lock and before the «exceeds» check, `if p_request is not null and exists (…) then raise exception 'payment already recorded'`; and the insert stores the key.
   - Ends with the blanket `revoke execute on all functions in schema public from public, anon, authenticated;` + `grant execute on all functions in schema public to service_role;` (required by tests/guards.test.ts; locally it changed the rights of 0 of 178 functions).
   - The old 7-argument call still works (the new argument has a default), so live code that has not been deployed yet keeps working once the migration is applied.
2. `lib/actions/projects.ts`: addClientPaymentAction reads `request_key` (uuid or null), inserts it; a unique violation (23505) with a key → redirect «payment_added» without a second audit or notice.
3. `lib/actions/expenses.ts`: recordPaymentAction passes `p_request`; 'already recorded' or 23505 with a key → redirect «payment_recorded».
4. `components/client/ClientPaymentsCard.tsx`: hidden `request_key = crypto.randomUUID()` in the add-payment form; the button is `SubmitOnce` (disabled while saving).
5. `app/[locale]/admin/commandes/[id]/page.tsx`: the same, in the record-payment form of each invoice.
6. `tests/payment-once.test.ts` (new): the two real actions sent twice with one key → one payment, one audit, one notice, «recorded»; two keys → two payments; no key or a bad key → recorded as before; a real «exceeds» still refused; pins on the forms, the migration order (lock → key → exceeds) and the rights.


A ready commit message was in my scratchpad on the old computer; the summary above says the same.

### Tested
- Local trial run of the migration, rolled back (0.6 s): same key twice → 'payment already recorded' (not «exceeds»); old 7-argument call works; client_payments same key twice → unique violation; payments ↔ expense-ledger lines stay 1:1; rights unchanged.
- Migration applied on the LOCAL database (`npm run db:migrate`). Note: the local DB recorded the earlier file version; the only difference is the two rights lines, with the same effect.
- On :3300 (local DB), project PRJ-0001 finance tab:
  - two submits at once from the page → React sends one POST; 1 payment row, 1 e-mail row;
  - two no-JavaScript posts of the same form at the same instant → both redirected, ONE payment row (the server guard under a real race);
  - after a save, the form carries a new key.
  - My 2 test payments there are cancelled (rows kept, as the app does).
- tsc 0 errors. `tests/payment-once.test.ts` + `tests/guards.test.ts` 30/30.

### Not tested
- Two simultaneous `record_payment` calls on committed rows: the guard triggers on invoices/payments stop cleaning up test rows, and the «recorded» triggers may send notices. Covered by the trial run plus the unique index (a late duplicate fails with 23505, which the action treats as «recorded»).
- Nothing on live.

### How to put it live (in this order)
1. Dry-run `20270417120000_payment_once.sql` on live inside `begin; … rollback;` (check: the 8-argument signature, `proacl` still only postgres + service_role, existing payments untouched).
2. The owner's yes.
3. Apply it on live.
4. Then commit the 6 files and push the code. Before the commit: `npx tsc --noEmit` and `npx vitest run`.

## Failing tests seen in other chats' uncommitted files (not mine)
Full run at 14:48: 3977/3980. Besides my migration's guard failure (fixed), these two:
- `tests/turnstile.test.ts` («app/[locale]/citoyen/mot-de-passe/page.tsx فيه الويدجت»: expected 3, got 4), from uncommitted edits in `app/[locale]/citoyen/mot-de-passe/page.tsx`.
- `tests/v4-signed-in-hint.test.ts` (lib/actions/citizen-portal.ts: expected 3, got 4), from uncommitted edits in `lib/actions/citizen-portal.ts`.
Both files belong to another chat's work in progress (password reset / sign-in). At 14:38, before those edits, the full suite was 3965/3965.

## Other known points / risks
- Payment notices: no real SMS or e-mail has reached a phone or inbox; this computer has no live keys. Local `sms_settings.enabled` is off (the codes use it too, so I left it).
- Local test data I changed: pack invoice FAC-2026-00006 is marked paid (end-to-end check of the pack notice); two cancelled client payments on PRJ-0001.
- Until the double-submit guard is live, a double-clicked client or partner payment still records twice and notifies twice.
- The console line «An unknown error occurred when fetching the script» on admin pages comes from components/InstallApp.tsx (service worker registration, caught); not from my work.

## How to test
- Targeted: `npx vitest run tests/payment-notices.test.ts tests/payment-once.test.ts tests/emails.test.ts tests/guards.test.ts tests/admin-pages.test.ts`
- Full: `npx tsc --noEmit`, then `npx vitest run`; one heavy check at a time.
- By hand on :3300 (local DB, quick login «مدير»):
  - client payment: /ar/admin/projets/<project>?tab=finance, «add payment». Then in the local DB: `select amount, request_key from client_payments order by created_at desc limit 3;` and `select kind, status from email_outbox order by created_at desc limit 3;`
  - pack invoice: /ar/admin/factures/<invoice>, «سجّل الخلاص» → an outbox row `payment.pack` (status skipped locally: e-mail is not configured).
  - partner payment: /ar/admin/commandes/<order>, record payment on an invoice (the local DB has no purchase invoices today; create one through the order page first).

I started no server; my test Chromes are closed.
