import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOME_PARTNERS_DESKTOP, HOME_PARTNERS_MIN, HOME_PARTNERS_PHONE, homePartnersLimit, pickHomePartners, type HomePartnerRow } from '@/lib/ds/home-partners'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أمر صاحب المشروع 07/12/2026 (E): «شركاؤنا» القسم الثاني في الصفحة الأولى، كيما #shuraka في index.html متاع التصميم.
 * شركاء حقيقيين برك (بلا «مثال»)، بترتيب /partenaires، 8 في الحاسوب و6 في التليفون، وأقلّ من 4 ← بطاقة «عندك شركة؟».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const CARD = read('components/ds/home/HomeShuraka.tsx')
const CSS = read('styles/ds/partners-home.css')
const HOME = read('app/[locale]/page.tsx')

type Row = HomePartnerRow & { cover: string | null }
const row = (ref: string, over: Partial<Row> = {}): Row => ({ supplier_id: ref, ref, company_name: `شركة ${ref}`, featured: false, is_free: true, pack_sort: 0, cover: `c-${ref}`, ...over })
const cover = (r: Row) => r.cover
const refs = (rows: { ref: string }[]) => rows.map((r) => r.ref)

describe('شكون يبان في «شركاؤنا»', () => {
  it('الشركات «مثال» ما تبانش', () => {
    const rows = [row('frn-0001', { company_name: 'مكتب الدار (مثال)' }), row('frn-0002')]
    expect(refs(pickHomePartners(rows, cover, 8))).toEqual(['frn-0002'])
  })

  it('المجّاني بلا تصويرة ما يبانش؛ المميّز واللي يخلّص يبان بلا تصويرة (الباك يوعد بشعارو بين الشركاء)', () => {
    const rows = [row('frn-0001', { cover: null }), row('frn-0002', { cover: null, is_free: false }), row('frn-0003', { cover: null, featured: true })]
    const picked = pickHomePartners(rows, cover, 8)
    expect(refs(picked)).toEqual(['frn-0003', 'frn-0002'])
    expect(picked.map((r) => r.photo)).toEqual([null, null])
  })

  it('الترتيب: المميّز، ثمّ اللي يخلّص (الباك الأعلى قبل)، ثمّ الأجدد (رقم المرجع الأكبر)', () => {
    const rows = [
      row('frn-0004'),
      row('frn-0012'),
      row('frn-0002', { is_free: false, pack_sort: 1 }),
      row('frn-0003', { is_free: false, pack_sort: 3 }),
      row('frn-0001', { featured: true, is_free: false }),
    ]
    expect(refs(pickHomePartners(rows, cover, 8))).toEqual(['frn-0001', 'frn-0003', 'frn-0002', 'frn-0012', 'frn-0004'])
  })

  it('is_free مجهول (null) يتحسب مجّاني', () => {
    const rows = [row('frn-0009', { is_free: null }), row('frn-0001', { is_free: false })]
    expect(refs(pickHomePartners(rows, cover, 8))).toEqual(['frn-0001', 'frn-0009'])
  })

  it('العدد: متاع الإدارة في حدود 8؛ صفر = بلا قسم', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`frn-${String(i + 1).padStart(4, '0')}`))
    expect(pickHomePartners(rows, cover, homePartnersLimit(12))).toHaveLength(8)
    expect(pickHomePartners(rows, cover, homePartnersLimit(5))).toHaveLength(5)
    expect(pickHomePartners(rows, cover, homePartnersLimit(0))).toHaveLength(0)
    expect([HOME_PARTNERS_DESKTOP, HOME_PARTNERS_PHONE, HOME_PARTNERS_MIN]).toEqual([8, 6, 4])
    expect(HOME).toContain('{modelSettings.partners_count > 0 && <HomeShuraka locale={locale} t={t} cards={shuraka} />}')
  })
})

