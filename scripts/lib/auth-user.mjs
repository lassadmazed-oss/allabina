// حسابات Supabase Auth مشتركة بين كلّ ما يسكن المشروع نفسه. على مشروع يحمل
// الموقع القديم، البريد قد يكون مسجَّلاً من قبل: نأخذ حسابه كما هو — بكلمة
// سرّه — ولا ننشئ ثانياً (Auth يرفضه أصلاً).

/** الحساب المسجَّل بهذا البريد، أو null */
export async function findAuthUser(sb, email) {
  const wanted = email.trim().toLowerCase()
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`listUsers: ${error.message}`)
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted)
    if (hit) return hit
    if (data.users.length < 200) return null
  }
  return null
}

/** الحساب الموجود، أو حساب جديد بكلمة السرّ المعطاة. `reused` يقول أيّهما. */
export async function ensureAuthUser(sb, email, password) {
  const existing = await findAuthUser(sb, email)
  if (existing) return { id: existing.id, reused: true }
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`createUser ${email}: ${error.message}`)
  return { id: data.user.id, reused: false }
}

/** خيارات العميل للسكربتات: المخطّط من البيئة كما في lib/supabase.ts */
export function clientOptions() {
  const schema = process.env.SUPABASE_DB_SCHEMA?.trim() || 'public'
  if (!/^[a-z][a-z0-9_]{0,30}$/.test(schema)) throw new Error('SUPABASE_DB_SCHEMA: اسم مخطّط غير صالح')
  return { db: { schema }, auth: { persistSession: false, autoRefreshToken: false } }
}
