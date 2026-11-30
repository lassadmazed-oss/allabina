/**
 * الميتري — من البلان إلى الديفي، المرحلة الأولى نصف آلية (صاحب المشروع، 20/11/2026).
 *
 * كمّية لكلّ بند من مكتبة البنود، مع كيف حُسبت ومن أين جاءت. تُكتب باليد أو تُلصق من جدول
 * (الميتري الذي يُخرَج من البلان خارج المنصّة: Excel، عمود الرقم ثمّ الكمّية). المسؤول التقني
 * يصادق عليه، ثمّ يولّد منه ديفي.
 */

export const METRE_KINDS = ['approximatif', 'definitif'] as const
export type MetreKind = (typeof METRE_KINDS)[number]
export const isMetreKind = (v: string): v is MetreKind => (METRE_KINDS as readonly string[]).includes(v)

export const METRE_STATUSES = ['draft', 'validated', 'archived'] as const
export type MetreStatus = (typeof METRE_STATUSES)[number]

/** مقيس من البلان · مقروء من قياساته · تقدير · افتراض · مكتب الدراسات */
export const METRE_SOURCES = ['mesure', 'lu', 'estime', 'hypothese', 'bet'] as const
export type MetreSource = (typeof METRE_SOURCES)[number]
export const isMetreSource = (v: string): v is MetreSource => (METRE_SOURCES as readonly string[]).includes(v)

export const METRE_LIMITS = { title: 160, notes: 1000, detail: 500, quantity: 100_000_000, pasteLines: 400 } as const

/** «هبّط ملفّ الكمّيات» (29/11/2026): Excel ولّا CSV، حتّى 2 ميغا (تحت حدّ الإرسال 4 ميغا) */
export const METRE_FILE_MAX = 2 * 1024 * 1024
export const METRE_FILE_ACCEPT = '.xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv'
export function metreFileKind(name: string): 'xlsx' | 'csv' | null {
  const n = name.trim().toLowerCase()
  if (n.endsWith('.xlsx')) return 'xlsx'
  if (n.endsWith('.csv') || n.endsWith('.txt')) return 'csv'
  return null
}

/** «1 234,56» · «1234.56» · «1 234,560» (مسافة رفيعة) ← 1234.56 ؛ غير ذلك null */
export function parseQuantity(raw: string): number | null {
  const s = raw.replace(/[\s  ]/g, '').replace(/[٫,]/g, '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) && n <= METRE_LIMITS.quantity ? Math.round(n * 1000) / 1000 : null
}

/**
 * المصدر من نصّ حرّ في الجدول: «mesuré», «lu / mesuré», «HYPOTHÈSE hauteur», «BET», «مقيس»…
 * أوّل كلمة تحسم؛ ما لا نعرفه «تقدير». العمود فارغ: الكمّية مقروءة من ملفّ الكمّيات («lu»، يعني من البلان) —
 * 30/11/2026: ملفّ الكونتيتي متاع الدوبلكس بلا عمود «المصدر» كان يطلع الكلّ «تقدير».
 */
export function sourceFromText(text: string): MetreSource {
  return sourceWord(text) ?? (text.trim() ? 'estime' : 'lu')
}

/** كلمة المصدر كي نعرفوها، وإلّا null (نصّ «كيف تحسبت» موش مصدر) */
export function sourceWord(text: string): MetreSource | null {
  const s = text.trim().toLowerCase()
  if (!s) return null
  if (s.includes('bet') || s.includes('مكتب الدراسات')) return 'bet'
  if (s.startsWith('hyp') || s.startsWith('افتراض')) return 'hypothese'
  if (s.startsWith('mesur') || s.startsWith('compt') || s.startsWith('مقيس')) return 'mesure'
  if (s.startsWith('lu') || s.startsWith('مقروء')) return 'lu'
  if (s.startsWith('estim') || s.startsWith('تقدير') || s.startsWith('ratio') || s.startsWith('نسبة')) return 'estime'
  return null
}

export type PastedLine = { code: string; quantity: number; detail: string | null; source: MetreSource }
export type PasteResult = { lines: PastedLine[]; skipped: { line: number; code: string; reason: 'no_quantity' }[] }

const CODE = /^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$/

/**
 * سطور ملصوقة من جدول (أعمدة بعلامة جدولة، أو «;»): الرقم في العمود الأوّل، والكمّية أوّل خانة
 * رقمية بعده؛ ما بعد الكمّية: كيف حُسبت، ثمّ المصدر. سطر العناوين وسطور اللوطات تُترك؛ بندٌ بلا
 * كمّية (مكتب الدراسات، اختيار الحريف) يُعدّ ولا يُستورد.
 */
export function parsePastedMetre(text: string): PasteResult {
  const lines: PastedLine[] = []
  const skipped: PasteResult['skipped'] = []
  const rows = text.split(/\r?\n/).slice(0, METRE_LIMITS.pasteLines)
  rows.forEach((row, i) => {
    const cells = (row.includes('\t') ? row.split('\t') : row.split(';')).map((c) => c.trim())
    const code = cells[0] ?? ''
    if (!CODE.test(code) || !/\d/.test(code)) return
    let at = -1
    for (let j = 1; j < cells.length; j++) {
      if (parseQuantity(cells[j]) !== null) {
        at = j
        break
      }
    }
    if (at < 0) {
      skipped.push({ line: i + 1, code, reason: 'no_quantity' })
      return
    }
    const rest = cells.slice(at + 1).filter(Boolean)
    lines.push({
      code,
      quantity: parseQuantity(cells[at]) as number,
      detail: rest[0] ? rest[0].slice(0, METRE_LIMITS.detail) : null,
      // عمود المصدر بعد «كيف تحسبت»؛ ما فمّاش: كلمة مصدر في العمود الوحيد، وإلّا مقروء من الملفّ («lu»)
      source: rest[1] !== undefined ? sourceFromText(rest[1]) : (sourceWord(rest[0] ?? '') ?? 'lu'),
    })
  })
  return { lines, skipped }
}

/** بندٌ بكمّية صفر لا يصير سطراً في الديفي */
export const devisWorthy = (line: { quantity: number }): boolean => line.quantity > 0
