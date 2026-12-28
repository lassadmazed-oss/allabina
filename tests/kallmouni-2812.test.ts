import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FORM_LIMITS } from '@/lib/form-limit-rules'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { CALL_ME_TEXTS } from '@/lib/i18n/call-me'
import { statsTexts } from '@/lib/i18n/v4/statistiques'
import { consultQuery, consultSource, readEstimate, readFence } from '@/lib/consultation'
import { notificationLine } from '@/lib/notifications'
import { buildNotice } from '@/lib/notify-email-text'
import { bizCount, cutLastDay, change, funnelOf, NO_STATS, sameHourBefore, statsPeriod, totals, type DayUntil, type StatsAnswer } from '@/lib/stats'

/**
 * سيف 28/12/2026، بعد قراية الإحصائيات: «ابني كلّموني ونحّي شريط ثبّت وصلّح المقارنة».
 * الشريط: tests/sx-tiles-waraqa.test.ts وtests/android-app.test.ts.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270519090000_kallmouni_moukarna.sql')
const ACTION = read('lib/actions/consultation.ts')
const call = ACTION.slice(ACTION.indexOf('export async function askCallAction'), ACTION.indexOf('/** «كلّمناه»'))
const FORM = read('components/ds/wizard/CallMe.tsx')

describe('«كلّموني» تحت السوم', () => {
  it('في الزوز بلايص: آخر سؤال في المحاكي، وصفحة التقدير (الدار والسور)', () => {
    expect(read('components/ds/wizard/SimWizard.tsx')).toContain('{final && hasNumber && <CallMe locale={locale} query={query().toString()} />}')
    const page = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(page).toContain('<CallMe locale={locale} query={query.toString()} waText={waText} />')
    expect(page).toContain('<CallMe locale={locale} query={`kind=cloture&ml=${lengthValue ??')
  })

  it('اسم ورقم برك: لا حساب، لا كود، لا SMS للزائر', () => {
    expect(FORM.match(/<input /g)).toHaveLength(4) // locale، q، الاسم، الرقم
    expect(FORM).toContain('name="full_name"')
    expect(FORM).toContain('name="phone" type="tel"')
    expect(call).not.toMatch(/sendSms|phone_codes|queue_email|sendSecretEmail|redirect\(/)
  })

  it('الحماية: خانة الروبو، حدّ الرقم، Turnstile، وحدّ الجهاز — قبل ما يتكتب شيء', () => {
    const at = (s: string) => {
      expect(call, s).toContain(s)
      return call.indexOf(s)
    }
    const order = [at("str(form, 'company_url')"), at('CONSULT_PER_HOUR'), at('humanCheck(form)'), at("takeFormSlot('call_me')"), at('.insert({')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(FORM_LIMITS.call_me.perDay).toBeGreaterThan(FORM_LIMITS.call_me.perKey)
    expect(FORM).toContain('<BotField />')
    expect(FORM).toContain('<Turnstile />')
  })

  it('التقدير يتحسب في الخادم من الأجوبة، موش من أرقام المتصفّح', () => {
    expect(call).toContain('await estimateOf(consultQuery(raw))')
    expect(consultQuery('kind=construction&area=120&h_fac=30-18&total=1&low=5')).toBe('kind=construction&area=120&h_fac=30-18')
    expect(readFence({ kind: 'cloture', ml: 40 })).toEqual({ kind: 'cloture', ml: 40 })
    for (const bad of [null, {}, { kind: 'cloture' }, { kind: 'cloture', ml: 0 }, { kind: 'x', ml: 4 }]) expect(readFence(bad)).toBeNull()
    expect(readEstimate({ kind: 'cloture', ml: 40 })).toBeNull()
  })

  it('القاعدة تقبلو بلا الأسئلة الزوز، وما تتبدّلش قواعد «احجز استشارة»', () => {
    expect(SQL).toContain("check (source in ('simulator', 'maison_eco', 'call_me'))")
    expect(SQL).not.toContain('simulator_answers_check')
    expect(consultSource('call_me')).toBe('call_me')
    expect(consultSource('حاجة أخرى')).toBe('simulator')
  })

  it('الفريق يتبلّغ بالجرس وبالإيميل، بالاسم والرقم والتقدير', () => {
    const row = { id: 1, kind: 'staff.consultation', request_id: null, payload: { name: 'سامي', source: 'call_me' }, link: '/admin/consultations/x', read_at: null, created_at: '2026-12-28T10:00:00Z' }
    expect(JSON.stringify(notificationLine(row as never, ar, 'ar'))).toContain('«كلّموني»)')
    expect(SQL).toContain("perform queue_email('team', 'call_me', null, null,")
    const estimate = { type: 'maison', area: 120, floors: 1, stage: 'gros_oeuvre', method: null, wilaya: null, region: null, low: 60000, high: 70000, tax_mode: 'ht', query: '' }
    for (const [locale, t] of [['ar', ar], ['fr', fr]] as const) {
      const send = (est: unknown) =>
        buildNotice({ audience: 'team', kind: 'call_me', payload: { name: 'سامي', phone: '20123456', estimate: est }, link: '/admin/consultations/x' }, { t, locale, site: 'https://www.allabina.site', governorate: () => null, name: null })!
      const e = t.notify.email
      const recap = Object.fromEntries(send(estimate).recap)
      expect(recap[e.client]).toBe('سامي')
      expect(recap[e.phone]).toContain('20 123 456')
      expect(recap[e.callMeProject]).toContain('120')
      expect(recap[e.callMePrice]).toMatch(/60.000.*70.000/)
      expect(Object.fromEntries(send({ kind: 'cloture', ml: 40 }).recap)[e.callMeProject]).toContain('40')
      expect(Object.fromEntries(send(undefined).recap)[e.callMeProject]).toBeUndefined()
      expect((t.notify.kinds as Record<string, string>).call_me_request, locale).toBeTruthy()
      expect(t.consultAdmin.sources.call_me, locale).toBeTruthy()
    }
  })

  it('النصوص بالزوز لغات، بلا «حضيرة»، وبلا وعد بوقت', () => {
    expect(Object.keys(CALL_ME_TEXTS.ar)).toEqual(Object.keys(CALL_ME_TEXTS.fr))
    expect(JSON.stringify(CALL_ME_TEXTS)).not.toMatch(/حضير|مواطن|24|ساعة|heures/)
  })
})

describe('المقارنة بنفس الساعة', () => {
  const day = (d: string, visitors: number) => ({ day: d, visitors, visits: visitors, views: visitors * 2, seconds: visitors * 60 })
  const until = (o: Partial<DayUntil> = {}): DayUntil => ({ ...day('2026-12-27', 33), known: true, account: 0, request: 1, ...o })
  const yesterday: StatsAnswer = { ...NO_STATS, since: '2026-12-23', days: [day('2026-12-27', 94)], biz: [{ day: '2026-12-27', what: 'request', n: 4 }, { day: '2026-12-27', what: 'call_me', n: 2 }] }

  it('اليوم مازال ما كملش: البارح يتقصّ في نفس الساعة (62 على 33، موش على 94)', () => {
    expect(change(62, totals(yesterday).visitors)).toBe(-34)
    const cut = cutLastDay(yesterday, until())
    expect(change(62, totals(cut).visitors)).toBe(88)
    expect(bizCount(cut, 'request')).toBe(1)
    expect(bizCount(cut, 'account')).toBe(0)
    expect(bizCount(cut, 'call_me')).toBe(2)
  })

  it('7 أيّام: آخر نهار في الأسبوع اللي قبلو وحدو يتقصّ', () => {
    const week: StatsAnswer = { ...NO_STATS, days: [day('2026-12-20', 10), day('2026-12-21', 20)] }
    expect(totals(cutLastDay(week, until({ day: '2026-12-21', visitors: 5 }))).visitors).toBe(15)
  })

  it('تفاصيل تمسحت، ولّا فترة كملت: كيما قبل', () => {
    expect(cutLastDay(yesterday, until({ known: false }))).toBe(yesterday)
    expect(cutLastDay(yesterday, null)).toBe(yesterday)
    const now = Date.parse('2026-12-28T11:52:00Z')
    expect(sameHourBefore(statsPeriod({ p: 'today' }, '2026-12-28'), '2026-12-28', now)?.toISOString()).toBe('2026-12-27T11:52:00.000Z')
    expect(sameHourBefore(statsPeriod({}, '2026-12-28'), '2026-12-28', now)?.toISOString()).toBe('2026-12-21T11:52:00.000Z')
    expect(sameHourBefore(statsPeriod({ p: 'custom', from: '2026-12-24', to: '2026-12-26' }, '2026-12-28'), '2026-12-28', now)).toBeNull()
  })

  it('آخر نهار متقصّ هو آخر نهار في الفترة اللي قبلها', () => {
    const now = Date.parse('2026-12-28T11:52:00Z')
    for (const p of ['today', '7', '30', '90']) {
      const period = statsPeriod({ p }, '2026-12-28')
      expect(sameHourBefore(period, '2026-12-28', now)?.toISOString().slice(0, 10), p).toBe(period.prevTo)
    }
  })

  it('الصفحة تقول الساعة، و«كلّموني» في الطريق للمطلب', () => {
    expect(read('app/[locale]/admin/statistiques/page.tsx')).toContain('const before = cutLastDay(beforeAll, lastDay)')
    for (const l of ['ar', 'fr'] as const) {
      expect(statsTexts(l).beforeToday).toContain('{h}')
      expect(statsTexts(l).steps.call_me).toBeTruthy()
    }
    expect(funnelOf({ ...NO_STATS, days: [day('2026-12-28', 10)], biz: [{ day: '2026-12-28', what: 'call_me', n: 3 }] }).find((s) => s.key === 'call_me')).toMatchObject({ n: 3, share: 30 })
    expect(SQL).toContain("case when q.source = 'call_me' then 'call_me' else 'consultation' end")
  })
})
