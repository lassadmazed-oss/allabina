import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PAY_PARTS, budgetVerdict, cleanPercent, partsOf, paymentPlan } from '@/lib/payment-plan'

describe('عند الفريق (24/11/2026، «زيد الجدول في ملفّ الحريف عند الفريق»)', () => {
  const read2 = (p: string) => readFileSync(p, 'utf8')
  const TABLE = read2('components/PaymentPlanTable.tsx')

  it('الأقسام من التقدير المحفوظ — والقديم بلا أقسام ما يعطي حتّى جدول', () => {
    expect(partsOf({ gros_oeuvre: 78000, second_oeuvre: 40800, finitions: 0, extras: 0, total: 118800 })).toEqual({ gros_oeuvre: 78000, second_oeuvre: 40800, finitions: 0, extras: 0 })
    expect(partsOf({ gros_oeuvre: '78000.000', second_oeuvre: '0' })).toEqual({ gros_oeuvre: 78000, second_oeuvre: 0, finitions: 0, extras: 0 })
    for (const old of [null, undefined, 'x', {}, { low: 1, high: 2 }, { gros_oeuvre: 'abc' }, { gros_oeuvre: -5 }]) expect(partsOf(old), JSON.stringify(old)).toBeNull()
  })

  it('نفس الحساب متاع الحريف، بنسبة اليوم، وكلّ مبلغ بحروفه', () => {
    expect(TABLE).toContain('const plan = paymentPlan(parts, percent)')
    expect(TABLE).toContain('if (!parts) return null')
    for (const amount of ['plan.advance', 'step.amount', 'plan.total', 'verdict.missing']) expect(TABLE, amount).toContain(`<AmountWords amount={${amount}}`)
  })

  it('في ملفّ الحريف (كلّ تقدير، الأخير مفتوح) وفي المطلب (مع «قدّاش عندك للبداية؟»)', () => {
    const file = read2('app/[locale]/admin/citoyens/[id]/page.tsx')
    expect(file).toContain('<PaymentPlanTable id={`citizen-pay-${x.id}`} result={x.result} percent={advancePercent} open={index === 0} locale={locale} t={t} />')
    // speed (11/12/2026): today's percent, read only when the file has simulations (as before), started with the first reads
    expect(file).toContain('((simulationData ?? []).length > 0 ? getSimulatorConfig().then((c) => c.settings.advance_percent) : 0)')
    const req = read2('app/[locale]/admin/demandes/[id]/page.tsx')
    expect(req).toContain('id="request-pay"')
    expect(req).toContain('budget={request.budget_amount !== null && request.budget_amount !== undefined ? Number(request.budget_amount) : null}')
    // الصفحتين للفريق وحدو (فحص الهويّة كيما قبل)
    for (const src of [file, req]) expect(src).toContain('await requireStaff(locale')
  })
})

