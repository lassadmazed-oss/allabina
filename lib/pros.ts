/**
 * «مهني تحبّ تخدم؟» — المهنيون ليسوا شركاء ولا يشترون باكاً (صاحب المشروع، 19/11/2026):
 *
 * «في ليزوفر ما فمّاش مهني … المهني اللي يحبّ يخدم: يبعث لنا السي في نتاعو، شنوّة يخدم وشنوّة يعمل
 * وشنوّة خدم، للإدارة. كان شافت أنّو يستحقّ يخدم معانا، نكلّموه … أيّ مهني انترفينو بطريقة مباشرة
 * وغير مباشرة، حتّى واحد ترونسبورتور».
 *
 * طلبٌ يُبعث بلا حساب، لا يُنشر، ولا يراه إلّا الفريق. الإدارة تدرسه وتتّصل بمن يناسب.
 */

/** الحِرف المعروضة في النموذج؛ «autre» تفتح خانة يكتب فيها حرفته */
export const CRAFTS = [
  'macon',
  'ferrailleur',
  'coffreur',
  'electricien',
  'plombier',
  'peintre',
  'carreleur',
  'platrier',
  'menuisier',
  'soudeur',
  'etancheur',
  'transporteur',
  'engins',
  'chefchantier',
  'autre',
] as const
export type Craft = (typeof CRAFTS)[number]
export const isCraft = (v: string): v is Craft => (CRAFTS as readonly string[]).includes(v)

/** جديد ← اتّصلنا به ← مقبول أو غير مناسب. نفس قائمة قيد القاعدة */
export const PRO_STATUSES = ['new', 'contacted', 'accepted', 'refused'] as const
export type ProStatus = (typeof PRO_STATUSES)[number]
export const isProStatus = (v: string): v is ProStatus => (PRO_STATUSES as readonly string[]).includes(v)

export const ABOUT_MIN = 10
export const ABOUT_MAX = 2000
export const EXPERIENCE_MAX = 70

/** طلبان في اليوم من نفس الرقم على الأكثر: النموذج بلا حساب، فلا يُترك باباً للإزعاج */
export const APPLICATIONS_PER_DAY = 2

/** سنوات الخبرة من نموذج: فارغ = غير مذكور (null)؛ غير صالح = undefined */
export function cleanExperience(raw: string): number | null | undefined {
  const text = raw.trim()
  if (text === '') return null
  if (!/^\d{1,2}$/.test(text)) return undefined
  const n = Number.parseInt(text, 10)
  return n >= 0 && n <= EXPERIENCE_MAX ? n : undefined
}
