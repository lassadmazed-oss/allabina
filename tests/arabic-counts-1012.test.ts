import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { arCount, fillText, formatNumber } from '@/lib/format'
import { getDict } from '@/lib/i18n'
import { ep } from '@/lib/i18n/esp-partenaire'
import { fillIn } from '@/lib/i18n/v4/expense-analytics'
import { fill, tpl } from '@/lib/lbina-text'

/**
 * Saif 10/12/2026, «اعمل التصليح الكبير متاع الأعداد»: a number then its noun. From 3 to 10 the plural («5 تصاور»),
 * otherwise the singular («12 تصويرة»). In a dictionary text: `{n} {n|تصويرة|تصاور}`, filled by fill() / fillText().
 */
const read = (p: string) => readFileSync(p, 'utf8')

describe('arCount and the {n|singular|plural} token', () => {
  it('3 to 10 take the plural, the rest the singular', () => {
    expect([0, 1, 2, 3, 7, 10, 11, 12, 20, 100].map((n) => arCount(n, 'تصويرة', 'تصاور'))).toEqual([
      'تصويرة', 'تصويرة', 'تصويرة', 'تصاور', 'تصاور', 'تصاور', 'تصويرة', 'تصويرة', 'تصويرة', 'تصويرة',
    ])
  })

  it('fill reads the number given for the key, even isolated or with thousands spaces', () => {
    const t = '{x} من {y} {y|تصويرة|تصاور}'
    expect(fill(t, { x: 1, y: 5 })).toBe('1 من 5 تصاور')
    expect(fill(t, { x: 1, y: 20 })).toBe('1 من 20 تصويرة')
    expect(fill(t, { x: formatNumber(3), y: formatNumber(7) })).toMatch(/من .*7.* تصاور$/)
    expect(fill(t, { x: 0, y: '∞' })).toBe('0 من ∞ تصويرة')
    expect(fill('{n} {n|قطعة|قطع}', { n: '1 200' })).toBe('1 200 قطعة')
    // a key not given stays as it is, like {x}
    expect(fill('{n} {n|قطعة|قطع}', {})).toBe('{n} {n|قطعة|قطع}')
  })

  it('every filler knows the token: fill, tpl, fillText, fillIn, withN', () => {
    for (const f of [fill, tpl, fillText, fillIn]) expect(f('{n} {n|يوم|أيّام}', { n: 4 })).toMatch(/4.* أيّام$/)
    expect(read('components/admin/kit/Bits.tsx')).toContain('export const withN = (text: string, n: number | string): string => fillText(text, { n })')
    expect(read('lib/lbina-text.ts')).toContain('export const fill = (template: string, vars: Vars = {}): string => fillText(template, vars)')
  })
})