/**
 * «كيفاش نخلّص؟» (24/11/2026): «نحبّو نقولولو راه تدفع 30% افونس وباقي الخلاص يكون سويفون لافونسمون …
 * باش يعرف هو الحاجة شنو باش يدفع فيها»، وجوابه: «30% تسبقة، والباقي حسب كلّ مرحلة تكمل».
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')
const SQL = read('supabase/migrations/20270104090000_tasbiqa.sql')
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b * 1000, 0)) / 1000

describe('الجدول', () => {
  it('30% كي يمضي العقد، وكلّ مرحلة 70% من قيمتها كي تكمل — والمجموع هو بالضبط', () => {
    const plan = paymentPlan({ gros_oeuvre: 100_000, second_oeuvre: 50_000, finitions: 0, extras: 0 }, 30)
    expect(plan.total).toBe(150_000)
    expect(plan.advance).toBe(45_000)
    expect(plan.steps).toEqual([
      { part: 'gros_oeuvre', value: 100_000, amount: 70_000 },
      { part: 'second_oeuvre', value: 50_000, amount: 35_000 },
    ])
    expect(sum([plan.advance, ...plan.steps.map((s) => s.amount)])).toBe(plan.total)
  })

  it('الملّيمات: المجموع يرجع بالضبط حتّى بأرقام عرجاء (آخر مرحلة تاخذ الملّيم الأخير)', () => {
    const plan = paymentPlan({ gros_oeuvre: 123_456.789, second_oeuvre: 7_654.321, finitions: 0, extras: 1_111.111 }, 30)
    expect(sum([plan.advance, ...plan.steps.map((s) => s.amount)])).toBe(plan.total)
    expect(plan.steps.map((s) => s.part)).toEqual(['gros_oeuvre', 'second_oeuvre', 'extras'])
  })

  it('الأشغال الكبرى وحدها: تسبقة ومرحلة وحدة', () => {
    const plan = paymentPlan({ gros_oeuvre: 80_000, second_oeuvre: 0, finitions: 0, extras: 0 }, 30)
    expect(plan.advance).toBe(24_000)
    expect(plan.steps).toEqual([{ part: 'gros_oeuvre', value: 80_000, amount: 56_000 }])
  })

  it('النسبة بين 0 و100، والترتيب ترتيب الإنجاز', () => {
    expect(cleanPercent(150)).toBe(100)
    expect(cleanPercent(-5)).toBe(0)
    expect(cleanPercent(Number.NaN)).toBe(0)
    expect(paymentPlan({ gros_oeuvre: 10_000, second_oeuvre: 0, finitions: 0, extras: 0 }, 0).advance).toBe(0)
    expect(paymentPlan({ gros_oeuvre: 10_000, second_oeuvre: 0, finitions: 0, extras: 0 }, 100).steps[0].amount).toBe(0)
    expect([...PAY_PARTS]).toEqual(['gros_oeuvre', 'second_oeuvre', 'finitions', 'extras'])
  })

  it('«قدّاش عندك توّا؟»: يكفي، ولّا قدّاش باقي', () => {
    expect(budgetVerdict(50_000, 45_000)).toEqual({ enough: true })
    expect(budgetVerdict(45_000, 45_000)).toEqual({ enough: true })
    expect(budgetVerdict(30_000, 45_000)).toEqual({ enough: false, missing: 15_000 })
  })
})

describe('الإعداد', () => {
  it('30 افتراضاً، من الإدارة، بين 0 و100', () => {
    expect(SQL).toContain('add column if not exists advance_percent numeric(5, 2) not null default 30')
    expect(SQL).toContain('check (advance_percent >= 0 and advance_percent <= 100)')
    expect(read('lib/simulator-data.ts')).toContain('advance_percent: Number(settings?.advance_percent ?? 30),')
    const action = read('lib/actions/simulator.ts')
    expect(action).toContain("const advance = number(form, 'advance_percent', 100)")
    expect(action).toContain('advance_percent: advance, updated_by: actor.userId')
    expect(read('app/[locale]/admin/simulateur/page.tsx')).toContain('name="advance_percent"')
  })
})

describe('الشاشات', () => {
  it('سطر تحت التقدير، والجدول في شاشة وحدها (?pay=1)', () => {
    expect(SIM).toContain("const paying = one(sp.pay) === '1' && kind === 'construction'")
    expect(SIM).toContain("const view: 'form' | 'result' | 'pay' = done && !editing ? (paying ? 'pay' : 'result') : 'form'")
    // التصميم (07/12/2026): «كيفاش نخلّص؟» صندوق في «التقدير المفصّل»، والجدول بطاقة وحدها (paySheet)
    expect(SIM).toContain('<div className="sheet-box" id="sim-pay-summary">')
    expect(SIM).toContain('<Link className="fin-link" id="sim-pay-link" href={payHref}>')
    expect(SIM).toContain("{!gated && view === 'pay' && paySheet()}")
    expect(SIM).toContain('if (!run?.ok || !plan) return null')
  })

  it('«نزيد نظهروها خير» (25/11/2026): الجدول الكلّ تحت التقدير، بشريط، وكلّ مبلغ بحروفه', () => {
    const summary = SIM.slice(SIM.indexOf('id="sim-pay-summary"'), SIM.indexOf('id="sim-pay-link"'))
    for (const amount of ['plan.advance', 'step.amount']) expect(summary, amount).toContain(`<Words v={${amount}} locale={locale} />`)
    expect(summary).toContain('{plan.steps.map((step, i) => (')
    expect(summary).toContain('<div className="ds-pay-bar" id="sim-pay-bar" aria-hidden="true">')
    expect(summary).toContain('{formatPercent(plan.percent)}')
    // الشريط من نفس الجدول: كلّ خلصة قدّاش من المجموع
    expect(summary).toContain('<i key={i} style={{ flexGrow: amount / plan.total }} />')
    // والمجموع بحروفو في شاشة الجدول
    expect(SIM).toContain('<Words v={plan.total} locale={locale} dark />')
  })

  it('نفس الباب (الاسم والرقم) على شاشة الخلاص — فيها أرقام التقدير', () => {
    expect(SIM).toContain("const gated = (view === 'result' || view === 'pay') && smsSettings.gate_estimate && !session")
  })

  it('الجدول من التقدير نفسو، والنسبة من الإعداد — لا رقم من العنوان', () => {
    // + the optional pool, paid with the extras (owner 14/12: the pool is inside every total, tests/pool-estimate.test.ts)
    expect(SIM).toContain('paymentPlan({ gros_oeuvre: run.result.gros_oeuvre, second_oeuvre: run.result.second_oeuvre, finitions: run.result.finitions, extras: run.result.extras + poolIn.mid }, config.settings.advance_percent)')
  })

  it('كلّ مبلغ بحروفه، والنسبة معزولة', () => {
    const pay = SIM.slice(SIM.indexOf('const paySheet = () =>'), SIM.indexOf('const clotureSheet = () =>'))
    for (const amount of ['plan.advance', 'step.amount', 'plan.total', 'verdict.missing']) expect(pay, amount).toContain(`<Words v={${amount}} locale={locale}`)
    expect(SIM).toContain('{formatPercent(plan.percent)}')
  })

  it('«قدّاش عندك»: فورم GET (رقم في العنوان برك)، ما يتسجّل في حتّى بلاصة', () => {
    expect(SIM).toContain('<form id="sim-pay-budget" action={`${path}#resultat`} method="get"')
    expect(SIM).toMatch(/const budget = budgetParsed !== null && budgetParsed >= 0 && budgetParsed <= BUDGET_MAX/)
  })

  it('تقدير برك، وما يتخلّص حتّى شيء على الموقع', () => {
    expect(ar.pay.note).toContain('ما تخلّص حتّى شيء على الموقع')
    expect(fr.pay.note).toContain('Vous ne payez rien sur le site')
    expect(SIM.slice(SIM.indexOf('const paySheet = () =>'), SIM.indexOf('const clotureSheet = () =>'))).not.toMatch(/action=\{[a-zA-Z]+Action\}/)
  })

  it('ما عندوش التسبقة: الأشغال الكبرى وحدها، تمويل من بنك، ولّا يبعث مطلبو', () => {
    expect(SIM).toContain('id="sim-pay-smaller"')
    expect(SIM).toContain('id="sim-pay-financing" href={`/${locale}/financement`}')
    expect(SIM).toContain('<Link className="wz-next wz-next--dark" id="sim-pay-send" href={sendHref}>')
  })
})

describe('الكلمات', () => {
  it('بالعربي والفرنسي، بنفس المفاتيح', () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v ? keys(v).map((x) => `${k}.${x}`) : [k])).sort()
    expect(keys(fr.pay)).toEqual(keys(ar.pay))
    for (const v of keys(ar.pay)) expect(v).toBeTruthy()
    expect(ar.pay.howToPay).toBe('كيفاش نخلّص؟')
  })

  it('«le reste suivant l’avancement» (25/11/2026): الباقي حسب تقدّم الأشغال، موش «كي تكمل»', () => {
    expect(ar.pay.summaryLede).toContain('والباقي حسب تقدّم الأشغال')
    expect(fr.pay.summaryLede).toContain('le reste suivant l’avancement des travaux')
    for (const v of Object.values(ar.pay.when)) expect(v).toMatch(/^حسب تقدّم /)
    for (const v of Object.values(fr.pay.when)) expect(v).toMatch(/^Suivant l’avancement /)
    expect(ar.pay.enough).toContain('حسب تقدّم الأشغال')
  })
})
