import { cookies } from 'next/headers'
import { HINT_COOKIE, hintOptions } from '@/lib/ds/remember'

/** @supabase/ssr's own lifetime for the session cookies (its DEFAULT_COOKIE_OPTIONS.maxAge: 400 days; the package doesn't export it) */
export const FULL_SESSION_MAX_AGE = 400 * 24 * 60 * 60

/**
 * «خلّيني داخل» (V4، 07/12/2026، لقاها الوكيل 1): كلّ دخول يكمّل بـredirect (تسجيل، كلمة جديدة، الدخول بالرقم…)، Next
 * يجيب الصفحة اللي بعدو من داخل العملية ويرمي كعكات جوابها، فالعلامة «عندو حساب» اللي يحطّها الـmiddleware ما توصلش،
 * والرأس في صفحة مخبّية يبان «ادخل». نحطّوها هنا، بعد ما الدخول ينجح، بنفس خصائص lib/ds/remember.ts.
 * من مكوّن خادم الكعكات ما تتكتبش: نسكتو، والـmiddleware يكمّل في الطلب الجاي.
 */
export async function markSignedIn(): Promise<void> {
  try {
    const store = await cookies()
    store.set(HINT_COOKIE, '1', hintOptions(false))
  } catch {
    // مكوّن خادم: ما نجّموش نكتبو هنا
  }
}
