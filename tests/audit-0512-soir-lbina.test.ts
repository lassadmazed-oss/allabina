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

  // الصفحة = brique-par-brique.html متاع التصميم (07/12/2026): «بالأداءات (TTC)» تحت الكلفة، «TTC» تحت كلّ باقة وفي الدفتر،
  // والملاحظة الأخيرة — كلّهم من نفس الخانة في الإدارة
  it('الصفحة: تحت الكلفة الجملية، تحت كلّ باقة، في الدفتر وفي الملاحظة', () => {
    const ui = read('components/ds/brique/BriqueProgram.tsx')
    expect(ui).toContain("const taxShort = data.tax === 'ht' ? 'HT' : 'TTC'")
    expect(ui).toContain("const taxLong = data.tax === 'ht' ? L('بلا أداءات (HT)', 'HT') : L('بالأداءات (TTC)', 'TTC')")
    expect(ui).toContain('<small id="lbina-tax">{taxLong}</small>')
    // الباقات والدفتر
    expect(ui.match(/\{taxShort\}/g)?.length).toBe(2)
    // الملاحظة تحت النداء الأخير وفي الدفتر
    expect(ui.match(/data\.tax === 'ht'\n\s+\? L\('أرقام تقريبية بلا أداءات \(HT\)/g)?.length).toBe(2)
    expect(read('lib/ds/brique-design.ts')).toContain('tax: p.tax,')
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
  // الصفحة = brique-par-brique.html متاع التصميم (07/12/2026): الحروف (زيادة على التصميم) تحت كلّ مبلغ وحدو
  const ui = read('components/ds/brique/BriqueProgram.tsx')
  it('كلّ مبلغ وحدو تحتو الحروف', () => {
    for (const line of [
      // سوم المتر المختار، الفلوس الحاضرة، الادّخار الشهري
      '{words(rate)} {L(\'للمتر المربّع\', \'le m²\')}',
      '<span className="ds-words bq-q-words">{words(cash)}</span>',
      '{words(month)} {L(\'في الشهر\', \'par mois\')}',
      // الكلفة الجملية، وقدّاش يلزم للمحطة الآمنة
      '<span className="ds-words ds-words--dark">{words(plan.total)}</span>',
      '<small className="ds-words ds-words--dark">{words(extra)}</small>',
      // اللبنة المختارة، الباقات، والدفتر
      '{words(plan.costs[sel - 1])}',
      '{words(plan.cumul[sel - 1])}',
      "<span className={`ds-words${best ? ' ds-words--dark' : ''}`}>{words(sum)}</span>",
      '{words(plan.total)} — {L(\'عندك اليوم\', \'Aujourd’hui\')}',
      '{words(plan.cash)}',
    ]) {
      expect(ui, line).toContain(line)
    }
  })
  it('المبالغ الكبار اللي تتكتب وحدها عندها حروفها (برّا الحيط وجدول الدفتر)', () => {
    const outside = ui.replace(/<ol className="bq-bricks"[\s\S]*?<\/ol>/, '').replace(/<table>[\s\S]*?<\/table>/, '')
    for (const n of ['plan.total', 'plan.costs[sel - 1]', 'plan.cumul[sel - 1]', 'sum', 'extra']) {
      expect(outside, n).toContain(`<bdi>{nb(${n})}</bdi>`)
      expect(outside, n).toContain(`words(${n})`)
    }
  })
  it('كلفة اللبنة المختارة والمجموع كلّ واحد باسمو', () => {
    expect(ui).toContain('<div id="lbina-spot-words"')
    expect(ui).toContain("const colon = fr ? ' : ' : ': '")
  })
})
