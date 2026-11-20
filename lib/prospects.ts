/**
 * «شركات نتّصلو بيها» — اختيار صاحب المشروع (20/11/2026) للشركات المصنّعة التي في ملفّه
 * «Repertoire et Prix Bâtiment Tunisie v2»: قائمةٌ في الإدارة نتّصل بها ونعرض عليها باكاً. من تسجّل
 * منها تصير شريكاً ظاهراً بحقّ؛ قبل ذلك لا يظهر منها شيء للعموم، ولا تُسمّى «شريكاً».
 */

/** أين وصلنا مع الشركة: لم نتّصل · اتّصلنا · مهتمّة · لا تهمّها · سجّلت */
export const PROSPECT_STATUSES = ['new', 'contacted', 'interested', 'refused', 'signed'] as const
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number]
export const isProspectStatus = (v: string): v is ProspectStatus => (PROSPECT_STATUSES as readonly string[]).includes(v)

/**
 * نصّ التواصل كما في المصدر («Tél : 74 468 900 · SAV : 97 700 000») مقطّعاً: كلّ رقم تونسي من ثمانية
 * أرقام يصير رابط اتّصال، وما بينها يبقى نصّاً كما هو.
 */
export function contactSegments(text: string): { text: string; tel?: string }[] {
  const out: { text: string; tel?: string }[] = []
  let last = 0
  for (const m of text.matchAll(/(?<!\d)([2-9]\d) ?(\d{3}) ?(\d{3})(?!\d)/g)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], tel: `+216${m[1]}${m[2]}${m[3]}` })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

/** أطوال الخانات — نفس قيود الجدول */
export const PROSPECT_LIMITS = { name: 160, speciality: 600, address: 300, website: 200, note: 500 } as const
