/**
 * العون التجاري يشوف الشركات، موش الفلوس (Saif 11/12/2026: «يشوف لي فورنيسور … اما لي فاكتور ولي ريفوني مشوفهمش …
 * خليلو لي باك اما لي فاكتور نحيهم له … الفاكتور وحاجات تهم الكونتابيليتي ما تهمش الكوميرسيال»).
 *
 * «يشوف الشركاء» (`suppliers.read`) وحدها تحلّ: لوحة «الشركاء المحتملون»، قائمة المزوّدين وملفّاتهم، والباكات.
 * - **الفلوس** (الفواتير، خلاصها، مداخيل الباكات، طلبات الباكات): لمن عندو حقّ فلوس — `suppliers.invoices` (مكتب الشركاء)
 *   ولّا `budgets.read` (المالية).
 * - **مكتب الشركاء** (الإشهار، كاتالوج الاختيارات، طلبات المهنيين): لمن عندو حقّ فلوس ولّا حقّ عمل على الشركاء زيادة على
 *   الاطّلاع.
 * اليوم كلّ دور عندو «يشوف الشركاء» عندو زادة حقّ من هاذوما، إلّا «عون تجاري»: الأدوار الأخرى ما يتبدّلّهم شيء.
 * بلا استيراد من الخادم: الاختبارات والقائمة يقراوه.
 */
type Rights = { has(code: string): boolean }

/** حقوق العمل على الشركاء (موش الاطّلاع): واحد منهم يحلّ مكتب الشركاء */
export const PARTNER_OFFICE_RIGHTS = [
  'suppliers.file',
  'suppliers.approve',
  'suppliers.packs',
  'suppliers.subscribe',
  'suppliers.invoices',
  'suppliers.followup',
  'suppliers.email',
  'suppliers.content',
  'suppliers.choices',
  'suppliers.ads',
] as const

/** الفواتير، الخلاص، المداخيل وطلبات الباكات */
export const seesPartnerMoney = (r: Rights): boolean => r.has('suppliers.read') && (r.has('suppliers.invoices') || r.has('budgets.read'))

/** الإشهار، كاتالوج الاختيارات، طلبات المهنيين */
export const partnersOffice = (r: Rights): boolean => r.has('suppliers.read') && (seesPartnerMoney(r) || PARTNER_OFFICE_RIGHTS.some((c) => r.has(c)))
