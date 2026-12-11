import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CITIZEN_HISTORY_KINDS } from '@/lib/citizens'
import { OFFER_HISTORY_KINDS, OFFER_STATUSES, canRespond, offerError, offerExpired, parseValidUntil } from '@/lib/client-offers'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * مسار الحريف — عرض الأشغال في حساب الحريف (صاحب المشروع، 21/11/2026: «كمّل الشطر الأوّل: العرض في
 * حساب الحريف»): إصدار مصادَق عليه من ديفي مشروع المطلب، ملخّص قبل الإرسال، الحريف يقبل أو يبعث ملاحظاته.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261214090000_offre_client.sql')
const ACTIONS = read('lib/actions/client-offers.ts')
const SEND = read('app/[locale]/admin/devis/[id]/offre/page.tsx')
const CLIENT = read('app/[locale]/citoyen/(espace)/demandes/[id]/offre/[offre]/page.tsx')
const DOC = read('components/EstimateDocument.tsx')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}
const fnOf = (name: string) => {
  const start = SQL.indexOf(`create function ${name}(`)
  return SQL.slice(start, SQL.indexOf('end $$;', start))
}

describe('القاعدة', () => {
  it('العرض من إصدار مصادَق عليه، لمشروع المطلب نفسه، ومطلبٌ مسكّر لا يُبعث له', () => {
    const send = fnOf('send_client_offer')
    expect(send).toContain("if v.status <> 'validated' or v.total is null then")
    expect(send).toContain('if r.project_id is null or r.project_id <> v_project then')
    expect(send).toContain("if r.status in ('refused', 'completed') then")
    expect(send).toContain('if p_valid_until is not null and p_valid_until < current_date then')
  })

  it('المبلغ يُحفظ دون أداءات من مجموع الإصدار المجمَّد يوم الإرسال', () => {
    expect(fnOf('send_client_offer')).toContain("case when v.tax_mode = 'HT' then v.total else round(v.total * 100 / (100 + v.vat_rate), 3) end")
  })

  it('عرضٌ مفتوح واحد لكلّ مطلب: الجديد يعوّض المفتوح، والحريف يُبلَّغ في حسابه', () => {
    expect(SQL).toContain("create unique index client_offers_one_open on client_offers (request_id) where status = 'sent';")
    const send = fnOf('send_client_offer')
    expect(send).toContain("set status = 'replaced'")
    expect(send).toContain("'offer_sent'")
    expect(send).toContain("'client_offer'")
  })

  it('الجواب: عرض الحريف نفسه، لم يُجب بعد، صالح، إصداره قائم، والملاحظة واجبة حين لا يقبل', () => {
    const respond = fnOf('respond_client_offer')
    expect(respond).toContain('if r.citizen_id is distinct from p_citizen then')
    expect(respond).toContain("if o.status <> 'sent' then")
    expect(respond).toContain('if o.valid_until is not null and o.valid_until < current_date then')
    expect(respond).toContain("status = 'validated'")
    expect(respond).toContain('if not p_accept and (v_note is null or length(v_note) < 3) then')
  })

  it('لا محو، ولا تبديل إلّا من الدوالّ، والعرض متجمّد بعد إرساله', () => {
    expect(SQL).toContain("raise exception 'client_offers: no delete — offers are kept';")
    expect(SQL).toContain("if coalesce(current_setting('labina.offer_change', true), '') <> 'on' then")
    expect(SQL).toContain("if old.status <> 'sent' then")
    expect(SQL).toContain('create trigger client_offers_guard_trg before update or delete on client_offers')
  })

  it('أنواع التاريخ والإشعار القديمة تبقى، والجديدة تُزاد', () => {
    for (const k of ['status', 'note', 'contact', 'document', 'details_request', 'details_submitted', ...OFFER_HISTORY_KINDS]) expect(SQL).toContain(`'${k}'`)
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer']) expect(SQL).toContain(`'${k}'`)
  })

  it('القائمة نفسها في الكود وفي القاعدة', () => {
    expect(SQL).toContain(`create type client_offer_status as enum (${OFFER_STATUSES.map((s) => `'${s}'`).join(', ')});`)
  })
})

