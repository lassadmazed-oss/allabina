/**
 * «من نتّصل بهم» (البروسبكسيون) — بدأت باختيار صاحب المشروع (20/11/2026) للشركات المصنّعة التي في
 * ملفّه «Repertoire et Prix Bâtiment Tunisie v2»، ثمّ زاد المعماريين والمهندسين والطوبوغرافيين، كلٌّ
 * في بابه. قائمةٌ في الإدارة نتّصل بها؛ من يسجّل يصير شريكاً ظاهراً بحقّ، وقبل ذلك لا يظهر منها شيء
 * للعموم، ولا يُسمّى أحدٌ «شريكاً».
 */

import { isTrade } from '@/lib/partners'

/** أين وصلنا: لم نتّصل · اتّصلنا · مهتمّ · غير مهتمّ · سجّل */
export const PROSPECT_STATUSES = ['new', 'contacted', 'interested', 'refused', 'signed'] as const
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number]
export const isProspectStatus = (v: string): v is ProspectStatus => (PROSPECT_STATUSES as readonly string[]).includes(v)

/**
 * مهنتان في هذه القائمة وحدها (صاحب المشروع، 20/11/2026: «الانجينير جيني سيفيل وحده … ولي
 * توبوغراف وحدهم»): لا في دليل الشركاء ولا في التسجيل ولا في الباكات.
 */
export const PROSPECT_EXTRA_TRADES = ['genie_civil', 'topographe'] as const
export type ProspectExtraTrade = (typeof PROSPECT_EXTRA_TRADES)[number]
export const isProspectExtraTrade = (v: string): v is ProspectExtraTrade => (PROSPECT_EXTRA_TRADES as readonly string[]).includes(v)
/** مهنة مقبولة في هذه القائمة: مهن دليل الشركاء والمهنتان */
export const isProspectTrade = (v: string): boolean => isTrade(v) || isProspectExtraTrade(v)

/** الأبواب الخمسة، بهذا الترتيب في الصفحة: كلٌّ وحده كما طلب */
export const PROSPECT_GROUPS = ['societes', 'architectes', 'interieur', 'genie_civil', 'topographes'] as const
export type ProspectGroup = (typeof PROSPECT_GROUPS)[number]
export const isProspectGroup = (v: string): v is ProspectGroup => (PROSPECT_GROUPS as readonly string[]).includes(v)

/** الباب من المهنة: المعماري، الداخلي، الهندسة المدنية، الطوبوغرافيا؛ وكلّ ما بقي شركات */
export function prospectGroup(trade: string | null): ProspectGroup {
  switch (trade) {
    case 'architecte':
      return 'architectes'
    case 'architecteinterieur':
      return 'interieur'
    case 'genie_civil':
      return 'genie_civil'
    case 'topographe':
      return 'topographes'
    default:
      return 'societes'
  }
}

/** المهنة المقترحة في استمارة الإضافة لكلّ باب (الشركات: يختارها الفريق) */
export const GROUP_TRADE: Record<ProspectGroup, string> = {
  societes: '',
  architectes: 'architecte',
  interieur: 'architecteinterieur',
  genie_civil: 'genie_civil',
  topographes: 'topographe',
}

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