describe('the Arabic texts read right with any number', () => {
  const ar = getDict('ar')
  it('photos, items, projects, days, invoices…', () => {
    expect(fill(ep('ar').pack.usedPhotos, { x: 1, y: 20 })).toBe('1 من 20 تصويرة')
    expect(fill(ep('ar').pack.usedPhotos, { x: 1, y: 5 })).toBe('1 من 5 تصاور')
    expect(fill(ep('ar').pack.usedItems, { x: 3, y: 120 })).toBe('مستعمل 3 من 120 قطعة')
    expect(fill(ep('ar').dash.hints.itemsMore, { n: 3 })).toBe('زيد 3 قطع بالصورة والسوم باش يكمل كاتالوجك.')
    expect(fill(ar.v4espaces.catalogue.photosOf, { n: 3, max: 12 })).toBe('3 من 12 تصويرة')
    expect(fill(ar.v4espaces.work.projects, { n: 2, max: 6 })).toBe('2 من 6 مشاريع')
    expect(fill(ar.v4espaces.page.atOnce, { n: 12 })).toBe('تنجم تختار حتى 12 تصويرة في مرّة.')
    expect(fill(ar.v4espaces.company.scopeLine, { c: 12, z: 4 })).toBe('12 صنف · 4 مناطق تسليم')
    expect(fill(ar.v4espaces.cx.journey.papers, { n: 1 })).toBe('ناقصينك 1 وثيقة')
    expect(fill(ar.v4espaces.cx.home.days, { n: 15 })).toBe('15 يوم')
    expect(fill(ar.v4admin.today.payWho, { w: 12, s: 3 })).toBe('12 خدّام في 3 حضائر')
    expect(fill(ar.notify.kinds.lead_replied_days, { n: 7 })).toBe('المدّة 7 أيّام')
    expect(fill(ar.lbina.booklet.unlockedValue, { n: 4, stages: 20 })).toBe('4 مراحل كاملة من 20')
    expect(fill(ar.lbina.booklet.unlockedValue, { n: 12, stages: 20 })).toBe('12 مرحلة كاملة من 20')
  })

  it('the French texts carry French tokens only (11/12/2026, tests/french-counts-1112.test.ts)', () => {
    const tokens = [...JSON.stringify(getDict('fr')).matchAll(/\{\w+\|([^|{}]+)\|([^|{}]+)\}/g), ...JSON.stringify(ep('fr')).matchAll(/\{\w+\|([^|{}]+)\|([^|{}]+)\}/g)]
    expect(tokens.length).toBeGreaterThan(0)
    expect(tokens.filter((m) => /[\u0600-\u06FF]/.test(m[1] + m[2])).map((m) => m[0])).toEqual([])
  })
})

describe('guard: no new «{n} + fixed noun» in the Arabic texts', () => {
  // the nouns a number counts, singular and plural
  const NOUNS = [
    'تصويرة', 'تصاور', 'صورة', 'صور', 'قطعة', 'قطع', 'منتوج', 'منتوجات', 'يوم', 'أيّام', 'أيام', 'شهر', 'أشهر', 'سنة', 'سنوات', 'سنين',
    'مرحلة', 'مراحل', 'فاتورة', 'فواتير', 'شريك', 'شركاء', 'مشروع', 'مشاريع', 'طلب', 'طلبات', 'تصميم', 'تصاميم', 'غرفة', 'غرف',
    'خطوة', 'خطوات', 'وثيقة', 'وثائق', 'نموذج', 'نماذج', 'فرع', 'فروع', 'سطر', 'أسطر', 'سلعة', 'سلع', 'إعلان', 'إعلانات', 'خدّام',
    'حضيرة', 'حضائر', 'مستخدم', 'مستخدمين', 'نتيجة', 'نتائج', 'بلاصة', 'بلايص', 'مصروف', 'مصاريف', 'صنف', 'أصناف', 'منطقة', 'مناطق',
  ]
  // a fixed number ({stages} is always 20), a list of numbers, or a text that already picks its form in code
  const ALLOWED = new Set(['stages', 'list', 'total'])
  const ALLOWED_LINES = [/monthsFew: '\{months\} أشهر'/, /monthsMany: '\{months\} شهر'/, /few: '\{n\} /, /many: '\{n\} /, /'قرابة \{n\} كعبة/, /\{m\} كعبة/]
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name)
      return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []
    })
  // `${n}` in code (pack-offer.ts, home-stories.ts) already picks its form: only dictionary {n} is checked
  const re = new RegExp(String.raw`(?<!\$)\{(\w+)\}\s+(?:من\s+\{(\w+)\}\s+|/\s+\{(\w+)\}\s+)?(${NOUNS.join('|')})(?![\u0600-\u06FF])`, 'g')

  it('every number before a counted noun goes through {n|singular|plural}', () => {
    const bad: string[] = []
    for (const f of files('lib/i18n')) {
      if (/[\\/]fr\.ts$/.test(f)) continue
      read(f).split('\n').forEach((line, i) => {
        if (ALLOWED_LINES.some((r) => r.test(line))) return
        for (const m of line.matchAll(re)) {
          const counted = m[2] ?? m[3] ?? m[1]
          if (!ALLOWED.has(counted)) bad.push(`${f}:${i + 1} ${m[0]}`)
        }
      })
    }
    expect(bad).toEqual([])
  })
})
