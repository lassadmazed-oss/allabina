import { isExampleName } from '@/lib/opening'

/**
 * «شركاؤنا»، القسم الثاني في الصفحة الأولى (أمر صاحب المشروع 07/12/2026، تصميم #shuraka في index.html). شكون يبان:
 *   · الشركاء الحقيقيين المنشورين برك (الدليل، partner_directory): الشركات «مثال» اللي في القاعدة ما تبانش للزوّار هنا.
 *   · بتصويرة (البطاقات بالتصاور): تصويرة الشريك، ولّا قطعة من كتالوجو كيما في /partenaires. المجّاني بلا تصويرة ما
 *     يبانش؛ المميّز واللي يخلّص يبان ديما (الباك يوعدو بشعارو بين الشركاء في الصفحة الأولى) وبلاصة التصويرة أيقونة مهنتو.
 *   · نفس ترتيب /partenaires: المميّز أوّلاً، ثمّ اللي يخلّص (باك موش مجّاني، الأعلى قبل)، ثمّ الأجدد — المرجع
 *     (frn-0032…) يتعطى بالتوالي، فالرقم الأكبر هو الأجدد.
 *   · 8 في الحاسوب، 6 في التليفون (السابع والثامن يتخبّاو)، وأقلّ من 4 ← بطاقة «عندك شركة؟» معاهم.
 * الإدارة تحكم في العدد (model_settings.partners_count، كان متاع الشريط القديم): 0 = بلا قسم، وإلّا أقلّ من 8 كان حبّت.
 */
export const HOME_PARTNERS_DESKTOP = 8
export const HOME_PARTNERS_PHONE = 6
export const HOME_PARTNERS_MIN = 4

export type HomePartnerRow = { supplier_id: string; ref: string; company_name: string; featured: boolean; is_free: boolean | null; pack_sort?: number | null }

const refNumber = (ref: string): number => Number(/(\d+)\s*$/.exec(ref)?.[1] ?? 0)

/** كمّ بطاقة نحطّو: عدد الإدارة، في حدود 8 */
export const homePartnersLimit = (adminCount: number): number => Math.max(0, Math.min(HOME_PARTNERS_DESKTOP, Math.floor(adminCount)))

/** يخلّص: باك موش مجّاني (is_free === false؛ null = ما نعرفوش، يتحسب مجّاني) */
const paying = (r: HomePartnerRow): boolean => r.is_free === false

/** ترتيب /partenaires: المميّز، ثمّ اللي يخلّص (الباك الأعلى قبل)، ثمّ الأجدد */
const byRank = (a: HomePartnerRow, b: HomePartnerRow): number =>
  Number(b.featured) - Number(a.featured) || Number(paying(b)) - Number(paying(a)) || (b.pack_sort ?? 0) - (a.pack_sort ?? 0) || refNumber(b.ref) - refNumber(a.ref)

export function pickHomePartners<T extends HomePartnerRow>(rows: readonly T[], coverOf: (row: T) => string | null, limit: number): (T & { photo: string | null })[] {
  return rows
    .filter((r) => !isExampleName(r.company_name))
    .map((r) => ({ ...r, photo: coverOf(r) }))
    .filter((r) => !!r.photo || r.featured || paying(r))
    .sort(byRank)
    .slice(0, Math.max(0, limit))
}

/**
 * جدار الشعارات تحت البطاقات (صاحب المشروع 08/12/2026: «fill it with more logo data and add animations, something super
 * nice»): صفّين يدورو كلّ واحد في اتّجاه. شكون: كلّ شريك منشور في الدليل (حتّى المجّاني وبلا تصويرة)، بلا شركات «مثال»،
 * بنفس الترتيب؛ بلا شعار ← حروف اسمو. أقلّ من 3 ← بلا جدار (صفّ يعاود نفس الشعارين ما يشبّهش لشيء).
 */
export const HOME_WALL_MAX = 48
export const HOME_WALL_MIN = 3
/** من 10 وفوق: كلّ صفّ نصّ (واحد بواحد، باش المميّزين يتقسمو على الزوز). تحت 10: الصفّين فيهم الكلّ، الثاني بالمقلوب */
export const HOME_WALL_SPLIT = 10

export function pickWallPartners<T extends HomePartnerRow>(rows: readonly T[], limit = HOME_WALL_MAX): T[] {
  const list = rows
    .filter((r) => !isExampleName(r.company_name))
    .sort(byRank)
    .slice(0, Math.max(0, limit))
  return list.length >= HOME_WALL_MIN ? list : []
}

/** الصفّين، و`echo` = الصفّ الثاني يعاود الأوّل (يتخبّى على قارئ الشاشة وعلى من طلب بلا حركة) */
export function wallRows<T>(list: readonly T[]): { rows: [T[], T[]]; echo: boolean } {
  if (list.length >= HOME_WALL_SPLIT) return { rows: [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)], echo: false }
  return { rows: [[...list], [...list].reverse()], echo: true }
}

/** كلمات ما تتحسبش في حروف الشعار: نوع الشركة («مكتب»، «Bureau»…) والأدوات */
const GENERIC = new Set(['مكتب', 'شركة', 'ورشة', 'مؤسسة', 'bureau', 'société', 'societe', 'sté', 'ste', 'ets', 'atelier', 'entreprise', 'cabinet', 'de', 'du', 'des', 'la', 'le', 'les', 'et', 'and', 'the'])
const firstLetter = (word: string): string => [...word].find((ch) => /\p{L}/u.test(ch)) ?? ''

/** حروف الشعار لشريك بلا شعار: حرف واحد بالعربي (الحروف تتلصق)، وزوز بالحروف اللاتينية */
export function partnerInitials(name: string): string {
  const words = name
    .replace(/\([^)]*\)/g, ' ')
    .split(/[\s\-–—&]+/)
    .map((w) => w.replace(/^ال(?=\p{L}{2})/u, '').replace(/^[ld]['’]/i, ''))
    .filter((w) => /\p{L}/u.test(w))
  const kept = words.filter((w) => !GENERIC.has(w.toLowerCase()))
  const use = kept.length ? kept : words
  if (!use.length) return ''
  if (/[؀-ۿ]/.test(use[0])) return firstLetter(use[0])
  return use
    .slice(0, 2)
    .map(firstLetter)
    .join('')
    .toUpperCase()
}
