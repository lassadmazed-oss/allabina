# Agent 4 (money, packs, catalogue, settings): handover 10/12/2026

Written by the manager from agent 4's reports (agent 4 did not answer the stop in time). Everything agent 4 did today
is COMMITTED; nothing of agent 4 is left uncommitted.

## Done today (all in v1)

| Commit | What |
|---|---|
| `d422444a` | Partner packs, the owner's rules: welcome months (Essentiel 2, Pro 3, Premium 4) on a partner's FIRST subscription, after the paid months, recorded on the subscription and its invoice (`free_months`); Premium unlimited (NULL limits read as Infinity in `lib/pack-limits.ts`, shown «بلا حدود / Illimité»); agencies per pack (`packs.branches_included`, `packs.branch_monthly_price`: Pro 30 DT/month each, Premium 1 included then 30 DT/month). AR + FR in `lib/i18n/v4/pack-offer.ts`. |
| `4db200f1` | Migration A for the deploy order (Premium limits unchanged in A). Applied on live 10/12 13:02. |
| `535033d6` | Migration B: Premium limits → NULL. Applied on live 10/12 13:23, AFTER the code that reads NULL as unlimited was live (the old code read NULL as 0 and hid Premium galleries). |
| `e5854b7d` | /admin/factures at 375 (FR and AR): «Enregistrer le paiement» fits its card, filters on one row, tighter totals. |
| `55b118ba` | Sign-up agencies follow the chosen pack (same rule as «add an agency»), price line first; servers enforce the cap. |
| `21cce5a9` | Accountant CSV: «Mois offerts / الأشهر المجّانية» column after «Mois» (0 when none). |
| `06cbae82` | Admin «Sans e-mail» tile (partners board) and chip (clients list). |
| `713ebeab` | Forced «أكمل إيميلك» sheet in the client, partner and architect spaces (no close/Esc, page inert, gmial→gmail hint, filled = never again, one e-mail for all the person's spaces, staff never blocked). Shared rules: `lib/email-check.ts` (`cleanEmail`, `emailProblem`, `emailSuggestion`, `signupEmailError`). |
| `4c40483d` | E-mail REQUIRED at every sign-up (client with password, client phone door + simulator gate, «open my client space» from a company, company wizard step 2, logged-out company form) + `err.email_required`; rbac fix for `savePersonEmailAction` (`requireSession` + its rights-table row). |
| `969c194d` | Test pin: the logged-out company sign-up server check (the 2 lines in `supplierSignupAction` were committed by the manager as `c4df38f7`). |

## Known limits / not tested

- The phone-code door (`/citoyen/entrer`) with the SMS flow ON was not tested locally (local `sms_settings.enabled` is
  off on purpose: switching it on changes the sign-up door for every chat).
- A person can still clear their e-mail on their profile pages; the forced sheet then asks again on the next page.
- The agency fee is 0 during the welcome months (the owner approved).
- Local prices were set to the live ones (99/199/299, −20 %/year) through /admin/packs for the deck shots.

## How to test

`npx vitest run tests/pack-offer.test.ts tests/pack-limits.test.ts tests/packs-periodes.test.ts tests/factures-mois-offerts.test.ts`
and the e-mail-required tests (search the tests folder for `email_required` and `أكمل إيميلك`). In the browser
(local DB, quick login): a client or company with no e-mail sees the sheet; /packs and the partner's pack page show
the welcome months, «Illimité» and the agency prices.
