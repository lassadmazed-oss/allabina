import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fits, type DirRow, type DirState } from '@/components/ds/partenaires/filter'
import { METIER_ICONS, metierIcon, metierOrder } from '@/components/ds/partenaires/metiers'
import { TRADES } from '@/lib/partners'

/**
 * «شركاء اللَّبنة» = partenaires.html متاع التصميم (07/12/2026، الدفعة 2، «use every design I made exactly… a full
 * remake»): نفس الأقسام والكلاسات والحركة (partenaires.js)، بالمعطيات الحقيقية من الدليل، والصفحة مخبّية.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const VIEW = read('app/[locale]/partenaires/partenaires-view.tsx')
const DIR = read('components/ds/partenaires/PartnersDirectory.tsx')
const CSS = read('styles/ds-b2/partenaires.css')

describe('«شركاء اللَّبنة» كيما التصميم', () => {
  it('الغلاف والـCSS متاع التصميم، والأقسام بترتيبها: الواجهة، الأصناف والبطاقات، «عندك منتَج؟»', () => {
    expect(VIEW).toContain('<div className="ds ds-c-partenaires">')
    expect(VIEW).toContain("import '@/styles/ds/partenaires.css'")
    expect(VIEW).toContain("import '@/styles/ds-b2/partenaires.css'")
    expect(VIEW).toContain('<main id="main" className="pp">')
    expect(VIEW).toContain('<PublicHeader locale={locale} t={t} session={session} path="/partenaires" overlay solid />')
    const order = ['<section className="pp-hero"', '<section className="pp-body"'].map((s) => DIR.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order[0]).toBeLessThan(order[1])
    expect(VIEW.indexOf('<PartnersDirectory')).toBeLessThan(VIEW.indexOf('<section className="pp-join"'))
    // الواجهة: الشارة، العنوان بالخطّ الذهبي، التبويبات بالكبسولة، البحث والولاية
    for (const s of ['className="pt-chip"', 'className="pt-swoosh"', 'className="pt-spark"', 'className="pt-lead"']) expect(VIEW).toContain(s)
    for (const s of ['className="pp-tabs" id="partner-groups"', 'className="pp-tabs-pill"', 'className="pp-search"', 'className="pp-q"', 'className="pp-w"', 'className="pp-go"'])
      expect(DIR).toContain(s)
    // العمود والبطاقة
    for (const s of ['className="pp-cat pp-cat-all"', '<details className="pp-zero"', 'className="pp-count"', 'id="active-filters"', 'className="pp-list"', 'className="pp-empty"', 'className="pp-pager"'])
      expect(DIR).toContain(s)
    for (const s of ['className="pc-cover"', 'className="pc-cat"', 'className="pc-star"', 'className="pc-logo"', 'className="pc-n"', 'className="pc-word"', 'className="pc-name"', 'className="pc-desc"', 'className="pc-city"', 'className="pc-go"'])
      expect(DIR).toContain(s)
  })

  it('صفحة مخبّية: بلا جلسة ولا كوكيز ولا عنوان في الخادم؛ الفروز المخبّية والبحث بالكلام كيف قبل', () => {
    const page = read('app/[locale]/partenaires/page.tsx')
    expect(page).toContain('export const revalidate = 300')
    // بلا فرز: «شركاؤنا» بالعائلات (صاحب المشروع 09/12/2026، tests/partenaires-familles.test.ts)؛ الدليل في توائمها
    expect(page).toContain('<FamiliesView locale={toLocale((await params).locale)} />')
    for (const src of [page, VIEW, DIR]) expect(src).not.toMatch(/getSession|next\/headers|cookies\(\)/)
    const f = read('app/[locale]/partenaires/f/[key]/page.tsx')
    expect(f).toContain('export function generateStaticParams()')
    expect(f).toContain("const sp = readFilterKey('partenaires', key)")
    expect(read('app/[locale]/partenaires/filtre/page.tsx')).toContain('getSession()')
    expect(read('lib/filter-key.ts')).toContain("partenaires: ['groupe', 'metier', 'zone', 'avantage', 'vedette', 'p'],")
  })

  it('الفرز في المتصفّح، والعنوان يتبدّل معاه (نفس العنوان = نفس الصفحة المخبّية)', () => {
    expect(DIR).toContain("import { fits, type DirRow, type DirState } from '@/components/ds/partenaires/filter'")
    expect(DIR).toContain("'use client'")
    expect(DIR).toContain("avantage: F.avantage ? '1' : '', vedette: F.vedette ? '1' : ''")
    expect(DIR).toContain('const href = listHref(path, state)')
    expect(DIR).toContain("window.history.replaceState(window.history.state, '', href + window.location.hash)")
    // «شوف أكثر» رابط حقيقي (?p=) — بلا جافاسكريبت يخدم زادة
    expect(DIR).toContain("href={`${listHref(path, state, { p: String(Math.ceil(n / PAGE) + 1) })}`} onClick={more}")
    expect(DIR).toContain('<form className="pp-search" role="search" method="get" action={path}')
  })

  it('المعطيات الحقيقية: الدليل والفروع والكاتالوج والتصاميم — موش partners-data.js', () => {
    expect(VIEW).toContain('publicDirectory(undefined, undefined, undefined), publicGovernorates()')
    for (const s of ['publicPartnerMeta(ids)', 'publicBranchZones(', 'publicCatalogueCounts(ids)', 'publicDesignCounts(', 'publicCatalogue(undefined, undefined)']) expect(VIEW).toContain(s)
    for (const src of [VIEW, DIR]) {
      expect(src).not.toMatch(/from '[^']*partners-data/)
      expect(src).not.toContain('ALB_PARTNERS')
      expect(src).not.toContain("from('suppliers')")
    }
    // البطاقة كاملة رابط لصفحة الشركة
    expect(VIEW).toContain('slug: partnerSlug(x.ref),')
    expect(DIR).toContain('const href = `${path}/${p.slug}`')
    // الصور من /api/files بالقياس، بعد الشاشة الأولى تتحمّل وقت تلزم
    expect(DIR).toContain('srcSet={`${SIZE(p.cover, 320)} 320w, ${SIZE(p.cover, 640)} 640w`}')
    expect(DIR.match(/loading="lazy"/g)?.length).toBe(2)
  })

  it('«مثال» تقعد على الشركات المثال، والاسم الحقيقي اللاتيني يتكتب كلمة كبيرة (pc-word)', () => {
    expect(VIEW).toContain('example: isExampleName(x.company_name)')
    expect(VIEW).toContain('word: x.example ? null : latinWord(name),')
    expect(DIR).toContain("{p.example && <span className=\"pc-ex\">{locale === 'fr' ? 'Exemple' : 'مثال'}</span>}")
  })

  it('زدنا اللي كان في الصفحة القديمة: الامتياز، المميّزون، «موثّق»، الفروع، المجموعات الأخرى، والخريطة', () => {
    expect(DIR).toContain('id="f-avantage"')
    expect(DIR).toContain('id="f-vedette"')
    expect(DIR).toContain('className="ds-pc-ok"')
    expect(DIR).toContain('className="ds-pc-perk"')
    expect(DIR).toContain('`${w.branchIn} ${zoneName(F.zone)}`')
    expect(DIR).toContain('<PartnersMap pins={pins} mode="directory"')
    expect(VIEW).toContain('PARTNER_GROUPS.filter((g) => g === group || everyone.some((x) => groupOf(x.trade) === g))')
  })

  it('الفرنسي بالمرايا، و44 px للصبع', () => {
    expect(VIEW).toContain('const L = pick(locale)')
    expect(CSS).toContain("[dir='ltr'] :where(.ds-c-partenaires) .pc-cat { right: auto; left: 10px; }")
    expect(CSS).toMatch(/@media \(pointer: coarse\) \{[^}]*min-height: 44px;/)
    // كلّ قاعدة زايدة محصورة في الصفحة
    for (const line of CSS.split('\n').filter((l) => /^[^\s/@}*].*\{/.test(l))) expect(line, line).toContain(':where(.ds-c-partenaires)')
  })
})

describe('الأصناف: ترتيب التصميم وأيقوناتو', () => {
  it('كلّ صنف عندو أيقونة ثلاثية الأبعاد موجودة، و«مزوّد» و«صنف آخر» في الآخر', () => {
    for (const trade of TRADES) {
      const ic = metierIcon(trade)
      expect(existsSync(`public/ds/icons/ai/${ic}.webp`), `${trade} → ${ic}`).toBe(true)
    }
    expect(METIER_ICONS.map(([x]) => x).sort()).toEqual([...TRADES].sort())
    expect(METIER_ICONS.at(-2)?.[0]).toBe('fournisseur')
    expect(METIER_ICONS.at(-1)?.[0]).toBe('autre')
    expect(metierOrder('architecteinterieur')).toBe(0)
    expect(metierOrder('ما-ثمّاش')).toBe(METIER_ICONS.length)
    expect(metierIcon('ما-ثمّاش')).toBe('handshake')
  })
})

describe('fits: نفس match() متاع partenaires.js', () => {
  const row = (over: Partial<DirRow>): DirRow => ({
    id: '1', slug: 'frn-0001', name: 'X', word: null, example: false, trade: 'revetement', group: 'fournisseurs', zones: ['11'], hq: '11', city: 'تونس',
    cover: null, logo: null, line: '', count: 0, kind: '', featured: false, top: false, verified: false, perk: null, hay: 'رخام جليز', pin: null, ...over,
  })
  const none: DirState = { groupe: '', metier: '', zone: '', q: '', avantage: false, vedette: false }

  it('المجموعة، الصنف، الولاية (حتّى ولاية فرع)، الامتياز، المميّز، والكلمات الكلّ', () => {
    expect(fits(row({}), none, [])).toBe(true)
    expect(fits(row({}), { ...none, groupe: 'architectes' }, [])).toBe(false)
    expect(fits(row({}), { ...none, metier: 'peinture' }, [])).toBe(false)
    // أعداد الأصناف: الصنف المختار ما يتحسبش
    expect(fits(row({}), { ...none, metier: 'peinture' }, [], true)).toBe(true)
    expect(fits(row({ zones: ['11', '51'] }), { ...none, zone: '51' }, [])).toBe(true)
    expect(fits(row({}), { ...none, zone: '51' }, [])).toBe(false)
    expect(fits(row({}), { ...none, avantage: true }, [])).toBe(false)
    expect(fits(row({ perk: '-10 %' }), { ...none, avantage: true }, [])).toBe(true)
    expect(fits(row({}), { ...none, vedette: true }, [])).toBe(false)
    expect(fits(row({ featured: true }), { ...none, vedette: true }, [])).toBe(true)
    expect(fits(row({}), none, ['رخام'])).toBe(true)
    expect(fits(row({}), none, ['رخام', 'باب'])).toBe(false)
  })
})
