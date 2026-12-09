// النشر التلقائي (08/12/2026، Saif: «Set up auto-deploy»). يخدم في GitHub Actions بعد ما تنجح الاختبارات
// (.github/workflows/deploy.yml)، على كلّ push لـ v1. هي نفس وصفة النشر اليدوي (docs/PLAN.md «النشر»):
//
//   1. شنوّة اللي في الموقع توّا: /api/version (commit)، وإلّا آخر تاق prod/* (نشرة يدوية بلا commit).
//   2. ما ينشرش (أخضر): الكود هذا هو اللي منشور، ولّا فمّا push أحدث (هو ينشر)، ولّا التبديل ما يوصلش للموقع
//      (وثائق، اختبارات، أندرويد).
//   3. يوقف (أحمر، وما يتبدّل شي في الموقع):
//      - الكود هذا ينقصو حاجة من اللي منشور (نشرو يرجّع الموقع لتالي)؛
//      - ترحيلة ما تطبّقتش على القاعدة: البناية نفسها توقف (scripts/check-migrations.mjs). القاعدة ما يلمسهاش
//        أبداً: الترحيلة تتطبّق باليد (نسخة احتياطية قبل)، ومن بعد «Re-run failed jobs» في GitHub؛
//      - النشرة الجديدة فيها صفحة كانت تخدم وولّات غلطة، ولّا الرقعة متاع React ناقصة.
//   4. vercel deploy --prod --skip-domain ← فحص النشرة الجديدة (vercel curl) ← vercel promote.
//   5. بعد التبديل: warm-pages (الروابط المكسورة) + IndexNow + تاق prod/YYYY-MM-DD-HHMM (توقيت تونس).
//      warm-images ما يخدمش هنا: كاش التصاور بالجهة، وGitHub في أمريكا (يتخدّم من تونس كي يلزم).
//
//   node scripts/release-ci.mjs --dry   ← من الحاسوب: يقول شنوّة باش يعمل (1–3) بلا ما ينشر
//
// يلزمو VERCEL_TOKEN (سرّ في GitHub). بلاش ← ما ينشرش، ويقول علاش (الاختبارات تخدم ديما).
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const SITE = 'https://www.allabina.site'
const SCOPE = 'lassad-757960fc'
const VERCEL_CLI = 'vercel@65.17.0'
const UA = 'Mozilla/5.0 (allabina release-ci)'

/** صفحات تتفحص في النشرة الجديدة قبل التبديل، وتتقارن بالموقع توّا (العمومية 200، الفضاءات تحوّل للدخول) */
export const ROUTES = [
  '/ar', '/fr', '/ar/choix', '/ar/partenaires', '/ar/simulateur', '/ar/commencer', '/ar/modeles', '/ar/prix',
  '/ar/packs', '/ar/brique-par-brique', '/ar/etapes', '/ar/connexion', '/fr/connexion',
  '/ar/admin', '/ar/citoyen', '/ar/fournisseur', '/sitemap.xml', '/robots.txt',
]

/** الرقعة متاع React (#418، scripts/patch-react-hydration.mjs) في الـchunk متاع react-dom */
export const REACT_PATCH = /\.tag&&null!=[A-Za-z_$.]*stateNode&&\(/

/** ملفّ يوصل للموقع؟ push ما يمسّ كان الوثائق والاختبارات وأندرويد (.vercelignore) ما يستاهلش نشر */
export function reachesSite(file) {
  return !/^(docs\/|tests\/|android\/|demo-videos\/|\.github\/|\.claude\/|[^/]+\.md$)/.test(file)
}

/** صفحات تبدّلت للخايب: كانت تخدم في الموقع (2xx/3xx) وولّات غلطة، ولّا ما جاوبتش، ولّا 5xx */
export function routeProblems(rows) {
  return rows.filter(({ live, fresh }) => fresh === 0 || fresh >= 500 || (live > 0 && live < 400 && fresh >= 400))
}

/** اسم التاق كيما النشر اليدوي: prod/YYYY-MM-DD-HHMM بتوقيت تونس */
export function tagName(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)
  const p = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `prod/${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}`
}

/** يوقف النشر: الموقع ما يتبدّلش، والـjob يولّي أحمر */
class Stop extends Error {}
/** ما فمّا ما ينشر: الـjob أخضر */
class Skip extends Error {}

const dry = process.argv.includes('--dry')
const say = (line) => console.log(line)
const annotate = (kind, text) => console.log(`::${kind}::${text.replaceAll('\n', '%0A')}`)
function summary(lines) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`)
}

function run(command, args, options = {}) {
  return spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options })
}
function git(...args) {
  const r = run('git', args)
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr ?? '').trim()}`)
  return r.stdout.trim()
}
const gitOk = (...args) => run('git', args).status === 0

