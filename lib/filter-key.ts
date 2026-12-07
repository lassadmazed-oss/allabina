/**
 * الفرز في قطعة وحدة من المسار (السرعة، 06/12/2026: «الروتينغ ثقيل… نحبّو كيف موقع ثابت»).
 *
 * قبل: «/architectes?specialite=maison» يمشي لتوأمو «…/filtre» اللي يترسم في كلّ طلب — 0,3 لـ3,8 ثانية للضغطة (قيس
 * الموقع، 06/12). توّا الـmiddleware يبعثو لـ«/architectes/f/specialite.maison»: صفحة تتحضّر أوّل مرّة وتتخبّى لكلّ
 * زائر (كيف «/modeles/s/…» و«/packs/m/…»). العنوان في المتصفّح ما يتبدّلش.
 *
 * القطعة: `مفتاح.قيمة` بـ`~` بيناتهم، بترتيب ثابت (نفس الفرز = نفس الصفحة المخبّية)، وبحروف تنجم تكون اسم ملفّ
 * (ويندوز زادة). القيم رموز برك (a-z، 0-9، -): كلام حرّ (البحث «q»، اسم مدينة) يقعد في «…/filtre» كيف قبل.
 */

export const FILTER_KEYS = {
  architectes: ['type', 'specialite', 'zone'],
  // «q» (البحث بالكلام) موش هنا: يقعد يترسم في كلّ طلب
  partenaires: ['groupe', 'metier', 'zone', 'avantage', 'vedette', 'p'],
  commencer: ['type', 'gov', 'ville', 'surface', 'etages', 'budget', 'plan', 'etape'],
  // الكاتالوج للزائر بلا سلّة (06/12/2026). «q» يقعد يترسم في كلّ طلب
  choix: ['categorie', 'partenaire', 'zone', 'tri', 'p'],
  // المحاكي للزائر بلا جلسة، بمعطيات روابط النماذج (06/12/2026). الاختيارات (h_…) و«edit» يترسمو في كلّ طلب
  simulateur: ['kind', 'type', 'area', 'floors', 'method', 'stage'],
} as const satisfies Record<string, readonly string[]>

export type FilterPage = keyof typeof FILTER_KEYS

const VALUE = /^[a-z0-9-]{1,40}$/
/** مفاتيح تقراها الصفحة في المتصفّح برك وما تبدّل شيء في الفرز: «?from=…» (كبسولة «ارجع لمشروعك» في «شركاء اللَّبنة») */
const IGNORED: Partial<Record<FilterPage, readonly string[]>> = { partenaires: ['from'] }

/**
 * القطعة متاع الفرز، ولّا null كي الفرز ما يتخبّاش (كلام حرّ، قيمة غريبة، مفتاح ما نعرفوش، ولّا ما فمّا حتّى فرز).
 * المفاتيح اللي تجي من برّا (utm_…، fbclid، gclid) ما تحسبش.
 */
export function filterKey(page: FilterPage, params: URLSearchParams): string | null {
  const keys: readonly string[] = FILTER_KEYS[page]
  for (const [name, value] of params) {
    if (value.trim() === '' || keys.includes(name) || name.startsWith('utm_') || name === 'fbclid' || name === 'gclid' || IGNORED[page]?.includes(name)) continue
    return null
  }
  const parts: string[] = []
  for (const name of keys) {
    const value = (params.get(name) ?? '').trim()
    if (!value) continue
    if (!VALUE.test(value)) return null
    parts.push(`${name}.${value}`)
  }
  return parts.length ? parts.join('~') : null
}

/** القطعة ← الفرز (للصفحة المخبّية). قطعة موش بالشكل الصحيح (موش كيما يكتبها filterKey) ← null */
export function readFilterKey(page: FilterPage, key: string): Record<string, string> | null {
  const raw = key.includes('%') ? safeDecode(key) : key
  if (raw === null) return null
  const out: Record<string, string> = {}
  for (const part of raw.split('~')) {
    const dot = part.indexOf('.')
    if (dot < 1) return null
    out[part.slice(0, dot)] = part.slice(dot + 1)
  }
  const again = filterKey(page, new URLSearchParams(out))
  return again === raw ? out : null
}

function safeDecode(s: string): string | null {
  try {
    return decodeURIComponent(s)
  } catch {
    return null
  }
}