describe('الصفحة الأولى: «شركاؤنا» القسم الثاني، بطلب واحد', () => {
  it('بعد الواجهة طول، والشريط القديم تلمّ فيه', () => {
    expect(HOME.indexOf('<HomeHero ')).toBeLessThan(HOME.indexOf('<HomeShuraka '))
    expect(HOME.indexOf('<HomeShuraka ')).toBeLessThan(HOME.indexOf('<HomeProjects '))
    expect(HOME).not.toContain('HomePartnersDs')
    expect(read('components/ds/home/HomeBottom.tsx')).not.toContain('HomePartnersDs')
    expect(read('lib/ds/runtime.ts')).not.toContain('.pt-row')
  })

  it('الدليل المخبّي متاع /partenaires (طلب واحد)، والغلاف تصويرة الشريك ولّا قطعة من كتالوجو', () => {
    expect(HOME.match(/publicDirectory\(/g)).toHaveLength(1)
    expect(HOME).toContain('const id = x.cover ?? pieceCover.get(x.supplier_id)')
    expect(HOME).toContain('pickHomePartners(directory, coverOf, homePartnersLimit(modelSettings.partners_count))')
    expect(HOME).toContain('name: partnerIn(locale, x).company_name,')
  })
})

describe('البطاقة كيما التصميم (#shuraka)', () => {
  it('البطاقة ← صفحة الشريك؛ «كلّ الشركاء» ← /partenaires؛ «عندك شركة؟» ← /pro', () => {
    expect(CARD).toContain("href={to(`/partenaires/${partnerSlug(c.ref)}`)}")
    expect(CARD).toContain('<Link className="pn-all pn-all--solid" href={to(\'/partenaires\')}>')
    expect(CARD).toContain('<Link className="pn-card pn-card--join" href={to(\'/pro\')}>')
    // صاحب المشروع (08/12، عبر الوكيل 4): «عندك شركة؟» ولّى شريط في الآخر بزرّ ذهبي
    expect(CARD).toContain('<Link className="pn-banner-btn" href={to(\'/pro\')}>')
  })

  it('المميّز: إطار أصفر و«شريك مميّز»؛ بلا شارة «مثال»', () => {
    expect(CARD).toContain("className={`pn-card${c.featured ? ' pn-card--star' : ''}`}")
    expect(CARD).toContain('{c.featured && <span className="pn-flag">{x.featured}</span>}')
    expect(CSS).toContain(':where(.ds) .pn-card--star')
    expect(CARD).not.toContain('pn-ex')
    expect(CSS).not.toMatch(/\.pn-ex\s*[{,]/)
  })

  it('أقلّ من 4 ← بطاقة «عندك شركة؟» مع الحقيقيين؛ والشريط في الآخر ديما', () => {
    expect(CARD).toContain('const few = cards.length < HOME_PARTNERS_MIN')
    expect(CARD).toMatch(/\{few && \(\s*<li data-up[^>]*>\s*<Link className="pn-card pn-card--join"/)
    expect(CARD).not.toContain('pn-foot')
    expect(CARD).toMatch(/<\/ul>\s+\{\/\*[^*]*\*\/\}\s+<aside className="pn-banner" aria-labelledby="pn-banner-t" data-up>/)
  })

  it('أربعة في السطر في الحاسوب، زوز في التليفون؛ السابع والثامن يتخبّاو في التليفون', () => {
    expect(CSS).toContain(':where(.ds) .pn-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }')
    expect(CSS).toContain(':where(.ds) .pn-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }')
    expect(CSS).toContain(':where(.ds) .pn-more { display: none; }')
    expect(CARD).toContain("className={i >= HOME_PARTNERS_PHONE ? 'pn-more' : undefined}")
  })

  it('التصويرة من /api/files بعرض البطاقة الحقيقي؛ بلا تصويرة ← أيقونة المهنة', () => {
    expect(CARD).toContain("<img {...fileImage(c.photo, 'card', SHURAKA_SIZES)} width={640} height={480} alt=\"\" loading=\"lazy\" decoding=\"async\" />")
    expect(CARD).toContain("export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'")
    expect(CARD).toContain('<Ic3d name={metierIcon(c.trade)} size={72} />')
    expect(CSS).toContain(':where(.ds) .pn-ph--icon { display: grid; place-items: center; }')
  })

  it('كلّ قاعدة تحت .ds (ما تمسّش صفحات أخرى)', () => {
    for (const line of CSS.split('\n')) {
      if (/^\s*[.#a-z][^{]*\{/.test(line) && !line.trim().startsWith('@')) expect(line, line).toContain(':where(.ds)')
    }
  })
})

describe('الكلام: عربي وفرنسي، نفس المفاتيح', () => {
  it('كلام التصميم، والفرنسية كيما طلب المدير', () => {
    expect(Object.keys(fr.v4public.home)).toEqual(Object.keys(ar.v4public.home))
    expect(ar.v4public.home).toMatchObject({ kicker: 'اللي يبنيو معانا', title: 'شركاؤنا', all: 'كلّ الشركاء', featured: 'شريك مميّز', join: 'عندك شركة؟ اعرضها معانا' })
    expect(fr.v4public.home).toMatchObject({
      kicker: 'Ils construisent avec nous',
      title: 'Nos partenaires',
      all: 'Tous les partenaires',
      featured: 'Partenaire vedette',
      join: 'Vous avez une entreprise ? Présentez-la avec nous',
    })
  })
})
