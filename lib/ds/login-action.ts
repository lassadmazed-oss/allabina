'use server'

import { isRedirectError } from 'next/dist/client/components/redirect-error'
import { cookies } from 'next/headers'
import { loginAction, type LoginState } from '@/lib/actions/auth'
import { SESSION_COOKIE_OPTIONS } from '@/lib/session-cookie'
import { HINT_COOKIE, SHORT_SESSION_COOKIE, hintOptions, isSessionCookie, sessionOnly, wantsShortSession } from '@/lib/ds/remember'
import { FULL_SESSION_MAX_AGE } from '@/lib/signed-in-hint'

/**
 * «ادخل» بـ«خلّيني داخل في الجهاز هذا» (V4، 07/12/2026). نفس الدخول (loginAction، ما تبدّل فيه حتّى شيء)، ومن بعد:
 *   · العلامة منحّية ← كعكات الجلسة اللي كتبها الدخول تتعاود تتكتب بلا مدّة (تتمسح كي يسكّر المتصفّح)، وتتحطّ
 *     العلامة `labina-short` للـmiddleware (lib/ds/remember.ts).
 *   · العلامة محلولة (الافتراضي) ← كيما قبل: 400 يوم، والعلامة القديمة (لو فمّا) تتنحّى.
 *   · في الزوز: العلامة المقروءة «عندو حساب» (labina-hint) تتحطّ توّا، موش في الطلب اللي بعدو (hintOptions).
 * الدخول ينجح = loginAction يرمي redirect: نكتبو الكعكات قبل ما نعاودو نرميوه. غلطة = ترجع كيما هي، بلا تبديل.
 */
export async function loginRememberAction(prev: LoginState, form: FormData): Promise<LoginState> {
  try {
    return await loginAction(prev, form)
  } catch (error) {
    if (isRedirectError(error)) {
      const store = await cookies()
      const short = wantsShortSession(form)
      if (short) {
        const { name: _name, ...base } = SESSION_COOKIE_OPTIONS
        for (const c of store.getAll()) if (isSessionCookie(c.name) && c.value) store.set(c.name, c.value, sessionOnly(base))
        store.set(SHORT_SESSION_COOKIE, '1', { ...base })
      } else if (store.get(SHORT_SESSION_COOKIE)) {
        // العلامة القديمة كانت مازالت هنا وقت الدخول، فـauthClient كتب الكعكات بلا مدّة: نرجّعولها الـ400 يوم
        const { name: _name, ...base } = SESSION_COOKIE_OPTIONS
        for (const c of store.getAll()) if (isSessionCookie(c.name) && c.value) store.set(c.name, c.value, { ...base, maxAge: FULL_SESSION_MAX_AGE })
        store.delete(SHORT_SESSION_COOKIE)
      }
      // الرأس يعرف اللي دخل من الصفحة الأولى (lib/ds/remember.ts hintOptions)
      store.set(HINT_COOKIE, '1', hintOptions(short))
    }
    throw error
  }
}
