/**
 * «وقتاش تحبّ تبدا؟» (V4، الحلقة المغلقة، 07/12/2026، أمر صاحب المشروع: «+ start date + note»).
 * الحريف يختار شهراً: من هذا الشهر إلى 24 شهراً بعده، بتوقيت تونس. يُخزَّن أوّل يوم فيه
 * (housing_requests.wanted_start)؛ لا شيء = «ما نعرفش توّا». قيمة الحقل في النموذج: `YYYY-MM`.
 */
export const WANTED_START_MONTHS = 24

function tunisMonth(now: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Tunis', year: 'numeric', month: 'numeric' }).formatToParts(now)
  return { year: Number(parts.find((p) => p.type === 'year')?.value), month: Number(parts.find((p) => p.type === 'month')?.value) }
}

/** `YYYY-MM` في المدى ← `YYYY-MM-01`؛ غيره (فارغ، قديم، بعيد، مكسور) ← null */
export function parseWantedStart(raw: unknown, now: Date = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(typeof raw === 'string' ? raw.trim() : '')
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  const today = tunisMonth(now)
  const ahead = (year - today.year) * 12 + (month - today.month)
  if (ahead < 0 || ahead > WANTED_START_MONTHS) return null
  return `${m[1]}-${m[2]}-01`
}

/** الأشهر اللي تتعرض في الاختيار، `YYYY-MM`، من هذا الشهر (25 شهراً) */
export function wantedStartMonths(now: Date = new Date()): string[] {
  const { year, month } = tunisMonth(now)
  return Array.from({ length: WANTED_START_MONTHS + 1 }, (_, i) => {
    const index = month - 1 + i
    return `${year + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
  })
}
