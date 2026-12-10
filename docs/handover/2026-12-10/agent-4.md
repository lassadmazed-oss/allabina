# Agent 4 (money, packs, sign-up agencies, accountant CSV, e-mail required): handover 10/12/2026

Written by agent 4 itself at the stop (it replaces the manager's short version in 6e3e6cd0). **Everything agent 4 did
is COMMITTED on `v1`; nothing of agent 4 is left uncommitted.** The last commit is `4f2e9829`. It was not pushed:
pushing is the manager's job.

## 1. Done today (all in v1)

### Partner packs: the owner's new rules

| Commit | What |
|---|---|
| `d422444a` | Partner packs, the owner's rules. **Welcome months**: Essentiel 2, Pro 3, Premium 4. They come on a partner's FIRST subscription only, after the paid months, and are written on the subscription and its invoice (`free_months`). **Premium unlimited**: a NULL limit means unlimited (`lib/pack-limits.ts` reads NULL as Infinity), shown «بلا حدود / Illimité / sans limite». **Agencies per pack** (`packs.branches_included`, `packs.branch_monthly_price`): Essentiel has none; Pro has 0 included, then 30 DT/month each; Premium has the head office + 1 agency included, then 30 DT/month each. AR + FR words are in `lib/i18n/v4/pack-offer.ts`. Pages: /packs, the partner's «abonnement» + «packs» + pro-forma, admin packs / abonnements / prospection pack, the invoice and pro-forma papers, the sales pitch. Migration `20270417090000_packs_bienvenue_illimite_agences.sql`. |
| `4db200f1` | Migration A, split for the deploy order: Premium's limits are left as they were in A. Applied on live 10/12 13:02. |
| `535033d6` | Migration B, `20270417090100_premium_illimite.sql`: Premium limits → NULL. Applied on live 10/12 13:23, AFTER the code that reads NULL as unlimited was live. The old code read NULL as 0 and hid Premium galleries, so this order matters. |
| `e5854b7d` | /admin/factures on a phone (375, FR + AR): «Enregistrer le paiement» fits its card, the filters sit on one row, the totals take less room (`styles/v4/admin-fit.css`). |
| `21cce5a9` | The accountant's invoices CSV: a «Mois offerts / الأشهر المجّانية» column after «Mois» (0 when none), in `lib/invoices.ts`. |

### Sign-up agencies

| Commit | What |
|---|---|
| `55b118ba` | Agencies at sign-up follow the chosen pack, with the same rule as «add an agency» later. The price line comes first. The servers enforce the cap (`lib/actions/auth.ts` supplierSignupAction + `lib/actions/company-link.ts`, `lib/branch-drafts.ts`). Forms: company wizard, logged-out company form, `components/BranchFields.tsx`. |

### E-mail required (owner: «make the email necessary, even at account creation»)

| Commit | What |
|---|---|
| `06cbae82` | Admin «Sans e-mail»: a tile on the partners board and a chip on the clients list, so the team can call people who have no e-mail. |
| `713ebeab` | The forced «أكمل إيميلك / Complétez votre e-mail» sheet in the client space (`citoyen/(espace)` layout) and the partner + architect space (`fournisseur/(portal)` layout). It has no close button, Esc does nothing and the page behind it is inert. It suggests a fix for slips (gmial → gmail). Once filled, it never shows again, and one e-mail serves all of the person's spaces. Staff are never blocked. Shared rules are in `lib/email-check.ts` (`cleanEmail`, `emailProblem`, `emailSuggestion`, `signupEmailError`); the save is in `lib/actions/person-email.ts` and `lib/person-email.ts`. |
| `4c40483d` | E-mail REQUIRED at every sign-up: client with a password, client phone door + simulator gate, «open my client space» from a company, company wizard step 2, logged-out company form. Adds `err.email_required` (ar/fr). Also the rbac fix for `savePersonEmailAction` (`requireSession` + its rights-table row in `tests/rbac.test.ts`). |
| `c4df38f7` | (committed by another chat with my exact lines) the server check in `supplierSignupAction`. |
| `969c194d` | Test pin for that server check. |
| `4f2e9829` | **QA fix, 10/12 afternoon**: a refused «Enregistrer» on the sheet (empty or misspelt address) followed by a good one within about 1 s did NOTHING. The good tap was dropped with no message, because of `components/NavProgress.tsx` (see §3 A). Now the address is checked first and only a good one submits: a `type="button"` + `requestSubmit()`, and Entrée does the same. Tested FR 1366 and AR 375 with real taps and with Entrée. |

### From the night of 09/12 (committed just after midnight)

- `1cc1cdb1` Money walk F4: invoices, pro-formas, statements and lists say «3 أشهر / شهر واحد / 12 شهر», not «3 شهراً».
- `c49bc43e` Money walk F8: a partner's renewal is offered after the last pack still to run, not on top of a queued one.

## 2. The QA walk of 10/12 afternoon (manager's order; stopped by the owner at the end)

On :3300, local database, quick login only. Results:

1. **A client with no e-mail → sheet → /citoyen pages: PASS** (AR 375 + FR 1366). Every /citoyen page loads (200), with
   no bad words, no overflow, no console errors.
2. **A company with no e-mail → sheet → /fournisseur pages + pack page: PASS after `4f2e9829`.**
   - /fournisseur/clients, /missions and /portfolio give 404 for a plain company: that is by design (bank-only /
     architect-only pages).
   - The pack page shows Premium «sans limite», the Pro and Premium agency lines, and no agencies for Essentiel.
   - The test company FRN-0001 had subscribed before, so its own page shows NO welcome months (first subscription only).
     The public /fr/packs shows «1 mois payé, 2/3/4 mois offerts».
3. **Admin records a client payment + marks a pack invoice paid: PASS.**
   - Two taps 80 ms apart gave 1 request and 1 payment row.
   - `email_outbox` gets a `payment.client` and a `payment.pack` row (status `skipped`, `not_configured` locally), each
     with its dedupe key.
   - The paid invoice fires the `pack_invoice_paid` notification.
   - SMS: locally `sms_settings.enabled` is OFF, so no `sms_log` row is written. When I switched it on for 17 s, one
     payment wrote one `sms_log` row (`payment_client`, status `dev`). It is off again.
4. **Admin search finds factures / sms / equipe: PASS with the «direction» account.** With «admin», «sms» and «equipe»
   find nothing, which is right: those pages need `users.manage` and only the direction test account has it.
5. **/admin/emails shows the new kinds: PASS** («Au client : paiement reçu», «Au partenaire : facture de pack payée»,
   and AR). **/admin/sms: PARTIAL**, see §3 B.

Screenshots are on the old computer only (`Desktop\allabina-v4\shots\qa-1012\`); they are not in the repo.

## 3. Known risks / not finished (none of these files is mine; reported to the manager)

**A. `components/NavProgress.tsx` (commit 1d089ed6, 09/12):** when a page refuses a submit itself (preventDefault) on a
form with a server action, NavProgress still locks that form for 1.5 s. A good tap within that time is dropped with no
message.
- My sheet no longer refuses a submit, so it is safe now.
- The same can still happen on the AuthRuntime sign-up forms: refused, the person fixes the field and taps again within
  1.5 s.
- Possible fix: do not lock when `event.defaultPrevented`, or unlock at once when no `next-action` request starts.

**B. `/admin/sms` (`app/[locale]/admin/sms/page.tsx`) and the payment SMS (`lib/sms-send.ts`, 29db71d9):**
- The page does not read `sms_log.template`, so a payment SMS looks like a code SMS with «—» in «Le code».
- The «dernières 24 h N / 100» box counts every sent SMS, payment ones too. The real daily cap (`codeFlow` →
  `codesToday`) counts codes only.
- `codeOfLog` matches by phone + time, so a payment SMS sent just after a code to the same number would show that
  code's fate.
- Possible fix: select `template`, show the kind, match codes only for `template = 'code'`, and count only codes in the
  box.

**C. The e-mail can still be emptied on the profile pages.** The client's «Mes informations»
(`lib/actions/citizen-account.ts` saveMyDetailsAction) and the company page (`lib/actions/portal.ts` saveCompanyAction)
accept an empty e-mail (saved as NULL). The forced sheet then asks again on the next page, so nobody stays without one
for long. The owner may want those two fields required too: a small change, but it needs the owner's yes.

**D. Not tested locally:** the phone-code door (`/citoyen/entrer`) with SMS ON. Local `sms_settings.enabled` stays off
on purpose: switching it on changes the sign-up door for every chat. No real e-mail or SMS was sent from this computer.

**E. Other notes:**
- The agency fee is 0 during the welcome months (the owner approved this).
- Local pack prices were set to the live ones (99 / 199 / 299, −20 % per year) through /admin/packs for the deck shots.
- At the stop, the full `npx vitest run` had 2 red tests from ANOTHER chat's unsaved password-reset edits:
  `tests/turnstile.test.ts` (`citoyen/mot-de-passe/page.tsx` has 4 widgets, expected 3) and
  `tests/v4-signed-in-hint.test.ts` (`lib/actions/citizen-portal.ts`). They are not from my work; `npx tsc --noEmit`
  passed.

## 4. Local test data

All cleaned, checked row by row against the before-state:
- the client CIT-00001's e-mail is back to empty, and the company FRN-0001's e-mail back to its test address;
- my 2 test payments are deleted; invoice FAC-2026-00005 is back to «issued» (row identical to before);
- my 3 outbox rows, 1 `sms_log` row and 1 notification are deleted; `sms_settings.enabled` is off.

`audit_logs` rows stay, because that table can't be deleted from. Two payments on PRJ-0001 (1234 and 777, cancelled)
and their outbox rows were made by another chat and left alone. No test Chrome or other process of mine is running.

## 5. How to test

- Unit tests:
  `npx vitest run tests/pack-offer.test.ts tests/pack-limits.test.ts tests/packs-periodes.test.ts tests/factures-mois-offerts.test.ts tests/signup-branches-pack.test.ts tests/sans-email-admin.test.ts tests/email-required.test.ts tests/money-walk-0912.test.ts`
  then `npx tsc --noEmit` and the full `npx vitest run`.
- In the browser (local database, quick login at `localhost:3300/ar/connexion`, never a typed password):
  - **The sheet:** blank the e-mail of the «citoyen» or «fournisseur» test account in the LOCAL database, open its
    space: the sheet shows, cannot be closed, refuses an empty or wrong address, suggests «gmail.com» for «gmial.com»,
    saves on the next tap and on Entrée, then never shows again. Put the e-mail back afterwards.
  - **Packs:** /fr/packs and /ar/packs show the welcome months, «Illimité» and the agency prices. A company that never
    subscribed sees the welcome months on its own «packs» page.
  - **Sign-up agencies:** /fr/fournisseur/inscription: Essentiel offers no agencies, Pro and Premium show the price line
    first and stop at the cap.
  - **Admin:** «Sans e-mail» on the partners board and the clients list. /admin/factures at 375 wide. The CSV export
    has «Mois offerts».
  - **Payment notices:** on a project's «finance» tab record a payment, and on /admin/factures/<id> mark an invoice
    paid. Check `email_outbox` (payment.client / payment.pack) in the local database, then delete those test rows.
