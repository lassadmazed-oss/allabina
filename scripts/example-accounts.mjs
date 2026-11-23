// حسابات دخول للمعماريين «المثال» على قاعدة حقيقية — ليدخل صاحب المشروع بحساب المعماري ويرى فضاءه.
//
//   ALLOW_REMOTE_SEED=1 node scripts/example-accounts.mjs .env.production.local --fenetre
//
// «دو كونت تيست تاع دي architectes خلينا نشوفوا» (صاحب المشروع، 23/11/2026)، ثمّ اختار:
// «طلّعهم بحسابات دخول». على القاعدة المحلّية لا حاجة لهذا السكربت: seed-examples.mjs ينشئ
// الحسابات بكلمة سرّ التجربة، وصفحة الدخول تعرض زرّاً لكلّ واحد.
//
// · كلمة سرّ واحدة للحسابات الستّة، تُولَّد هنا على هذا الجهاز وتظهر لصاحبه وحده في نافذة فوق كلّ
//   النوافذ (ومنسوخة إلى الحافظة). لا تُكتب في أيّ مخرَج، ولا في ملفّ، ولا تمرّ في سطر أوامر.
// · كلّ تشغيل يولّد كلمة جديدة للستّة: من نسيها يعيد التشغيل، والقديمة تتوقّف.
// · الحسابات ببريد ‎@labina.test: معرّف دخول لا صندوق بريد — لا إيميل يصل إليه. وبريد المكتب
//   المثال في ملفّه (suppliers.email) يبقى صندوق الفريق كما وضعه seed-examples.mjs.
// · يُجرَّب عرض النافذة قبل أن يتبدّل شيء: كلمة بُدّلت ولم تُعرض لأحد حسابٌ مقفول.
// · ما يُكتب في الطرفية بالفرنسية: طرفية Windows تقلب الحروف العربية.
import { randomInt } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

const args = process.argv.slice(2)
const windowed = args.includes('--fenetre') && process.platform === 'win32'
process.loadEnvFile(args.find((a) => !a.startsWith('--')) ?? '.env.local')
const url = process.env.SUPABASE_URL ?? ''
const local = /127\.0\.0\.1|localhost/.test(url)
if (local) {
  console.error('Base locale : les comptes de demonstration sont crees par seed-examples.mjs (boutons de connexion rapide).')
  process.exit(1)
}
if (process.env.ALLOW_REMOTE_SEED !== '1') {
  console.error('Base reelle : relancer avec ALLOW_REMOTE_SEED=1 pour creer les comptes des architectes exemples.')
  process.exit(1)
}
if (!windowed) {
  console.error('Ajouter --fenetre : le mot de passe ne s affiche que dans une fenetre, jamais dans le terminal.')
  process.exit(1)
}

const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

const examples = JSON.parse(readFileSync(join('content', 'exemples', 'exemples.json'), 'utf8')).filter((e) => e.account)
for (const e of examples) {
  if (!/@labina\.test$/.test(e.account.email) || !e.company.endsWith('(مثال)')) throw new Error(`${e.slug}: compte ou nom non conforme`)
}
const emails = examples.map((e) => e.account.email)
const loginUrl = `${(process.env.SITE_URL ?? 'https://www.allabina.site').replace(/\/$/, '')}/ar/connexion`

// كلّ مكتب مثال يجب أن يكون محمَّلاً من قبل (seed-examples.mjs): لا حساب بلا شركة
const suppliers = new Map()
for (const e of examples) {
  const row = must(await sb.from('suppliers').select('id, ref').eq('company_name', e.company).maybeSingle(), `find ${e.slug}`)
  if (!row) {
    console.error(`${e.slug} : le cabinet exemple n existe pas sur cette base. Lancer d abord seed-examples.mjs.`)
    process.exit(1)
  }
  suppliers.set(e.slug, row)
}

