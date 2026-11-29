/**
 * الكاتالوج الجديد — المرحلة 5 من خطّة 21/11/2026: «عرض المنتوجات والشركات كيما الموقع اللي بعثتو»
 * (elbatima.tn: الأفكار وحدها، بألوان اللَّبنة). عمود على الجنب (بحث، ولاية، أصناف بأعدادها)، فوق القائمة
 * العدد والترشيح اللي يتنحّى بنقرة والترتيب، وبطاقة فيها «موثّق» والولاية.
 *
 * والاتّصال يتعدّى ديما من اللَّبنة: «زيد لمشروعي» و«اطلب ديفي من اللَّبنة»، موش تليفون الشريك.
 *
 * دوالّ صافية: لا قاعدة ولا شبكة. تُستعمل في كاتالوج الاختيارات وفي دليل الشركاء.
 */

/** نصّ للبحث: بلا تشكيل ولا تطويل، الألفات والياء والتاء المربوطة موحَّدة، والحروف اللاتينية بلا نبرات */
export function normalizeSearch(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** كلّ كلمات البحث موجودة في أحد الحقول (بأيّ ترتيب) */
export function matchesSearch(fields: readonly (string | null | undefined)[], q: string): boolean {
  const words = normalizeSearch(q).split(' ').filter(Boolean)
  if (words.length === 0) return true
  const hay = normalizeSearch(fields.filter(Boolean).join(' '))
  return words.every((w) => hay.includes(w))
}

/**
 * الترتيب: المقترح، الأرخص، الأغلى، الأحدث.
 * المقترح = المميَّز (الباك) ثمّ **الأحدث** (29/11/2026، صاحب المشروع: «كي ندخلوا على جيميل تاني ما تجيش من القدام … ومن
 * بعد نحن نهبطوا نشوفوا»): القطعة الجديدة تبان في الأوّل، موش في آخر الصفحات حسب سومها. «الأرخص» يبقى ترتيب وحدو.
 */
export const CATALOGUE_SORTS = ['recommande', 'prix-asc', 'prix-desc', 'recent'] as const
export type CatalogueSort = (typeof CATALOGUE_SORTS)[number]
export const toSort = (v: string | null | undefined): CatalogueSort => ((CATALOGUE_SORTS as readonly string[]).includes(v ?? '') ? (v as CatalogueSort) : 'recommande')

type Sortable = { price: number; featured: boolean; created_at: string; name: string }

export function sortCatalogue<T extends Sortable>(list: readonly T[], sort: CatalogueSort): T[] {
  const out = [...list]
  if (sort === 'prix-asc') return out.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name))
  if (sort === 'prix-desc') return out.sort((a, b) => b.price - a.price || a.name.localeCompare(b.name))
  if (sort === 'recent') return out.sort((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name))
  return out.sort((a, b) => Number(b.featured) - Number(a.featured) || b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name))
}

/** ما يُعرف عن الشريك خارج نظرة الكاتالوج: ولايته، وهل تثبّت الفريق من معطياته («موثّق») */
export type PartnerMeta = { governorate_code: string | null; verified: boolean }

export type CatalogueFilter = { category: string; zone: string; q: string }

type Filterable = { category_code: string; supplier_id: string; name: string; description: string | null; company_name: string; family: string | null }

/** الترشيح: الصنف، ولاية الشريك، والبحث في اسم القطعة ووصفها ومجموعتها واسم الشركة */
export function filterCatalogue<T extends Filterable>(list: readonly T[], filter: Partial<CatalogueFilter>, meta: ReadonlyMap<string, PartnerMeta>): T[] {
  return list.filter(
    (a) =>
      (!filter.category || a.category_code === filter.category) &&
      (!filter.zone || meta.get(a.supplier_id)?.governorate_code === filter.zone) &&
      (!filter.q || matchesSearch([a.name, a.description, a.family, a.company_name], filter.q))
  )
}

