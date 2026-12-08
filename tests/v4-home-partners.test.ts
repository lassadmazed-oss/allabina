import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  HOME_PARTNERS_DESKTOP,
  HOME_PARTNERS_MIN,
  HOME_PARTNERS_PHONE,
  HOME_WALL_MAX,
  homePartnersLimit,
  partnerInitials,
  pickHomePartners,
  pickWallPartners,
  wallRows,
  type HomePartnerRow,
} from '@/lib/ds/home-partners'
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
    expect(HOME).toContain('{modelSettings.partners_count > 0 && <HomeShuraka locale={locale} t={t} cards={shuraka} wall={wall} />}')
  })
})

describe('الصفحة الأولى: «شركاؤنا» القسم الثاني، بطلب واحد', () => {
  it('بعد الواجهة طول، والشريط القديم تلمّ فيه', () => {
    expect(HOME.indexOf('<HomeHero ')).toBeLessThan(HOME.indexOf('<HomeShuraka '))
    expect(HOME.indexOf('<HomeShuraka ')).toBeLessThan(HOME.indexOf('<HomeLbinaDs '))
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
    expect(CARD).toMatch(/<div className="container">\s+\{\/\*[^*]*\*\/\}\s+<aside className="pn-banner" aria-labelledby="pn-banner-t" data-up>/)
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

describe('جدار الشعارات تحت البطاقات (صاحب المشروع 08/12/2026: «fill it with more logo data and add animations»)', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => row(`frn-${String(i + 1).padStart(4, '0')}`))

  it('كلّ شريك منشور، حتّى المجّاني بلا تصويرة؛ بلا «مثال»؛ بنفس الترتيب', () => {
    const rows = [
      row('frn-0001', { cover: null }),
      row('frn-0002', { company_name: 'بيت الأبواب (مثال)', featured: true }),
      row('frn-0003', { is_free: false, pack_sort: 2 }),
      row('frn-0004', { featured: true, is_free: false }),
    ]
    expect(refs(pickWallPartners(rows))).toEqual(['frn-0004', 'frn-0003', 'frn-0001'])
  })

  it('أقلّ من 3 ← بلا جدار؛ وفي حدود 48', () => {
    expect(pickWallPartners(many(2))).toEqual([])
    expect(pickWallPartners(many(3))).toHaveLength(3)
    expect(pickWallPartners(many(60))).toHaveLength(HOME_WALL_MAX)
    expect(HOME_WALL_MAX).toBe(48)
  })

  it('من 10 وفوق: صفّين مختلفين واحد بواحد؛ تحت 10: الثاني يعاود الأوّل بالمقلوب (echo)', () => {
    const ten = wallRows(many(10))
    expect(ten.echo).toBe(false)
    expect(refs(ten.rows[0])).toEqual(['frn-0001', 'frn-0003', 'frn-0005', 'frn-0007', 'frn-0009'])
    expect(refs(ten.rows[1])).toEqual(['frn-0002', 'frn-0004', 'frn-0006', 'frn-0008', 'frn-0010'])
    const seven = wallRows(many(7))
    expect(seven.echo).toBe(true)
    expect(refs(seven.rows[1])).toEqual(refs(seven.rows[0]).reverse())
  })

  it('بلا شعار ← حروف الاسم: حرف بالعربي، زوز باللاتيني، بلا «مكتب» و«ال» و«(تجربة)»', () => {
    expect(partnerInitials('مكتب العمارة المتوسّطية (تجربة)')).toBe('ع')
    expect(partnerInitials('بنك السكن الأهلي')).toBe('ب')
    expect(partnerInitials('Bureau Dar Architecture (test)')).toBe('DA')
    expect(partnerInitials("Bureau L'Équerre")).toBe('É')
    expect(partnerInitials('Fatiska')).toBe('F')
  })

  it('الصفحة: نفس الدليل، والجدار بين البطاقات و«عندك شركة؟»', () => {
    expect(HOME).toContain('const wall: WallChip[] = pickWallPartners(directory).map((x) => ({')
    expect(CARD).toMatch(/<\/ul>\s+<\/div>\s+\{wall\.length > 0 && <PartnerWall locale=\{locale\} t=\{t\} wall=\{wall\} \/>\}\s+<div className="container">/)
  })

  it('صفّين يدورو كلّ واحد في اتّجاه (runtime.ts [data-loop])، كلّ شعار ← صفحة الشريك، والصفّ اللي يعاود مخبّي', () => {
    expect(CARD).toContain('<div className="pn-wall" data-reveal>')
    expect(CARD).toContain(`<div className="pn-wall-track" data-loop={r === 0 ? '30' : '24'} data-dir={r === 0 ? '1' : '-1'}>`)
    expect(CARD).toContain("className={`pn-chip${c.featured ? ' pn-chip--star' : ''}`}")
    expect(CARD.match(/href=\{to\(`\/partenaires\/\$\{partnerSlug\(c\.ref\)\}`\)\}/g)).toHaveLength(2)
    expect(CARD).toContain('aria-hidden={copy || undefined}')
    expect(CARD).toContain('tabIndex={copy ? -1 : undefined}')
    expect(CARD).toContain('{partnerInitials(c.name)}')
    // الشعار بعرضو وطولو: الصفحة ما تتحرّكش كي يتحمّل
    expect(CARD).toContain('<img src={sizedFile(c.logo, 160)} width={56} height={56} alt="" loading="lazy" decoding="async" />')
    expect(read('lib/ds/runtime.ts')).toContain("const loops = $$('[data-loop]')")
  })

  it('CSS: طول ثابت، الدخول بـtranslate (موش transform متاع runtime)، وبلا حركة ← يتسكرول باليد بلا النسخ', () => {
    expect(CSS).toContain('height: 76px;')
    expect(CSS).toContain('.anim-ready :where(.ds) .pn-wall:not(.is-in) .pn-wall-row--a .pn-wall-track { opacity: 0; translate: 140px 0; }')
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s+:where\(\.ds\) \.pn-wall-row \{ overflow-x: auto;/)
    expect(CSS).toContain(":where(.ds) .pn-wall-row--echo, :where(.ds) .pn-wall-track > [aria-hidden='true'] { display: none; }")
    expect(CSS).toContain(':where(.ds) .pn-wall-track { transform: none !important; }')
  })

  it('بذرة التجربة: القاعدة المحلّية وحدها، بلا طريقة للتجاوز، أسماء «(تجربة)»', () => {
    const seed = read('scripts/seed-partners-wall.mjs')
    expect(seed).toContain("if (host !== '127.0.0.1' && host !== 'localhost') {")
    expect(seed).not.toMatch(/ALLOW_REMOTE|production/)
    expect(seed).toContain("const MARK = '(تجربة)'")
    expect(seed).toContain("process.loadEnvFile('.env.local')")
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