describe('القواعد في الكود', () => {
  it('الصلاحية: اليوم نفسه صالح، وما قبله لا', () => {
    expect(offerExpired(null, '2026-11-21')).toBe(false)
    expect(offerExpired('2026-11-21', '2026-11-21')).toBe(false)
    expect(offerExpired('2026-11-20', '2026-11-21')).toBe(true)
  })

  it('يجاوب الحريف ما دام العرض ينتظر، صالحاً، وإصداره مصادَقاً عليه', () => {
    const offer = { status: 'sent', valid_until: null }
    expect(canRespond(offer, 'validated', '2026-11-21')).toBe(true)
    expect(canRespond(offer, 'archived', '2026-11-21')).toBe(false)
    expect(canRespond({ status: 'accepted', valid_until: null }, 'validated', '2026-11-21')).toBe(false)
    expect(canRespond({ status: 'sent', valid_until: '2026-11-20' }, 'validated', '2026-11-21')).toBe(false)
  })

  it('«صالح حتّى» اختياري: فارغ بلا تاريخ، ويومٌ فات مرفوض', () => {
    expect(parseValidUntil('', '2026-11-21')).toEqual({ ok: true, value: null })
    expect(parseValidUntil('2026-12-31', '2026-11-21')).toEqual({ ok: true, value: '2026-12-31' })
    expect(parseValidUntil('2026-11-01', '2026-11-21')).toEqual({ ok: false })
    expect(parseValidUntil('31/12/2026', '2026-11-21')).toEqual({ ok: false })
  })

  it('كلّ رسالة من القاعدة لها رمز، وكلّ رمز له جملة باللغتين', () => {
    for (const m of ['request is closed', 'an offer needs a validated estimate', 'estimate is not for this request', 'validity date is in the past', 'offer is closed', 'offer has expired', 'offer is no longer valid', 'a note is needed']) {
      const code = offerError(m)
      expect(code, m).not.toBe('generic')
      expect((ar.err as Record<string, string>)[code], code).toBeTruthy()
      expect((fr.err as Record<string, string>)[code], code).toBeTruthy()
    }
    for (const k of ['offer_sent', 'offer_withdrawn', 'offer_accepted', 'offer_declined']) {
      expect((ar.msg as Record<string, string>)[k], k).toBeTruthy()
      expect((fr.msg as Record<string, string>)[k], k).toBeTruthy()
    }
  })

  it('الحريف يرى سطور العرض في تاريخ مطلبه، والفريق يقراها بلغة الناس', () => {
    for (const k of OFFER_HISTORY_KINDS) {
      expect(CITIZEN_HISTORY_KINDS).toContain(k)
      expect((ar.clientOffer.history as Record<string, string>)[k], k).toBeTruthy()
      expect((ar.requests.historyKinds as Record<string, string>)[k], k).toBeTruthy()
      expect((fr.requests.historyKinds as Record<string, string>)[k], k).toBeTruthy()
    }
    for (const a of ['client_offer.send', 'client_offer.withdraw', 'client_offer.accept', 'client_offer.decline']) {
      expect((ar.journal.actions as Record<string, string>)[a], a).toBeTruthy()
      expect((fr.journal.actions as Record<string, string>)[a], a).toBeTruthy()
    }
  })

  it('لا رقم ولا كلمة لاتينية داخل جمل العرض بالعربية: المرجع يُكتب وحده معزولاً', () => {
    const walk = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(walk) : [])
    for (const s of walk(ar.clientOffer)) expect(s, s).not.toMatch(/[A-Za-z0-9]/)
  })
})

