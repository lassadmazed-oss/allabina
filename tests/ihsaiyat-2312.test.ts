import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSessionCookie } from '@/lib/ds/remember'
import { getDict } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { statsTexts, type StatsTexts } from '@/lib/i18n/v4/statistiques'
import { ROLE_MATRIX, STAFF_ROLES } from '@/lib/rbac'
import { SESSION_COOKIE_OPTIONS } from '@/lib/session-cookie'
import {
  addDays,
  barsOf,
  bizCount,
  change,
  cleanSearch,
  comparable,
  daysIn,
  funnelOf,
  KEEP_DAYS,
  NO_STATS,
  personKey,
  simSteps,
  statsPeriod,
  totals,
  type StatRow,
  type StatsAnswer,
} from '@/lib/stats'
import { duration, eventName, pageName, placeName, simStepName, sourceName, when } from '@/lib/stats-labels'
import { deviceOf, isBot, PAGE_NAMES, parseBeacon, seenPage, SIM_STEPS, SOURCES, sourceOf, VISIT_EVENTS } from '@/lib/visits'

/**
 * «الإحصائيات» (سيف، 23/12/2026: «i want to know all the users … when entered, what saw, what he did» و«a full statistics page
 * with all the data of the website visitors»).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270516090000_ihsaiyat.sql')

const pagesIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? pagesIn(p) : f === 'page.tsx' ? [p.replace(/\\/g, '/')] : []
  })
/** «app/[locale]/client/(espace)/devis/page.tsx» ← «/client/devis» */
const routes = pagesIn('app/[locale]').map((p) => p.replace('app/[locale]', '').replace(/\/page\.tsx$/, '').replace(/\/\([^)]+\)/g, '') || '/')
const ID = '0b9f7f0e-1c1c-4d7a-9a51-1f1f1f1f1f1f'

describe('كلّ صفحة تتسجّل بنوعها، بلا سرّ', () => {
  it('كلّ صفحة برّا الإدارة عندها اسم بالعربي والفرنسي، وعنوان حقيقي منها يرجّع نفس الاسم', () => {
    const missing: string[] = []
    for (const r of routes) {
      // صفحة 404: تتسجّل «صفحة أخرى»
      if (r === '/admin' || r.startsWith('/admin/') || r.startsWith('/[...')) continue
      const real = r.replace(/\[\.\.\.[^\]]+\]/g, 'x-1/y-2').replace(/\[(id|offre|demande|offerId)[^\]]*\]/gi, ID).replace(/\[[^\]]+\]/g, 'ab-12')
      const seen = seenPage(`/ar${real === '/' ? '' : real}`)
      if (!seen || !PAGE_NAMES[seen.page] || seen.page === '/autre') missing.push(`${r} → ${seen?.page}`)
    }
    expect(missing).toEqual([])
    for (const [k, n] of Object.entries(PAGE_NAMES)) expect(n.ar && n.fr, k).toBeTruthy()
  })

  it('روابط فيها رمز، وأيّ معرّف، ما يتسجّلوش', () => {
    expect(seenPage('/ar/projet/S3cretToken_abc')).toEqual({ page: '/projet/[token]', item: null })
    expect(seenPage('/fr/carte-labina/v/tok-123')).toEqual({ page: '/carte-labina/v/[token]', item: null })
    expect(seenPage(`/ar/client/demandes/${ID}`)).toEqual({ page: '/client/demandes/[id]', item: null })
    expect(seenPage(`/ar/admin/clients/${ID}`)).toEqual({ page: '/admin/clients/[id]', item: null })
    expect(JSON.stringify(routes.filter((r) => /token/i.test(r)).map((r) => seenPage(`/ar${r.replace(/\[[^\]]+\]/g, 'SECRETVALUE')}`)))).not.toContain('SECRETVALUE')
  })

  it('الدار والشريك والمنتوج يتسجّلو باسمهم، ونسخ الصفحة المخبّية بالصفحة نفسها', () => {
    expect(seenPage('/ar/modeles/duplex-70')).toEqual({ page: '/modeles/[slug]', item: 'duplex-70' })
    expect(seenPage('/fr/partenaires/frn-0007')).toEqual({ page: '/partenaires/[ref]', item: 'frn-0007' })
    expect(seenPage('/ar/choix/filtre')).toEqual({ page: '/choix', item: null })
    expect(seenPage('/ar')).toEqual({ page: '/', item: null })
    expect(seenPage('/ar/nimporte/quoi')).toEqual({ page: '/autre', item: null })
    for (const bad of ['/api/visite', '/de/x', 'javascript:1', '/ar?x=1', `/ar/${'a'.repeat(400)}`]) expect(seenPage(bad), bad).toBeNull()
  })
})

