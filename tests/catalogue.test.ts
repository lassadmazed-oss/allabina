import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOGUE_SORTS, CATEGORY_ICONS, PAGE_SIZE, TRADE_ICONS, categoryCounts, filterCatalogue, listHref, matchesSearch, normalizeSearch, sortCatalogue, toPage, toSort, type PartnerMeta } from '@/lib/catalogue'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { TRADES } from '@/lib/partners'

/**
 * المرحلة 5 من خطّة 21/11/2026: «الكاتالوج كيما الموقع اللي بعثتو» (elbatima.tn — الأفكار وحدها، بألوان
 * اللَّبنة). عمود الترشيح، «موثّق»، الترتيب، و«زيد لمشروعي» و«اطلب ديفي من اللَّبنة»: الاتّصال يتعدّى ديما
 * من اللَّبنة، لا تليفون الشريك في الكاتالوج.
 */

const read = (f: string) => readFileSync(f, 'utf8')
// أسماء الإيكونات من نصّ الملفّ: التستات ما تستوردش مكوّنات React
const ICON_NAMES = [...read('components/Icon.tsx').matchAll(/^ {2}([a-z]+): \[/gm)].map((m) => m[1])

const A = (over: Partial<{ category_code: string; supplier_id: string; name: string; description: string | null; company_name: string; family: string | null; price: number; featured: boolean; created_at: string }>) => ({
  category_code: 'peinture',
  supplier_id: 's1',
  name: 'دهن داخلي أبيض مطفي',
  description: 'دهن مائي للحيوط والسقف.',
  company_name: 'ألوان الدار (مثال)',
  family: 'دهن داخلي',
  price: 38,
  featured: false,
  created_at: '2026-11-20T10:00:00Z',
  ...over,
})
const META = new Map<string, PartnerMeta>([
  ['s1', { governorate_code: '11', verified: true }],
  ['s2', { governorate_code: '61', verified: false }],
])

describe('البحث', () => {
  it('بلا تشكيل، والألفات والتاء المربوطة موحَّدة، وبلا نبرات فرنسية', () => {
    expect(normalizeSearch('  الأَرْضِيّات  ')).toBe(normalizeSearch('الارضيات'))
    expect(normalizeSearch('أبواب')).toBe('ابواب')
    expect(normalizeSearch('مطفأة')).toBe(normalizeSearch('مطفاه'))
    expect(normalizeSearch('Éclairage  Intérieur')).toBe('eclairage interieur')
  })

  it('كلّ الكلمات لازم تكون موجودة، بأيّ ترتيب، في أيّ خانة', () => {
    const a = A({})
    const fields = [a.name, a.description, a.family, a.company_name]
    expect(matchesSearch(fields, 'دهن ابيض')).toBe(true)
    expect(matchesSearch(fields, 'ألوان دهن')).toBe(true)
    expect(matchesSearch(fields, 'دهن أحمر')).toBe(false)
    expect(matchesSearch(fields, '   ')).toBe(true)
  })
})

describe('الترشيح والأعداد', () => {
  const list = [A({}), A({ supplier_id: 's2', name: 'باب خشب', category_code: 'portes', company_name: 'نجارة الساحل', family: null, description: null, price: 420 }), A({ supplier_id: 's2', name: 'دهن خارجي', price: 52 })]

  it('الصنف، ولاية الشريك، والبحث', () => {
    expect(filterCatalogue(list, { category: 'peinture' }, META)).toHaveLength(2)
    expect(filterCatalogue(list, { zone: '61' }, META).map((a) => a.name)).toEqual(['باب خشب', 'دهن خارجي'])
    expect(filterCatalogue(list, { zone: '61', q: 'دهن' }, META).map((a) => a.name)).toEqual(['دهن خارجي'])
    expect(filterCatalogue(list, {}, META)).toHaveLength(3)
  })

  it('لكلّ صنف: كم قطعة، وعند كم شركة', () => {
    const counts = categoryCounts(list)
    expect(counts.get('peinture')).toEqual({ articles: 2, companies: 2 })
    expect(counts.get('portes')).toEqual({ articles: 1, companies: 1 })
    expect(counts.get('jardin')).toBeUndefined()
  })
})

describe('الترتيب والصفحات', () => {
  const list = [A({ name: 'ب', price: 50, created_at: '2026-11-21T10:00:00Z' }), A({ name: 'أ', price: 80, featured: true, created_at: '2026-11-19T10:00:00Z' }), A({ name: 'ج', price: 20, created_at: '2026-11-20T10:00:00Z' })]

  it('المقترح (المميَّز ثمّ الأحدث، 29/11/2026)، الأرخص، الأغلى، الأحدث — والقائمة الأصلية ما تتبدّلش', () => {
    expect(sortCatalogue(list, 'recommande').map((a) => a.name)).toEqual(['أ', 'ب', 'ج'])
    expect(sortCatalogue(list, 'prix-asc').map((a) => a.price)).toEqual([20, 50, 80])
    expect(sortCatalogue(list, 'prix-desc').map((a) => a.price)).toEqual([80, 50, 20])
    expect(sortCatalogue(list, 'recent').map((a) => a.name)).toEqual(['ب', 'ج', 'أ'])
    expect(list.map((a) => a.name)).toEqual(['ب', 'أ', 'ج'])
  })

  it('القطعة الجديدة في الأوّل: صفحة الشريك و«قطع أخرى» من القاعدة، المميَّز ثمّ الأحدث (29/11/2026)', () => {
    const queries = readFileSync('lib/choice-queries.ts', 'utf8')
    expect(queries).toContain(".order('category_sort').order('featured', { ascending: false }).order('created_at', { ascending: false }).limit(1000)")
  })

  it('قيمة غريبة في العنوان ترجع للأصل', () => {
    expect(toSort('prix-asc')).toBe('prix-asc')
    expect(toSort('drop table')).toBe('recommande')
    expect(toSort(undefined)).toBe('recommande')
    expect(toPage('3')).toBe(3)
    expect(toPage('0')).toBe(1)
    expect(toPage('9999')).toBe(1)
    expect(toPage('abc')).toBe(1)
    expect(PAGE_SIZE).toBeGreaterThanOrEqual(12)
    for (const s of CATALOGUE_SORTS) {
      expect(ar.cat.sorts[s]).toBeTruthy()
      expect(fr.cat.sorts[s]).toBeTruthy()
    }
  })

  it('الرابط: الفارغ يتنحّى، وكلّ تبديل يرجّع للصفحة الأولى', () => {
    const state = { categorie: 'peinture', zone: '11', q: 'دهن أبيض', tri: '', p: '3' }
    expect(listHref('/ar/choix', state)).toBe('/ar/choix?categorie=peinture&q=%D8%AF%D9%87%D9%86%20%D8%A3%D8%A8%D9%8A%D8%B6&zone=11')
    expect(listHref('/ar/choix', state, { zone: '' })).toBe('/ar/choix?categorie=peinture&q=%D8%AF%D9%87%D9%86%20%D8%A3%D8%A8%D9%8A%D8%B6')
    expect(listHref('/ar/choix', state, { p: '4' })).toContain('p=4')
    expect(listHref('/ar/choix', { categorie: '', zone: '' })).toBe('/ar/choix')
  })
})

describe('الإيكونات: واحدة لكلّ صنف ولكلّ مهنة', () => {
  it('كلّ اسم موجود في components/Icon.tsx، وكلّ مهنة عندها إيكونتها', () => {
    for (const name of [...Object.values(CATEGORY_ICONS), ...Object.values(TRADE_ICONS)]) expect(ICON_NAMES, name).toContain(name)
    for (const trade of TRADES) expect(TRADE_ICONS[trade], trade).toBeTruthy()
    // أصناف الكاتالوج المزروعة في الترحيلات
    for (const code of ['peinture', 'revetement-sol', 'faience', 'portes', 'fenetres', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin']) expect(CATEGORY_ICONS[code], code).toBeTruthy()
  })
})

describe('الشاشات: العمود، «موثّق»، والزرّان', () => {
  const choix = read('app/[locale]/choix/choix-view.tsx')
  const article = read('app/[locale]/choix/[ref]/page.tsx')
  const quote = read('app/[locale]/choix/[ref]/devis/quote-view.tsx')
  const directory = read('app/[locale]/partenaires/partenaires-view.tsx')
  const action = read('lib/actions/quotes.ts')

  it('الكاتالوج (choix.html) والدليل (partenaires.html) كيما التصميم: الأصناف مرّة وحدة في الصفحة، والفلاتر المختارة (السرعة 11)', () => {
    // الدليل = partenaires.html (07/12/2026): عمود «الأصناف» مرّة وحدة، الفلاتر المختارة، والصنف في العنوان (?metier=)
    const dir = read('components/ds/partenaires/PartnersDirectory.tsx')
    expect(directory).toContain('<PartnersDirectory')
    expect(dir.match(/<aside className="pp-cats"/g)).toHaveLength(1)
    expect(dir).toContain('id="active-filters"')
    expect(dir).toContain('metier: F.metier')
    expect(dir).toContain('const href = listHref(path, state)')
    // الكاتالوج = choix.html (07/12/2026): البحث والولاية نموذج GET فوق، الأصناف روابط بإيكوناتها، والترشيح يتنحّى بنقرة
    expect(choix).toContain('<form className="ch-search" role="search" action={path} method="get"')
    expect(choix).toContain('href={`${listHref(path, state, { categorie: x.code })}#contenu`}')
    expect(choix).toContain('id="active-filters"')
    expect(choix).not.toContain('<details')
    // الجافاسكريبت في الكاتالوج: حبّة الترتيب و«مشروعي» برك — الفرز والصفحات روابط من الخادم
    const client = read('components/ds/choix/ChoixClient.tsx')
    expect(client.match(/export function \w+/g)).toEqual(['export function SortBar', 'export function Tray'])
    expect(client).not.toContain('router')
    // الترشيح في العنوان: نموذج GET وروابط، بلا جافاسكريبت
    const filters = read('components/CatalogueFilters.tsx')
    expect(filters).toContain('<form method="get" action={path}')
    expect(filters).not.toContain("'use client'")
  })

  it('«موثّق» بوليان من الخادم: لا تاريخ التثبّت ولا من تثبّت', () => {
    const queries = read('lib/choice-queries.ts')
    expect(queries).toContain('verified: !!r.coordinates_verified_at')
    for (const page of [choix, article, directory, read('app/[locale]/partenaires/[ref]/page.tsx')]) expect(page).not.toContain('coordinates_verified')
    expect(ar.cat.verified).toBe('موثّق')
  })

  it('لا تليفون الشريك في الكاتالوج: «زيد لمشروعي» و«اطلب ديفي من الشركة»', () => {
    for (const page of [choix, article, quote]) expect(page, 'tel:').not.toContain('tel:')
    // الكاتالوج وصفحة القطعة ما يقراوش حتى رقم؛ شاشة الديفي ما تكتب كان رقم صاحب الطلب، مخبّي
    for (const page of [choix, article]) expect(page).not.toMatch(/\.phone\b/)
    expect(quote).toContain('ltr(maskPhone(lead.phone))')
    expect(quote.match(/lead\.phone/g)).toHaveLength(1)
    expect(ar.cat.add).toBe('زيد لمشروعي')
    // الديفي مباشرة للشركة (04/12/2026)
    expect(ar.cat.quote).toBe('اطلب ديفي من الشركة')
    // صفحة القطعة = «شوف القطعة» متاع catalogue.html (07/12/2026): الزرّ الأبيض جنب «زيد لمشروعي»
    expect(article).toContain('<Link className="ch-sbtn ch-sbtn--w" id="article-quote" href={`${here}/devis`}>')
    expect(article).toContain('{k.proposedBy}')
    expect(article).toContain('id="article-neighbours"')
  })

  it('«اطلب ديفي»: بلا حساب، محروس، يوصل للفريق على شركة القطعة — والنتيجة فوق بملخّص بلا رقم كامل', () => {
    // القطعة لازم تكون ظاهرة للعموم؛ خانة الروبوتات والحدّ بالساعة قبل أيّ كتابة
    expect(action.indexOf("from('choice_catalogue')")).toBeLessThan(action.indexOf('.insert({'))
    expect(action.indexOf("str(form, 'company_url') !== ''")).toBeLessThan(action.indexOf('.insert({'))
    expect(action.indexOf('QUOTES_PER_HOUR) redirect(')).toBeLessThan(action.indexOf('.insert({'))
    expect(action).toContain("kind: 'contact'")
    expect(action).toContain('article_id: article.article_id')
    // لا اسم ولا رقم في العنوان: معرّف الطلب وحدو
    expect(action).toContain('redirect(`${page}?demande=${lead.id}`)')
    expect(quote).toContain("const maskPhone = (phone: string): string => (/^\\d{8}$/.test(phone) ? `${phone.slice(0, 2)} ••• ${phone.slice(5)}` : '•••')")
    expect(quote).toContain('id="quote-result"')
    expect(quote.indexOf('id="quote-result"')).toBeLessThan(quote.indexOf('id="quote-recap"'))
  })

  it('الكلمات بالعربي والفرنسي، بنفس المفاتيح', () => {
    expect(Object.keys(fr.cat).sort()).toEqual(Object.keys(ar.cat).sort())
    for (const v of Object.values(ar.cat)) expect(v).toBeTruthy()
  })
})