/** vercel <أمر> — المشروع من VERCEL_ORG_ID/VERCEL_PROJECT_ID، والتوكن من VERCEL_TOKEN (ما يتطبعش) */
function vercel(command, args, { showErrors = false } = {}) {
  // التوكن يتقرا من VERCEL_TOKEN في البيئة: --token يتعدّى لـ curl في «vercel curl» ويطيّح الفحص (09/12)
  return run('npx', ['--yes', VERCEL_CLI, command, '--scope', SCOPE, ...args], {
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', showErrors ? 'inherit' : 'pipe'],
    env: { ...process.env, VERCEL_TELEMETRY_DISABLED: '1' },
  })
}

/** يطلب صفحة من النشرة الجديدة (محميّة: تمرّ بـ vercel curl)، يحطّها في ملفّ، ويرجّع الحالة */
function curlDeployment(deployment, path, file) {
  const r = vercel('curl', [path, '--deployment', deployment, '--', '-s', '-o', file, '-w', '%{http_code}'])
  return Number((r.stdout ?? '').trim().slice(-3)) || 0
}

async function liveStatus(path) {
  try {
    const res = await fetch(SITE + path, { redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30_000) })
    await res.arrayBuffer()
    return res.status
  } catch {
    return 0
  }
}

/** النشرة اللي في الموقع: { build, commit } */
async function liveVersion() {
  const res = await fetch(`${SITE}/api/version`, { headers: { 'user-agent': UA }, cache: 'no-store', signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Stop(`${SITE}/api/version جاوب ${res.status}`)
  return res.json()
}

/** آخر تاق prod/* (النشر اليدوي يعمل واحد في كلّ نشرة) */
function newestProdTag() {
  const name = git('for-each-ref', '--sort=-creatordate', '--count=1', '--format=%(refname)', 'refs/tags/prod/')
  return name ? git('rev-parse', `${name}^{commit}`) : ''
}

/** شنوّة باش يتنشر، ولّا علاش لا (الخطوات 1–3) */
async function plan(sha) {
  if (!gitOk('fetch', '--quiet', '--force', '--tags', 'origin', '+refs/heads/v1:refs/remotes/origin/v1')) annotate('warning', 'git fetch فشل: نكمّل باللي عندي')
  const tip = gitOk('rev-parse', '-q', '--verify', 'origin/v1') ? git('rev-parse', 'origin/v1') : ''
  if (tip && tip !== sha && gitOk('merge-base', '--is-ancestor', sha, tip)) throw new Skip(`فمّا push أحدث على v1 (${tip.slice(0, 7)}): هو ينشر`)

  const live = await liveVersion()
  let liveCommit = typeof live.commit === 'string' ? live.commit : ''
  const source = liveCommit ? 'النشرة' : 'آخر تاق prod/*'
  liveCommit ||= newestProdTag()
  if (!liveCommit) throw new Stop('ما نجمتش نعرف شنوّة الكود اللي في الموقع')
  if (!gitOk('cat-file', '-e', `${liveCommit}^{commit}`)) {
    throw new Stop(`الكود اللي في الموقع (${liveCommit.slice(0, 7)}) موش في GitHub: ادفعو لـ v1 قبل، ولّا انشر باليد`)
  }
  liveCommit = git('rev-parse', `${liveCommit}^{commit}`)
  say(`في الموقع: ${live.build || '؟'} · ${liveCommit.slice(0, 7)} (${source})`)
  if (liveCommit === sha) throw new Skip('الكود هذا هو اللي في الموقع')
  if (!gitOk('merge-base', '--is-ancestor', liveCommit, sha)) {
    throw new Stop(`الكود هذا ينقصو ${liveCommit.slice(0, 7)} اللي في الموقع: نشرو يرجّع الموقع لتالي. اعمل merge لـ v1 قبل.`)
  }

  const changed = git('diff', '--name-only', liveCommit, sha).split('\n').filter(Boolean)
  const forSite = changed.filter(reachesSite)
  if (forSite.length === 0) throw new Skip(`التبديل (${changed.length} ملفّ) ما يوصلش للموقع: وثائق واختبارات برك`)
  const migrations = changed.filter((file) => /^supabase\/migrations\/[^/]+\.sql$/.test(file))
  if (migrations.length) say(`ترحيلات جديدة (البناية توقف كان ما تطبّقتش): ${migrations.map((f) => f.split('/').pop()).join('، ')}`)
  say(`باش يتنشر: ${sha.slice(0, 7)} — ${forSite.length} ملفّ يوصل للموقع (من ${changed.length})`)
  return { live }
}

function deploy(sha) {
  const r = vercel('deploy', ['--prod', '--skip-domain', '--yes', '--logs', '--archive=tgz', '--env', `APP_COMMIT=${sha}`], { showErrors: true })
  const url = (r.stdout ?? '').match(/https:\/\/[a-z0-9-]+\.vercel\.app/g)?.at(-1)
  if (r.status !== 0 || !url) {
    throw new Stop('البناية ولّا vercel deploy فشل (السبب في السطور اللي فوق؛ [check-migrations] = ترحيلة ما تطبّقتش): الموقع ما تبدّلش')
  }
  say(`النشرة الجديدة: ${url}`)
  return url
}

/** يفحص النشرة الجديدة قبل التبديل؛ يرجّع رقمها (dpl_…) */
async function checkDeployment(url, sha) {
  const dir = mkdtempSync(join(tmpdir(), 'release-ci-'))
  try {
    const fileOf = (path) => join(dir, path.replace(/[^a-z0-9]+/gi, '_') || 'root')
    const rows = []
    for (const path of ROUTES) {
      const fresh = curlDeployment(url, path, fileOf(path))
      const live = await liveStatus(path)
      rows.push({ path, live, fresh })
      say(`  ${fresh} (الموقع توّا ${live}) ${path}`)
    }
    const bad = routeProblems(rows)
    if (bad.length) throw new Stop(`النشرة الجديدة فيها صفحات خايبة: ${bad.map((r) => `${r.path} ${r.live}→${r.fresh}`).join('، ')}. الموقع ما تبدّلش.`)

    curlDeployment(url, '/api/version', fileOf('/api/version'))
    const version = JSON.parse(readFileSync(fileOf('/api/version'), 'utf8'))
    if (version.commit !== sha) throw new Stop(`النشرة الجديدة تقول commit=${version.commit || '؟'}، موش ${sha.slice(0, 7)}`)

    const chunk = readFileSync(fileOf('/ar'), 'utf8').match(/\/_next\/static\/chunks\/4bd1b696-[a-z0-9]+\.js/)?.[0]
    if (!chunk) annotate('warning', 'ما لقيتش الـchunk 4bd1b696 في /ar: الرقعة متاع React ما تفحصتش')
    else {
      curlDeployment(url, chunk, fileOf(chunk))
      if (!REACT_PATCH.test(readFileSync(fileOf(chunk), 'utf8'))) throw new Stop('الرقعة متاع React (#418) موش في البناية: الموقع ما تبدّلش')
      say('  الرقعة متاع React: موجودة')
    }
    return version.build
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

async function waitLive(build) {
  for (let i = 0; i < 40; i++) {
    const now = await liveVersion().catch(() => ({}))
    if (now.build === build) return true
    await new Promise((resolve) => setTimeout(resolve, 3000))
  }
  return false
}

function tag(sha, url) {
  const name = tagName()
  if (gitOk('rev-parse', '-q', '--verify', `refs/tags/${name}`)) {
    annotate('notice', `التاق ${name} موجود من قبل`)
    return ''
  }
  const env = {
    ...process.env,
    GIT_COMMITTER_NAME: 'github-actions[bot]',
    GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
  }
  const host = new URL(url).hostname.split('.')[0]
  const made = run('git', ['tag', '-a', name, '-m', `نشر تلقائي: ${sha.slice(0, 7)} ← ${host}`, sha], { env })
  const pushed = made.status === 0 && run('git', ['push', '--quiet', 'origin', `refs/tags/${name}`]).status === 0
  if (pushed) say(`التاق: ${name}`)
  else annotate('warning', `التاق ${name} ما تدفعش`)
  return pushed ? name : ''
}

async function main() {
  const sha = process.env.GITHUB_SHA || git('rev-parse', 'HEAD')
  say(`الكود: ${sha.slice(0, 7)}${dry ? ' (--dry)' : ''}`)
  if (!dry && !process.env.VERCEL_TOKEN) {
    throw new Skip('السرّ VERCEL_TOKEN ناقص في GitHub (Settings ← Secrets and variables ← Actions): ما نشرتش')
  }
  const { live } = await plan(sha)
  if (dry) return say('--dry: هنا يبدا النشر (deploy ← فحص ← promote)')

  const url = deploy(sha)
  const build = await checkDeployment(url, sha)
  const promoted = vercel('promote', [url, '--yes'], { showErrors: true })
  if (promoted.status !== 0) throw new Stop(`vercel promote فشل: الموقع مازال على ${live.build}`)
  if (!(await waitLive(build))) annotate('warning', `www ما ولّاش على ${build} بعد دقيقتين: شوف Vercel`)
  say(`الموقع توّا: ${build} (الرجوع: npx vercel promote ${live.build} --scope ${SCOPE} --yes)`)

  for (const [label, args] of [['warm-pages', ['scripts/warm-pages.mjs', SITE]], ['indexnow', ['scripts/indexnow.mjs']]]) {
    const r = run(process.execPath, args, { stdio: 'inherit' })
    if (r.status !== 0) annotate('warning', `${label} رجع ${r.status} (الموقع منشور؛ شوف السطور اللي فوق)`)
  }
  const tagged = tag(sha, url)
  summary([
    '### منشور ✅',
    `- الكود: \`${sha.slice(0, 7)}\``,
    `- النشرة: ${url} (\`${build}\`)`,
    tagged ? `- التاق: \`${tagged}\`` : '- التاق: ما تدفعش',
    `- الرجوع: \`npx vercel promote ${live.build} --scope ${SCOPE} --yes\``,
  ])
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    if (error instanceof Skip) {
      annotate('notice', error.message)
      summary(['### ما تنشرش (عادي)', error.message])
      return
    }
    annotate('error', error.message)
    summary(['### ما تنشرش ❌ — الموقع ما تبدّلش', error.message])
    process.exitCode = 1
  })
}