describe('منين جا، وباش', () => {
  it('المصادر', () => {
    const own = 'www.allabina.site'
    expect(sourceOf({ ref: 'l.facebook.com', own })).toBe('facebook')
    expect(sourceOf({ ref: 'www.google.com', own })).toBe('google')
    expect(sourceOf({ ref: 'www.google.tn', own })).toBe('google')
    // تطبيق Google في الأندرويد (28/12/2026)
    expect(sourceOf({ ref: 'com.google.android.googlequicksearchbox', own })).toBe('google')
    expect(sourceOf({ ref: 'gemini.google.com', own })).toBe('ai')
    expect(sourceOf({ ref: 'mail.google.com', own })).toBe('email')
    expect(sourceOf({ ref: own, own })).toBe('direct')
    expect(sourceOf({ own })).toBe('direct')
    expect(sourceOf({ ref: 'www.exemple.tn', own })).toBe('site:exemple.tn')
    expect(sourceOf({ ref: 'facebook.com.evil.tn', own })).toBe('site:facebook.com.evil.tn')
    expect(sourceOf({ utm: 'ig', ref: 'l.facebook.com', own })).toBe('instagram')
    expect(sourceOf({ click: 'fb', own })).toBe('facebook')
    expect(sourceOf({ app: true, ref: 'www.google.com', own })).toBe('app')
    for (const s of SOURCES) for (const l of ['ar', 'fr'] as const) expect(statsTexts(l).source[s], `${l} ${s}`).toBeTruthy()
  })

  it('الأجهزة والروبوات', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
    const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
    const cubot = 'Mozilla/5.0 (Linux; Android 13; CUBOT X70) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36'
    expect(deviceOf(iphone)).toEqual({ device: 'phone', os: 'ios', browser: 'safari' })
    expect(deviceOf(pc)).toEqual({ device: 'computer', os: 'windows', browser: 'chrome' })
    expect(deviceOf(cubot).device).toBe('phone')
    expect(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 Chrome/142 Safari/537.36').device).toBe('tablet')
    for (const ua of [iphone, pc, cubot]) expect(isBot(ua), ua).toBe(false)
    for (const ua of ['', 'Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'facebookexternalhit/1.1', 'curl/8.4', 'Mozilla/5.0 HeadlessChrome/142']) expect(isBot(ua), ua).toBe(true)
  })
})

describe('الرسالة: أيّ حاجة غالطة تتنحّى', () => {
  it('صفحة، وقت وأفعال', () => {
    const b = parseBeacon(JSON.stringify({ i: ID, p: '/ar', c: ID, t: 12.4, r: 'x.tn', e: [{ n: 'sim_step', s: '3:method' }, { n: 'sim_step', s: '3:evil' }, { n: 'drop' }, { n: 'call' }], d: '1x1' }))
    expect(b).toMatchObject({ view: { id: ID, path: '/ar' }, prev: ID, seconds: 12, events: [{ n: 'sim_step', s: '3:method' }, { n: 'call' }] })
    expect(parseBeacon(JSON.stringify({ c: ID, t: 99999 }))?.seconds).toBe(1800)
  })
  it('رسالة «خرج» اللي توصل قبل «دخل» تتعاود: وقت الصفحة ما يضيعش', () => {
    const route = read('app/api/visite/route.ts')
    expect(SQL).toMatch(/function site_visit_record\([\s\S]*?\) returns boolean/)
    expect(SQL).toContain('v_prev := exists (select 1 from site_views where id = p_prev)')
    expect(route).toMatch(/data !== false\) break/)
    expect(route).toMatch(/p_view: null, p_page: null, p_item: null, p_events: null/)
  })
  it('فارغة، كبيرة ولّا موش JSON', () => {
    for (const raw of ['', '[]', 'null', '{}', 'x', JSON.stringify({ i: 'x', p: '/ar' }), JSON.stringify({ c: ID, t: 0 }), `{"p":"${'a'.repeat(5000)}"}`]) expect(parseBeacon(raw), raw.slice(0, 30)).toBeNull()
  })
  it('أسئلة المحاكي الكلّ عندها اسم', () => {
    const wizard = read('components/ds/wizard/SimWizard.tsx')
    const ids = [...wizard.matchAll(/\bid: '([a-z]+)'/g)].map((m) => m[1])
    expect(ids.length).toBeGreaterThan(5)
    for (const id of new Set(ids)) expect(SIM_STEPS[id], id).toBeTruthy()
    expect(wizard).toContain("noteVisit('sim_done')")
    expect(read('components/ds/home/HomeCalc.tsx')).toContain("noteVisit('calc_home')")
    for (const e of VISIT_EVENTS) for (const l of ['ar', 'fr'] as const) expect(statsTexts(l).event[e], `${l} ${e}`).toBeTruthy()
  })
})

describe('المتصفّح: شنوّة يبعث', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.resetModules()
  })
  const open = async (nav: Record<string, unknown> = {}) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    const sent: Record<string, unknown>[] = []
    const on: Record<string, () => void> = {}
    const listen = { addEventListener: (n: string, f: () => void) => void (on[n] = f), removeEventListener: () => {} }
    const doc = { ...listen, visibilityState: 'visible', referrer: '', documentElement: { classList: { contains: () => false } } }
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', { ...listen, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t), location: { search: '' }, devicePixelRatio: 1 })
    vi.stubGlobal('screen', { width: 390, height: 844 })
    vi.stubGlobal('navigator', { language: 'ar', sendBeacon: (_: string, b: string) => (sent.push(JSON.parse(b)), true), ...nav })
    const m = await import('@/lib/visit-client')
    return { m, sent, on, doc }
  }
  it('الصفحة، وقتها كي يخرج، ونفس الفعل مرّتين ورا بعضهم يتحسب مرّة', async () => {
    const { m, sent, on } = await open()
    m.noteVisit('sim_step', '1:project')
    m.startVisits()
    m.seen('/ar/simulateur')
    vi.advanceTimersByTime(1000)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ p: '/ar/simulateur', e: [{ n: 'sim_step', s: '1:project' }] })
    m.noteVisit('sim_done')
    vi.advanceTimersByTime(3000)
    m.noteVisit('sim_done')
    vi.advanceTimersByTime(3000)
    expect(sent.flatMap((b) => (b.e as { n: string }[] | undefined) ?? []).filter((e) => e.n === 'sim_done')).toHaveLength(1)
    on.pagehide()
    expect(sent.at(-1)).toMatchObject({ c: sent[0].i, t: 7 })
  })
  it('الوقت يوقف كي النافذة تتخبّى', async () => {
    const { m, sent, on, doc } = await open()
    m.startVisits()
    m.seen('/ar/modeles')
    vi.advanceTimersByTime(5000)
    doc.visibilityState = 'hidden'
    on.visibilitychange()
    expect(sent.at(-1)).toMatchObject({ t: 5 })
    vi.advanceTimersByTime(600_000)
    doc.visibilityState = 'visible'
    on.visibilitychange()
    vi.advanceTimersByTime(2000)
    m.seen('/ar/contact')
    vi.advanceTimersByTime(1000)
    expect(sent.at(-1)).toMatchObject({ p: '/ar/contact', t: 7 })
  })
  it('GPC ولّا برنامج: ولا رسالة', async () => {
    for (const nav of [{ globalPrivacyControl: true }, { webdriver: true }]) {
      const { m, sent, on } = await open(nav)
      m.startVisits()
      m.seen('/ar')
      m.noteVisit('call')
      vi.advanceTimersByTime(5000)
      on.pagehide?.()
      expect(sent).toEqual([])
      vi.resetModules()
    }
  })
})

