/**
 * الصفحات العمومية المخبّية (السرعة، 04/12/2026، «سرعة الصفحات العمومية»): الصفحة الأولى والنماذج تتحضّر مرّة وتتبعث
 * جاهزة لكلّ زائر، فما تنجّمش تحمل اسم صاحب الحساب ولا عدد سلّتو. هاذوما يجيو بعد في المتصفّح
 * (components/HeaderAccount.tsx يطلب /api/session).
 *
 * كعكتا الجلسة والسلّة httpOnly (ما تتقراش بالجافاسكريبت، وهكّا لازم يقعدو). الـmiddleware، اللي يشوفهم في كلّ طلب،
 * يحطّ بجنبهم هذه العلامة المقروءة: «1» وبرك، بلا حتّى معلومة. بلاها (أغلب الزوّار) المتصفّح ما يطلب شيء.
 */
export const ACCOUNT_HINT_COOKIE = 'labina-hint'

/** على <html> قبل ما تتصوّر الصفحة: «ادخل» و«سجّل» يتخبّاو حتّى يوصل الحساب (app/globals.css) */
export const ACCOUNT_HINT_CLASS = 'has-account'

/** نفس اسم كعكة سلّة الزائر (lib/visitor-basket.ts BASKET_COOKIE) — الـmiddleware ما ينجّمش يستورد ذاك الملف */
export const BASKET_COOKIE_NAME = 'labina-panier'

/** نفس اسم كعكة المشروع المحمول من التقدير (lib/journey-carry.ts CARRY_COOKIE): الكاتالوج يقراها، فاللي عندو واحدة ياخذ الشخصي */
export const CARRY_COOKIE_NAME = 'labina-projet'

/** «المنزل الاقتصادي السريع» (16/12/2026): الدار اللي جا منها للكاتالوج (lib/maison-eco/carry.ts) — نفس القاعدة */
export const MAISON_COOKIE_NAME = 'labina-maison'

export const hasAccountHint = (cookieHeader: string): boolean => cookieHeader.split(/;\s*/).includes(`${ACCOUNT_HINT_COOKIE}=1`)

/** في المتصفّح: الكعكة الوحيدة اللي تتقرا بالجافاسكريبت (مذكورة في سياسة الخصوصية، legal.cookies) */
export const readAccountHint = (): boolean => hasAccountHint(document.cookie)

/** يخدم في <body> قبل أيّ تصويرة: يقرا العلامة ويحطّ الكلاس */
export const ACCOUNT_HINT_SCRIPT = `document.cookie.split(/;\\s*/).indexOf('${ACCOUNT_HINT_COOKIE}=1')>-1&&document.documentElement.classList.add('${ACCOUNT_HINT_CLASS}')`

/**
 * شنوّة يلزم الـmiddleware يعمل بالعلامة: «set» كي فمّا جلسة ولّا سلّة وهي موش موجودة، «clear» كي ما فمّا حتّى
 * وحدة وهي موجودة، وإلّا ما يمسّ شيء (باش ما يزيدش Set-Cookie على كلّ جواب).
 */
export function hintChange(hasSession: boolean, hasBasket: boolean, hasHint: boolean): 'set' | 'clear' | null {
  const wanted = hasSession || hasBasket
  if (wanted && !hasHint) return 'set'
  if (!wanted && hasHint) return 'clear'
  return null
}
