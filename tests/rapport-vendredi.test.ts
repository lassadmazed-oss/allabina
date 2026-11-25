/**
 * تقرير الجمعة بالإيميل (الـCRM، الدفعة الخامسة، 25/11/2026): «من الجمعة الأولى، التقرير اللي يهمّك هو: قدّاش اتصلنا،
 * قدّاش فعّلنا، وين وقفوا الباقي، وشنوّة مازال ناقص»، وصاحب المشروع: يتبعث «للمدير العامّ».
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { renderEmail } from '@/lib/email-templates'
import { weeklyNotice, type WeeklyNumbers } from '@/lib/weekly-email'

const read = (file: string) => readFileSync(file, 'utf8')
const REPORT = read('lib/weekly-report.ts')
const ROUTE = read('app/api/cron/weekly-report/route.ts')
const ACTION = read('lib/actions/weekly-report.ts')
const PAGE = read('app/[locale]/admin/prospection/rapport/page.tsx')

const numbers: WeeklyNumbers = {
  monday: '2026-11-23',
  today: '2026-11-27',
  contacts: 42,
  reached: 30,
  meetings: 6,
  activated: 2,
  refused: 1,
  activeSuppliers: 12,
  activeArchitects: 3,
  active: 4,
  referrals: 5,
  stalled: 2,
  overdue: 7,
  shortCategories: ['ciment', 'materiaux'],
}

describe('الرسالة', () => {
  it('الأرقام الكلّ، الأهداف، والأصناف الناقصة، ورابط التقرير', () => {
    const n = weeklyNotice(numbers, 'ar', 'https://www.allabina.site')
    expect(n.subject).toContain('تقرير الأسبوع')
    expect(n.subject).toContain('23/11/2026')
    const recap = Object.fromEntries(n.recap)
    expect(recap['اتصالات']).toBe('⁦42⁩ (جاوبو ⁦30⁩)')
    expect(recap['مزوّدين مفعّلين (هدف الخطّة)']).toBe('⁦12⁩ / ⁦500⁩')
    expect(recap['معماريين مفعّلين (هدف الخطّة)']).toBe('⁦3⁩ / ⁦50⁩')
    expect(recap['أصناف أساسية ناقصة']).toBe('إسمنت، جير وجبس، موادّ البناء')
    expect(n.link).toEqual(['افتح تقرير الأسبوع', 'https://www.allabina.site/ar/admin/prospection/rapport'])
  })

  it('الأصناف: ما تختارتش، ولّا حتّى واحد ناقص', () => {
    expect(Object.fromEntries(weeklyNotice({ ...numbers, shortCategories: null }, 'ar', 'x').recap)['أصناف أساسية ناقصة']).toBe('الأصناف الأساسية مازالت ما تختارتش')
    expect(Object.fromEntries(weeklyNotice({ ...numbers, shortCategories: [] }, 'fr', 'x').recap)['Catégories essentielles insuffisantes']).toBe('Aucune catégorie essentielle insuffisante')
  })

  it('نفس قالب رسائل الفريق: الملخّص كامل في الرسالة، بلا ما يدخل للمنصّة', () => {
    const r = renderEmail('notify.team', 'ar', { company: '', notice: weeklyNotice(numbers, 'ar', 'https://www.allabina.site') }, 'https://www.allabina.site')
    expect(r.subject).toContain('تقرير الأسبوع — الشركاء')
    expect(r.text).toContain('اتصالات: 42 (جاوبو 30)')
    expect(r.text).toContain('https://www.allabina.site/ar/admin/prospection/rapport')
    expect(r.html).toContain('dir="rtl"')
  })
})

describe('البعث', () => {
  it('«للمدير العامّ»: دور «مدير عامّ للمنصّة»، حسابو مقبول', () => {
    expect(REPORT).toContain(".from('roles').select('id').eq('code', 'super_admin')")
    expect(REPORT).toContain(".eq('kind', 'staff').eq('status', 'active')")
  })

  it('رسالة وحدة لكلّ مدير في الأسبوع؛ الزرّ بمفتاح وحدو', () => {
    expect(REPORT).toContain('`weekly-report:${numbers.monday}:${m.id}`')
    expect(REPORT).toContain('`weekly-report:manual:${numbers.monday}:${m.id}:${stamp}`')
    expect(REPORT).toContain("kind: 'notify.team'")
  })

  it('الجمعة على الخامسة العشيّة بتونس، والعنوان محمي بالسرّ قبل أيّ عمل', () => {
    expect(JSON.parse(read('vercel.json')).crons).toContainEqual({ path: '/api/cron/weekly-report', schedule: '0 16 * * 5' })
    expect(ROUTE.indexOf("request.headers.get('authorization')")).toBeLessThan(ROUTE.indexOf('await sendWeeklyReport()'))
    expect(ROUTE).toContain("if (!secret && process.env.NODE_ENV === 'production')")
  })

  it('الزرّ في صفحة التقرير لمن يتابع الشركاء', () => {
    expect(ACTION).toContain("await requireStaff(locale, 'suppliers.followup')")
    expect(PAGE).toContain("session.permissions.has('suppliers.followup') && (")
    expect(PAGE).toContain('id="weekly-send"')
  })
})
