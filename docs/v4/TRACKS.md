# V4: who works where (written by the manager; this file wins over everything else)

The manager is the Claude chat open in the `allabina desing` folder (the one that wrote `v4-agents/*.md`). It builds this base, merges every track into `v4/base`, runs the checks, and publishes only when the owner says "سجل وانشر".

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
