/**
 * صفحة الشركة (صاحب المشروع، 23/11/2026، بصور صفحة شركة في موقع آخر): ما يكتبه الشريك ليتعرّف عليه
 * الحريف — سطر يقول شنوّا يعمل، كلمات تعرّفه، أوقات العمل، رابط خريطته، وفروعه.
 *
 * قواعد صافية هنا (تُختبر بلا قاعدة)، والقاعدة تعيد نفس الحدود (ترحيل fiche_entreprise).
 */

export const TAGLINE_MAX = 160
export const TAGS_MAX = 8
export const TAG_MIN = 2
export const TAG_MAX = 30
export const HOURS_MAX = 120
// الفروع (04/12/2026): البنوك عندها برشا وكالات («خلي يزيدوا فروع… ماهيش مشكل»)؛ الزايد يتخلّص في الباك
export const BRANCHES_MAX = 20
export const BRANCH_LABEL_MAX = 60
export const BRANCH_ADDRESS_MAX = 200

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** سطر واحد بلا فراغات زائدة، مقصوص على حدّه؛ فارغ ← null */
export function cleanLine(raw: unknown, max: number): string | null {
  const s = typeof raw === 'string' ? squash(raw) : ''
  return s ? s.slice(0, max) : null
}

/**
 * الكلمات: تُكتب مفصولة بفاصلة (، أو ,) أو بسطر جديد. بلا تكرار (حتّى بحروف مختلفة)، كلّ واحدة بين
 * حرفين وثلاثين، وثمانٍ على الأكثر — الزائد يُهمل.
 */
export function cleanTags(raw: unknown): string[] {
  const text = typeof raw === 'string' ? raw : ''
  const out: string[] = []
  for (const part of text.split(/[,،؛;\n\r]+/)) {
    const tag = squash(part).replace(/^#+/, '')
    if (tag.length < TAG_MIN || tag.length > TAG_MAX) continue
    if (out.some((x) => x.toLowerCase() === tag.toLowerCase())) continue
    out.push(tag)
    if (out.length === TAGS_MAX) break
  }
  return out
}

/** رابط خريطة Google وحده (نفس قيد القاعدة): لا رابط آخر يُفتح من صفحة الشركة */
const MAPS = /^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)\/\S{0,280}$/
export const isMapsUrl = (url: string): boolean => url.length <= 300 && MAPS.test(url)

/** فارغ ← null؛ رابط خريطة صالح ← هو؛ غير ذلك ← 'invalid' */
export function cleanMapsUrl(raw: unknown): string | null | 'invalid' {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return null
  return isMapsUrl(s) ? s : 'invalid'
}

/** بطاقة الدليل: الكلمات الظاهرة والباقي كعدد (+2) */
export function visibleTags(tags: readonly string[] | null | undefined, max = 3): { shown: string[]; more: number } {
  const all = tags ?? []
  return { shown: all.slice(0, max), more: Math.max(0, all.length - max) }
}

/** السطر تحت الاسم: ما كتبه الشريك، وإلّا أوّل جملة من تعريفه */
export function taglineOf(partner: { tagline?: string | null; presentation?: string | null }): string | null {
  if (partner.tagline) return partner.tagline
  const first = (partner.presentation ?? '').split(/(?<=[.!؟?])\s|\n/)[0]?.trim() ?? ''
  return first ? first.slice(0, TAGLINE_MAX) : null
}
