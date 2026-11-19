// كلمة سرّ مؤقّتة لحساب من فريق اللَّبنة — تُولَّد هنا وتُعرض لصاحبها على شاشته، مرّة واحدة.
//
//   node scripts/temp-password.mjs <البريد> [ملفّ البيئة]
//
// طلب صاحب المشروع (19/11/2026): «اعمللي مود باس واعطيني تغيير مود باس تو نبدّلو أنا».
// كتابة الكلمة بيده في الطرفية (set-password.mjs) لم تمشِ معه: الحروف لا تظهر، والقاعدة
// 12 حرفاً. هنا لا يكتب شيئاً: ضغطة، تظهر له كلمة مؤقّتة، يدخل بها، والموقع يطلب منه
// حالاً أن يختار كلمته هو (صفحة «حسابي») — ولا يفتح له غيرها قبل ذلك.
//
// · الكلمة تُولَّد على هذا الجهاز وتُكتب على شاشة صاحبه وحدها: لا تُحفظ في ملفّ، ولا
//   تُقرأ من سطر الأوامر. وعلى قاعدة حقيقية يرفض السكربت أن يشتغل في غير طرفية (مخرَج
//   يُلتقط أو يُحوَّل إلى ملفّ): ما يُعرض هنا لا يراه إلّا من يجلس أمام الشاشة.
// · مؤقّتة فعلاً: الحساب يُعلَّم (temp_password) والموقع لا يفتح له إلّا صفحة تبديلها.
// · حساب موظّف في هذه المنصّة وحده. وعلى مشروع يتقاسمه موقع آخر الكلمة واحدة للبريد
//   الواحد: تتبدّل هناك أيضاً.
// · ما يُكتب على الشاشة بالفرنسية: طرفية Windows تقطّع الحروف العربية وتقلبها.
import { randomInt } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

// `--oui`: بلا سؤال التأكيد. صاحب المشروع لم يضغط «Entrée» في الطرفية يوم 19/11/2026 وجرّب
// الدخول قبل أن تُولَّد الكلمة: من يكتب الأمر بهذه العلامة قد أكّد، فتظهر الكلمة حالاً.
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'))
const [email, envFile = '.env.local'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (!email || !email.includes('@')) {
  console.error('Usage : node scripts/temp-password.mjs <e-mail> [fichier .env] [--oui]')
  process.exit(1)
}
process.loadEnvFile(envFile)

const host = new URL(process.env.SUPABASE_URL ?? 'http://invalid').hostname
const local = host === '127.0.0.1' || host === 'localhost'
const terminal = process.stdin.isTTY && process.stdout.isTTY
if (!local && !terminal) {
  console.error("A lancer dans un vrai terminal : le mot de passe provisoire s'affiche a l'ecran, pour vous seul.")
  process.exit(1)
}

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

// حروف وأرقام لا تلتبس عند القراءة (لا 0/o ولا 1/l/i)، أربع مجموعات من أربعة: تُقرأ وتُكتب بسهولة
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const password = [group(), group(), group(), group()].join('-')

const { error } = await sb.auth.admin.updateUserById(user.id, { password, app_metadata: { ...(user.app_metadata ?? {}), temp_password: true } })
if (error) {
  console.error(`Echec : ${error.message}`)
  process.exit(1)
}

console.log('')
console.log('  Mot de passe provisoire :')
console.log('')
console.log(`      ${password}`)
console.log('')
console.log(`1) Ouvrez ${(process.env.SITE_URL ?? 'https://www.allabina.site').replace(/\/$/, '')}/ar/connexion`)
console.log(`2) E-mail : ${email}   Mot de passe : celui ci-dessus (avec les tirets).`)
console.log('3) Le site vous demande tout de suite de choisir VOTRE mot de passe (12 caracteres au minimum).')
console.log('')
console.log("Ce mot de passe provisoire ne sert qu'a entrer une fois : fermez cette fenetre apres l'avoir change.")
