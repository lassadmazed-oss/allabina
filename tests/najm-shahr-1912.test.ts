import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PRIZE_MAX,
  cleanPrize,
  closableMonths,
  currentStars,
  freezeBoard,
  isFinishedMonth,
  isMonthKey,
  monthKeyOf,
  monthName,
  monthStart,
  ranking,
  shiftMonth,
  starNewsText,
  starsOf,
  summarize,
  type BoardRow,
} from '@/lib/fariq-team'
import { ar } from '@/lib/i18n/ar'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'
import { fr } from '@/lib/i18n/fr'

/**
 * «نجم الشهر» وتسكير الشهر (Saif، 19/12/2026: «ابدا بـ«نجم الشهر» وتسكير الشهر»، ثمّ «ابنيها بالنصيحتين»: المدير
 * يسكّر بيدّو، والجائزة كلام برك ما تدخلش في البريم ولا في الخلاص).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270507090000_najm_shahr.sql')
const ACTIONS = read('lib/actions/fariq-team.ts')
const QUERIES = read('lib/fariq-team-queries.ts')
const POINTS = read('app/[locale]/admin/equipe/points/page.tsx')
const ACTIVITY = read('app/[locale]/admin/equipe/activite/page.tsx')

const at = (iso: string) => new Date(iso)
const row = (id: string, points: number, total: number, rank: number, name = id): BoardRow => ({ id, name, points, total, rank })

describe('الشهر بتوقيت تونس', () => {
  it('«YYYY-MM» برك', () => {
    expect(isMonthKey('2026-11')).toBe(true)
    expect(isMonthKey('2026-13')).toBe(false)
    expect(isMonthKey('2026-1')).toBe(false)
    expect(isMonthKey('2026-11-01')).toBe(false)
    expect(isMonthKey(undefined)).toBe(false)
  })

  it('نصّ الليل في تونس يبدّل الشهر قبل UTC بساعة', () => {
    expect(monthKeyOf(at('2026-11-30T22:59:00Z'))).toBe('2026-11')
    expect(monthKeyOf(at('2026-11-30T23:00:00Z'))).toBe('2026-12')
  })

  it('قبل وبعد، حتّى بين عام وعام', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
    expect(shiftMonth('2026-11', -12)).toBe('2025-11')
  })

  it('بداية الشهر = نهار 1 نصّ الليل في تونس (23:00 UTC اللي قبلو)', () => {
    expect(monthStart('2026-12')).toBe('2026-11-30T23:00:00.000Z')
    expect(monthStart('2027-01')).toBe('2026-12-31T23:00:00.000Z')
  })

  it('شهر وفى برك ينجم يتسكّر', () => {
    const now = at('2026-12-19T10:00:00Z')
    expect(isFinishedMonth('2026-11', now)).toBe(true)
    expect(isFinishedMonth('2026-12', now)).toBe(false)
    expect(isFinishedMonth('2027-01', now)).toBe(false)
    expect(isFinishedMonth('nope', now)).toBe(false)
  })

  it('الأشهر اللي تتسكّر: آخر 6 اللي وفاو، بلا المسكّرين، الأحدث قبل', () => {
    const now = at('2026-12-19T10:00:00Z')
    expect(closableMonths([], now)).toEqual(['2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06'])
    expect(closableMonths(['2026-11', '2026-09'], now, 3)).toEqual(['2026-10'])
  })

  it('اسم الشهر بالتونسي وبالفرنسي', () => {
    expect(monthName('2026-11', 'ar')).toBe('نوفمبر 2026')
    expect(monthName('2027-01', 'ar')).toBe('جانفي 2027')
    expect(monthName('2026-08', 'fr')).toBe('août 2026')
  })
})

describe('الترتيب المسكّر والنجم', () => {
  const members = [
    { id: 'a', name: 'أمين' },
    { id: 'b', name: 'بلال' },
    { id: 'c', name: 'سامي' },
  ]
  const rules = [{ action: 'report.submit', points: 2 }]

  it('يتسجّل اللي خدمو برك، بنفس المراتب والأسماء', () => {
    const rows = [
      { actor_id: 'a', action: 'report.submit', created_at: '2026-11-03T08:00:00Z' },
      { actor_id: 'b', action: 'request.status', created_at: '2026-11-04T08:00:00Z' },
    ]
    const board = freezeBoard(ranking(members, summarize(rows, rules)))
    expect(board).toEqual([
      { id: 'a', name: 'أمين', points: 2, total: 1, rank: 1 },
      { id: 'b', name: 'بلال', points: 0, total: 1, rank: 2 },
    ])
  })

  it('النجم = المرتبة الأولى بنقاط؛ التعادل = الزوز؛ بلا نقاط = بلا نجم', () => {
    expect(starsOf([row('a', 10, 4, 1), row('b', 8, 9, 2)]).map((r) => r.id)).toEqual(['a'])
    expect(starsOf([row('a', 10, 4, 1), row('b', 10, 4, 1), row('c', 3, 1, 3)]).map((r) => r.id)).toEqual(['a', 'b'])
    expect(starsOf([row('a', 0, 5, 1)])).toEqual([])
    expect(starsOf([])).toEqual([])
  })

  it('الشارة لنجوم الشهر اللي فات برك، كان تسكّر', () => {
    const now = at('2026-12-19T10:00:00Z')
    expect([...currentStars([{ ym: '2026-11', stars: ['a'] }], now)]).toEqual(['a'])
    expect(currentStars([{ ym: '2026-10', stars: ['a'] }], now).size).toBe(0)
    expect(currentStars([], now).size).toBe(0)
  })
})

describe('الجائزة والخبر', () => {
  it('الجائزة: سطر واحد، فارغة = بلا جائزة، طويلة = غالطة', () => {
    expect(cleanPrize('  عشاء \n على حساب   الشركة ')).toBe('عشاء على حساب الشركة')
    expect(cleanPrize('   ')).toBeNull()
    expect(cleanPrize(undefined)).toBeNull()
    expect(cleanPrize('x'.repeat(PRIZE_MAX))).toBe('x'.repeat(PRIZE_MAX))
    expect(cleanPrize('x'.repeat(PRIZE_MAX + 1))).toBe(false)
  })

  const strip = (s: string) => s.replace(/[\u2066-\u2069]/g, '')

  it('خبر النجم بالتونسي: الشهر، الاسم، النقاط بالعدد الصحيح، والجائزة', () => {
    const tx = fariqTeamDict('ar').stars
    const one = strip(starNewsText(tx, 'ar', '2026-11', [row('a', 240, 30, 1, 'أمين')], 'عشاء')!)
    expect(one).toContain('نجم شهر نوفمبر 2026: أمين — 240 نقطة. مبروك!')
    expect(one).toContain('الجائزة: عشاء')
    const five = strip(starNewsText(tx, 'ar', '2026-11', [row('a', 5, 2, 1, 'أمين')], null)!)
    expect(five).toContain('5 نقاط')
    expect(five).not.toContain('الجائزة')
    const two = strip(starNewsText(tx, 'ar', '2026-11', [row('a', 12, 3, 1, 'أمين'), row('b', 12, 3, 1, 'بلال')], null)!)
    expect(two).toContain('نجوم شهر نوفمبر 2026: أمين وبلال — 12 نقطة لكلّ واحد')
    expect(starNewsText(tx, 'ar', '2026-11', [], 'عشاء')).toBeNull()
  })

  it('بالفرنسي: فراغ رقيق قبل «:» و«!»', () => {
    const txt = strip(starNewsText(fariqTeamDict('fr').stars, 'fr', '2026-11', [row('a', 1, 1, 1, 'Amine')], 'Un dîner')!)
    expect(txt).toContain('Étoile du mois (novembre 2026)\u202f: Amine — 1 point. Bravo\u202f!')
    expect(txt).toContain('Récompense\u202f: Un dîner')
  })
})

describe('القاعدة، الأكشنز والصفحات', () => {
  it('جدول team_months: الشهر مفتاح (ما يتسكّرش مرّتين)، RLS، وبلا وصول للعموم', () => {
    expect(SQL).toMatch(/create table if not exists team_months/)
    expect(SQL).toMatch(/ym text primary key/)
    expect(SQL).toMatch(/char_length\(prize\) between 1 and 200/)
    expect(SQL).toMatch(/alter table team_months enable row level security/)
    expect(SQL).toMatch(/revoke all on team_months from anon, authenticated/)
    // ما فمّاش نوع إشعار جديد: الخبر يمشي بـ team_news
    expect(SQL).not.toMatch(/notifications_kind_check/)
  })

  it('التسكير والفتح: للمدير برك، شهر وفى، والترتيب من أوّل الشهر لأوّل اللي بعدو', () => {
    const close = ACTIONS.slice(ACTIONS.indexOf('export async function closeMonthAction'), ACTIONS.indexOf('export async function reopenMonthAction'))
    const reopen = ACTIONS.slice(ACTIONS.indexOf('export async function reopenMonthAction'))
    expect(close).toMatch(/requireStaff\(locale, 'staff\.manage'\)/)
    expect(close).toMatch(/isFinishedMonth\(ym\)/)
    expect(close).toMatch(/monthStart\(ym\)[\s\S]*monthStart\(shiftMonth\(ym, 1\)\)/)
    expect(close).toMatch(/notifyTeam\(/)
    expect(close).toMatch(/audit\(session, 'staff\.month_close'/)
    expect(reopen).toMatch(/requireStaff\(locale, 'staff\.manage'\)/)
    expect(reopen).toMatch(/last\.ym !== ym/)
    expect(reopen).toMatch(/deleted_at: new Date\(\)\.toISOString\(\)/)
    expect(reopen).toMatch(/audit\(session, 'staff\.month_reopen'/)
  })

  it('القراية صفحة بصفحة (الـ API يقصّ على 1000 سطر)', () => {
    expect(QUERIES).toMatch(/\.range\(page \* PAGE, page \* PAGE \+ PAGE - 1\)/)
    expect(QUERIES).toMatch(/if \(until\) q = q\.lt\('created_at', until\)/)
  })

  it('الصفحات: فورم التسكير للمدير برك، الشارة في الترتيب وفي البطاقات', () => {
    expect(POINTS).toMatch(/canManage &&\s*\(closable\.length \?/)
    expect(POINTS).toMatch(/action=\{closeMonthAction\}/)
    expect(POINTS).toMatch(/c\.ym === latestClosed/)
    expect(POINTS).toMatch(/badge\.has\(m\.id\)/)
    expect(ACTIVITY).toMatch(/currentStars\(closed\)/)
    expect(ACTIVITY).toMatch(/stars\.has\(m\.id\)/)
  })

  it('السجلّ يعرف الأفعال الجديدة والكيان', () => {
    for (const loc of ['ar', 'fr'] as const) {
      expect(espAdmin(loc).journal['staff.month_close']).toBeTruthy()
      expect(espAdmin(loc).journal['staff.month_reopen']).toBeTruthy()
    }
    expect((ar.journal.entities as Record<string, string>).team_month).toBeTruthy()
    expect((fr.journal.entities as Record<string, string>).team_month).toBeTruthy()
  })

  it('القاموس: نفس المفاتيح بالزوز، والفرنسي بالفراغ الرقيق قبل «:»', () => {
    const a = fariqTeamDict('ar')
    const f = fariqTeamDict('fr')
    expect(Object.keys(f.stars).sort()).toEqual(Object.keys(a.stars).sort())
    for (const v of Object.values(f.stars)) expect(v).not.toMatch(/[^\u202f] [:;!?]/)
    for (const k of ['month_closed', 'month_closed_nostar', 'month_reopened']) {
      expect(a.ok[k]).toBeTruthy()
      expect(f.ok[k]).toBeTruthy()
    }
    for (const k of ['month_invalid', 'month_closed', 'month_not_last']) {
      expect(a.err[k]).toBeTruthy()
      expect(f.err[k]).toBeTruthy()
    }
  })
})
