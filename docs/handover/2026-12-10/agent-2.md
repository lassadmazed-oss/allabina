# Agent 2: handover, 10/12/2026

Agent 2 worked in `Desktop\allabina-app`, branch `v1`, on tasks from the manager chat. This note lists:

- what is committed today (with hashes);
- what is unfinished and still uncommitted (exact files and next steps);
- known risks;
- how to test.

It contains no keys, passwords or real phone numbers.

## 1. Committed today (all on `v1`, by path, after `npx tsc --noEmit` and `npx vitest run` passed)

| Hash | What | Where |
|---|---|---|
| 7ce2be8b | SMS code: a late SMS still works (each «resend» no longer kills the code on its way) | `lib/phone-codes.ts`, door code. Live as hotfix 9c93ea6a |
| 2e300691 | /admin/sms shows the last 20 SMS (status, template, masked phone) | `app/[locale]/admin/sms/page.tsx` |
| ecedfa40 | /admin/sms counts strip: two by two on a phone (`.aa-strip--wrap`) | `styles/v4/admin-areas.css`, /admin/sms, tests `admin-sms-log-1012`, `admin-compact-b` |
| 87436bb4 | Team task pages /tache: empty states with a 3D icon, what is missing and who fills it | `components/tache/Parts.tsx` (`TaskEmpty`, `NoSite`), the 9 /tache pages, `lib/i18n/esp-equipe.ts`, `tests/tache-empty-1012.test.ts` |
| 68296823 | «نسيتها؟» for every account kind (see §2) | `lib/reset-accounts.ts` (new), `lib/reset-flow.ts`, `lib/actions/citizen-portal.ts` (reset part), tests |
| a8a7ba38 | After a reset by phone, a company or architect made by phone lands on its company page (as by e-mail) | `lib/actions/citizen-portal.ts` (`redeemCodeAction` redirect), pin in `tests/equipe.test.ts` |
| 3c7617f6 | The reset page intro and «code sent» line name every account kind (AR/FR) | `lib/i18n/ar.ts`, `lib/i18n/fr.ts` (`space.forgotLede`, `space.resetAccountSent`) |

Also today:

- **Review of 1180daa4 (Gmail sign-in).** Four points sent to the manager. The manager applied two of them in 09c0d9be: exact e-mail match, and at most 2 accounts tried per file e-mail. My point «an e-mail-made company can't sign in by phone» became e8f0f1a2 (manager).
- **Gmail sign-in QA by typing an e-mail and password in a browser.** Refused, per the owner's rule «Never type passwords». The manager agreed.

## 2. Password recovery as it is now (committed part)

The reset page is `/ar|fr/citoyen/mot-de-passe`. Step 1 takes a phone or an e-mail. One lookup in `lib/reset-accounts.ts` is used both when the code is sent and when it is used:

- **By phone:** the client file with an account. Otherwise exactly ONE company with that number on its company file; both the 8-digit form and the old spaced «2 3 3» form match.
- **By e-mail:** an exact match on the login e-mail, the client file e-mail or the company file e-mail. An account that logs in with that e-mail wins. Otherwise exactly one account, otherwise none.
- **Only real addresses:** a `.invalid` phone alias is never a target (`realEmail`).
- **Accounts left out:** suspended accounts.

Each account kind:

- **Client made by phone:**
  - Gmail typed: the code goes to the Gmail on the client file.
  - Phone typed: the old flow, unchanged.
- **Company or architect made by phone (it has a client file):**
  - Gmail typed: the code goes to the company e-mail.
  - Phone typed, then «code on my e-mail»: the company e-mail also counts as «registered».
  - The client file e-mail is NOT overwritten by another e-mail of the same account.
- **Company or architect made by e-mail (no client file):**
  - Phone typed: a request with no client file is created; «code on my e-mail» sends a user code to the company e-mail, and it is typed with the phone.
  - E-mail typed: works as before.
- **Staff:**
  - Login e-mail: works as before.
  - A Gmail on their client file works too, if their account was made by phone.
  - The new password still needs 12 characters.

After any of these, the new password is on the account itself, and a session opens with the real login (alias or e-mail). Redirects:

