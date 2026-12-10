# AL LABINA app — read this first (for any AI agent working in this repo)

This is the real code of **https://www.allabina.site** (Next.js 15 App Router, React 19, Supabase/PostgREST; live
database schema `v1`, local database schema `public`). The owner speaks Tunisian Arabic / French / English, often in
short messages with typos: answer in plain words, no jargon.

## START HERE (work moved to this computer on 10/12/2026)

1. Read **`docs/handover/2026-12-10/MANAGER.md`** fully: what is live, the database state, everything done on
   10/12, the open questions for the owner, the list of what is left (with ready-to-send briefs), the working rules.
2. Read the agent notes next to it (`agent-1.md` … `agent-5.md`) for the piece you continue: exact files, state,
   next steps, how to test.
3. Unfinished code is on the branch **`wip/2026-12-10`** (never merge it whole; take the files of one piece, see
   MANAGER.md §4).
4. Check what is live: `https://www.allabina.site/api/version` (shows the commit) and `git fetch` (another computer
   and another developer also push to `v1`).
5. Then ask the owner the 3 open questions of MANAGER.md §2 (e-mails not received, the real Gmail sign-in test,
   rotating tokens) and start with task #1 of MANAGER.md §3 unless the owner says otherwise.

## Rules that matter (details in MANAGER.md §5)

- **Branch `v1` only. A push to GitHub `lassadmazed-oss/allabina` `v1` PUBLISHES the live site by itself** (GitHub
  Actions: typecheck + tests, then Vercel). Push only a merged, fully tested hash (`npx tsc --noEmit`, `npx vitest run`,
  plus `npx next build` when routing, middleware or server actions changed). Never run `scripts/release-ci.mjs` by hand.
- **Before any push**: `git fetch`, look at what others pushed, merge it, test, then push.
- **Database changes** = a new file in `supabase/migrations/` (name sorts after the newest). The production build STOPS
  if a migration file is not applied on live, so: back up live, dry-run the file on live inside `begin … rollback`,
  apply with `ALLOW_REMOTE_MIGRATE=1 node scripts/migrate-schema.mjs <production env file>`, THEN push the file. Live
  database changes need the owner's yes (safe additive ones that were dry-run and backed up: the owner said «if
  clean, just push»). Never give the owner raw SQL to run.
- **Secrets**: the repo is PUBLIC. Never write a key, token, password, database URL or a person's phone/e-mail in a
  file, a commit, a test or a doc. Env values live in `.env*` (gitignored) and Vercel/GitHub settings only.
- **Several chats at once**: commit only your own files (`git commit -m "…" -- <paths>`), never `git add -A`, never
  reset/stash/checkout others' changes. One dev server (:3300) and one heavy check (tsc / vitest / build) at a time.
- **Test with the LOCAL database** (Docker, `npm run db:start`); never live data for experiments. Work chats never type
  passwords (quick login on `localhost:3300/ar/connexion`).
- **Design**: every app page fits one screen at 1366×768 and 375×812; Arabic (RTL) + French always; real photos in
  sections; icons are AI-made 3D images only (never hand-drawn SVG); compact, clean, fast.
- **When a step is done**, tell the owner in plain words: what changed and where, the commit hash, what is not done or
  not tested.
