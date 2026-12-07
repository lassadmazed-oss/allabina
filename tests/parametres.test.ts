import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEVIS_VAT_RATE, bordereauRows, isVatRate, originCounts, originOf, type BordereauItem } from '@/lib/bordereau'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { parsePastedMetre, sourceFromText } from '@/lib/metres'
import { otherTax } from '@/lib/other-tax'

/**
 * سيف، 30/11/2026: «صلّح علامة بلان / نسبة على كلّ سطر … الأسوام بتاع المتر المربّع (الأشغال الكبرى ولّا نصف جاهز)
 * نعطيوها HT وTTC باش يفضوا … وكلّ شيء باراميترابل من الإدارة، باش ديما ندخلوا نبدلوا ما نعاودوش نطوروا».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270221090000_tva_parametre.sql')

describe('علامة «بلان / نسبة» على كلّ سطر', () => {
  it('من مصدر الكمّية: بلان، نسبة، افتراض — وبلا كمّية بلا علامة', () => {
    for (const s of ['mesure', 'lu', 'bet']) expect(originOf(s, 12), s).toBe('plan')
    expect(originOf('estime', 12)).toBe('ratio')
    expect(originOf(null, 12)).toBe('ratio')
    expect(originOf('hypothese', 3)).toBe('hypothesis')
    expect(originOf('mesure', null)).toBeNull()
  })

  it('الجدول يعدّ البنود اللي تتحسب برك', () => {
    const item = (id: string) => ({ id, code: id, work_category_id: 'c', unit: 'm2', labor_rate: null, supply_rate: null }) as unknown as BordereauItem
    const rows = bordereauRows(
      [item('a'), item('b'), item('c'), item('d')],
      new Map([
        ['a', { quantity: 10, sale_rate: 5, source: 'lu' }],
        ['b', { quantity: 4, sale_rate: null, source: 'estime' }],
        ['c', { quantity: 0, sale_rate: null, source: 'estime' }],
        ['d', { quantity: null, sale_rate: null, source: 'mesure' }],
      ]),
      0
    )
    expect(rows.map((r) => r.origin)).toEqual(['plan', 'ratio', 'ratio', null])
    expect(originCounts(rows)).toEqual({ plan: 1, ratio: 1, hypothesis: 0 })
  })

  it('المصدر يتقرا من الميتري، والكمّية المكتوبة باليد تولّي «بلان»', () => {
    expect(read('lib/bordereau-data.ts')).toContain("select('id, work_item_id, quantity, sale_rate, detail, source')")
    const save = read('lib/actions/metres.ts')
    expect(save).toContain("const typed = 'quantity' in patch && patch.quantity !== null ? { source: 'mesure' as const } : {}")
    expect(save).toContain(".update({ ...patch, ...typed }).eq('id', line.id)")
  })

  it('ملفّ الكمّيات بلا عمود «المصدر» = مقروء من البلان؛ «تقدير» مكتوبة = نسبة', () => {
    expect(sourceFromText('')).toBe('lu')
    expect(sourceFromText('تقدير')).toBe('estime')
    expect(parsePastedMetre('2.1\t35,5\tSurface dalle').lines[0].source).toBe('lu')
    expect(parsePastedMetre('2.1\t35,5\tSurface dalle\testimé').lines[0].source).toBe('estime')
    expect(parsePastedMetre('2.1\t35,5\tmesuré').lines[0].source).toBe('mesure')
  })

  it('للفريق برك: الجدول فيه العلامة والعدّ، والديفي متاع الحريف لا', () => {
    const table = read('components/BordereauTable.tsx')
    expect(table).toContain('<span data-origin={r.origin} title={b.originHint}>')
    expect(table).toContain('id="bordereau-origins"')
    expect(read('components/EstimateDocument.tsx')).not.toContain('origin')
    for (const o of ['plan', 'ratio', 'hypothesis'] as const) {
      expect(ar.metres.table.origins[o]).toBeTruthy()
      expect(fr.metres.table.origins[o]).toBeTruthy()
    }
    expect(ar.metres.table.origins).toEqual({ plan: 'بلان', ratio: 'نسبة', hypothesis: 'افتراض' })
  })
})

describe('نسبة الأداء من الإدارة', () => {
  it('الترحيل: الافتراضي 19 كيما قبل، بين 0 و100، والديفي الجديد ياخذها', () => {
    expect(SQL).toContain('add column if not exists vat_rate numeric(5, 2) not null default 19 check (vat_rate between 0 and 100);')
    expect(SQL).toContain('new.vat_rate := coalesce(s.vat_rate, new.vat_rate);')
    expect(SQL).toContain('if new.version_no = 1 then')
    expect(SQL.trim().endsWith('grant execute on all functions in schema public to service_role;')).toBe(true)
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270221090000_tva_parametre.sql')
    // اللي جاو من بعد (المنشورات بالفيديو، 30/11/2026) ما يمسّوش النسبة
    for (const f of files.slice(files.indexOf('20270221090000_tva_parametre.sql') + 1)) {
      const sql = readFileSync(`supabase/migrations/${f}`, 'utf8')
      // الفروع (04/12/2026) عاودت كتبت subscribe_partner وحارس الفاتورة: يقراو النسبة كيف قبل، ما يبدّلوهاش
      const reads = sql.match(/create or replace function (subscribe_partner|pack_invoices_guard)\([\s\S]*?end \$\$;/g) ?? []
      if (reads.some((x) => x.startsWith('create or replace function subscribe_partner'))) expect(sql, f).toContain('v_vat := round(v_ht * st.vat_rate / 100, 3);')
      expect(reads.reduce((rest, x) => rest.replace(x, ''), sql), f).not.toMatch(/vat_rate/)
    }
  })

  it('19 تقعد الافتراضية كي الإعداد غايب؛ النسبة بين 0 و100', () => {
    expect(DEVIS_VAT_RATE).toBe(19)
    expect(isVatRate(19)).toBe(true)
    expect(isVatRate(7)).toBe(true)
    expect(isVatRate(-1)).toBe(false)
    expect(isVatRate(101)).toBe(false)
  })

  it('الجدول: نسبة الإصدار كي موجود، وإلّا متاع الإدارة؛ المحاكي من الإدارة', () => {
    const data = read('lib/bordereau-data.ts')
    expect(data).toContain(".from('estimate_versions').select('vat_rate').eq('id', metre.version_id)")
    expect(data).toContain('return getVatRate()')
    expect(data).toContain('totals: bordereauTotals(rows, vatRate, pickList),')
    const sim = read('lib/simulator-data.ts')
    expect(sim).toContain("sb().from('estimate_settings').select('vat_rate').eq('id', true).maybeSingle(),")
    expect(sim).toContain("convertTax(amount, 'HT', 'TTC', vat)")
    expect(sim).not.toContain("convertTax(amount, 'HT', 'TTC', DEVIS_VAT_RATE)")
  })

  it('الإدارة تكتبها مع نسب الربح', () => {
    expect(read('app/[locale]/admin/devis/page.tsx')).toContain('<input id="s-vat" name="vat_rate"')
    const action = read('lib/actions/estimates.ts')
    expect(action).toContain('if (!isRate(margin) || !isRate(choiceMargin) || !isRate(vat))')
    expect(action).toContain('vat_rate: vat, updated_by: actor.userId')
    expect(ar.estimates.vatRateSetting).toBeTruthy()
    expect(fr.estimates.vatRateSetting).toBeTruthy()
  })
})

describe('المحاكي دون أداء وبالأداء', () => {
  it('التحويل بنسبة الإدارة، للملّيم', () => {
    expect(otherTax(100, 'ht', 19)).toBe(119)
    expect(otherTax(119, 'ttc', 19)).toBe(100)
    expect(otherTax(757.123, 'ht', 19)).toBe(900.976)
    expect(otherTax(100, 'ht', 7)).toBe(107)
  })

  it('الصفحة العمومية: النطاق والمتر والمجموع والسور بالأساس الآخر، بحروفهم', () => {
    const page = read('app/[locale]/simulateur/simulateur-view.tsx')
    for (const id of ['id="sim-other-tax"', 'id="sim-other-range"', 'id="sim-other-m2"']) expect(page, id).toContain(id)
    // التصميم (07/12/2026): المجموع دون أداءات · الأداء · بالأداء (`totals`)، والسطر اللي موش أساس الإعداد ياخو الـid
    expect(page).toContain("otherId = 'sim-total-other'")
    expect(page).toContain("otherId: 'sim-cloture-other'")
    expect(page).toContain("[L('المجموع بالأداء', 'Total TTC'), ttc, true, mode === 'ht' ? otherId : undefined]")
    expect(page).toContain('<Words v={otherTax(run.result.perM2, mode, vat)} locale={locale} />')
    expect(read('components/OtherTax.tsx')).toContain('<AmountWords amount={other} locale={locale} />')
    // «تشطيب كامل» يقعد مخبّي
    expect(read('lib/simulator.ts')).toContain("export const PUBLIC_STAGES = ['gros_oeuvre', 'semi_fini'] as const")
  })

  it('لوحة الإدارة: سوم كلّ قسم والمتر لكلّ مرحلة بالأساس الآخر', () => {
    const admin = read('app/[locale]/admin/simulateur/page.tsx')
    expect(admin).toContain('id={`rate-other-${prefix}`}')
    expect(admin).toContain('id={`up-to-other-${stage}`}')
  })
})
