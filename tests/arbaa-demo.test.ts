import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { simulate, type SimParams } from '@/lib/simulator'

/**
 * الأربعة من ديمو دوبلكس 70/70 (سيف، 30/11/2026: «صلّح الأربعة الكلّ واتّفق مع الجلسة الأخرى»):
 *   1. المطلب يقعد «مطلب جديد» بعد الديفي والعرض والقبول، وإشعار «مطلب جديد» ما يتسكّرش.
 *   2. العرض عند الحريف: «الموادّ 0 · اليد العاملة 106 513»، نصّ الميتري الداخلي تحت البنود، والجدول مقصوص في التليفون.
 *   3. المحاكي 990 للمتر والديفي التقديري 761: المحاكي ياخو نفس النسب والأسوام.
 *   4. مبلغ العقد ما يتعمّرش من العرض المقبول.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270216090000_matlab_yatqaddam.sql')
const body = (name: string) => {
  const from = SQL.indexOf(`function ${name}(`)
  return SQL.slice(from, SQL.indexOf('end $$;', from))
}

describe('1. المطلب يتقدّم وحدو', () => {
  it('الترحيل موجود في القائمة', () => {
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270216090000_matlab_yatqaddam.sql')
  })

  it('للقدّام برك: «قيد الدراسة» ولّا «مقبول»، والمرفوض والمسلَّم ما يتحرّكوش', () => {
    const f = body('advance_housing_request')
    expect(f).toContain("v_to := case p_to when 'under_study' then 1 when 'accepted_conditional' then 3 end;")
    expect(f).toContain('if v_from >= v_to then')
    expect(f).toContain('else 9')
    expect(f).toContain("perform set_config('labina.status_change', 'on', true);")
    expect(f).toContain("values (p_request, 'status', r.status, p_to, null, p_actor);")
  })

  it('المطالب اللي في السلّة ما يمسّهم شيء', () => {
    expect(body('advance_housing_request')).toContain('if not found or r.deleted_at is not null then')
    expect(body('on_request_project_linked')).toContain('new.deleted_at is null')
    expect(body('on_offer_accepted_advance')).toContain('if not found or r.deleted_at is not null then')
  })

  it('مشروع تربط بمطلب «جديد» ← «قيد الدراسة» بإشعار للحريف؛ القبول ← «مقبول» بلا إشعار', () => {
    expect(body('on_request_project_linked')).toContain("perform advance_housing_request(new.id, 'under_study', v_actor, true);")
    expect(SQL).toContain('create trigger housing_requests_project_trg after update of project_id on housing_requests')
    expect(body('on_offer_accepted_advance')).toContain("perform advance_housing_request(r.id, 'accepted_conditional', new.sent_by, false);")
    expect(SQL).toContain('create trigger client_offers_accepted_advance_trg after update of status on client_offers')
  })

  it('مشكل في المشغّل ما يوقفش ربط المشروع ولا القبول', () => {
    for (const name of ['on_request_project_linked', 'on_offer_accepted_advance']) {
      const from = SQL.indexOf(`function ${name}(`)
      const end = SQL.indexOf('end $$;', from)
      expect(SQL.slice(from, end), name).toContain('exception when others then')
    }
  })

  it('التصليح القديم بالسكات: بلا إشعار وبلا إيميل', () => {
    const fix = SQL.slice(SQL.indexOf('do $$'))
    expect(fix).toContain("perform set_config('labina.quiet', 'on', true);")
    expect(fix).toContain("perform advance_housing_request(x.id, 'under_study', x.actor, false);")
    expect(body('on_request_history')).toContain("if new.kind = 'status' and coalesce(current_setting('labina.quiet', true), '') = 'on' then")
  })

  it('الحريف اللي قبل العرض يقرا «قبلت العرض… العقد»، موش «نحضّرلك عرض الأشغال»', () => {
    // the client's journey (09/12/2026): an accepted offer = «نحضّرو العقد», and its next step says the contract
    const page = read('app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx')
    expect(page).toContain('<b>{t.v4espaces.home.next}:</b> {words.next}')
    expect(read('components/espaces/client/journey.ts')).toContain("if (i.stage === 'contrat' || i.offer?.status === 'accepted') return 'contract'")
  })
})

describe('2. العرض اللي يقراه الحريف', () => {
  it('بلا «الموادّ / اليد / المعدّات / النقل» في نسخة البيع', () => {
    const parts = read('components/EstimateParts.tsx')
    const table = parts.slice(parts.indexOf('export function TotalsTable'))
    expect(table).toContain('{!sale && (')
    expect(table.indexOf('{!sale && (')).toBeLessThan(table.indexOf('row(t.estimates.totalMaterials'))
  })

  it('«كيف تحسبت» تقعد في الميتري: ما تتنسخش في ملاحظة السطر', () => {
    const metres = read('lib/actions/metres.ts')
    expect(metres).not.toContain('note: l.detail')
  })

  it('التليفون: بطاقة لكلّ بند؛ الجدول للشاشة الكبيرة وللطباعة', () => {
    const doc = read('components/EstimateDocument.tsx')
    expect(doc).toContain('<ol data-phone-items="" className="sm:hidden print:hidden">')
    expect(doc).toContain('<div className="table-wrap hidden sm:block print:block">')
    // نفس الحساب في الزوز
    expect(doc.split('isBordereau(item)').length - 1).toBe(2)
    expect(doc).toContain('{phoneFigures(`${formatQuantity(item.labor_quantity ?? 0)} ${laborUnit(item.labor_unit)}`, bordereauUnit(item), total, true)}')
    expect(doc).toContain('const unitPrice = bordereauUnit(item)')
    for (const key of ['unitPriceHT', 'unitPriceTTC', 'amountHT', 'amountTTC']) expect(doc.slice(doc.indexOf('const phoneFigures'), doc.indexOf('const phoneSubLines')), key).toContain(`t.estimates.${key}`)
  })
})

describe('3. المحاكي بنفس نسب وأسوام الديفي التقديري', () => {
  const params: SimParams = {
    rates: { gros_oeuvre_m2: 460, second_oeuvre_m2: 296, finitions_m2: 0, fixed: { gros_oeuvre: 2875, second_oeuvre: 1035 } },
    typeFactor: 1,
    floorExtraRate: 0,
    marginRate: 10,
    options: [],
  }

  it('المبلغ الثابت يتزاد مرّة وحدة، بلا مساحة', () => {
    const r = simulate({ area: 140, floors: 2, stage: 'semi_fini', choices: {} }, params)
    expect(r.gros_oeuvre).toBe(140 * 460 + 2875)
    expect(r.second_oeuvre).toBe(140 * 296 + 1035)
    expect(r.total).toBe(109750)
    expect(r.low).toBe(98775)
    expect(r.high).toBe(120725)
    expect(r.perM2).toBe(783.929)
  })

  it('بلا ثابت: نفس الحساب القديم', () => {
    const old = simulate({ area: 120, floors: 1, stage: 'semi_fini', choices: {} }, { ...params, rates: { gros_oeuvre_m2: 630, second_oeuvre_m2: 340, finitions_m2: 410 } })
    expect(old.total).toBe(120 * 970)
  })

  it('السوم من estimate_ratios × baremePrice، والمكتوب احتياطي', () => {
    const data = read('lib/simulator-data.ts')
    expect(data).toContain("sb().from('estimate_ratios').select('work_item_id, per_m2, fixed')")
    expect(data).toContain('const price = baremePrice(w, library.margin_rate)')
    expect(data).toContain('if (r.fixed !== null) fixed[p] += Math.round(Number(r.fixed) * price * 1000)')
    expect(data).toContain("source[part] = { from: fromRatios ? 'ratios' : 'typed', items: ratios.items[part] }")
    // الحفظ يكتب المكتوب، موش المحسوب
    expect(read('lib/actions/simulator.ts')).toContain("str(form, 'rate_fi') === '' ? config.typedRates.finitions_m2")
  })

  it('«تشطيب كامل» يقعد مخبّي للحريف', () => {
    expect(read('lib/simulator.ts')).toContain("export const PUBLIC_STAGES = ['gros_oeuvre', 'semi_fini'] as const")
  })

  it('لوحة الإدارة تقول من وين جا السوم، بالعربي وبالفرنسي', () => {
    const page = read('app/[locale]/admin/simulateur/page.tsx')
    expect(page).toContain('id="sim-rates-source"')
    expect(page).toContain("config.source[part].from === 'ratios'")
    expect(page).toContain('defaultValue={decimal(config.typedRates[')
    for (const key of ['ratesFromRatios', 'ratesLink', 'rateUsed', 'rateFixed', 'rateFromRatios', 'rateFromTyped', 'rateTypedHint'] as const) {
      expect(ar.sim[key], key).toBeTruthy()
      expect(fr.sim[key], key).toBeTruthy()
    }
  })
})

describe('4. مبلغ العقد من العرض المقبول', () => {
  it('يتعمّر كي فارغ وما تمضاش، والعرض أكبر من صفر', () => {
    const f = body('on_offer_accepted_advance')
    expect(f).toContain('if v_project is not null and new.amount_ht > 0 then')
    expect(f).toContain('and contract_amount is null')
    expect(f).toContain('and contract_signed_on is null;')
    expect(f).toContain("contract_tax_mode = 'HT',")
    expect(f).toContain('contract_offer_id = new.id')
    expect(SQL).toContain('alter table projects add column if not exists contract_offer_id uuid references client_offers (id) on delete set null;')
  })

  it('صفحة العقد تقول من أيّ عرض، ما دام المبلغ ما تبدّلش', () => {
    const page = read('app/[locale]/admin/projets/[id]/page.tsx')
    expect(page).toContain('contract_offer:client_offers!projects_contract_offer_id_fkey(ref, amount_ht)')
    expect(page).toContain("project!.contract_tax_mode === 'HT' && Math.round(Number(project!.contract_amount ?? 0) * 1000) === Math.round(Number(offerOfContract.amount_ht) * 1000)")
    expect(read('components/ProjectCard.tsx')).toContain('id="contract-from-offer"')
    expect(ar.projects.contractFromOffer).toBeTruthy()
    expect(fr.projects.contractFromOffer).toBeTruthy()
  })
})
