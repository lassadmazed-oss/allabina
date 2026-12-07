import { SESSION_COOKIE } from '@/lib/session-cookie'

/**
 * «خلّيني داخل في الجهاز هذا» (V4، 07/12/2026): كي الحريف ينحّي العلامة، كعكة الجلسة تولّي كعكة «جلسة المتصفّح»
 * (بلا maxAge): تتمسح كي يسكّر المتصفّح. والعلامة `labina-short` (هي زادة جلسة متصفّح) تقول للـmiddleware، كي يجدّد
 * الرمز كلّ ساعة، باش يكتب الكعكة الجديدة بلا maxAge (sessionOnly تحت). بلاها، أوّل تجديد يرجّعها 400 يوم.
 *
 * دوالّ صافية: لا قاعدة لا شبكة. الفعل في lib/ds/login-action.ts.
 */
export const SHORT_SESSION_COOKIE = 'labina-short'

/** كعكة الجلسة ولّا قطعة منها (Supabase يقسم الكعكة الطويلة: labina-session.0، labina-session.1…) */
export const isSessionCookie = (name: string): boolean => name === SESSION_COOKIE || name.startsWith(`${SESSION_COOKIE}.`)

/** نفس الخصائص بلا مدّة: الكعكة تعيش قدّ ما المتصفّح محلول */
export function sessionOnly<T extends object>(options: T): Omit<T, 'maxAge' | 'expires'> {
  const { maxAge: _maxAge, expires: _expires, ...rest } = options as T & { maxAge?: unknown; expires?: unknown }
  return rest as Omit<T, 'maxAge' | 'expires'>
}

/** الخانة في الفورمولار: محلولة افتراضياً (كيما التصميم). «off» ولّا غايبة مع علامة الفورم = ما يحبّش يقعد */
export const wantsShortSession = (form: FormData): boolean => form.get('remember_shown') === '1' && form.get('remember') !== 'on'
