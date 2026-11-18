// كلمة سرّ جديدة لحساب من فريق اللَّبنة — يكتبها صاحبها بيده في الطرفية.
//
//   node scripts/set-password.mjs <البريد> [ملفّ البيئة]
//
// لماذا سكربت: كلمة السرّ القديمة لا تُقرأ من أيّ مكان (القاعدة تحفظ بصمتها فقط)،
// والمنصّة بلا استرجاع بالبريد بعد. من نسي كلمته يكتب واحدة جديدة هنا.
//
// · الكلمة تُكتب مرّتين، لا تظهر على الشاشة، ولا تُقرأ من سطر الأوامر ولا من
//   متغيّر بيئة — فلا تبقى في سجلّ الطرفية ولا في ملفّ.
// · حساب موظّف في هذه المنصّة وحده: بريد مواطن أو مزوّد أو بريد غير مسجَّل يُرفض.
// · على مشروع يتقاسمه موقع آخر، الكلمة واحدة للبريد الواحد: تتبدّل هناك أيضاً.
// · ما يُكتب على الشاشة بالفرنسية: طرفية Windows تقطّع الحروف العربية وتقلبها،
//   وصاحب الحساب يجب أن يقرأ ما يُطلب منه.
import { createClient } from '@supabase/supabase-js'
import { askHidden } from './lib/ask-hidden.mjs'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

const MIN = 12
const [email, envFile = '.env.local'] = process.argv.slice(2)
if (!email || !email.includes('@')) {
  console.error('Usage : node scripts/set-password.mjs <e-mail> [fichier .env]')
  process.exit(1)
}
if (!process.stdin.isTTY) {
  console.error('A lancer dans un vrai terminal : le mot de passe se tape au clavier.')
  process.exit(1)
}
process.loadEnvFile(envFile)

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())

const user = await findAuthUser(sb, email.trim().toLowerCase())
const { data: profile } = user ? await sb.from('users').select('kind, status, full_name').eq('id', user.id).maybeSingle() : { data: null }
if (!user || !profile || profile.kind !== 'staff') {
  console.error(`${email} : ce n'est pas un compte du personnel sur cette plateforme.`)
  process.exit(1)
}
console.log(`Compte : ${email}`)
console.log('')

const cancelled = () => {
  console.error("Annule. Rien n'a ete change.")
  process.exit(130)
}

const first = await askHidden(`1) Tapez le NOUVEAU mot de passe (${MIN} caracteres au minimum ; rien ne s'affiche, c'est normal) puis Entree : `)
if (first === null) cancelled()
if (first.length < MIN) {
  console.error(`Trop court : ${MIN} caracteres au minimum. Rien n'a ete change. Relancez la commande.`)
  process.exit(1)
}
const second = await askHidden('2) Retapez-le puis Entree : ')
if (second === null) cancelled()
if (first !== second) {
  console.error("Les deux saisies sont differentes. Rien n'a ete change. Relancez la commande.")
  process.exit(1)
}

const { error } = await sb.auth.admin.updateUserById(user.id, { password: first })
if (error) {
  console.error(`Echec : ${error.message}`)
  process.exit(1)
}
console.log('')
console.log('OK. Mot de passe change. Connectez-vous maintenant sur le site avec cet e-mail et ce mot de passe.')