- staff go to /admin/compte;
- companies go to /fournisseur/entreprise;
- clients go to /citoyen.

## 3. UNFINISHED: «كود SMS على نمرتي» (code by SMS in the reset), coded, NOT committed

**State:** written and tested in a targeted way, but NOT committed. The full gate (`npx tsc --noEmit` + full `npx vitest run`) could not run before the stop: another chat's check was running.

**Targeted results:**
- `tests/reset-all-accounts-1012.test.ts`: 21/21 pass.
- `tests/rbac.test.ts`: 11/11 pass.
- `recuperation`, `phase4`, `equipe`, `securite`: passed earlier, before the last rbac edit.

**Uncommitted files (all mine; nobody else's lines were in them at the stop):**
- `lib/reset-sms.ts`: NEW, untracked. Contains:
  - `smsResetAccount(phone)`: who may reset by SMS;
  - `sendResetSms`;
  - `redeemResetSms`;
  - `devResetSmsCode`.
- `lib/phone-login.ts`: `takeBack` is now exported (one word plus one comment line).
- `lib/password-reset.ts`: `RESET_STEPS` gains `'sms'`.
- `lib/actions/citizen-portal.ts`:
  - imports `redeemResetSms`, `sendResetSms`;
  - new `resetBySmsAction` (after `resetByAgentAction`);
  - new `redeemSmsCode` (before `redeemCodeAction`);
  - in `redeemCodeAction`, one line after the password checks: `if (isUuid(str(form, 'sms'))) return redeemSmsCode(...)`.
- `components/ds/auth/RedeemFormDs.tsx`: optional `sms` prop, rendered as a hidden input.
- `app/[locale]/citoyen/mot-de-passe/page.tsx`:
  - `sms` search param and step;
  - the SMS card on the choice screen (only when `codeFlow()` is on);
  - `AxFlash` on the choice screen, so errors show;
  - the SMS code screen (6 digits; on this PC the dev code is shown on screen);
  - its Arabic/French text is inline with `L()`, not in `lib/i18n`.
- `tests/reset-all-accounts-1012.test.ts`:
  - a fake SMS service in the `@/lib/phone-codes` mock;
  - `delete()` in the fake query builder, and a `citizen_devices` table;
  - `phone_verified_at` on the fixtures;
  - a new describe block with 6 SMS cases.
- `tests/rbac.test.ts`: `resetBySmsAction` added to `PUBLIC`, with a comment next to its siblings.

**Rules it follows (same as the SMS door, `signInByPhone`):**
- Only the account that SIGNS IN with that phone (its auth e-mail is the phone alias): a client, or a company or architect made by phone.
- Never staff (e-mail only).
- Never an account that signs in by e-mail and merely has that phone on its file.
- A phone with no such account gets the same screen with a random id, and no SMS goes out.
- Code limits (`code_wait`, `code_too_many`, `code_cap`, `code_unavailable`, `code_send_failed`) are shown on the choice screen.
- Redeem order: the new password is checked first, then the code (spent once, when right).
- A phone proven for the first time goes through `takeBack`: devices forgotten, codes cancelled, the unproven e-mail removed. The person is told with the flash `welcome_email_removed`.

**Next steps:**
1. When no other `tsc` / `vitest` / `next build` is running, run `npx tsc --noEmit` and `npx vitest run`.
2. If both pass, run `git add -- lib/reset-sms.ts`, then commit by path:

```
git commit -m "..." -- lib/reset-sms.ts lib/phone-login.ts lib/password-reset.ts lib/actions/citizen-portal.ts components/ds/auth/RedeemFormDs.tsx "app/[locale]/citoyen/mot-de-passe/page.tsx" tests/reset-all-accounts-1012.test.ts tests/rbac.test.ts
```

   Check `git diff` on each file first: only these hunks should be there.
3. **Not seen on screen:** the SMS card itself. `sms_settings.enabled` is false on the local DB, and that switch is shared. To see the card, turn it on from /admin/sms when nobody else is testing the door. On this PC `codeFlow()` is `dev`: no SMS leaves, and the code shows on the SMS screen.

## 4. NOT STARTED: «agent calls me» for a company with no client file

**Today:**
- `askAgent` (`lib/reset-flow.ts`) returns at once when the request has no client file.
- `resetByAgentAction` also skips it (`!request.citizen`).
- The team's lists (`/admin/citoyens`, `lib/queries.ts` badge) only show requests WITH a client file.

So for an e-mail-made company typing its phone, «an agent calls me» notifies nobody. The screen still shows the company phone number.

**Planned design (manager agreed to the goal):**
1. **`askAgent`:** for a request with no client file, use `resetAccountForPhone(request.phone)`. When it is a supplier:
   - claim `agent_asked_at`;
   - `notify_staff` with permission `suppliers.approve` (the partner-account permission), kind `staff.password_reset`, payload name = company name, link `/admin/fournisseurs/<id>`;
   - `queue_email` to the team, as for clients.
2. **Actions:**
   - drop the `!request.citizen` guard in `resetByAgentAction`'s `after()`;
   - in `resetByEmailAction`'s no-client-file branch, ask an agent when the code was not sent.
3. **New action** `issuePartnerCodeAction` (new file, e.g. `lib/actions/partner-reset.ts`):
   - `requireStaff(locale, 'suppliers.approve')`;
   - the supplier's `user_id`, then `issueUserCode(userId, 24h)`;
   - mark that phone's pending requests with no client file as handled;
   - audit. This needs a label in `journal.actions` in ar/fr; the journal test may require it.
   - Return the code once, like `issueAccountCodeAction` for clients.
4. **UI** in `components/admin/areas/partners/PartnerFile.tsx` (V4, agent 4's area, so keep it small):
   - a small block when the partner has an account and no client file: «pending password request» (if any) plus a code issuer;
   - the issuer is a client component like `components/AccountCodeIssuer.tsx`, pointed at the new action.
5. **Redeem already works:** the person types the phone (company file) or the e-mail plus the code, then `redeemAccountCode` checks the user code.

## 5. Known risks

- **Shared or placeholder phones on company files.** Locally, 4 seed suppliers share one number. A reset by that phone finds no account (by design: «exactly one»), so those companies must use their e-mail.
- **A Gmail on two accounts.** The account that LOGS IN with it wins; otherwise nothing is sent. Example: an old e-mail-made partner account and a newer phone-made client file with the same Gmail. The Gmail resets the partner account; the client account is reset by phone.
- **A proven e-mail goes onto the client file** only when that file had none, or when the e-mail is not another e-mail of the same account.
- **SMS reset (uncommitted):**
  - a code-limit error tells the person that the phone has an account signing in with it. Accepted: the sign-up form already says «phone known»;
  - it touches two shared files lightly: the `RedeemFormDs` prop and the `takeBack` export.
- **Behaviour tests use a fake DB.** The new query shapes were checked once against the local DB through REST, and they work:
  - the join `citizens(id,user_id,...)`;
  - `ilike` on `users.email`;
  - `phone=in.(…)`.

  No end-to-end run in a browser: it would mean typing passwords.

## 6. How to test

- **Unit / behaviour (fake DB, the real reset actions and the real `loginAction`):**

  ```
  npx vitest run tests/reset-all-accounts-1012.test.ts tests/recuperation.test.ts tests/phase4.test.ts tests/equipe.test.ts tests/rbac.test.ts
  ```

  It covers: client, phone-made company, e-mail-made architect, staff, staff made by phone; by Gmail and by phone (and by SMS, uncommitted); the new password signs in by phone AND Gmail and the old one fails; nothing is sent to an alias, an unknown address or phone, a shared phone or a suspended account.
- **On the dev server (http://localhost:3300), logged out:**
  - open /ar/citoyen/mot-de-passe and type a phone or an e-mail of a local test account;
  - the code e-mail lands in the local outbox (/admin/emails); the stored copy hides the code;
  - don't type passwords in a browser (owner's rule). The redeem step is covered by the behaviour test.
- **SMS:** see §3, step 3.

## 7. Older leftovers (not today's task)

- **/admin/sms labels:** still inline. Move them to `lib/i18n` when `ar.ts` / `fr.ts` are free.
- **The /client rename:** tell the manager first.
- **Skeletons:** not started.
