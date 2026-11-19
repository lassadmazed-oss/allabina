// كلمة سرّ مؤقّتة لحساب من فريق اللَّبنة — تُولَّد هنا وتُعرض لصاحبها على شاشته، مرّة واحدة.
//
//   node scripts/temp-password.mjs <البريد> [ملفّ البيئة] [--oui] [--fenetre]
//
// طلب صاحب المشروع (19/11/2026): «اعمللي مود باس واعطيني تغيير مود باس تو نبدّلو أنا».
// كتابة الكلمة بيده في الطرفية (set-password.mjs) لم تمشِ معه: الحروف لا تظهر، والقاعدة
// 12 حرفاً. هنا لا يكتب شيئاً: تظهر له كلمة مؤقّتة، يدخل بها، والموقع يطلب منه حالاً أن
// يختار كلمته هو (صفحة «حسابي») — ولا يفتح له غيرها قبل ذلك.
//
// · الكلمة تُولَّد على هذا الجهاز وتُعرض لصاحبه وحده: لا تُحفظ في ملفّ، ولا تُقرأ من سطر
//   الأوامر. وعلى قاعدة حقيقية يرفض السكربت أن يكتبها في مخرَج يُلتقط أو يُحوَّل إلى ملفّ.
// · `--fenetre` (Windows): الكلمة لا تُكتب في الطرفية أصلاً — تُنسخ إلى الحافظة وتظهر في
//   نافذة فوق كلّ النوافذ، ثمّ تُفتح صفحة الدخول. صاحب المشروع لم يجد الكلمة في تبويب
//   الطرفية يوم 19/11: نافذة أمام عينيه و«Ctrl+V» أسهل من قراءة سطر في طرفية.
// · `--oui`: بلا سؤال التأكيد (لم يضغط «Entrée» في الطرفية وجرّب الدخول قبل أن تُولَّد).
// · مؤقّتة فعلاً: الحساب يُعلَّم (temp_password) والموقع لا يفتح له إلّا صفحة تبديلها.
// · حساب موظّف في هذه المنصّة وحده. وعلى مشروع يتقاسمه موقع آخر الكلمة واحدة للبريد
//   الواحد: تتبدّل هناك أيضاً.
// · ما يُكتب في الطرفية بالفرنسية: طرفية Windows تقطّع الحروف العربية وتقلبها.
import { randomInt } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'
import { showWindow } from './lib/password-window.mjs'

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
const [email, envFile = '.env.local'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!email || !email.includes('@')) {
  console.error('Usage : node scripts/temp-password.mjs <e-mail> [fichier .env] [--oui] [--fenetre]')
  process.exit(1)
}
process.loadEnvFile(envFile)

const host = new URL(process.env.SUPABASE_URL ?? 'http://invalid').hostname
const local = host === '127.0.0.1' || host === 'localhost'
const terminal = process.stdin.isTTY && process.stdout.isTTY
const windowed = flags.includes('--fenetre') && process.platform === 'win32'
// في النافذة لا يُكتب شيء من الكلمة في المخرَج؛ بدونها، على قاعدة حقيقية، الطرفية شرط
if (!local && !terminal && !windowed) {
  console.error("A lancer dans un vrai terminal : le mot de passe provisoire s'affiche a l'ecran, pour vous seul.")
  process.exit(1)
}

const loginUrl = `${(process.env.SITE_URL ?? 'https://www.allabina.site').replace(/\/$/, '')}/ar/connexion`

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())
const user = await findAuthUser(sb, email.trim().toLowerCase())
const { data: profile } = user ? await sb.from('users').select('kind, status').eq('id', user.id).maybeSingle() : { data: null }
if (!user || !profile || profile.kind !== 'staff') {
  console.error(`${email} : ce n'est pas un compte du personnel sur cette plateforme.`)
  process.exit(1)
}

console.log(`Compte : ${email}`)
console.log('Un mot de passe PROVISOIRE va remplacer le mot de passe actuel de ce compte.')
if (terminal && !flags.includes('--oui')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await rl.question('Appuyez sur Entree pour continuer (ou tapez N puis Entree pour annuler) : ')
  rl.close()
  if (answer.trim() !== '') {
    console.log("Annule. Rien n'a ete change.")
    process.exit(0)
  }
}

// النافذة تُجرَّب قبل أن يتبدّل شيء: كلمة بُدّلت ولم تُعرض لأحد حسابٌ مقفول
if (windowed && !showWindow({ password: 'essai', email, loginUrl, dry: true })) {
  console.error("La fenetre ne peut pas s'afficher sur ce poste. Rien n'a ete change. Relancez sans --fenetre.")
  process.exit(1)
}

// حروف وأرقام لا تلتبس عند القراءة (لا 0/o ولا 1/l/i)، أربع مجموعات من أربعة: تُقرأ وتُكتب بسهولة.
// الحرف الأوّل حرف لا رقم: كلمة تبدأ برقم قد تُعرض مقلوبة المجموعات وسط نصّ عربي.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz'
const ALPHABET = `${LETTERS}23456789`
const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const first = LETTERS[randomInt(LETTERS.length)] + group().slice(1)
const password = [first, group(), group(), group()].join('-')

const { error } = await sb.auth.admin.updateUserById(user.id, { password, app_metadata: { ...(user.app_metadata ?? {}), temp_password: true } })
if (error) {
  console.error(`Echec : ${error.message}`)
  process.exit(1)
}

if (windowed) {
  console.log('Mot de passe provisoire cree et copie. Il est affiche dans une fenetre : regardez votre ecran.')
  if (showWindow({ password, email, loginUrl })) {
    console.log(`Fenetre fermee. La page de connexion s'ouvre : ${loginUrl}`)
    console.log('Dans la case « mot de passe » : Ctrl+V. Le site demande ensuite de choisir VOTRE mot de passe.')
    process.exit(0)
  }
  if (!terminal && !local) {
    console.error("La fenetre s'est fermee sur une erreur. Relancez la commande : un nouveau mot de passe provisoire sera cree.")
    process.exit(1)
  }
  console.log("La fenetre n'a pas pu s'afficher : le mot de passe est ecrit ci-dessous.")
}

console.log('')
console.log('  Mot de passe provisoire :')
console.log('')
console.log(`      ${password}`)
console.log('')
console.log(`1) Ouvrez ${loginUrl}`)
console.log(`2) E-mail : ${email}   Mot de passe : celui ci-dessus (avec les tirets).`)
console.log('3) Le site vous demande tout de suite de choisir VOTRE mot de passe (12 caracteres au minimum).')
console.log('')
console.log("Ce mot de passe provisoire ne sert qu'a entrer une fois : fermez cette fenetre apres l'avoir change.")
