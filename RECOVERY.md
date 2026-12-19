# allabina: lost storage files, status and what to do next

> **بالعربي:** من 3264 ملفّ ضايع، رجعو 536 نسخة مطابقة بالضبط على المشروع الجديد. زيدهم 364 مقاس تصنعو من المقاسات اللي رجعت. باقي 335 ملفّ أصلي ما لقينا منهم حتّى شيء. هذا الفرع فيه القائمة المحدّثة والسكريبتات للكمبيوتر الآخر.

Written 19/12/2026 by the Claude session on Saif's computer (al-labina-cat/commercial-role).
For **the Claude agent on the owner's other computer**. Read this whole file before doing anything.

## 1. What is already done (do not redo)

The live site (www.allabina.site) runs on the NEW Supabase project `yxwtinldeieomlzxqwpe`. The old project
`cssdvlhluaogdjcgnnga` is restricted (HTTP 402, cached-egress quota) and its 3264 storage files could not be copied.

On Saif's computer we found **536 exact copies**: same size and same MD5 as the old `storage.objects.metadata.eTag`. They came from:
- browser caches: Chrome, Edge, Antigravity and WhatsApp Desktop;
- `Downloads`;
- **the local Supabase storage in Docker** (159 files that no browser had cached).

All 536 are uploaded to the new project.

From those, **364 stand-ins** were made: for a picture whose original is lost, every missing size and the original path were rebuilt from the
best exact size we had, with the site's own settings (`lib/photo-resize.ts`: WebP q72, AVIF q50, JPEG q86 mozjpeg).
They are uploaded too, so 288 pictures now show everywhere. A stand-in is lower quality than the real file.

`restored.json` lists all 900 keys (`bucket/name`):
- `how: "exact"`: the real file. Never send it again.
- `how: "stand-in"`: a rebuilt copy. **An exact copy is still wanted** and should replace it.

## 2. What is still missing → `still-missing.json` (2002 entries, same format as the kit)

The list holds only files that still matter: pictures whose original is not back.
- **335 originals with nothing at all:**
  - partner-photos 204;
  - site-photos 93;
  - site-videos 19;
  - citizen-docs 9;
  - voice-notes 5;
  - model-photos 4;
  - project-docs 1.
- **84 originals that only have a stand-in**, plus their sizes (`standIn: true`).
- Any size (`*.w160/320/640/960/1280.webp|avif|jpg`) is useful: one exact size lets us rebuild the rest.

Files whose original is already back in the new project are **not** in the list. The site makes their sizes by itself.

## 3. What to do on the other computer

Rules:
- **Read only.**
- Upload nothing unless the owner says so.
- Do not change, delete or move existing files.
- No keys printed.
- Do not touch the `v1` or `main` branches. A push to `v1` deploys the live site.
- **Never commit the recovered files themselves to git.** This repository is PUBLIC, and the site photos are private.

1. Get this branch:
   ```
   git fetch origin recovery/storage-files
   git worktree add ../recovery-note recovery/storage-files
   ```
   Or download the files from GitHub.
2. Scan disks and browser caches with the **new list**:
   ```
   node recover-scan.mjs still-missing.json "%USERPROFILE%\Desktop\allabina-recovered" "%USERPROFILE%" D:\ E:\
   ```
3. If Docker Desktop is installed and has local Supabase projects (they are named `supabase_storage_*`), start them, then run:
   ```
   node scan-docker-storage.mjs still-missing.json "%USERPROFILE%\Desktop\allabina-recovered"
   ```
4. Also worth a look:
   - Android or iPhone backups on that PC;
   - WhatsApp Desktop media;
   - any phone folder synced to the PC.

   Site photos were often sent as raw JPEGs from phones, so the same file may sit there unchanged.
5. Deliver, either way:
   - **(a)** Zip `allabina-recovered` and send it to Saif by Drive, WhatsApp or USB. Saif's session checks every MD5 again and uploads it.
   - **(b)** Only if the owner says so, and that computer has the new project's `.env.production.local`, upload it yourself.

     Dry run first:
     ```
     node upload-recovered.mjs <path>\.env.production.local "%USERPROFILE%\Desktop\allabina-recovered" --dry
     ```
     Then run it again without `--dry`. It refuses any project other than the new one, never overwrites a real file, and replaces stand-ins with exact copies.
6. Commit to **this branch only**: an updated `restored.json` (keys you uploaded, `how: "exact"`) and a short line under
   "Log" below. Then push `recovery/storage-files`. Saif's session reads it from here.

## 4. The old project may open again by itself

Supabase docs: a Free-plan restriction "lifts when your quota refills at the start of the next billing cycle"
(<https://supabase.com/docs/guides/platform/billing-faq>). Upgrading the old project's organisation to Pro also lifts it at once, but that needs the owner's lost account.

When it opens, **every** file can be downloaded with the old project's service key. That key is on Saif's computer only.
**Saif's session will do that download. Do not download from the old project on the other computer**, so its quota is not used twice.
Also never run `scripts/warm-images.mjs`: it caused the restriction.

## Log

- 19/12 ~17:10 (Saif's computer):
  - 536 exact copies uploaded, 364 stand-ins uploaded.
  - Live checks: `/ar/partenaires` 80/80 pictures load, `/ar` 80/80, `/ar/modeles` 80/80.
  - Nothing found on the Android emulator disk (it is encrypted) or in Saif's Google Drive (no pictures there).
