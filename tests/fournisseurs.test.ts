/**
 * أصناف المزوّدين (صاحب المشروع، 24/11/2026): «مزودين كمزودين مش كمهنيين»، ثمّ «الحوايج اللي نخدمو بيهم …
 * ماش مزودين … اللي ما عندناش نزيدوهم، كلّ واحد لوحدو».
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SUPPLIER_CATEGORIES, TRADES, isSupplierCategory, packAudience, partnerSpaceOf, signupKindOf, tradeForKind } from '@/lib/partners'
import { TRADE_ICONS } from '@/lib/catalogue'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261231090000_categories_fournisseurs.sql')
const ICONS = [...read('components/Icon.tsx').matchAll(/^ {2}(\w+): \[/gm)].map((m) => m[1])

const CATEGORIES = [
  'fer', 'briques', 'ciment', 'carriere', 'beton', 'prefabrique', 'adjuvants',
  'etancheite', 'isolation', 'fauxplafond', 'couverture',
  'tuyauterie', 'pompes', 'assainissement', 'electricite',
  'climatisation', 'chauffage', 'chauffeeau', 'solaire', 'ventilation',
  'pvc', 'volets', 'blindees', 'portails', 'gardecorps',
  'securite', 'domotique', 'ascenseur', 'incendie',
  'marbre', 'parquet', 'resine', 'decoration',
  'dressing', 'salledebain', 'electromenager',
  'piscine', 'clotures',
]

describe('ثمانية وثلاثون صنف مزوّد، كلّ واحد لوحدو', () => {
  it('في القائمة، بعد اللي عندنا وقبل «بنك» و«صنف آخر»', () => {
    expect(CATEGORIES).toHaveLength(38)
    expect(new Set(CATEGORIES).size).toBe(38)
    const at = TRADES.indexOf('jardin')
    expect(TRADES.slice(at + 1, at + 1 + CATEGORIES.length)).toEqual(CATEGORIES)
    expect(TRADES.slice(-2)).toEqual(['banque', 'autre'])
    expect(TRADES).toHaveLength(54)
  })

  it('اسم بالعربي وبالفرنسي، وإيكونة موجودة', () => {
    for (const c of CATEGORIES) {
      expect((ar.partners.trades as Record<string, string>)[c], c).toBeTruthy()
      expect((fr.partners.trades as Record<string, string>)[c], c).toBeTruthy()
      expect(ICONS, c).toContain(TRADE_ICONS[c])
    }
    for (const t of TRADES) expect(ICONS, t).toContain(TRADE_ICONS[t] ?? 'box')
    expect(ar.partners.trades.climatisation).toBe('كليماتيزور')
    expect(fr.partners.trades.solaire).toBe('Photovoltaïque')
    expect(fr.partners.trades.resine).toBe('Résine')
  })

  it('مزوّدون، مش مهنيين: باكات الكاتالوج، فضاء المزوّد، ونوعهم «مزوّد»', () => {
    for (const c of CATEGORIES) {
      expect(partnerSpaceOf(c), c).toBe('supplier')
      expect(packAudience(c), c).toBe('catalogue')
      expect(signupKindOf(c), c).toBe('fournisseur')
    }
  })

  it('معدّات الحضيرة ماش مزوّدين: لا سقالات، لا كراء، لا عدّة', () => {
    for (const x of ['echafaudage', 'coffrage', 'location', 'outillage', 'quincaillerie']) expect(TRADES as readonly string[], x).not.toContain(x)
  })

  it('حتّى كلمة «مهنة» في الأصناف: «صنف آخر» و«الأصناف»', () => {
    expect(ar.partners.trades.autre).toBe('صنف آخر')
    expect(fr.partners.trades.autre).toBe('Autre catégorie')
    expect(ar.partners.trade).toBe('الصنف')
    for (const t of TRADES) expect((ar.partners.trades as Record<string, string>)[t], t).not.toContain('مهنة')
  })
})

describe('القاعدة والدليل', () => {
  it('الترحيل يقبل القائمة بالضبط، ولا يمحي شيء', () => {
    const suppliers = SQL.slice(SQL.indexOf('add constraint suppliers_trade_check'), SQL.indexOf('-- ── 2.'))
    expect([...suppliers.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...TRADES])
    const prospects = SQL.slice(SQL.indexOf('add constraint partner_prospects_trade_check'))
    expect([...prospects.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual([...TRADES, 'genie_civil', 'topographe'])
    expect(SQL).not.toMatch(/\bdelete\b|\bupdate\b|\bdrop table\b|\bdrop column\b/i)
  })

  it('الدليل يعرض الأصناف الكلّ حتّى بلا شريك، والقائمة تتسحب', () => {
    const page = read('app/[locale]/partenaires/partenaires-view.tsx')
    expect(page).not.toContain('.filter((x) => x.count > 0 || x.code === trade)')
    // التصميم الجديد (07/12/2026): كلّ الأصناف تمشي للمتصفّح بترتيب التصميم («مزوّد» و«صنف آخر» في الآخر)؛ اللي ما فيهمش
    // شركاء يتلمّو في «أصناف أخرى» (pp-zero)، والعمود يتسحب في الهاتف
    expect(page).toContain('const metiers: DirMetier[] = TRADES.map((x) => ({ s: x, n: p.trades[x], g: groupOf(x), ic: metierIcon(x), o: metierOrder(x) }))')
    const order = read('components/ds/partenaires/metiers.ts')
    expect(order).toMatch(/\['fournisseur', '\w+'\],\n  \['autre', '\w+'\],\n\]/)
    const dir = read('components/ds/partenaires/PartnersDirectory.tsx')
    expect(dir).toContain('const zero = withN.filter((x) => !x.n && x.m.s !== F.metier)')
    expect(dir).toContain('<details className="pp-zero" hidden={!zero.length}>')
    expect(read('components/CatalogueFilters.tsx')).toContain('lg:max-h-[30rem] lg:overflow-y-auto')
    expect(ar.cat.trades).toBe('الأصناف')
  })
})

describe('المزوّد يختار صنفه وقت التسجيل («يختارو هو»)', () => {
  it('الأصناف اللي يختار منها: كلّ صنف مزوّد، و«صنف آخر» في الآخر؛ لا «مزوّد» فارغ، لا معماري، لا بنك', () => {
    expect(SUPPLIER_CATEGORIES[0]).toBe('materiaux')
    expect(SUPPLIER_CATEGORIES.at(-1)).toBe('autre')
    for (const c of CATEGORIES) expect(SUPPLIER_CATEGORIES as readonly string[], c).toContain(c)
    for (const x of ['fournisseur', 'architecte', 'architecteinterieur', 'banque']) expect(isSupplierCategory(x), x).toBe(false)
    expect(SUPPLIER_CATEGORIES).toHaveLength(TRADES.length - 4)
  })

  it('المهنة اللي تتسجّل: الصنف المختار، وإلّا القديم، وإلّا «مزوّد»؛ ما يُصدَّق كان اللي في القائمة', () => {
    expect(tradeForKind('fournisseur', 'climatisation')).toBe('climatisation')
    expect(tradeForKind('fournisseur', 'climatisation', 'menuiserie')).toBe('climatisation')
    expect(tradeForKind('fournisseur', '', 'menuiserie')).toBe('menuiserie')
    expect(tradeForKind('fournisseur', 'banque')).toBe('fournisseur')
    expect(tradeForKind('fournisseur', 'echafaudage')).toBe('fournisseur')
    expect(tradeForKind('architecte', 'climatisation')).toBe('architecte')
    expect(tradeForKind('banque', 'resine', 'resine')).toBe('banque')
  })

  it('الاستمارة: «الصنف» يبان كان للمزوّد، ولازم يتختار؛ و?metier=صنف يجي مختار', () => {
    const form = read('components/SignupForm.tsx')
    expect(form).toContain("{kind === 'fournisseur' && (")
    // الخانة الكلّ تتعاود تتركّب بعد غلطة (والزرّ متاع «الاختيار» معاها)
    expect(form).toContain('<div key={again} className="ax-f">')
    expect(form).toContain('id="su-category" name="category" required')
    const page = read('app/[locale]/fournisseur/inscription/page.tsx')
    expect(page).toContain('const categories = SUPPLIER_CATEGORIES.map(')
    expect(page).toContain('const defaultCategory = isSupplierCategory(metier) ? metier : undefined')
    // نفس الأصناف في الاستمارتين: التسجيل العادي، و«سجّل شركتك» وهو داخل (الحساب الواحد، 26/11/2026)
    expect(page.split('categories={categories}').length - 1).toBe(1)
    expect(page).toContain('          categories,')
    expect(read('components/CompanyLinkForm.tsx')).toContain('<select id="cl-category" name="category" required')
    expect(read('lib/actions/company-link.ts')).toContain("category: field('category', 30),")
    expect(read('lib/actions/auth.ts')).toContain("category: field('category', 30),")
    // «صفحتي للعموم» (05/12/2026): الصنف ولّى بطاقات يختار منها بنقرة — نفس الخانة `category`
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).toContain('<input type="radio" name="category" value={x} defaultChecked={trade === x}')
  })
})
