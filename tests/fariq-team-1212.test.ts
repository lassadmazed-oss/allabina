import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DOORS, DOOR_HOME, DOOR_ICON, DOOR_MORE, doorOf } from '@/lib/admin-doors'
import {
  NEWS_MAX,
  POINTS_MAX,
  POINTS_MIN,
  WIN_ACTIONS,
  WORK_KINDS,
  cleanNews,
  isActionCode,
  isPeriod,
  kindOf,
  newsExcerpt,
  parsePoints,
  periodStart,
  ranking,
  summarize,
  tunisDay,
  tunisWhen,
} from '@/lib/fariq-team'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, type NotificationRow } from '@/lib/notifications'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fariqTeamDict } from '@/lib/i18n/fariq-team'

/**
 * «الفريق» (Saif، 12/12/2026: «add another box for the company team … what they worked, updates, the points system»؛
 * اختار «نقاط + البريم» والقطع الأربعة): باب سادس في «كلّ الصفحات»، «نشاط الفريق»، «النقاط والترتيب»، «أخبار الفريق».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270501150000_fariq_points_akhbar.sql')
const ACTIONS = read('lib/actions/fariq-team.ts')
const ACTIVITY = read('app/[locale]/admin/equipe/activite/page.tsx')
const POINTS = read('app/[locale]/admin/equipe/points/page.tsx')
const NEWS = read('app/[locale]/admin/equipe/akhbar/page.tsx')
const NAV = read('lib/admin-nav.ts')
const kinds = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}

describe('the «الفريق» door', () => {
  it('is the sixth door, with its home, icon and labels in both languages', () => {
    expect(DOORS).toEqual(['today', 'files', 'sites', 'partners', 'finance', 'team'])
    expect(DOOR_HOME.team).toBe('/equipe/activite')
    expect(DOOR_ICON.team).toBe('star')
    expect(espAdmin('ar').doors.team).toBe('الفريق')
    expect(espAdmin('ar').doorsShort.team).toBe('الفريق')
    expect(espAdmin('fr').doors.team).toBe('L’équipe')
  })

  it('holds the team files, accounts, the audit journal and the new pages — not the finance door any more', () => {
    for (const seg of ['equipe', 'equipe/activite', 'equipe/points', 'equipe/akhbar', 'equipe/primes', 'utilisateurs', 'journal'])
      expect(doorOf(`/ar/admin/${seg}`)).toBe('team')
    expect(DOOR_MORE.team).toEqual(['journal'])
    expect(DOOR_MORE.finance).toEqual(['emails', 'sms'])
    expect(doorOf('/ar/admin/emails')).toBe('finance')
  })

  it('every staff member gets activity, points and news; positions, chart and bonus pages need staff.read', () => {
    const block = NAV.slice(NAV.indexOf('// الفريق (Saif، 12/12/2026'), NAV.indexOf('if (has(\'users.manage\')) items.push({ href: `${base}/emails`'))
    expect(block).toContain('`${base}/equipe/activite`')
    expect(block).toContain('`${base}/equipe/points`')
    expect(block).toContain('`${base}/equipe/akhbar`')
    const managed = block.slice(block.indexOf("if (has('staff.read')) {"))
    for (const p of ['fonctions', 'organigramme', 'primes', 'primes/trimestre', 'primes/simulateur']) expect(managed).toContain(`\`\${base}/equipe/${p}\``)
    expect(block).toContain('seesTeam ? ft.nav.activity : ft.nav.myActivity')
  })
})

describe('kinds of work', () => {
  it('maps an action to its kind by its first word', () => {
    expect(kindOf('report.submit')).toBe('sites')
    expect(kindOf('estimate.final')).toBe('estimates')
    expect(kindOf('client_offer.send')).toBe('clients')
    expect(kindOf('prospect.signup')).toBe('partners')
    expect(kindOf('pack.invoice_paid')).toBe('packs')
    expect(kindOf('story.publish')).toBe('content')
    expect(kindOf('article.update')).toBe('catalog')
    expect(kindOf('purchase.order_create')).toBe('purchases')
    expect(kindOf('staff.news')).toBe('team')
    expect(kindOf('something.new')).toBe('other')
  })

  it('has a label for every kind and period, in both languages', () => {
    for (const l of ['ar', 'fr'] as const) {
      const d = fariqTeamDict(l)
      for (const k of WORK_KINDS) expect(d.kinds[k].length).toBeGreaterThan(2)
      for (const w of WIN_ACTIONS) expect(d.winText[w]).toBeTruthy()
    }
  })
})

describe('points', () => {
  const rules = [
    { action: 'report.submit', points: 2 },
    { action: 'estimate.final', points: 5 },
    { action: 'request.spam', points: -3 },
  ]
  const rows = [
    { actor_id: 'a', action: 'report.submit', created_at: '2026-12-10T08:00:00Z' },
    { actor_id: 'a', action: 'report.submit', created_at: '2026-12-11T08:00:00Z' },
    { actor_id: 'a', action: 'article.update', created_at: '2026-12-11T09:00:00Z' },
    { actor_id: 'b', action: 'estimate.final', created_at: '2026-12-09T08:00:00Z' },
    { actor_id: 'b', action: 'request.spam', created_at: '2026-12-09T09:00:00Z' },
    { actor_id: null, action: 'estimate.final', created_at: '2026-12-09T10:00:00Z' },
  ]

  it('sums the rule of each action; an action without a rule counts 0; rows without an author are skipped', () => {
    const s = summarize(rows, rules)
    expect(s.get('a')).toEqual({ total: 3, points: 4, last: '2026-12-11T09:00:00Z', byKind: { sites: 2, catalog: 1 } })
    expect(s.get('b')).toMatchObject({ total: 2, points: 2 })
    expect(s.size).toBe(2)
  })

  it('ranks by points, then work done, then name; equal scores share a rank; nobody is left out', () => {
    const members = [
      { id: 'a', name: 'سامي' },
      { id: 'b', name: 'أمين' },
      { id: 'c', name: 'بلال' },
      { id: 'd', name: 'دليلة' },
    ]
    const sums = summarize([...rows, { actor_id: 'd', action: 'report.submit', created_at: '2026-12-11T10:00:00Z' }, { actor_id: 'd', action: 'report.submit', created_at: '2026-12-11T11:00:00Z' }, { actor_id: 'd', action: 'article.update', created_at: '2026-12-11T12:00:00Z' }], rules)
    const r = ranking(members, sums)
    // same points and same work: by name (دليلة before سامي)
    expect(r.map((m) => [m.id, m.rank])).toEqual([
      ['d', 1],
      ['a', 1],
      ['b', 3],
      ['c', 4],
    ])
    expect(r[3].summary).toEqual({ total: 0, points: 0, last: null, byKind: {} })
  })

  it('reads a rule from the form only as a whole number between the bounds', () => {
    expect(parsePoints('5')).toBe(5)
    expect(parsePoints(' -3 ')).toBe(-3)
    expect(parsePoints(String(POINTS_MAX))).toBe(POINTS_MAX)
    expect(parsePoints(String(POINTS_MIN))).toBe(POINTS_MIN)
    for (const bad of ['', '2.5', '1001', '-101', 'abc', '1e2', null, undefined]) expect(parsePoints(bad)).toBeNull()
  })

  it('accepts only real action codes', () => {
    expect(isActionCode('report.submit')).toBe(true)
    expect(isActionCode('pack.invoice_paid')).toBe(true)
    for (const bad of ['', 'report', 'Report.submit', 'report.submit;drop', 'a'.repeat(81) + '.b']) expect(isActionCode(bad)).toBe(false)
  })
})

describe('periods in Tunis time', () => {
  it('starts the day at Tunis midnight, the week on Monday, the month on the 1st, the quarter on its first month', () => {
    // samedi 12/12/2026, 10:00 à Tunis
    const now = new Date('2026-12-12T09:00:00Z')
    expect(periodStart('today', now)).toBe('2026-12-11T23:00:00.000Z')
    expect(periodStart('week', now)).toBe('2026-12-06T23:00:00.000Z')
    expect(periodStart('month', now)).toBe('2026-11-30T23:00:00.000Z')
    expect(periodStart('quarter', now)).toBe('2026-09-30T23:00:00.000Z')
  })

  it('is already the next day in Tunis between 23:00 and midnight UTC', () => {
    const late = new Date('2026-12-31T23:30:00Z') // 00:30 le 1er janvier à Tunis
    expect(tunisDay(late)).toBe('2027-01-01')
    expect(periodStart('today', late)).toBe('2026-12-31T23:00:00.000Z')
    expect(periodStart('month', late)).toBe('2026-12-31T23:00:00.000Z')
    expect(periodStart('quarter', late)).toBe('2026-12-31T23:00:00.000Z')
  })

  it('a Monday starts its own week; a Sunday belongs to the week that began six days earlier', () => {
    expect(periodStart('week', new Date('2026-12-07T10:00:00Z'))).toBe('2026-12-06T23:00:00.000Z')
    expect(periodStart('week', new Date('2026-12-13T10:00:00Z'))).toBe('2026-12-06T23:00:00.000Z')
  })

  it('shows the time the person saw, and only known periods pass', () => {
    expect(tunisWhen('2026-12-12T09:05:00Z')).toBe('12/12 · 10:05')
    expect(isPeriod('month')).toBe(true)
    expect(isPeriod('year')).toBe(false)
    expect(isPeriod(undefined)).toBe(false)
  })
})

describe('news', () => {
  it('trims, folds runs of empty lines, and refuses empty or too long text', () => {
    expect(cleanNews('  مرحبا\r\n\r\n\r\n\r\nبالفريق  ')).toBe('مرحبا\n\nبالفريق')
    expect(cleanNews('   ')).toBeNull()
    expect(cleanNews(null)).toBeNull()
    expect(cleanNews('x'.repeat(NEWS_MAX))).toHaveLength(NEWS_MAX)
    expect(cleanNews('x'.repeat(NEWS_MAX + 1))).toBeNull()
  })
})

describe('database', () => {
  it('two tables behind RLS, server only', () => {
    expect(SQL).toContain('create table if not exists team_point_rules')
    expect(SQL).toContain('create table if not exists team_news')
    expect(SQL).toContain('alter table team_point_rules enable row level security')
    expect(SQL).toContain('alter table team_news enable row level security')
    expect(SQL).toContain('revoke all on all tables in schema public from anon, authenticated')
    expect(SQL).toContain('check (points between -100 and 1000)')
    expect(SQL).toContain('check (length(trim(body)) between 1 and 2000)')
    expect(SQL).toContain('on conflict (action) do nothing')
  })

  it('every starting rule is a labeled action of the journal', () => {
    const labels = { ...(ar.journal.actions as Record<string, string>), ...espAdmin('ar').journal } as Record<string, string>
    const seeded = [...SQL.matchAll(/\('([a-z_.]+)', (-?\d+)\)/g)].map((m) => m[1])
    expect(seeded.length).toBeGreaterThanOrEqual(20)
    for (const a of seeded) expect(labels[a], a).toBeTruthy()
    for (const a of ['staff.points_rule', 'staff.points_rule_remove', 'staff.news', 'staff.news_pin', 'staff.news_remove']) {
      expect(espAdmin('ar').journal[a as keyof ReturnType<typeof espAdmin>['journal']], a).toBeTruthy()
      expect(espAdmin('fr').journal[a as keyof ReturnType<typeof espAdmin>['journal']], a).toBeTruthy()
    }
  })
})

describe('rights', () => {
  it('only staff.manage changes rules or news; each change is audited', () => {
    const fns = ACTIONS.split('export async function ').slice(1)
    // 19/12/2026: + closeMonthAction / reopenMonthAction («نجم الشهر»)
    expect(fns).toHaveLength(6)
    for (const fn of fns) {
      expect(fn).toContain("requireStaff(locale, 'staff.manage')")
      expect(fn).toContain('await audit(session,')
    }
    expect(ACTIONS.startsWith("'use server'")).toBe(true)
    // a news item is hidden, never deleted
    expect(ACTIONS).toContain('deleted_at: new Date().toISOString()')
    expect(ACTIONS).not.toMatch(/from\('team_news'\)\.delete\(\)/)
  })

  it('the pages are open to every staff member; the forms show only to managers', () => {
    for (const page of [ACTIVITY, POINTS, NEWS]) expect(page).toContain('await requireStaff(locale)')
    expect(POINTS).toContain("const canManage = session.permissions.has('staff.manage')")
    expect(NEWS).toContain("const canManage = session.permissions.has('staff.manage')")
    expect(POINTS.indexOf('{canManage && (')).toBeGreaterThan(-1)
    expect(NEWS.indexOf('{canManage && (')).toBeGreaterThan(-1)
  })

  it('a team member who is not a manager sees only their own activity', () => {
    expect(ACTIVITY).toContain("const seesAll = session.permissions.has('staff.read') || session.permissions.has('audit.read')")
    expect(ACTIVITY).toContain('const visible = seesAll ? members : members.filter((m) => m.id === session.userId)')
    expect(ACTIVITY).toContain(': visible[0]')
  })
})

describe('the bell: news for the team (Saif 12/12/2026: «build it»)', () => {
  it('keeps every kind of the last list on v1 and adds team_news only', () => {
    expect(kinds('20270501150000_fariq_points_akhbar.sql')).toEqual([...kinds('20270430120000_prime_tashih.sql'), 'team_news'])
  })

  it('goes to every active team account except the author, and opens the news item itself', () => {
    const fn = ACTIONS.slice(ACTIONS.indexOf('async function notifyTeam'), ACTIONS.indexOf('/** خبر للفريق */'))
    expect(fn).toContain(".eq('kind', 'staff').eq('status', 'active').neq('id', author)")
    expect(fn).toContain("kind: 'team_news'")
    expect(fn).toContain('link: `/admin/equipe/akhbar#news-${newsId}`')
    // a failed notice never breaks the post
    expect(fn).toContain('} catch {')
    const post = ACTIONS.slice(ACTIONS.indexOf('export async function postTeamNewsAction'))
    expect(post.indexOf('await notifyTeam(')).toBeGreaterThan(post.indexOf("await audit(session, 'staff.news'"))
    expect(NEWS).toContain('id={`news-${n.id}`}')
  })

  it('says it in one line with the start of the news, in both languages', () => {
    const row = (payload: NotificationRow['payload'], link: string | null = null): NotificationRow => ({ id: 1, kind: 'team_news', request_id: null, payload, link, read_at: null, created_at: '2026-12-12T09:00:00Z' })
    expect(ar.notify.kinds.team_news).toBe('خبر جديد للفريق')
    expect(fr.notify.kinds.team_news).toBeTruthy()
    const line = notificationLine(row({ excerpt: 'برافو للفريق' }, '/admin/equipe/akhbar#news-x'), ar, 'ar')
    expect(line.text).toBe('خبر جديد للفريق: برافو للفريق')
    expect(line.href).toContain('/admin/equipe/akhbar#news-x')
    expect(notificationLine(row({}), ar, 'ar').href).toContain('/admin/equipe/akhbar')
    expect(notificationLine(row({ excerpt: 'Bravo' }), fr, 'fr').text).toBe(`${fr.notify.kinds.team_news}\u202F: Bravo`)
  })

  it('cuts the start of the news to one short line', () => {
    expect(newsExcerpt('  سطر\n\nثاني  ')).toBe('سطر ثاني')
    const long = newsExcerpt('ك'.repeat(200))
    expect(long).toHaveLength(90)
    expect(long.endsWith('…')).toBe(true)
  })
})
