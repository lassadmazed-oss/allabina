import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PRICE_STATES, priceRowState, readPriceForm } from '@/lib/prices'

/**
 * الكاتالوج، المرحلة 2 (26/11/2026، سيف: «كمّل المرحلة 2، سجل وانشر»): بطاقة السوم وحالتو.
 * «حالة السعر تكون: ناقص → استرشادي → عرض مزوّد → معتمد للديفي → منتهي. ما نحطّوش صفر في بلاصة سوم ناقص.»
 */

const read = (file: string) => readFileSync(file, 'utf8')
const sql = read('supabase/migrations/20270124090000_carte_prix.sql')
const TODAY = '2026-11-26'

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('حالة سطر سوم', () => {
  const base = { price_type: 'indicatif', status: 'validated', is_reference: false, valid_to: null as string | null }
  it('استرشادي، عرض مزوّد، معتمد للديفي، منتهي', () => {
    expect(priceRowState(base, TODAY)).toBe('indicatif')
    expect(priceRowState({ ...base, price_type: 'fournisseur' }, TODAY)).toBe('offre')
    expect(priceRowState({ ...base, price_type: 'verifie', is_reference: true }, TODAY)).toBe('approuve')
    expect(priceRowState({ ...base, valid_to: '2026-11-25' }, TODAY)).toBe('expire')
    expect(priceRowState({ ...base, valid_to: TODAY }, TODAY)).toBe('indicatif')
  })
  it('يستنّى، مرفوض، تعوّض: حالتو هو', () => {
    expect(priceRowState({ ...base, price_type: 'fournisseur', status: 'pending' }, TODAY)).toBe('pending')
    expect(priceRowState({ ...base, status: 'refused' }, TODAY)).toBe('refused')
    expect(priceRowState({ ...base, status: 'superseded', valid_to: '2026-01-01' }, TODAY)).toBe('superseded')
  })
  it('الحالات الخمسة باللغتين', () => {
    expect([...PRICE_STATES]).toEqual(['manquant', 'indicatif', 'offre', 'approuve', 'expire'])
    for (const d of [ar, fr]) for (const s of PRICE_STATES) expect(d.prices.state[s], s).toBeTruthy()
    expect(ar.prices.state.manquant).toBe('السوم ناقص')
  })
})

describe('بطاقة السوم في النموذج', () => {
  const ok = { amount: '15,233', unit: 'SAC', tax: 'TTC' }
  it('العبوة (كمّية + وحدة)، الكمّية الدنيا، التركيب', () => {
    const r = readPriceForm(form({ ...ok, pack_quantity: '25', pack_unit: 'KG', min_quantity: '10', installation_included: 'on' }), TODAY)
    expect(r.ok && r.value).toMatchObject({ packQuantity: 25, packUnit: 'KG', minQuantity: 10, installationIncluded: true })
  })
  it('فارغ: لا عبوة لا كمّية دنيا، والتركيب خارج', () => {
    const r = readPriceForm(form(ok), TODAY)
    expect(r.ok && r.value).toMatchObject({ packQuantity: null, packUnit: null, minQuantity: null, installationIncluded: false })
  })
  it('عبوة بلا وحدة ولّا بصفر، كمّية دنيا بصفر: غلطة', () => {
    expect(readPriceForm(form({ ...ok, pack_quantity: '25' }), TODAY)).toEqual({ ok: false, error: 'pack_invalid' })
    expect(readPriceForm(form({ ...ok, pack_quantity: '0', pack_unit: 'KG' }), TODAY)).toEqual({ ok: false, error: 'pack_invalid' })
    expect(readPriceForm(form({ ...ok, min_quantity: '0' }), TODAY)).toEqual({ ok: false, error: 'min_invalid' })
  })
  it('سوم بصفر ما يتقبلش (السوم الناقص موش صفر)', () => {
    expect(readPriceForm(form({ ...ok, amount: '0' }), TODAY)).toEqual({ ok: false, error: 'amount_invalid' })
  })
})

