/** أدوات صغيرة مشتركة بين العمليات (server actions) */

export const str = (form: FormData, key: string): string => {
  const v = form.get(key)
  return typeof v === 'string' ? v.trim() : ''
}

export const opt = (form: FormData, key: string): string | null => str(form, key) || null

export const isUuid = (v: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/** الصفحة تُعاد برسالة: ?ok=saved أو ?err=name_required */
export function withFlash(path: string, kind: 'ok' | 'err', code: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(code)}`
}

/**
 * وجهة المواطن بعد الدخول أو التسجيل: فضاؤه، المحاكي أو كاتالوج الاختيارات بلغته، لا غير.
 * عنوان خارجي أو فضاء آخر ← بيت المواطن.
 */
export function citizenNext(next: string, locale: string): string {
  const inside = new RegExp(`^/${locale}/(citoyen|simulateur|choix)(/|[?]|$)`).test(next)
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
