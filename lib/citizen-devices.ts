import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { sb } from '@/lib/supabase'

/**
 * الجهاز المعروف — «نحبّ حلّ أسرع» (صاحب المشروع، 23/11/2026): حريف بلا إيميل مسجّل نسى كلمة سرّه
 * ما يستنّاش العون إذا كان على نفس التليفون اللي دخل منّو لحسابه قبل: الإيميل اللي يكتبو ياخذ الرمز توّا.
 *
 * كيفاش: كي يدخل (ولّا يسجّل، ولّا يرجّع كلمة سرّه) تتحطّ كعكة فيها رمز عشوائي، وبصمته تتسجّل مع ملفّه.
 * وقت «نسيت كلمة السرّ»، الكعكة تثبت أنّ هذا المتصفّح دخل لهذا الحساب قبل — واللي عندو تليفون الحريف
 * محلول ينجّم يدخل لحسابه من غير هذا، فلا باب جديد. من جهاز آخر: العون يتأكّد كيما قبل.
 *
 * الرمز نفسه لا يُخزَّن (بصمته فقط)، والكعكة لا تحمل اسماً ولا رقماً. نفس الجهاز ينجّم يعرف أكثر من
 * حساب (زوجين على تليفون واحد): نفس الرمز، سطر لكلّ حساب.
 */
export const DEVICE_COOKIE = 'labina-appareil'
const YEAR_SECONDS = 60 * 60 * 24 * 365
/** جهاز ما تحلّش منّو الحساب عام كامل ما عادش «معروف» */
export const DEVICE_TTL_DAYS = 365

const TOKEN = /^[0-9a-f]{64}$/
const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex')

/** رمز هذا المتصفّح كما في كعكته؛ غير الصالح = لا شيء */
export async function deviceToken(): Promise<string | null> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value ?? ''
  return TOKEN.test(value) ? value : null
}

/**
 * يتذكّر هذا المتصفّح لحساب الحريف. يُنادى في عملية (server action) بعد دخول ناجح فقط: دخول،
 * تسجيل، أو كلمة سرّ جديدة برمز. لا يرمي خطأً: التذكّر لا يكسر الدخول.
 */
export async function rememberDevice(citizenId: string): Promise<void> {
  try {
    const token = (await deviceToken()) ?? randomBytes(32).toString('hex')
    const { error } = await sb()
      .from('citizen_devices')
      .upsert({ citizen_id: citizenId, token_hash: hashOf(token), last_seen_at: new Date().toISOString() }, { onConflict: 'citizen_id,token_hash' })
    if (error) return
    ;(await cookies()).set(DEVICE_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: YEAR_SECONDS })
  } catch {
    // لا شيء: المرّة الجاية
  }
}

/** هل هذا الرمز لمتصفّح دخل لهذا الحساب في العام الأخير؟ */
export async function isKnownDevice(citizenId: string, token: string | null): Promise<boolean> {
  if (!token || !TOKEN.test(token)) return false
  const since = new Date(Date.now() - DEVICE_TTL_DAYS * 86_400_000).toISOString()
  const { data } = await sb().from('citizen_devices').select('citizen_id').eq('citizen_id', citizenId).eq('token_hash', hashOf(token)).gte('last_seen_at', since).maybeSingle()
  return !!data
}
