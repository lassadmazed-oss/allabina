/**
 * «شركات نتّصلو بيها» — اختيار صاحب المشروع (20/11/2026) للشركات المصنّعة التي في ملفّه
 * «Repertoire et Prix Bâtiment Tunisie v2»: قائمةٌ في الإدارة نتّصل بها ونعرض عليها باكاً. من تسجّل
 * منها تصير شريكاً ظاهراً بحقّ؛ قبل ذلك لا يظهر منها شيء للعموم، ولا تُسمّى «شريكاً».
 */

/** أين وصلنا مع الشركة: لم نتّصل · اتّصلنا · مهتمّة · لا تهمّها · سجّلت */
export const PROSPECT_STATUSES = ['new', 'contacted', 'interested', 'refused', 'signed'] as const
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number]
export const isProspectStatus = (v: string): v is ProspectStatus => (PROSPECT_STATUSES as readonly string[]).includes(v)

/** أطوال الخانات — نفس قيود الجدول */
export const PROSPECT_LIMITS = { name: 160, speciality: 600, address: 300, website: 200, note: 500 } as const