describe('كلّ عملية تتسجّل عندها اسم مقروء', () => {
  it('ما يبان حتّى رمز كيما «partner.place» في «شنوّة عمل» ولا في السجلّ', () => {
    const files = (d: string): string[] =>
      readdirSync(d).flatMap((n) => {
        const p = join(d, n)
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []
      })
    const codes = new Set<string>()
    for (const f of [...files('lib'), ...files('app')])
      for (const m of read(f).matchAll(/\baudit\(\s*[^,]+,\s*(?:[^'"`,]*\?\s*)?'([a-z_]+\.[a-z_]+)'(?:\s*:\s*'([a-z_]+\.[a-z_]+)')?/g)) for (const c of [m[1], m[2]]) if (c) codes.add(c)
    expect(codes.size).toBeGreaterThan(200)
    for (const l of ['ar', 'fr'] as const) {
      const names = { ...(getDict(l).journal.actions as Record<string, string>), ...(espAdmin(l).journal as Record<string, string>) }
      expect([...codes].filter((c) => !names[c]), l).toEqual([])
    }
  })
})

describe('الفترات والحساب', () => {
  const today = '2026-12-23'
  it('7 أيّام عادية، والفترة اللي قبلها قدّها بالضبط', () => {
    expect(statsPeriod({}, today)).toEqual({ key: '7', from: '2026-12-17', to: today, prevFrom: '2026-12-10', prevTo: '2026-12-16', days: 7 })
    expect(statsPeriod({ p: 'today' }, today)).toMatchObject({ from: today, to: today, prevFrom: '2026-12-22', prevTo: '2026-12-22' })
    for (const p of ['7', '30', '90']) {
      const x = statsPeriod({ p }, today)
      expect(daysIn(x.from, x.to)).toBe(Number(p))
      expect(daysIn(x.prevFrom, x.prevTo)).toBe(Number(p))
      expect(addDays(x.prevTo, 1)).toBe(x.from)
    }
  })
  it('تواريخ مقلوبة، غالطة، ولّا بعد اليوم', () => {
    expect(statsPeriod({ p: 'custom', from: '2026-12-20', to: '2026-12-10' }, today)).toMatchObject({ from: '2026-12-10', to: '2026-12-20', days: 11 })
    expect(statsPeriod({ p: 'custom', from: '2026-02-31', to: 'x' }, today)).toMatchObject({ from: '2026-12-17', to: today })
    expect(statsPeriod({ p: 'custom', from: '2027-05-01', to: '2027-06-01' }, today)).toMatchObject({ from: today, to: today, days: 1 })
    expect(statsPeriod({ p: 'custom', from: '2020-01-01', to: today }, today).days).toBe(366)
    expect(statsPeriod({ p: "'; drop table" }, today).key).toBe('7')
  })

  const row = (dim: string, key: string, visitors: number, visits = visitors): StatRow => ({ dim, key, visitors, visits, views: visits, seconds: 0 })
  const a: StatsAnswer = {
    ...NO_STATS,
    since: '2026-12-01',
    days: [
      { day: '2026-12-20', visitors: 10, visits: 12, views: 30, seconds: 600 },
      { day: '2026-12-22', visitors: 30, visits: 33, views: 90, seconds: 1200 },
    ],
    rows: [row('page', '/simulateur', 20), row('event', 'sim_done', 5), row('simstep', '10:pay', 6), row('simstep', '1:project', 20), row('simstep', '2:size', 12), row('simstop', '1:project', 8), row('simstop', '2:size', 6)],
    biz: [
      { day: '2026-12-20', what: 'account', n: 3 },
      { day: '2026-12-22', what: 'account', n: 1 },
      { day: '2026-12-22', what: 'request', n: 2 },
    ],
  }
  it('الأعمدة: كلّ الأيّام، والمجموع ما يضيعش مهما طالت الفترة', () => {
    const { size, bars } = barsOf(a.days, '2026-12-17', today)
    expect(size).toBe(1)
    expect(bars.map((b) => b.visitors)).toEqual([0, 0, 0, 10, 0, 30, 0])
    for (const n of [7, 31, 32, 90, 182, 183, 366]) {
      const from = addDays(today, 1 - n)
      const x = barsOf(a.days, from, today)
      expect(x.bars.reduce((s, b) => s + b.visitors, 0), String(n)).toBe(40)
      expect(x.bars[0].from).toBe(from)
      expect(x.bars.at(-1)?.to).toBe(today)
      expect(x.bars.length).toBeLessThanOrEqual(31)
      expect(x.bars.reduce((s, b) => s + daysIn(b.from, b.to), 0)).toBe(n)
    }
  })
  it('المجموع، المقارنة، الطريق والأسئلة بترتيبها', () => {
    expect(totals(a)).toEqual({ visitors: 40, visits: 45, views: 120, seconds: 1800 })
    expect(bizCount(a, 'account')).toBe(4)
    expect(funnelOf(a).map((s) => [s.key, s.n])).toEqual([['visitors', 40], ['simulator', 20], ['finished', 5], ['call_me', 0], ['account', 4], ['request', 2]])
    expect(funnelOf(NO_STATS).every((s) => s.share === null)).toBe(true)
    expect(simSteps(a).map((s) => [s.at, s.reached, s.stopped])).toEqual([[1, 20, 8], [2, 12, 6], [10, 6, 0]])
    expect(change(15, 10)).toBe(50)
    expect(change(3, 0)).toBeNull()
    expect(comparable('2026-12-10', '2026-12-10')).toBe(true)
    expect(comparable('2026-12-11', '2026-12-10')).toBe(false)
    expect(comparable(null, '2026-12-10')).toBe(false)
  })
  it('البحث والملفّ', () => {
    expect(cleanSearch(' 98%_ 1 ')).toBe('98 1')
    expect(personKey(`u${ID}`)).toEqual({ kind: 'u', id: ID })
    for (const bad of [ID, `x${ID}`, 'u1', `u${ID}'`]) expect(personKey(bad)).toBeNull()
  })
})

describe('الأسامي', () => {
  const plain = (s: string) => s.replace(/[\u2066-\u2069]/g, '')
  const gov = new Map([['61', 'صفاقس']])
  it('البلايص، الوقت، الأسئلة', () => {
    expect(placeName('TN:61', 'ar', gov)).toBe('صفاقس')
    expect(placeName('TN', 'ar', gov)).toBe('تونس (بلا ولاية)')
    expect(placeName('FR', 'fr', gov)).toBe('France')
    expect(plain(duration(45, 'ar'))).toBe('45 ث')
    expect(plain(duration(125, 'fr'))).toBe('2 min 5 s')
    expect(plain(duration(3900, 'fr'))).toBe('1 h 5 min')
    expect(simStepName('3:method', 'ar')).toBe('طريقة البناء')
    expect(eventName('sim_step', '3:method', 'ar')).toBe('وصل للسؤال 3: طريقة البناء')
    expect(sourceName('site:exemple.tn', 'fr')).toContain('exemple.tn')
    expect(when('2026-12-23T22:30:00Z')).toContain('23/12/2026 23:30')
    expect(pageName('/admin/projets/[id]', 'ar', [{ href: '/ar/admin', label: 'اليوم' }, { href: '/ar/admin/projets', label: 'المشاريع' }])).toBe('الإدارة: المشاريع')
  })
  it('العربي والفرنسي بنفس المفاتيح، وكلّ النصوص معمّرة', () => {
    const shape = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? shape(v as object, `${at}${k}.`) : [`${at}${k}:${(v as string).length > 0}`]))
    expect(shape(statsTexts('fr') as StatsTexts).sort()).toEqual(shape(statsTexts('ar')).sort())
    for (const l of ['ar', 'fr'] as const) for (const a of ['stats.export', 'stats.export_people'] as const) expect(espAdmin(l).journal[a]).toBeTruthy()
    expect(JSON.stringify(statsTexts('ar'))).not.toMatch(/حضيرة|مواطن/)
  })
})

describe('شكون يشوف، وشنوّة يقعد', () => {
  it('المدير العامّ برك، وكلّ صفحة وتنزيل يتثبّتو وحدهم', () => {
    expect(STAFF_ROLES.filter((r) => ROLE_MATRIX[r].includes('stats.read'))).toEqual(['super_admin'])
    for (const f of ['page.tsx', 'parcours/page.tsx', 'gens/page.tsx', 'gens/[id]/page.tsx', 'export/route.ts', 'gens/export/route.ts']) {
      const src = read(`app/[locale]/admin/statistiques/${f}`)
      expect(src, f).toContain("requireStaff(locale, 'stats.read')")
      // التثبّت قبل أوّل قراءة
      expect(src.indexOf("requireStaff(locale, 'stats.read')"), f).toBeLessThan(src.search(/await (Promise\.all|loadStats|loadPeople|loadPerson)/))
    }
    for (const f of ['export/route.ts', 'gens/export/route.ts']) expect(read(`app/[locale]/admin/statistiques/${f}`), f).toMatch(/await audit\(session, 'stats\.export/)
  })
  it('الجداول والدوال مسكّرين على المتصفّح', () => {
    for (const t of ['site_salts', 'site_visits', 'site_views', 'site_events', 'site_day_totals']) expect(SQL, t).toContain(`alter table ${t} enable row level security;`)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
    expect(SQL).not.toMatch(/create policy/)
  })
  it('الزيارة تترتبط بصاحب الجلسة: نفس اسم الكعكة اللي يحطّها الدخول', () => {
    const route = read('app/api/visite/route.ts')
    expect(route).toContain('.some((c) => isSessionCookie(c.name))')
    expect(route).toContain('auth.getClaims()')
    expect(isSessionCookie(SESSION_COOKIE_OPTIONS.name)).toBe(true)
    expect(isSessionCookie(`${SESSION_COOKIE_OPTIONS.name}.0`)).toBe(true)
    expect(isSessionCookie('labina-project')).toBe(false)
  })
  it('عنوان الشبكة ما يتخزّنش، وما فمّا حتّى كعكة ولا ذاكرة في الجهاز', () => {
    const route = read('app/api/visite/route.ts')
    expect(route).toContain('keyHash(`visite|')
    // ما يقرا شيء من القاعدة، وما يرجّع شيء
    expect(route).not.toMatch(/\.from\(|Response\.json|\.select\(/)
    expect([...new Set(route.match(/sb\(\)\.rpc\('(\w+)'/g))]).toEqual(["sb().rpc('site_visit_record'"])
    expect(route.match(/new Response\([^)]*/g)).toEqual(['new Response(null, { status: 204, headers: { \'Cache-Control\': \'no-store\' } }'])
    expect(route).not.toMatch(/p_ip|console\.\w+\([^)]*\b(ip|ua)\b/)
    expect(SQL).not.toMatch(/\bip (text|inet)\b/)
    const client = read('lib/visit-client.ts') + read('components/VisitRecorder.tsx')
    expect(client).not.toMatch(/document\.cookie|localStorage|sessionStorage|indexedDB/)
    expect(client).toContain('globalPrivacyControl')
    expect(read('app/[locale]/layout.tsx')).toContain('<VisitRecorder />')
  })
  it('سياسة الخصوصية تقول كلّ شيء، بنفس المدّة اللي يخدم بيها الـcron', () => {
    const page = read('app/[locale]/confidentialite/page.tsx')
    expect(KEEP_DAYS).toBe(90)
    expect(read('lib/stats-data.ts')).toContain("rpc('site_visits_rollup', { p_keep: KEEP_DAYS })")
    expect(JSON.parse(read('vercel.json')).crons).toContainEqual({ path: '/api/cron/visites', schedule: '10 1 * * *' })
    for (const piece of ['عندما تزور الموقع', 'Quand vous visitez le site', '<bdi>{KEEP_DAYS}</bdi>', 'Global Privacy Control', 'الإدارة العامّة', 'la direction seulement']) expect(page, piece).toContain(piece)
    expect(page).not.toMatch(/ألمانيا|Allemagne/)
  })
})