describe('الشاشات والعمليات', () => {
  it('يبعثه ويسحبه من له قرار المطالب، ويجاوب عنه الحريف من جلسته', () => {
    expect(bodyOf(ACTIONS, 'sendClientOfferAction')).toContain("await requireStaff(locale, 'citizens.offer')")
    expect(bodyOf(ACTIONS, 'withdrawClientOfferAction')).toContain("await requireStaff(locale, 'citizens.offer')")
    const respond = bodyOf(ACTIONS, 'respondClientOfferAction')
    expect(respond).toContain('await requireCitizen(locale)')
    expect(respond).toContain('p_citizen: session.citizenId')
    expect(SEND).toContain("await requireStaff(locale, 'citizens.offer')")
  })

  it('ملخّص قبل الإرسال: الحريف، المطلب، الديفي، المبلغ، وما سيراه — والمطلب مطلب مشروع الديفي', () => {
    expect(SEND).toContain('if (!request || request.project_id !== project.id) notFound()')
    for (const k of ['o.client', 'o.request', 'o.estimate', 'o.amount', 'o.items', 'o.whatClientSees', 'o.noAccount', 'o.replaces']) expect(SEND, k).toContain(k)
    expect(read('app/[locale]/admin/devis/[id]/page.tsx')).toContain('/offre?demande=')
  })

  it('الحريف: النتيجة فوق، القبول والملاحظات كلّ واحد في ورقته (order F: صفحة وحدة)، والعرض عرضُه', () => {
    expect(CLIENT).toContain('getOfferForCitizen(offre, id, session.citizenId)')
    // the old screens' addresses open their sheet on arrival
    expect(CLIENT).toContain("sp.etape === 'accepter' || sp.etape === 'remarques'")
    const view = read('components/espaces/client/OfferView.tsx')
    expect(view).toContain("<Sheet id={ACCEPT_SHEET} param={step === 'accepter' ? 'etape' : undefined}")
    expect(view).toContain("<Sheet id={REMARKS_SHEET} param={step === 'remarques' ? 'etape' : undefined}")
    expect(view).toContain('<SheetOpen id="offer-accept" target={ACCEPT_SHEET} className="es-btn es-btn-yellow">')
    expect(view).toContain('id="offer-amount"')
    expect(CLIENT.indexOf('<OfferView')).toBeLessThan(CLIENT.indexOf('<EstimateDocument'))
    expect(CLIENT).toContain('audience="client"')
    expect(read('lib/client-offer-queries.ts')).toContain('offer.request?.citizen_id !== citizenId')
  })

  it('ما يراه الحريف هو ما يُطبع، بلا أسماء الفريق', () => {
    expect(read('app/[locale]/admin/devis/[id]/imprimer/page.tsx')).toContain('<EstimateDocument loaded={loaded}')
    expect(DOC).toContain("if (team) info.push([t.projects.lead")
    expect(DOC).toContain('{team && (')
  })
})

describe('the project’s «ولّد العرض وابعث للحريف» lands on the offer, not a 404 (end-to-end walk, 09/12)', () => {
  it('the project file’s link names no request: the offer page picks the one open request itself', () => {
    expect(read('lib/project-file.ts')).toContain("return devis && c.has('citizens.offer') ? `${devis}/offre` : devis")
    // speed (11/12/2026): the same gates, the reads start early
    expect(SEND).toContain('const valid = isUuid(id) && (sp.demande === undefined || isUuid(sp.demande))')
    expect(SEND.indexOf("await requireStaff(locale, 'citizens.offer')")).toBeLessThan(SEND.indexOf('if (!valid) notFound()'))
    expect(SEND).toContain('(sp.demande !== undefined ? Promise.resolve(sp.demande) : onlyOpenRequest(id))')
    expect(SEND).toContain("sb().from('estimate_versions').select('cost_estimates(projects(housing_requests(id, status)))').eq('id', versionId).maybeSingle()")
    expect(SEND).toContain('if (!demande) redirect(`${devis}#offre`)')
    expect(SEND).toContain(".eq('id', requestId)")
    expect(SEND).toContain('if (!request || request.project_id !== project.id) notFound()')
  })
  it('the same rule as the quote page: still open, and no offer of this version sent or accepted', () => {
    expect(SEND).toContain("const live = new Set(offers.filter((o) => o.status === 'sent' || o.status === 'accepted').map((o) => o.request_id))")
    expect(SEND).toContain("(r) => r.status !== 'refused' && r.status !== 'completed' && !live.has(r.id)")
    expect(SEND).toContain('return open.length === 1 ? open[0].id : null')
    expect(read('app/[locale]/admin/devis/[id]/page.tsx')).toContain("r.status !== 'refused' && r.status !== 'completed' && !liveOffer(r.id)")
  })
})
