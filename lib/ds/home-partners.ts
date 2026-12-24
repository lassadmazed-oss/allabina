import { isExampleName } from '@/lib/opening'
import type { Trade } from '@/lib/partners'
import { familyOf, PARTNER_FAMILIES, type PartnerFamily } from '@/lib/shuraka'

/**
 * «شركاؤنا»، القسم الثاني في الصفحة الأولى. صاحب المشروع 09/12/2026 («you summed up everything, I don't like that. I want
 * you to separate the partners»، والمنسّق 10/12: «the separation I told you about, I want it in the LANDING page first»):
 *   · قسم لكلّ عائلة، واحد تحت الآخر (lib/shuraka.ts familyOf: المعماريين، موادّ وتشطيب، صنايعية وورشات، تمويل)، الفارغة
 *     ما تبانش (10/12 بعد ما شاف الأزرار: «HERE TRY TO SEPARATE SECTIONS»).
 *   · كلّ عائلة: صفّ وحيد، 4 بطاقات على الأكثر (في التليفون يتسكرول بالجنب)، الشركاء الحقيقيين برك (شركات «مثال» ما تبانش هنا)، وكلّ شريك مرّة.
 *     الترتيب: «شريك اللَّبنة» (المثبّت، 24/12/2026)، ثمّ المميّز، ثمّ اللي يخلّص (الباك الأعلى قبل)، ثمّ اللي عندو تصويرة، ثمّ الأجدد (المرجع frn-0032… بالتوالي).
 *     بلا تصويرة ← تصويرة عائلتو (FAMILY_ART)، موش حرف.
 *   · الرقم في عنوان العائلة = الشركاء الحقيقيين في العائلة (اللي يبانو هنا)؛ و«شوف الكلّ (N)» = قسمها في /partenaires (حتّى
 *     «مثال» فيه)، باش الرقم يطابق الصفحة اللي يمشي ليها.
 *   · «من خدمة شركائنا»: تصاور حقيقية برك (تصاميم، قطع، صور الشريك)، عائلة بعائلة بالدور.
 * الإدارة تحكم في العدد (model_settings.partners_count): 0 = بلا قسم، وإلّا أقلّ من 8 كان حبّت.
 * جدار الشعارات اللي يعاود الشركاء الكلّ (بالحروف كي ما عندهمش شعار) تنحّى (المنسّق 10/12/2026).
 */
export const HOME_PARTNERS_DESKTOP = 8
/** صفّ وحيد لكلّ عائلة (صاحب المشروع 10/12: «HERE TRY TO SEPARATE SECTIONS»): 4 في الكمبيوتر، والتليفون يتسكرول بالجنب */
export const HOME_FAMILY_ROW = 4
/** 1 ولّا 2 في عائلة ← بطاقة «عندك شركة؟» معاهم (الصفّ ما يقعدش فارغ) */
export const HOME_PARTNERS_MIN = 3

export type HomePartnerRow = {
  supplier_id: string
  ref: string
  company_name: string
  trade: Trade
  featured: boolean
  is_free: boolean | null
  pack_sort?: number | null
  /** «شريك اللَّبنة» (24/12/2026): الفريق ثبّتو — قبل الكلّ، بالدور اللي تثبّتو بيه */
  pinned_at?: string | null
}

const refNumber = (ref: string): number => Number(/(\d+)\s*$/.exec(ref)?.[1] ?? 0)

/** كمّ بطاقة نحطّو: عدد الإدارة، في حدود 8 */
export const homePartnersLimit = (adminCount: number): number => Math.max(0, Math.min(HOME_PARTNERS_DESKTOP, Math.floor(adminCount)))

/** يخلّص: باك موش مجّاني (is_free === false؛ null = ما نعرفوش، يتحسب مجّاني) */
const paying = (r: HomePartnerRow): boolean => r.is_free === false

/** «شريك اللَّبنة» بالدور متاعو (Saif 24/12/2026: «in the top always … even in the landing page»)، ثمّ المميّز، ثمّ اللي يخلّص (الباك الأعلى قبل)، ثمّ اللي عندو تصويرة، ثمّ الأجدد */
const pinTime = (r: HomePartnerRow): number => (r.pinned_at ? Date.parse(r.pinned_at) || 0 : Number.POSITIVE_INFINITY)
const byRank = (a: HomePartnerRow & { photo: string | null }, b: HomePartnerRow & { photo: string | null }): number =>
  Number(!!b.pinned_at) - Number(!!a.pinned_at) ||
  (a.pinned_at && b.pinned_at ? pinTime(a) - pinTime(b) : 0) ||
  Number(b.featured) - Number(a.featured) ||
  Number(paying(b)) - Number(paying(a)) ||
  (b.pack_sort ?? 0) - (a.pack_sort ?? 0) ||
  Number(!!b.photo) - Number(!!a.photo) ||
  refNumber(b.ref) - refNumber(a.ref)

/** `count` = الحقيقيين في العائلة، `total` = الكلّ في /partenaires (حتّى «مثال») */
export type HomeFamily<T> = { family: PartnerFamily; count: number; total: number; cards: (T & { photo: string | null })[] }

/** العائلات اللي فيها شريك حقيقي، بالترتيب، وفي كلّ وحدة `limit` بطاقة على الأكثر */
export function pickHomeFamilies<T extends HomePartnerRow>(rows: readonly T[], photoOf: (row: T) => string | null, limit: number): HomeFamily<T>[] {
  return PARTNER_FAMILIES.map((family) => {
    const all = rows.filter((r) => familyOf(r.trade) === family)
    const real = all.filter((r) => !isExampleName(r.company_name))
    const cards = real
      .map((r) => ({ ...r, photo: photoOf(r) }))
      .sort(byRank)
      .slice(0, Math.max(0, limit))
    return { family, count: real.length, total: all.length, cards }
  }).filter((f) => f.cards.length > 0)
}

/** «من خدمة شركائنا» في الصفحة الأولى: شريط قصير */
export const HOME_WORK_MAX = 8
/** أقلّ من 3 تصاور حقيقية ← بلا شريط (موش شريط بتصويرة وحدة) */
export const HOME_WORK_MIN = 3

/**
 * الشريط: تصويرة حقيقية وحدة لكلّ شريك (غير اللي على بطاقتو كي تكون)، عائلة بعائلة بالدور (باش ما يبداش بعشرة من نفس
 * الصنعة). `workOf` = تصاور خدمتو الحقيقية برك (التصميم، القطع، صورو)؛ تصويرة العائلة ما تدخلش.
 */
export function pickHomeWork<T extends HomePartnerRow>(families: readonly HomeFamily<T>[], workOf: (row: T) => readonly string[], max = HOME_WORK_MAX): { row: T; src: string }[] {
  const lists = families.map((f) =>
    f.cards.flatMap((c) => {
      const work = workOf(c)
      return work.length ? [{ row: c as T, src: work.find((s) => s !== c.photo) ?? work[0] }] : []
    }),
  )
  const out: { row: T; src: string }[] = []
  for (let r = 0; out.length < max && lists.some((l) => l.length > r); r++) for (const l of lists) if (l[r] && out.length < max) out.push(l[r])
  return out
}
