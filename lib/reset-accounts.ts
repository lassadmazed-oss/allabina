import 'server-only'
import { isPhoneAlias } from '@/lib/citizens'
import { isEmail } from '@/lib/email-core'
import type { Locale } from '@/lib/i18n'
import { normalizeEmail, sameEmail } from '@/lib/password-reset'
import { sb } from '@/lib/supabase'

/**
 * «نسيتها؟» لكلّ حساب (المدير، 10/12/2026: «PASSWORD RECOVERY for EVERY account kind»). من 09/12 أغلب الحسابات —
 * حرفاء، شركات، مهندسين — تتعمل بالرقم: إيميل الدخول متاعها اسم مستعار من الرقم (phoneAlias، نطاق .invalid)، والجيميل
 * الحقيقي مكتوب على الملفّ برك (ملفّ الحريف ولّا ملفّ الشركة). هنا نلقاو الحساب من اللي كتبو — رقم ولّا إيميل — بنفس
 * الطريقة وقت نبعثو الرمز ووقت يستعملو؛ والرمز يمشي لإيميل حقيقي مكتوب على الحساب، عمرو ما يمشي للاسم المستعار.
 */

export type ResetAccount = {
  userId: string
  kind: 'citizen' | 'supplier' | 'staff'
  fullName: string
  locale: Locale
  /** إيميل الدخول كيما هو في users، كان حقيقي (موش اسم مستعار) */
  loginEmail: string | null
  citizenId: string | null
  supplierId: string | null
  /** الإيميلات الحقيقية المكتوبة على الحساب — الدخول، ملفّ الحريف، ملفّ الشركة — بلا تكرار */
  emails: string[]
}

/** إيميل ينجّم يوصلو رمز: صحيح، وموش اسم مستعار ولا عنوان .invalid */
export const realEmail = (v: unknown): string | null => {
  const e = normalizeEmail(typeof v === 'string' ? v : '')
  return isEmail(e) && !isPhoneAlias(e) && !e.endsWith('.invalid') ? e : null
}

/** حسابات أكثر من هكّا على نفس الإيميل ولّا الرقم: ما نختارو حتّى واحد */
const CANDIDATES_MAX = 6

/** الحساب وإيميلاتو الحقيقية. حساب موقوف ولّا نوع آخر: لا شيء */
export async function resetAccountOf(userId: string): Promise<ResetAccount | null> {
  const [{ data: user }, { data: citizen }, { data: supplier }] = await Promise.all([
    sb().from('users').select('id, kind, status, full_name, email, locale').eq('id', userId).maybeSingle(),
    sb().from('citizens').select('id, email').eq('user_id', userId).maybeSingle(),
    sb().from('suppliers').select('id, email').eq('user_id', userId).maybeSingle(),
  ])
  if (!user || user.status !== 'active') return null
  const kind = user.kind as string
  if (kind !== 'citizen' && kind !== 'supplier' && kind !== 'staff') return null
  const loginEmail = realEmail(user.email)
  const emails = [...new Set([loginEmail, realEmail(citizen?.email), realEmail(supplier?.email)].filter((e): e is string => e !== null))]
  return {
    userId,
    kind,
    fullName: String(user.full_name ?? ''),
    locale: user.locale === 'fr' ? 'fr' : 'ar',
    loginEmail,
    citizenId: (citizen?.id as string | undefined) ?? null,
    supplierId: (supplier?.id as string | undefined) ?? null,
    emails,
  }
}

/**
 * الحساب اللي الإيميل هذا مكتوب عليه، بالحرف: إيميل الدخول، ولّا إيميل ملفّ الحريف، ولّا إيميل ملفّ الشركة. حساب يدخل
 * بالإيميل هذا يغلب (هو اللي «ادخل بالإيميل» يوصللو الأوّل)؛ وإلّا حساب واحد برك — زوز ولّا أكثر: حتّى واحد.
 */
export async function resetAccountForEmail(typed: string): Promise<ResetAccount | null> {
  const email = realEmail(typed)
  if (!email) return null
  // ilike بلا حروف البحث («_» و«%» يتقراو حرفياً)، والمقارنة بالحرف في الآخر (كيما loginEmailsByProfile)
  const pattern = email.replace(/[\\%_]/g, (m) => `\\${m}`)
  const exact = (r: { email?: unknown }) => sameEmail(String(r.email ?? ''), email)
  const [{ data: logins }, { data: clients }, { data: companies }] = await Promise.all([
    sb().from('users').select('id, email').ilike('email', pattern).limit(CANDIDATES_MAX),
    sb().from('citizens').select('user_id, email').ilike('email', pattern).not('user_id', 'is', null).limit(CANDIDATES_MAX),
    sb().from('suppliers').select('user_id, email').ilike('email', pattern).not('user_id', 'is', null).limit(CANDIDATES_MAX),
  ])
  const byLogin = [...new Set((logins ?? []).filter(exact).map((r) => r.id as string))]
  const byFile = [...(clients ?? []), ...(companies ?? [])].filter(exact).map((r) => r.user_id as string)
  const all = [...new Set([...byLogin, ...byFile])]
  const chosen = byLogin.length === 1 ? byLogin[0] : all.length === 1 ? all[0] : null
  if (!chosen) return null
  const account = await resetAccountOf(chosen)
  return account && account.emails.some((e) => sameEmail(e, email)) ? account : null
}

/** «74 000 000» كيما تتكتب في ملفّات الشركات القديمة، و«74000000» كيما تتكتب توّا */
const phoneForms = (phone: string): string[] => [phone, `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}`]

/**
 * الحساب اللي الرقم هذا متاعو: ملفّ حريف بحساب (الحريف، والشركة ولّا المهندس اللي تسجّل بالرقم — عندهم ملفّ حريف
 * بنفس الرقم)، وإلّا ملفّ شركة بلا ملفّ حريف (شركة ولّا مهندس تسجّل بالإيميل) — شركة واحدة برك بالرقم هذا.
 */
export async function resetAccountForPhone(phone: string): Promise<ResetAccount | null> {
  if (!/^\d{8}$/.test(phone)) return null
  const { data: client } = await sb().from('citizens').select('user_id').eq('phone', phone).not('user_id', 'is', null).maybeSingle()
  if (client) return resetAccountOf(client.user_id as string)
  const { data: companies } = await sb().from('suppliers').select('user_id').in('phone', phoneForms(phone)).not('user_id', 'is', null).limit(CANDIDATES_MAX)
  const ids = [...new Set((companies ?? []).map((r) => r.user_id as string))]
  return ids.length === 1 ? resetAccountOf(ids[0]) : null
}