/** لكلّ صنف: كم قطعة، وعند كم شركة — الأعداد اللي تبان حذا الأصناف في العمود */
export function categoryCounts<T extends { category_code: string; supplier_id: string }>(list: readonly T[]): Map<string, { articles: number; companies: number }> {
  const sets = new Map<string, { articles: number; companies: Set<string> }>()
  for (const a of list) {
    const row = sets.get(a.category_code) ?? { articles: 0, companies: new Set<string>() }
    row.articles += 1
    row.companies.add(a.supplier_id)
    sets.set(a.category_code, row)
  }
  return new Map([...sets].map(([code, row]) => [code, { articles: row.articles, companies: row.companies.size }]))
}

/** كم صفّاً يبان في الأوّل، وكم يتزاد مع «شوف أكثر» */
export const PAGE_SIZE = 24
export const toPage = (v: string | null | undefined): number => {
  const n = Number.parseInt(v ?? '', 10)
  return Number.isFinite(n) && n >= 1 && n <= 50 ? n : 1
}

/**
 * رابط نفس الصفحة بترشيح مبدَّل: القيمة الفارغة تنحّي الخانة، وكلّ تبديل (غير الصفحة نفسها) يرجّع للصفحة
 * الأولى. الترتيب ثابت: نفس الترشيح يعطي نفس الرابط.
 */
export function listHref(path: string, state: Readonly<Record<string, string>>, patch: Readonly<Record<string, string>> = {}): string {
  const next: Record<string, string> = { ...state, ...patch }
  if (!('p' in patch)) delete next.p
  const qs = Object.keys(next)
    .filter((k) => next[k])
    .sort()
    .map((k) => `${k}=${encodeURIComponent(next[k])}`)
    .join('&')
  return qs ? `${path}?${qs}` : path
}

/** إيكونة كلّ صنف من الكاتالوج وكلّ مهنة من الدليل (components/Icon.tsx)؛ غير المعروف: علامة */
export const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  peinture: 'paint',
  'revetement-sol': 'floor',
  faience: 'tiles',
  portes: 'door',
  fenetres: 'window',
  eclairage: 'bulb',
  cuisine: 'kitchen',
  sanitaire: 'drop',
  mobilier: 'sofa',
  jardin: 'tree',
}
export const TRADE_ICONS: Readonly<Record<string, string>> = {
  fournisseur: 'store',
  materiaux: 'bricks',
  architecte: 'architect',
  architecteinterieur: 'plan',
  menuiserie: 'door',
  aluminium: 'window',
  vitrerie: 'window',
  peinture: 'paint',
  revetement: 'floor',
  eclairage: 'bulb',
  cuisine: 'kitchen',
  sanitaire: 'drop',
  mobilier: 'sofa',
  jardin: 'tree',
  fer: 'beam',
  briques: 'bricks',
  ciment: 'box',
  carriere: 'shovel',
  beton: 'mixer',
  prefabrique: 'tiles',
  adjuvants: 'drop',
  etancheite: 'shield',
  isolation: 'layers',
  fauxplafond: 'ceiling',
  couverture: 'roof',
  tuyauterie: 'pipe',
  pompes: 'drop',
  assainissement: 'pipe',
  electricite: 'bolt',
  climatisation: 'snow',
  chauffage: 'flame',
  chauffeeau: 'flame',
  solaire: 'sun',
  ventilation: 'fan',
  pvc: 'window',
  volets: 'window',
  blindees: 'key',
  portails: 'gate',
  gardecorps: 'gate',
  securite: 'camera',
  domotique: 'home',
  ascenseur: 'elevator',
  incendie: 'flame',
  marbre: 'tiles',
  parquet: 'floor',
  resine: 'paint',
  decoration: 'star',
  dressing: 'door',
  salledebain: 'drop',
  electromenager: 'kitchen',
  piscine: 'wave',
  clotures: 'gate',
  banque: 'bank',
  autre: 'box',
}