describe('القاعدة', () => {
  it('أعمدة البطاقة، والعبوة زوز مع بعضهم', () => {
    for (const piece of ['add column pack_quantity', 'add column pack_unit text references material_units (code)', 'add column min_quantity', 'add column installation_included boolean not null default false', 'check ((pack_quantity is null) = (pack_unit is null))'])
      expect(sql, piece).toContain(piece)
  })
  it('الدالّتين ياخذو البطاقة (اختيارية: الاستدعاءات القديمة تخدم)', () => {
    expect(sql).toContain('drop function set_indicative_price(uuid, text, numeric, numeric, numeric, text, tax_mode, smallint, text, uuid);')
    expect(sql).toContain('drop function set_reference_price(uuid, text, numeric, text, tax_mode, smallint, uuid, boolean, text, uuid);')
    expect(sql.split('p_card jsonb default null').length - 1).toBe(2)
    expect(sql.split('case when v_to >= current_date then v_to end').length - 1).toBe(2)
  })

  it('الصفر ممنوع في القاعدة زادة', () => {
    expect(sql).toContain('add constraint material_prices_amount_positive check (amount > 0)')
  })
  it('حالة المادّة: المعتمد قبل العرض قبل الاسترشادي، والمنتهي، والناقص', () => {
    const fn = sql.slice(sql.indexOf('create or replace function material_price_state'))
    const order = ["then 'approuve'", "then 'offre'", "then 'indicatif'", "then 'expire'", "else 'manquant'"].map((x) => fn.indexOf(x))
    expect(order.every((x) => x > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(fn).toContain('(p.valid_to is null or p.valid_to >= current_date)')
  })
  it('النظرة: نفس الأعمدة القديمة، وزايد في الآخر', () => {
    const view = sql.slice(sql.indexOf('create or replace view material_overview'))
    expect(view.indexOf('ip.tax_mode as indicative_tax,')).toBeLessThan(view.indexOf('material_price_state(m.id) as price_state'))
    expect(view).toContain('with (security_invoker = true)')
  })
})

describe('الكود', () => {
  it('الديفي ما يعبّيش سوم منتهي', () => {
    const est = read('lib/estimates.ts')
    const fn = est.slice(est.indexOf('export async function resolveUnitPrice'))
    expect(fn).toContain('.or(`valid_to.is.null,valid_to.gte.${new Date().toISOString().slice(0, 10)}`)')
  })
  it('البطاقة تتكتب بعد كلّ سوم: استرشادي، مرجعي (من العرض ولّا النموذج)، وعرض المزوّد', () => {
    const prices = read('lib/actions/prices.ts')
    // مع السوم في نفس السطر (السوم المقرَّر ما يتبدّلش بعدو)
    expect(prices).toContain('p_card: priceCard(p),')
    expect(prices).toContain("sb().rpc('set_reference_price', { ...args, p_card: card })")
    expect(prices).toContain('card = priceCard(p)')
    expect(prices).not.toContain(".update(priceCard(p))")
    expect(read('lib/actions/portal.ts')).toContain('installation_included: p.installationIncluded')
  })
  it('يبان: في القائمة (عمود وتصفية)، صفحة المادّة، جدول المراجع، ونموذج المزوّد', () => {
    const list = read('app/[locale]/admin/materiaux/page.tsx')
    expect(list).toContain('<PriceStatePill state={m.price_state} t={t} />')
    expect(list).toContain("if (priceState) query = query.eq('price_state', priceState)")
    const page = read('app/[locale]/admin/materiaux/[id]/page.tsx')
    expect(page).toContain('id="price-state"')
    expect(page).toContain('withTransport withValidTo withCard allUnits={allUnits}')
    expect(read('components/MaterialFamily.tsx')).toContain('<PriceStatePill state={r.price_state} t={t} />')
    expect(read('app/[locale]/fournisseur/(portal)/produits/page.tsx')).toContain('withCard')
  })
})
