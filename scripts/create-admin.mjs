// أوّل حساب «مدير عامّ» على قاعدة جديدة (الإنتاج خصوصاً).
//   ADMIN_PASSWORD=… node scripts/create-admin.mjs <email> "<الاسم الكامل>" [ملفّ البيئة]
// كلمة السرّ تُقرأ من متغيّر البيئة وحده — لا تُكتب في سطر الأوامر ولا تُعرض.
import { createClient } from '@supabase/supabase-js'

const [email, fullName, envFile = '.env.local'] = process.argv.slice(2)
process.loadEnvFile(envFile)

const password = process.env.ADMIN_PASSWORD ?? ''
if (!email || !fullName) {
  console.error('الاستعمال: ADMIN_PASSWORD=… node scripts/create-admin.mjs <email> "<الاسم الكامل>" [ملفّ البيئة]')
  process.exit(1)
}
if (password.length < 12) {
  console.error('ADMIN_PASSWORD: 12 حرفاً على الأقلّ لحساب المدير العامّ.')
  process.exit(1)
}

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const { data: role } = await sb.from('roles').select('id').eq('code', 'super_admin').single()
if (!role) {
  console.error('الدور super_admin غير موجود — هل طُبّقت الترحيلات؟')
  process.exit(1)
}

const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true })
if (error) {
  console.error('تعذّر إنشاء الحساب:', error.message)
  process.exit(1)
}

const id = created.user.id
const { error: profileError } = await sb.from('users').insert({ id, kind: 'staff', full_name: fullName, email })
const { error: roleError } = profileError ? { error: profileError } : await sb.from('user_roles').insert({ user_id: id, role_id: role.id })
if (profileError || roleError) {
  await sb.auth.admin.deleteUser(id)
  console.error('تعذّر إكمال الحساب، فمُحي:', (profileError ?? roleError).message)
  process.exit(1)
}

console.log(`أُنشئ حساب المدير العامّ: ${email}`)
