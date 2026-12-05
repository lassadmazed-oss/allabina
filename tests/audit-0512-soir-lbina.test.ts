import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { LBINA_DEFAULTS, lbinaPlan, normalizeLbina } from '@/lib/lbina'
import { lbinaRequestText } from '@/lib/lbina-text'

const read = (p: string) => readFileSync(p, 'utf8')
const P = LBINA_DEFAULTS
const his = { area: 100, rate: 1380, cash: 24_000, monthly: 900 }

/**
 * أوديت 05/12/2026 العشية — «لبنة بلبنة» (صاحب المشروع: «صلّح 4 و7 زادة، سجل وانشر»):
 * 4. الصفحة ما تقولش الأسوام بالأداء ولّا بلاه. سألناه: «بالأداء TTC». يتبدّل من الإدارة.
 * 7. مبالغ بلا حروف: كلّ مبلغ وحدو (موش وسط جملة) تحتو الحروف — سوم المتر، الادخار الشهري، المرحلة المختارة،
 *    بطاقات العشرين (الكلفة والتراكمي)، والدفتر.
 */
describe('أوديت 05/12 العشية — المشكل 4: الأداء', () => {
  it('الإعداد: TTC من غير ما يتقال، HT كي الإدارة تختارو، وأيّ حاجة أخرى ترجع TTC', () => {
    expect(P.tax).toBe('ttc')
    expect(normalizeLbina({}).tax).toBe('ttc')
    expect(normalizeLbina({ tax: 'ht' }).tax).toBe('ht')
    expect(normalizeLbina({ tax: 'ttc' }).tax).toBe('ttc')
    for (const bad of ['HT', 'tva', 1, null, true]) expect(normalizeLbina({ tax: bad }).tax).toBe('ttc')
  })

  it('الإدارة: خانة «أسوام المتر هاذي» في المساحات والأسوام، وخانة ناقصة تخلّي اللي مسجّل', () => {
    const page = read('app/[locale]/admin/lbina/page.tsx')
    expect(page).toContain('<select id="l-tax" name="tax" defaultValue={p.tax} className="ui-input">')
    expect(page).toContain('<option value="ttc">{t.lbina.taxTtc}</option>')
    expect(page).toContain('<option value="ht">{t.lbina.taxHt}</option>')
    const actions = read('lib/actions/lbina.ts')
    expect(actions).toContain("const tax = str(form, 'tax')")
    expect(actions).toContain('tax: (LBINA_TAX as readonly string[]).includes(tax) ? (tax as LbinaTax) : p.tax,')
  })

  it('الصفحة: تحت الكلفة الجملية، تحت كلّ باقة، في الدفتر وفي الملاحظة', () => {
    const ui = read('components/LbinaProgram.tsx')
    expect(ui).toContain("const taxLabel = params.tax === 'ht' ? t.taxHt : t.taxTtc")
    expect(ui).toContain('<p id="lbina-tax" className="-mt-3 text-end text-xs font-semibold text-gold-light">')
    // الباقات، الدفتر، الملاحظة + السطر تحت الكلفة
    expect(ui.match(/\{taxLabel\}/g)?.length).toBe(4)
    expect(ui).toContain('<strong className="text-ink">{taxLabel}.</strong> {t.note}')
  })

  it('النصوص بالعربي والفرنسي، وملخّص الطلب يقول الأداء', () => {
    expect(ar.lbina.taxTtc).toBe('الأسوام بالأداء (TTC)')
    expect(ar.lbina.taxHt).toBe('الأسوام دون احتساب الأداءات (HT)')
    expect(fr.lbina.taxTtc).toContain('TTC')
    expect(fr.lbina.taxHt).toContain('HT')
    for (const d of [ar, fr]) {
      expect(d.lbinaAdmin.tax).toBeTruthy()
      expect(d.lbinaAdmin.taxHint).toBeTruthy()
    }
    const plan = lbinaPlan(P, his)
    expect(lbinaRequestText(ar.lbina, 'ar', P, plan)).toContain('د.ت بالأداء).')
    expect(lbinaRequestText(ar.lbina, 'ar', { ...P, tax: 'ht' }, plan)).toContain('د.ت دون أداء).')
    expect(lbinaRequestText(fr.lbina, 'fr', P, plan)).toContain('DT TTC).')
    expect(lbinaRequestText(ar.lbina, 'ar', P, plan)).not.toContain('{tax}')
  })
})

describe('أوديت 05/12 العشية — المشكل 7: الحروف تحت المبالغ', () => {
  const ui = read('components/LbinaProgram.tsx')
  it('كلّ مبلغ وحدو تحتو الحروف', () => {
    for (const line of [
      '<AmountWords amount={s.rate} locale={locale} className="text-[11px]" />',
      '<AmountWords amount={monthly} locale={locale} />',
      '<AmountWords amount={plan.cash} locale={locale} />',
      '<AmountWords amount={plan.total} locale={locale} className="-mt-3 text-end" />',
      '<AmountWords amount={plan.costs[selected - 1]} locale={locale} block={false} />',
      '<AmountWords amount={plan.cumul[selected - 1]} locale={locale} block={false} />',
      '<AmountWords amount={plan.costs[s.id - 1]} locale={locale} className="text-end text-[11px]" />',
      '<AmountWords amount={plan.cumul[s.id - 1]} locale={locale} className="text-[11px]" />',
      '<AmountWords amount={plan.cumul[until - 1]} locale={locale} />',
      '<AmountWords amount={plan.cash} locale={locale} className="text-[10px] leading-4" />',
      '<AmountWords amount={plan.total} locale={locale} className="text-[10px] leading-4" />',
    ]) {
      expect(ui, line).toContain(line)
    }
  })
  it('كلّ مبلغ مكتوب برقمو وحدو ({money(…)} {dt}) عندو حروفو، برّا جدول الدفتر', () => {
    const outsideTable = ui.replace(/<table className="lbina-booklet-table[\s\S]*?<\/table>/, '')
    const shown = outsideTable.match(/\{money\(plan\.(cash|total|costs\[[^\]]+\]|cumul\[[^\]]+\])\)\}/g) ?? []
    const words = outsideTable.match(/<AmountWords amount=\{plan\./g) ?? []
    expect(shown.length).toBeGreaterThan(0)
    // +1: خانة الفلوس الحاضرة (الزائر يكتب فيها، موش {money(…)}) تحتها الحروف زادة
    expect(words.length).toBe(shown.length + 1)
  })
  it('كلفة المرحلة المختارة والتراكمي كلّ واحد باسمو', () => {
    expect(ui).toContain('<div id="lbina-spot-words"')
    expect(ui).toContain("const colon = locale === 'fr' ? ' : ' : ': '")
  })
})