// ── النافذة ──────────────────────────────────────────────────
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const ltr = (expr) => `([char]0x202A + ${expr} + [char]0x202C)` // البريد والكلمة من اليسار داخل النصّ العربي
function windowScript() {
  const lines = [
    q('كلمة سرّ حسابات المعماريين المثال (الستّة بنفس الكلمة):'),
    q(''),
    ltr('$p'),
    q(''),
    q('هي منسوخة توّا في الحاسوب. بعد «OK» تتحلّ صفحة الدخول:'),
    q('1) اكتب بريد واحد من هاذم:'),
    ...emails.map((m) => ltr(q(`   ${m}`))),
    q('2) اضغط في خانة كلمة السرّ، ثمّ Ctrl+V'),
    q('احفظ الكلمة عندك: إذا ضاعت، يتولّد غيرها بنفس الأمر.'),
  ]
  return [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Windows.Forms',
    '$p = $env:LABINA_TEMP',
    `$text = @(${lines.join(', ')}) -join [Environment]::NewLine`,
    `$title = ${q('اللَّبنة — حسابات المعماريين المثال')}`,
    '$opts = [System.Windows.Forms.MessageBoxOptions]::RtlReading -bor [System.Windows.Forms.MessageBoxOptions]::RightAlign',
    "if ($env:LABINA_WINDOW_DRY -eq '1') { Write-Output ('DRY ' + $text.Length); exit 0 }",
    'Set-Clipboard -Value $p',
    '$owner = New-Object System.Windows.Forms.Form',
    '$owner.TopMost = $true',
    "[System.Windows.Forms.MessageBox]::Show($owner, $text, $title, 'OK', 'Information', 'Button1', $opts) | Out-Null",
    '$owner.Dispose()',
    'Start-Process $env:LABINA_LOGIN_URL',
  ].join('\n')
}
function showWindow(secret, dry = false) {
  const run = spawnSync('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(windowScript(), 'utf16le').toString('base64')], {
    env: { ...process.env, LABINA_TEMP: secret, LABINA_LOGIN_URL: loginUrl, LABINA_WINDOW_DRY: dry ? '1' : '' },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  })
  return run.status === 0 && (!dry || /DRY \d+/.test(run.stdout ?? ''))
}
if (!showWindow('essai', true)) {
  console.error("La fenetre ne peut pas s'afficher sur ce poste. Rien n'a ete change.")
  process.exit(1)
}

// ── الكلمة ───────────────────────────────────────────────────
// حروف وأرقام لا تلتبس عند القراءة (لا 0/o ولا 1/l/i)، أربع مجموعات من أربعة، تبدأ بحرف
const LETTERS = 'abcdefghjkmnpqrstuvwxyz'
const ALPHABET = `${LETTERS}23456789`
const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const secret = [LETTERS[randomInt(LETTERS.length)] + group().slice(1), group(), group(), group()].join('-')

// ── الحسابات ─────────────────────────────────────────────────
const role = must(await sb.from('roles').select('id').eq('code', 'fournisseur').single(), 'role fournisseur')
let created = 0
for (const e of examples) {
  const { email, contact } = e.account
  let auth = await findAuthUser(sb, email)
  if (!auth) {
    const made = await sb.auth.admin.createUser({ email, password: secret, email_confirm: true })
    if (made.error || !made.data.user) throw new Error(`create ${email}: ${made.error?.message ?? 'no user'}`)
    auth = made.data.user
    created++
  } else {
    const changed = await sb.auth.admin.updateUserById(auth.id, { password: secret })
    if (changed.error) throw new Error(`password ${email}: ${changed.error.message}`)
  }
  const profile = must(await sb.from('users').select('id, kind').eq('id', auth.id).maybeSingle(), `profile? ${email}`)
  if (!profile) {
    must(await sb.from('users').insert({ id: auth.id, kind: 'supplier', full_name: contact, email }), `profile ${email}`)
    must(await sb.from('user_roles').insert({ user_id: auth.id, role_id: role.id }), `role ${email}`)
  } else if (profile.kind !== 'supplier') {
    throw new Error(`${email}: ce compte existe deja avec un autre type (${profile.kind})`)
  }
  // بريد المكتب في ملفّه لا يُمسّ هنا (صندوق الفريق): الحساب يُربط وحده
  must(await sb.from('suppliers').update({ user_id: auth.id, contact_name: contact }).eq('id', suppliers.get(e.slug).id), `link ${email}`)
  console.log(`${suppliers.get(e.slug).ref}  ${email}`)
}

console.log(`Comptes prets : ${examples.length} (${created} nouveaux). Le mot de passe est affiche dans une fenetre : regardez votre ecran.`)
if (!showWindow(secret)) {
  console.error("La fenetre s'est fermee sur une erreur. Relancez la commande : un nouveau mot de passe sera cree.")
  process.exit(1)
}
console.log(`Fenetre fermee. Page de connexion : ${loginUrl}`)
