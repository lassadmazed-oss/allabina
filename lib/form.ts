/** أدوات صغيرة مشتركة بين العمليات (server actions) */
import type { Dict } from '@/lib/i18n'

export const str = (form: FormData, key: string): string => {
  const v = form.get(key)
  return typeof v === 'string' ? v.trim() : ''
}

export const opt = (form: FormData, key: string): string | null => str(form, key) || null

/**
 * إيميل صالح: 254 حرف على الأكثر (حدّ العناوين)، ثمّ الشكل. الحدّ قبل النمط: النمط يبطى برشا على نصّ طويل
 * (عشرات آلاف الحروف تشدّ الخادم ثواني)، والحدّ يقصّه قبل ما يوصل (السيكيوريتي، 24/11/2026).
 */
export const EMAIL_MAX = 254
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const isEmailAddress = (v: string): boolean => v.length <= EMAIL_MAX && EMAIL_SHAPE.test(v)

export const isUuid = (v: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/**
 * الصفحة تُعاد برسالة: ?ok=saved أو ?err=name_required. كي يكون في المسار علامة (#metres)، الرسالة
 * تتكتب قبلها (26/11/2026: «/…#documents?ok=…» كانت تضيع في العلامة وما تبانش).
 */
export function withFlash(path: string, kind: 'ok' | 'err', code: string): string {
  const at = path.indexOf('#')
  const page = at < 0 ? path : path.slice(0, at)
  const hash = at < 0 ? '' : path.slice(at)
  return `${page}${page.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(code)}${hash}`
}

/**
 * The page with one of its sheets named (`?open=<sheet>`): where a form in a sheet sends its refusal, so the page opens
 * that sheet again with the message in it (manager 09/12, sweep finding 3), even when other forms on the page send the
 * same refusal codes. Then withFlash adds `&err=…`.
 */
export function withOpen(path: string, sheet: string): string {
  const at = path.indexOf('#')
  const page = at < 0 ? path : path.slice(0, at)
  const hash = at < 0 ? '' : path.slice(at)
  return `${page}${page.includes('?') ? '&' : '?'}open=${encodeURIComponent(sheet)}${hash}`
}

/**
 * صفحة التحقّق من «بطاقة اللّبنة» (القطعة الثالثة، 11/12/2026): الشريك يمسح الرمز، يدخل بحساب شركتو، ويرجع لنفس
 * البطاقة باش يسجّل الشراء. السرّ برك بعد «/v/»، بلا وسائط ولا علامات أخرى.
 */
export function isCardVerifyPath(next: string, locale: string): boolean {
  return new RegExp(`^/${locale}/carte-labina/v/[A-Za-z0-9_-]{16,64}$`).test(next)
}

/**
 * وجهة المواطن بعد الدخول أو التسجيل: فضاؤه، المحاكي أو كاتالوج الاختيارات بلغته، لا غير.
 * عنوان خارجي أو فضاء آخر ← بيت المواطن.
 */
export function citizenNext(next: string, locale: string): string {
  // «بطاقة اللّبنة»، القطعة الثالثة: الشريك اللي حسابو حريف زادة يرجع لنفس البطاقة باش يسجّل الشراء
  if (isCardVerifyPath(next, locale)) return next
  // «سجّل شركتك» زادة (الحساب الواحد، 26/11/2026): الزائر يدخل برقمو ويرجع لاستمارة الشركة
  // «بطاقة اللّبنة» (11/12/2026): الزائر يدخل ويرجع لشاشة الطلب — هي برك، بلا وسائط
  const inside = new RegExp(`^/${locale}/(citoyen|simulateur|choix|fournisseur/inscription)(/|[?]|$)`).test(next) || next === `/${locale}/carte-labina/demande`
  return inside && !next.includes('//') && !next.includes(String.fromCharCode(92)) ? next : `/${locale}/citoyen`
}

export const todayIso = (): string => new Date().toISOString().slice(0, 10)

/** «Gros œuvre» ← «gros-oeuvre» */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export const CODE_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * نصوص <UrlFlash> (components/UrlFlash.tsx) لصفحة مخبّية: الرموز اللي ترجعلها أفعالها برك، موش القاموس الكلّ
 * (أكثر من 500 جملة في كلّ صفحة). رمز موش في القائمة: «فمّا مشكل» العامّة، كيف <Flash>.
 */
export function flashTexts(t: Dict, ok: readonly string[], err: readonly string[]): { ok: Record<string, string>; err: Record<string, string>; generic: string } {
  const pick = (from: Record<string, string>, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => from[k]).map((k) => [k, from[k]]))
  return { ok: pick(t.msg as Record<string, string>, ok), err: pick(t.err as Record<string, string>, err), generic: t.err.generic }
}
