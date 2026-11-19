// حالة حساب موظّف — للتشخيص حين لا يمشي الدخول. قراءة فقط، وبلا أيّ سرّ في المخرَج.
//
//   node scripts/account-status.mjs <البريد> [ملفّ البيئة]
//
// يقول: هل الحساب موجود ومؤكَّد، هل كلمته مؤقّتة (scripts/temp-password.mjs)، متى تبدّل
// آخر مرّة، متى دخل آخر مرّة، وما ملفّه وأدواره في المنصّة. لا كلمة سرّ، لا مفتاح، لا رمز.
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

const [email, envFile = '.env.local'] = process.argv.slice(2)
if (!email || !email.includes('@')) {
  console.error('Usage : node scripts/account-status.mjs <e-mail> [fichier .env]')
  process.exit(1)
}
process.loadEnvFile(envFile)
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())

const user = await findAuthUser(sb, email.trim().toLowerCase())
if (!user) {
  console.log('auth user: NOT FOUND')
  process.exit(0)
}
const ago = (iso) => (iso ? `${Math.round((Date.now() - Date.parse(iso)) / 60000)} min ago` : 'never')
console.log('auth user: found')
console.log('email confirmed:', !!user.email_confirmed_at)
console.log('banned:', !!user.banned_until)
console.log('temp_password flag:', user.app_metadata?.temp_password ?? '(absent)')
console.log('updated:', ago(user.updated_at))
console.log('last sign-in:', ago(user.last_sign_in_at))
const { data: profile } = await sb.from('users').select('kind, status').eq('id', user.id).maybeSingle()
console.log('profile:', profile ? `${profile.kind} / ${profile.status}` : 'NO PROFILE ROW')
const { data: roles } = await sb.from('user_roles').select('roles(code)').eq('user_id', user.id)
console.log('roles:', (roles ?? []).map((r) => r.roles?.code).join(','))
