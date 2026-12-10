import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { isPhoneAlias } from '@/lib/citizens'
import { sb } from '@/lib/supabase'

/**
 * «حسابي» للشركة/المعماري (صاحب المشروع، 10/12/2026، عبر المدير: «في حساب المعماري ولّا أيّ حساب آخر، نحبّهم يبدّلو
 * كلمة السرّ، الإيميل، النمرة، والمعطيات، كيما الحريف، نظيف»). هاك اللي يلزم أفعال lib/actions/my-account.ts في الخادم.
 *
 * مفتاح الدخول الحقيقي هو إيميل auth: عنوان حقيقي لمن سجّل بالإيميل، وalias النمرة لمن سجّل بالتليفون. التثبّت من كلمة
 * السرّ الحالية يكون على هالعنوان بالذات — يخدم للزوز بلا ما نفرّقو. (كيما passwordMatches في lib/citizen-account.ts،
 * أما بإيميل مُعطى عوض alias نمرة.)
 */

/** تثبّت من كلمة السرّ الحالية بعميل لا يحفظ جلسة ولا يمسّ كعكات صاحب الطلب */
export async function loginPasswordMatches(authEmail: string, password: string): Promise<'ok' | 'wrong' | 'busy'> {
  if (!authEmail || !password || password.length > 200) return 'wrong'
  const probe = createClient(process.env.SUPABASE_URL ?? '', process.env.SUPABASE_PUBLISHABLE_KEY ?? '', { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email: authEmail, password })
  // حدّ المحاولات (Supabase: عدد في 5 دقائق) موش كلمة غالطة: نقولولو يستنّى
  if (error?.status === 429) return 'busy'
  if (error || !data.session) return 'wrong'
  await probe.auth.signOut({ scope: 'local' })
  return 'ok'
}

export type AccountLogin = { authEmail: string | null; byPhone: boolean; phone: string | null; realEmail: string | null }

/** هويّة الدخول: إيميل auth (للتثبّت)، والعرض: بالتليفون ولّا بإيميل حقيقي */
export async function accountLogin(userId: string): Promise<AccountLogin> {
  const [{ data: auth }, { data: u }] = await Promise.all([
    sb().auth.admin.getUserById(userId),
    sb().from('users').select('phone').eq('id', userId).maybeSingle(),
  ])
  const authEmail = auth?.user?.email ?? null
  const byPhone = isPhoneAlias(authEmail)
  const phone = (u?.phone as string | null | undefined) ?? null
  return { authEmail, byPhone, phone, realEmail: byPhone ? null : authEmail }
}

/**
 * نمرة مستعملة في مكان آخر: حساب آخر (users.phone)، ولّا أيّ ملفّ حريف (citizens.phone، مفتاح دخول حريف). موش phoneTaken
 * متاع الحريف: هذا ما عندوش citizenId، ونجنّبو `.neq('id', …)` بمعرّف ناقص اللي يرجّع null ويبيّن النمرة حرّة بالغلط.
 */
export async function phoneUsedElsewhere(phone: string, userId: string): Promise<boolean> {
  const [{ data: account }, { data: file }] = await Promise.all([
    sb().from('users').select('id').eq('phone', phone).neq('id', userId).limit(1),
    sb().from('citizens').select('id').eq('phone', phone).limit(1),
  ])
  return (account ?? []).length > 0 || (file ?? []).length > 0
}

/**
 * إيميل دخول مستعمل في حساب آخر (users.email). `ilike` يضيّق بلا حسّاسية لحالة الأحرف، والمقارنة النهائية بالتطبيع
 * (ilike يعدّ `_` و`%` حروف بدل، فنعاودو نتثبّتو بالضبط). الطبقة القاطعة هي auth نفسها كي يتبدّل مفتاح الدخول.
 */
export async function emailUsedElsewhere(email: string, userId: string): Promise<boolean> {
  const norm = email.trim().toLowerCase()
  const { data } = await sb().from('users').select('id, email').ilike('email', email).neq('id', userId).limit(5)
  return (data ?? []).some((r: { email: string | null }) => (r.email ?? '').trim().toLowerCase() === norm)
}
