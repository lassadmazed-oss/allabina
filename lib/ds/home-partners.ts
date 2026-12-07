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

export function pickHomePartners<T extends HomePartnerRow>(rows: readonly T[], coverOf: (row: T) => string | null, limit: number): (T & { photo: string | null })[] {
  return rows
    .filter((r) => !isExampleName(r.company_name))
    .map((r) => ({ ...r, photo: coverOf(r) }))
    .filter((r) => !!r.photo || r.featured || paying(r))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || Number(paying(b)) - Number(paying(a)) || (b.pack_sort ?? 0) - (a.pack_sort ?? 0) || refNumber(b.ref) - refNumber(a.ref))
    .slice(0, Math.max(0, limit))
}
