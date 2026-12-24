import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { v4publicAr, v4publicFr } from '@/lib/i18n/v4/public'
import { TRADES } from '@/lib/partners'
import { PARTNER_FAMILIES, familyOf, groupOf } from '@/lib/shuraka'

/**
 * «شركاؤنا» (/partenaires، صاحب المشروع 09/12/2026: «you summed up everything, I don't like that. I want you to separate
 * the partners: the architects, the …, different sections, or like our partners, some of the work of our partners»).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/partenaires/page.tsx')
const VIEW = read('app/[locale]/partenaires/families-view.tsx')
const CSS = read('styles/v4/partners-families.css')

describe('«شركاؤنا» بالعائلات (صاحب المشروع 09/12)', () => {
  it('أربع عائلات فوق المجموعات: المعماريين، موادّ وتشطيب، صنايعية وورشات، تمويل — كلّ صنعة في وحدة برك', () => {
    expect([...PARTNER_FAMILIES]).toEqual(['architectes', 'materiaux', 'ateliers', 'financement'])
    for (const trade of TRADES) {
      const family = familyOf(trade)
      expect(PARTNER_FAMILIES, trade).toContain(family)
      // المعماريين والتمويل = المجموعات متاع الفرز؛ المزوّدين يتقسمو على زوز
      expect(family === 'architectes', trade).toBe(groupOf(trade) === 'architectes')
      expect(family === 'financement', trade).toBe(groupOf(trade) === 'banques')
    }
    for (const t of ['menuiserie', 'aluminium', 'vitrerie', 'cuisine', 'jardin', 'fer'] as const) expect(familyOf(t), t).toBe('ateliers')
    for (const t of ['materiaux', 'revetement', 'peinture', 'sanitaire', 'eclairage', 'mobilier', 'beton', 'ciment'] as const) expect(familyOf(t), t).toBe('materiaux')
  })

  it('الكلام بالعربي والفرنسي، بنفس المفاتيح', () => {
    const ar = v4publicAr.partnersPage
    const fr = v4publicFr.partnersPage
    expect(ar.families).toEqual({ architectes: 'المعماريين', materiaux: 'موادّ وتشطيب', ateliers: 'صنايعية وورشات', financement: 'تمويل' })
    expect(Object.keys(fr.families)).toEqual(Object.keys(ar.families))
    expect(Object.keys(fr.familyLines)).toEqual(Object.keys(ar.familyLines))
    expect(ar.work).toBe('من خدمة شركائنا')
    expect(ar.sort).toBe('فرز')
    for (const s of [ar.seeAll, fr.seeAll]) expect(s).toContain('{n}')
  })

  it('/partenaires بلا فرز = العائلات، مخبّية وبلا جلسة؛ الدليل بالفرز والخريطة كيف قبل، بزرّ «فرز»', () => {
    expect(PAGE).toContain('export const revalidate = 300')
    expect(PAGE).toContain('<FamiliesView locale={toLocale((await params).locale)} />')
    for (const src of [PAGE, VIEW]) expect(src).not.toMatch(/getSession|next\/headers|cookies\(\)/)
    expect(VIEW).toContain('<PublicHeader locale={locale} t={t} path="/partenaires" overlay solid />')
    expect(VIEW).toContain("<Link className=\"pf-sort\" href={to('/partenaires/filtre')} title={w.sortHint}>")
    expect(read('app/[locale]/partenaires/filtre/page.tsx')).toContain('<PartnersView locale={toLocale(locale)} sp={sp} session={session} />')
    expect(read('app/[locale]/partenaires/f/[key]/page.tsx')).toContain('<PartnersView locale={toLocale(locale)} sp={sp as PartnersQuery} />')
  })

  it('الرأس، أزرار العائلات (تنزل في نفس الصفحة)، «من خدمة شركائنا»، قسم لكلّ عائلة، و«عندك شركة؟» في الآخر', () => {
    const order = ['<section className="pp-hero pf-hero"', '<nav className="pf-chips"', '<section className="pf-work"', '<section key={f} className="pf-fam"', '<section className="pf-join"'].map((s) => VIEW.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(VIEW).toContain('{x.title}')
    expect(VIEW).toContain('href={`#famille-${f}`}')
    expect(VIEW).toContain('id={`famille-${f}`}')
    // العائلة الفارغة ما تبانش
    expect(VIEW).toContain('.filter((g) => g.list.length > 0)')
    expect(VIEW).toContain('<h2 id="pn-banner-t">{x.join}</h2>')
    expect(CSS).toContain(':where(.ds) section.pf-fam[id] { scroll-margin-top: 56px; }')
    expect(CSS).toContain('  :where(.ds) section.pf-fam[id] { scroll-margin-top: -24px; }')
  })

  it('كلّ شريك مرّة وحدة: في قسم عائلتو برك، المميّز في الأوّل بـ«شريك مميّز»؛ 8 و«شوف الـN الكلّ» رابط للدليل (موش يرسم الباقي في الـHTML — #6)', () => {
    expect(VIEW).toContain('list: cards.filter((c) => c.family === f).sort(byRank)')
    // «شريك اللَّبنة» (24/12/2026) قبل المميّز: tests/sharik-labina.test.ts
    expect(VIEW).toContain('const rank = (c: Card): number => (c.top ? 0 : 4) + (c.featured ? 0 : 2) + (c.example ? 1 : 0)')
    expect(VIEW).toContain('{c.featured && !c.top && <span className="pn-flag">{featured}</span>}')
    expect(VIEW).toContain('export const FAMILY_FIRST = 8')
    // الباقي رابط للدليل الكامل، موش <details> يرسم كلّ البطاقات في الـHTML (وزن الصفحة)
    expect(VIEW).not.toContain('<details className="pf-more">')
    expect(VIEW).toContain('<div className="pf-more">')
    expect(VIEW).toContain('href={to(`/partenaires/filtre?groupe=${FAMILY_GROUP[f]}`)}')
    expect(VIEW).toContain("{w.seeAll.replace('{n}', String(list.length))}")
    // العائلة → مجموعة الدليل: المعماريون والتمويل مجموعتهم، والمزوّدان ← مجموعة المزوّدين
    expect(VIEW).toContain("const FAMILY_GROUP: Record<PartnerFamily, string> = { architectes: 'architectes', materiaux: 'fournisseurs', ateliers: 'fournisseurs', financement: 'banques' }")
    // الباقي ما يترسمش في هذي الصفحة: ما فمّاش slice(FAMILY_FIRST) ثانية (8 برك)
    expect(VIEW).not.toContain('list.slice(FAMILY_FIRST)')
    // 2 في السطر في التليفون، 4 في الكمبيوتر: نفس الشبكة متاع «شركاؤنا» في الصفحة الأولى
    expect(VIEW).toContain('<ul className="pn-grid">')
    expect(read('styles/ds/partners-home.css')).toContain(':where(.ds) .pn-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }')
  })

  it('الشريط: تصاور حقيقية برك (بلا «مثال» وبلا أيقونة)، تصويرة غير اللي على البطاقة كي تكون، بالاسم والصنعة ← صفحة الشريك', () => {
    expect(VIEW).toContain('if (!example && photo) {')
    expect(VIEW).toContain('shots[i] = { card, src: work.find((s) => s !== photo) ?? photo }')
    expect(VIEW).toContain('<Link className="pf-shot" href={to(`/partenaires/${card.slug}`)}>')
    expect(VIEW).toContain('<b dir="auto">{card.name}</b>')
    expect(VIEW).toContain('<small>{card.tradeName}</small>')
    expect(VIEW).toContain('{strip.length > 0 && (')
    expect(read('lib/public-cache.ts')).toContain("const galleryRows = kept('gallery-heads'")
  })

  it('بلا تصويرة ← تصويرة عائلتو (موش رمادي فارغ)، بلا شعار ← أيقونة صنعتو (المنسّق 10/12: «the financing card shows an empty grey photo»)', () => {
    expect(VIEW).toContain('<img src={FAMILY_ART[c.family]} width={480} height={320} alt="" loading="lazy" decoding="async" />')
    expect(VIEW).toContain("<span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>")
    expect(VIEW).not.toContain('pn-ph--icon')
    const css = read('styles/ds/partners-home.css')
    expect(css).toContain(':where(.ds) .pn-ph--art img { filter: saturate(.8); opacity: .9; }')
    expect(css).toContain(':where(.ds) .pn-logo.pn-logo--trade img { width: 66%; height: 66%; object-fit: contain; }')
  })

  it('الـCSS: كلّ قاعدة تحت :where(.ds)', () => {
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, '')
      .split('}')
      .map((block) => block.split('{')[0].trim())
      .filter((sel) => sel && !sel.startsWith('@'))
    expect(selectors.length).toBeGreaterThan(20)
    for (const sel of selectors) for (const part of sel.split(',')) expect(part.trim(), part).toMatch(/^:where\(\.ds\) /)
  })
})
