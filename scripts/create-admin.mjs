// أوّل حساب «مدير عامّ» على قاعدة جديدة (الإنتاج خصوصاً).
//   ADMIN_PASSWORD=… node scripts/create-admin.mjs <email> "<الاسم الكامل>" [ملفّ البيئة]
// كلمة السرّ تُقرأ من متغيّر البيئة وحده — لا تُكتب في سطر الأوامر ولا تُعرض.
//
// على مشروع Supabase يتقاسمه الموقع القديم، البريد قد يكون مسجَّلاً من قبل:
// الحساب يُؤخذ كما هو، بكلمة سرّه الحالية، وADMIN_PASSWORD لا تلزم ولا تُستعمل.
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

const [email, fullName, envFile = '.env.local'] = process.argv.slice(2)
process.loadEnvFile(envFile)

if (!email || !fullName) {
  console.error('الاستعمال: ADMIN_PASSWORD=… node scripts/create-admin.mjs <email> "<الاسم الكامل>" [ملفّ البيئة]')
  process.exit(1)
}

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())

const { data: role } = await sb.from('roles').select('id').eq('code', 'super_admin').single()
if (!role) {
  console.error('الدور super_admin غير موجود — هل طُبّقت الترحيلات؟')
  process.exit(1)
}

const existing = await findAuthUser(sb, email)
let id = existing?.id
if (!existing) {
  const password = process.env.ADMIN_PASSWORD ?? ''
  if (password.length < 12) {
    console.error('ADMIN_PASSWORD: 12 حرفاً على الأقلّ لحساب المدير العامّ.')
    process.exit(1)
  }
  const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    console.error('تعذّر إنشاء الحساب:', error.message)
    process.exit(1)
  }
  id = created.user.id
}

const { data: profile } = await sb.from('users').select('id').eq('id', id).maybeSingle()
if (profile) {
  console.error(`الحساب ${email} له ملفّ هنا من قبل — لا شيء يُبدَّل.`)
  process.exit(1)
}

const { error: profileError } = await sb.from('users').insert({ id, kind: 'staff', full_name: fullName, email })
const { error: roleError } = profileError ? { error: profileError } : await sb.from('user_roles').insert({ user_id: id, role_id: role.id })
if (profileError || roleError) {
  // حساب أنشأناه نحن يُمحى؛ حساب سبقنا (الموقع القديم) لا يُمسّ
  if (existing) await sb.from('users').delete().eq('id', id)
  else await sb.auth.admin.deleteUser(id)
  console.error('تعذّر إكمال الحساب، فتراجعنا:', (profileError ?? roleError).message)
  process.exit(1)
}

console.log(
  existing
    ? `الحساب ${email} موجود في المشروع من قبل: صار مديراً عامّاً هنا، ويدخل بكلمة سرّه الحالية.`
    : `أُنشئ حساب المدير العامّ: ${email}`
)
