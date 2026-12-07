import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OFFER_DURATION_MAX, offerError, parseDurationDays } from '@/lib/client-offers'
import { getDict } from '@/lib/i18n'

/**
 * «مدّة الإنجاز» في عرض الأشغال (29/11/2026، صاحب المشروع: «بالأيّام، الفريق يكتبها، تبدا بعد العقد والـ30 %»).
 */
const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270208090000_offre_duree.sql')
const ACTION = read('lib/actions/client-offers.ts')
const QUERIES = read('lib/client-offer-queries.ts')
const SEND = read('app/[locale]/admin/devis/[id]/offre/page.tsx')
const CLIENT = read('app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx')
const REQUEST = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
const LIST = read('components/ClientOffersList.tsx')
const BOX = read('components/OfferDuration.tsx')

describe('المدّة بالأيّام', () => {
  it('عدد صحيح من 1 لـ 3650، وإلّا null', () => {
    expect(parseDurationDays('120')).toBe(120)
    expect(parseDurationDays(' 90 ')).toBe(90)
    expect(parseDurationDays('1')).toBe(1)
    expect(parseDurationDays(String(OFFER_DURATION_MAX))).toBe(3650)
    for (const bad of ['', '0', '-5', '12.5', '12,5', 'abc', '3651', '99999', '١٢٠']) expect(parseDurationDays(bad)).toBeNull()
  })
  it('غلطة القاعدة ← رسالة «اكتب مدّة الإنجاز»', () => {
    expect(offerError('duration is required')).toBe('offer_duration_required')
  })
})

describe('القاعدة', () => {
  it('خانتين في العرض، بحدود، وتتجمّد كي يتبعث (الحارس القديم)', () => {
    expect(SQL).toContain('alter table client_offers add column if not exists duration_days integer')
    expect(SQL).toContain('duration_days >= 1 and duration_days <= 3650')
    expect(SQL).toContain('alter table client_offers add column if not exists advance_percent numeric(5, 2)')
  })
  it('الإرسال يطلب المدّة، ويسجّل نسبة التسبقة من الإعدادات نهار يتبعث', () => {
    expect(SQL).toContain('p_actor uuid, p_duration_days integer')
    expect(SQL).toContain("raise exception 'duration is required'")
    expect(SQL).toContain('select advance_percent into v_advance from simulator_settings limit 1')
    expect(SQL).toContain('p_duration_days, coalesce(v_advance, 30)')
  })
  it('الدالّة القديمة (5 مداخل) ما تتنحّاش: الرجوع للنسخة اللي قبل يخدم', () => {
    expect(SQL).not.toMatch(/drop function[^;]*send_client_offer/i)
  })
  it('باقي شروط الإرسال كيما قبل (مصادَق، سوم مؤكّد، نفس المشروع)', () => {
    for (const rule of ["'an offer needs a validated estimate'", "'estimate has unconfirmed prices'", "'estimate is not for this request'", "'validity date is in the past'"]) {
      expect(SQL).toContain(rule)
    }
  })
})

describe('الفريق يكتبها قبل الإرسال', () => {
  it('العملية: بلا مدّة ← ترجع لشاشة الملخّص بالغلطة، ومعاها للقاعدة', () => {
    expect(ACTION).toContain("const duration = parseDurationDays(str(form, 'duration_days'))")
    expect(ACTION).toContain("if (duration === null) redirect(withFlash(recap, 'err', 'offer_duration_required'))")
    expect(ACTION).toContain('p_duration_days: duration,')
  })
  it('شاشة الإرسال: خانة المدّة واجبة بالأيّام', () => {
    expect(SEND).toContain('id="offer-duration"')
    expect(SEND).toContain('name="duration_days"')
    expect(SEND).toContain('required')
    expect(SEND).toContain('{o.days}')
  })
  it('القراءة تجيب المدّة ونسبة التسبقة', () => {
    expect(QUERIES).toContain('valid_until, duration_days, advance_percent, message')
  })
})

describe('الحريف يشوفها', () => {
  it('صفحة العرض: فوق ومع ملخّص القبول، تبدا بعد العقد والتسبقة', () => {
    // order F (07/12): the quote's top and its accept sheet are `OfferView`, on the same page
    expect(CLIENT).toContain('<OfferView')
    const view = readFileSync('components/espaces/client/OfferView.tsx', 'utf8')
    expect(view).toContain('<OfferDuration id="offer-duration"')
    expect(view).toContain('<OfferDuration id="offer-accept-duration"')
    expect(BOX).toContain('{o.durationStart}')
  })
  it('صفحة المطلب وقائمة العروض متاع الفريق', () => {
    expect(REQUEST).toContain('<OfferDuration days={latest.duration_days}')
    expect(LIST).toContain('<OfferDuration days={x.duration_days}')
  })
  it('عرض قديم بلا مدّة: ما يبان شيء', () => {
    expect(BOX).toContain('if (days === null) return null')
  })
})

describe('النصوص', () => {
  it('بالعربي والفرنسي', () => {
    const ar = getDict('ar')
    const fr = getDict('fr')
    expect(ar.clientOffer.duration).toBe('مدّة الإنجاز')
    expect(ar.clientOffer.days).toBe('يوم')
    expect(ar.clientOffer.durationStart).toBe('تبدا بعد إمضاء العقد ووصول التسبقة')
    expect(fr.clientOffer.duration).toBe('Délai d’exécution')
    expect(ar.err.offer_duration_required).toContain('مدّة الإنجاز')
    expect(fr.err.offer_duration_required).toContain('délai')
  })
})
