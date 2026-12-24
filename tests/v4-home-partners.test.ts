import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HOME_FAMILY_ROW, HOME_PARTNERS_DESKTOP, HOME_PARTNERS_MIN, HOME_WORK_MAX, HOME_WORK_MIN, homePartnersLimit, pickHomeFamilies, pickHomeWork, type HomePartnerRow } from '@/lib/ds/home-partners'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * أمر صاحب المشروع 07/12/2026 (E): «شركاؤنا» القسم الثاني في الصفحة الأولى، كيما #shuraka في index.html متاع التصميم.
 * شركاء حقيقيين برك (بلا «مثال»)، بترتيب /partenaires، 8 في الحاسوب، وأقلّ من 4 ← بطاقة «عندك شركة؟».
 * 10/12/2026 (صاحب المشروع، عبر المنسّق: «the separation I told you about, I want it in the LANDING page first»): بالعائلات،
 * زرّ لكلّ عائلة يبدّل في بلاصتو، 4 في التليفون، «شوف الكلّ (N)»، شريط «من خدمة شركائنا»، وجدار الشعارات تنحّى.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const CARD = read('components/ds/home/HomeShuraka.tsx')
const CSS = read('styles/ds/partners-home.css')
const FAM_CSS = read('styles/v4/home-families.css')
const HOME = read('app/[locale]/page.tsx')

type Row = HomePartnerRow & { cover: string | null }
const row = (ref: string, over: Partial<Row> = {}): Row => ({ supplier_id: ref, ref, company_name: `شركة ${ref}`, trade: 'materiaux', featured: false, is_free: true, pack_sort: 0, cover: `c-${ref}`, ...over })
const cover = (r: Row) => r.cover
const refs = (rows: { ref: string }[]) => rows.map((r) => r.ref)
/** عائلة وحدة (موادّ) */
const pick = (rows: Row[], limit = 8) => pickHomeFamilies(rows, cover, limit)[0]?.cards ?? []

describe('شكون يبان في «شركاؤنا»', () => {
  it('الشركات «مثال» ما تبانش (لكن تتحسب في «شوف الكلّ»: قسمها في /partenaires فيه «مثال»)', () => {
    const rows = [row('frn-0001', { company_name: 'مكتب الدار (مثال)' }), row('frn-0002')]
    const [f] = pickHomeFamilies(rows, cover, 8)
    expect(refs(f.cards)).toEqual(['frn-0002'])
    expect([f.count, f.total]).toEqual([1, 2])
  })

  it('كلّ شريك حقيقي يبان، حتّى المجّاني بلا تصويرة (بتصويرة عائلتو) — بعد اللي عندهم تصويرة', () => {
    const rows = [row('frn-0001', { cover: null }), row('frn-0002', { cover: null, is_free: false }), row('frn-0003', { cover: null, featured: true }), row('frn-0004')]
    const picked = pick(rows)
    expect(refs(picked)).toEqual(['frn-0003', 'frn-0002', 'frn-0004', 'frn-0001'])
    expect(picked.map((r) => r.photo)).toEqual([null, null, 'c-frn-0004', null])
  })

  it('الترتيب: المميّز، ثمّ اللي يخلّص (الباك الأعلى قبل)، ثمّ اللي عندو تصويرة، ثمّ الأجدد (رقم المرجع الأكبر)', () => {
    const rows = [
      row('frn-0004'),
      row('frn-0012'),
      row('frn-0013', { cover: null }),
      row('frn-0002', { is_free: false, pack_sort: 1 }),
      row('frn-0003', { is_free: false, pack_sort: 3 }),
      row('frn-0001', { featured: true, is_free: false }),
    ]
    expect(refs(pick(rows))).toEqual(['frn-0001', 'frn-0003', 'frn-0002', 'frn-0012', 'frn-0004', 'frn-0013'])
  })

  it('is_free مجهول (null) يتحسب مجّاني', () => {
    const rows = [row('frn-0009', { is_free: null }), row('frn-0001', { is_free: false })]
    expect(refs(pick(rows))).toEqual(['frn-0001', 'frn-0009'])
  })

  it('العدد: متاع الإدارة في حدود 8 في كلّ عائلة، 4 في التليفون؛ صفر = بلا قسم', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`frn-${String(i + 1).padStart(4, '0')}`))
    expect(pick(rows, homePartnersLimit(12))).toHaveLength(8)
    expect(pick(rows, homePartnersLimit(5))).toHaveLength(5)
    expect(pickHomeFamilies(rows, cover, homePartnersLimit(0))).toEqual([])
    expect(pickHomeFamilies(rows, cover, 8)[0]).toMatchObject({ family: 'materiaux', count: 12, total: 12 })
    expect([HOME_PARTNERS_DESKTOP, HOME_FAMILY_ROW, HOME_PARTNERS_MIN]).toEqual([8, 4, 3])
    expect(HOME).toContain('const show = modelSettings.partners_count > 0')
    expect(HOME).toContain('{show && families.length > 0 && <HomeShuraka locale={locale} t={t} families={families} work={work} />}')
  })
})

describe('العائلات (صاحب المشروع 10/12/2026: «separate the partners»)', () => {
  it('بالترتيب: المعماريين، موادّ وتشطيب، صنايعية وورشات، تمويل؛ الفارغة (ولّا اللي فيها «مثال» برك) ما تبانش', () => {
    const rows = [
      row('frn-0001', { trade: 'banque' }),
      row('frn-0002', { trade: 'menuiserie' }),
      row('frn-0003', { trade: 'architecte' }),
      row('frn-0004', { trade: 'peinture' }),
      row('frn-0005', { trade: 'aluminium', company_name: 'ألمنيوم (مثال)' }),
    ]
    const fams = pickHomeFamilies(rows, cover, 8)
    expect(fams.map((f) => [f.family, refs(f.cards)])).toEqual([
      ['architectes', ['frn-0003']],
      ['materiaux', ['frn-0004']],
      ['ateliers', ['frn-0002']],
      ['financement', ['frn-0001']],
    ])
    expect(fams.find((f) => f.family === 'ateliers')).toMatchObject({ count: 1, total: 2 })
    expect(pickHomeFamilies([row('frn-0009', { trade: 'architecte', company_name: 'مكتب (مثال)' })], cover, 8)).toEqual([])
  })

  it('كلّ شريك يبان مرّة وحدة في عائلة وحدة', () => {
    const rows = ['architecte', 'peinture', 'menuiserie', 'banque', 'cuisine', 'materiaux'].map((trade, i) => row(`frn-000${i + 1}`, { trade: trade as Row['trade'] }))
    const all = pickHomeFamilies(rows, cover, 8).flatMap((f) => refs(f.cards))
    expect(all.sort()).toEqual(refs(rows).sort())
  })

  it('قسم لكلّ عائلة واحد تحت الآخر (10/12: «HERE TRY TO SEPARATE SECTIONS»، بلا أزرار): العنوان بالأيقونة والعدد والسطر، و«شوف الكلّ (N)» ← قسمها في /partenaires', () => {
    expect(existsSync('components/ds/home/ShurakaTabs.tsx')).toBe(false)
    expect(CARD).not.toMatch(/role="tab|ShurakaTabs/)
    expect(CARD).toContain('<div key={f.key} className="pnf-fam" id={`shuraka-${f.key}`} data-animate>')
    expect(CARD).toContain('<Ic3d name={FAMILY_ICON[f.key]} size={34} />')
    expect(CARD).toContain("<span className=\"pnf-n num\" style={v({ '--nd': String(f.count).length })}>\n                    <span data-count={f.count}>{f.count}</span>")
    expect(CARD).toContain('<p>{w.familyLines[f.key]}</p>')
    expect(CARD).toContain('<SeeFamily href={to(`/partenaires#famille-${f.key}`)} text={x.familyAll} />')
    expect(CARD).toContain('<ul className="pn-grid pnf-row">')
    expect(HOME).toContain('pickHomeFamilies(directory, photoOf, Math.min(HOME_FAMILY_ROW, homePartnersLimit(modelSettings.partners_count)))')
    expect(read('app/[locale]/partenaires/families-view.tsx')).toContain('id={`famille-${f}`}')
    // 17/12/2026: بلا عدد — «(18)» كان يحسب «مثال» حذا «11 شريك»
    expect(ar.v4public.home.familyAll).toBe('شوف الكلّ')
    expect(fr.v4public.home.familyAll).toBe('Tout voir')
  })

  it('بلا تصويرة ← تصويرة عائلتو (من تصاور الموقع)؛ بلا شعار ← أيقونة صنعتو؛ ما فمّا حتّى حرف', () => {
    expect(CARD).toContain('<img src={FAMILY_ART[f.key]} width={480} height={320} alt="" loading="lazy" decoding="async" />')
    expect(CARD).toContain("<span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>")
    expect(CARD).toContain('<Ic3d name={metierIcon(c.trade)} size={40} />')
    expect(CARD).not.toMatch(/partnerInitials|pn-chip|PartnerWall/)
    expect(read('lib/ds/home-partners.ts')).not.toMatch(/partnerInitials|pickWallPartners|wallRows/)
    expect(CSS).not.toMatch(/pn-wall|pn-chip/)
    const shuraka = read('lib/shuraka.ts')
    for (const art of ['proj-house-480', 'tiles-cour-480', 'chantier-1-480', 'immeuble-480']) {
      expect(shuraka).toContain(`/ds/images/px/${art}.webp'`)
      expect(existsSync(`public/ds/images/px/${art}.webp`), art).toBe(true)
    }
  })

  it('«من خدمة شركائنا»: تصاور حقيقية برك (موش تصويرة العائلة)، وحدة لكلّ شريك، غير اللي على بطاقتو، عائلة بعائلة بالدور', () => {
    const rows = [
      row('frn-0001', { trade: 'architecte' }),
      row('frn-0002', { trade: 'architecte', cover: null }),
      row('frn-0003', { trade: 'peinture' }),
      row('frn-0004', { trade: 'peinture' }),
    ]
    const fams = pickHomeFamilies(rows, cover, 8)
    const work = (r: Row) => (r.ref === 'frn-0002' ? [] : [`c-${r.ref}`, `w-${r.ref}`])
    expect(pickHomeWork(fams, work).map((s) => `${s.row.ref} ${s.src}`)).toEqual(['frn-0001 w-frn-0001', 'frn-0004 w-frn-0004', 'frn-0003 w-frn-0003'])
    expect(pickHomeWork(fams, work, 2)).toHaveLength(2)
    expect([HOME_WORK_MIN, HOME_WORK_MAX]).toEqual([3, 8])
    expect(CARD).toContain('{work.length >= HOME_WORK_MIN && (')
    expect(HOME).toContain('const work: ShurakaShot[] = pickHomeWork(picked, workOf)')
    expect(HOME).not.toMatch(/workOf = [^\n]*FAMILY_ART/)
    expect(CARD).toContain('<ul className="pnf-strip" id="shuraka-work">')
    expect(CARD).toContain("<img {...fileImage(s.src, 'card', WORK_SIZES)} width={640} height={480} alt=\"\" loading=\"lazy\" decoding=\"async\" />")
  })

  it('CSS: كلّ قاعدة تحت .ds؛ خيط بين العائلات؛ في التليفون كلّ عائلة صفّ يتسكرول (زوز وطرف الثالثة)', () => {
    for (const line of FAM_CSS.split('\n')) {
      if (/^\s*[.#a-z\[][^{]*\{/.test(line) && !line.trim().startsWith('@')) expect(line, line).toContain(':where(.ds)')
    }
    expect(FAM_CSS).toContain(':where(.ds) .pnf-fam + .pnf-fam { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line); }')
    expect(FAM_CSS).toContain('grid-template-columns: none; grid-auto-flow: column; grid-auto-columns: calc((100% - 10px) / 2.3); overflow-x: auto;')
    expect(FAM_CSS).toContain(':where(.ds) .pn-grid.pnf-row > li { scroll-snap-align: start; }')
  })
})

describe('الصفحة الأولى: «شركاؤنا» القسم الثاني', () => {
  it('بعد الواجهة طول، والشريط القديم تلمّ فيه', () => {
    expect(HOME.indexOf('<HomeHero ')).toBeLessThan(HOME.indexOf('<HomeShuraka '))
    expect(HOME.indexOf('<HomeShuraka ')).toBeLessThan(HOME.indexOf('<HomeLbinaDs '))
    expect(HOME).not.toContain('HomePartnersDs')
    expect(read('components/ds/home/HomeBottom.tsx')).not.toContain('HomePartnersDs')
    expect(read('lib/ds/runtime.ts')).not.toContain('.pt-row')
  })

  it('نفس القراءات المخبّية متاع /partenaires؛ البطاقة: صورتو، ولّا تصميمو، ولّا قطعة من كتالوجو', () => {
    expect(HOME.match(/publicDirectory\(/g)).toHaveLength(1)
    expect(HOME).toContain("const photoOf = (x: Row) => (x.cover ? `/api/files/partner/${x.cover}` : null) ?? designOf(x) ?? pieces.get(x.supplier_id)?.[0] ?? null")
    expect(HOME).toContain('publicGalleryHeads(directory.map((x) => x.supplier_id))')
    expect(HOME).toContain('name: partnerIn(locale, x).company_name,')
  })
})

describe('البطاقة كيما التصميم (#shuraka)', () => {
  it('البطاقة ← صفحة الشريك؛ «كلّ الشركاء» ← /partenaires؛ «عندك شركة؟» ← /pro', () => {
    expect(CARD).toContain("href={to(`/partenaires/${partnerSlug(c.ref)}`)}")
    expect(CARD).toContain('<Link className="pn-all pn-all--solid" href={to(\'/partenaires\')} data-up')
    expect(CARD).toContain('<Link className="pn-card pn-card--join" href={to(\'/pro\')}>')
    // صاحب المشروع (08/12، عبر الوكيل 4): «عندك شركة؟» ولّى شريط في الآخر بزرّ ذهبي
    // Saif 19/12/2026: «جرّب 3 شهور ببلاش» → the sign-up, the trial chosen
    expect(CARD).toContain('<Link className="pn-banner-btn" href={to(`/fournisseur/inscription?pack=${TRIAL_PACK}`)}>')
  })

  it('المميّز: إطار أصفر و«شريك مميّز»؛ بلا شارة «مثال»', () => {
    // «شريك اللَّبنة» (24/12/2026) يغلب: إطارو وشريطتو بلاصة «مميّز» (tests/sharik-labina.test.ts)
    expect(CARD).toContain("className={`pn-card${c.top ? ' pn-card--top' : c.featured ? ' pn-card--star' : ''}`}")
    expect(CARD).toContain('{c.featured && !c.top && <span className="pn-flag">{x.featured}</span>}')
    expect(CSS).toContain(':where(.ds) .pn-card--star')
    expect(CARD).not.toContain('pn-ex')
    expect(CSS).not.toMatch(/\.pn-ex\s*[{,]/)
  })

  it('أقلّ من 4 في عائلة ← بطاقة «عندك شركة؟» معاهم؛ والشريط في آخر القسم ديما', () => {
    expect(CARD).toMatch(/\{f\.cards\.length < HOME_PARTNERS_MIN && \(\s*<li data-up[^>]*>\s*<Link className="pn-card pn-card--join"/)
    expect(CARD).not.toContain('pn-foot')
    expect(CARD).toMatch(/\)\}\s+\{\/\*[^*]*\*\/\}\s+<aside className="pn-banner" aria-labelledby="pn-banner-t" data-animate>/)
  })

  it('the animations (10/12/2026): per part, a count-up that keeps its width, a hairline that draws, a strip that drifts; none for «less motion»', () => {
    const RUN = read('lib/ds/runtime.ts')
    for (const part of ['<div className="pn-head" data-animate>', '<div className="pnf-work" data-animate>', '<div className="pnf-fam-head" data-up>']) expect(CARD).toContain(part)
    expect(FAM_CSS).toContain(':where(.ds) .pnf-n > [data-count] { display: inline-block; min-width: calc(var(--nd, 1) * 1ch); text-align: center; font-variant-numeric: tabular-nums; }')
    expect(FAM_CSS).toContain('.anim-ready :where(.ds) .pnf-fam + .pnf-fam[data-animate].is-in::before { transform: none; }')
    expect(FAM_CSS).toContain(':where(.ds) .pnf-strip.is-drift { scroll-snap-type: none; }')
    expect(RUN).toContain("$$('#shuraka .pn-head, #shuraka .pnf-fam, #nijah .nj-stats').forEach((block) => {")
    expect(RUN).toContain("const workStrip = $('#shuraka-work');\n    if (workStrip && !reduce) {")
    expect(RUN).toContain('}, 4000);')
  })

  // part B (the owner via the manager, 10/12/2026: «a lot of animations… cool and clean»)
  it('part B: the cards come 60 ms apart, the real partners total counts up, a press zooms like the mouse, the strip loops without a seam', () => {
    const RUN = read('lib/ds/runtime.ts')
    expect(CARD).toContain("<li key={c.id} data-up style={v({ '--d': `${0.06 + Math.min(i, 7) * 0.06}s` })}>")
    // the total = the real partners of the families shown (`count`, no «مثال»), from 2
    expect(CARD).toContain('const total = families.reduce((sum, f) => sum + f.count, 0)')
    expect(CARD).toContain("<span data-count={total} style={v({ '--nd': String(total).length })}>")
    expect(FAM_CSS).toContain(':where(.ds) .pnf-total b > [data-count] { display: inline-block; min-width: calc(var(--nd, 1) * 1ch); font-variant-numeric: tabular-nums; }')
    expect(FAM_CSS).toMatch(/@media \(hover: none\) \{\n  :where\(\.ds\) \.pn-card:active \{ transform: translateY\(-4px\); \}/)
    // the copy: hidden from screen readers and the keyboard, shown only while it drifts; the loop starts over one set later
    expect(CARD).toContain('<li key={`copy-${s.id}`} className="pnf-dup" aria-hidden="true">')
    expect(CARD).toContain('tabIndex={copy ? -1 : undefined}')
    expect(FAM_CSS).toContain(':where(.ds) .pnf-strip:not(.is-drift) > .pnf-dup { display: none; }')
    expect(RUN).toContain('if (x >= span) x -= span;')
    expect(RUN).not.toContain('dir = -1')
    expect(FAM_CSS).toContain('  :where(.ds) .pn-card:active, :where(.ds) .pn-card:active .pn-ph img, :where(.ds) .pnf-shot:active img { transform: none; }')
  })

  it('أربعة في السطر في الحاسوب (صفّ وحيد لكلّ عائلة)', () => {
    expect(CSS).toContain(':where(.ds) .pn-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }')
    expect(CARD).not.toContain('pn-more')
  })

  it('التصويرة من /api/files بعرض البطاقة الحقيقي', () => {
    expect(CARD).toContain("<img {...fileImage(c.photo, 'card', SHURAKA_SIZES)} width={640} height={480} alt=\"\" loading=\"lazy\" decoding=\"async\" />")
    expect(CARD).toContain("export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'")
  })

  it('كلّ قاعدة تحت .ds (ما تمسّش صفحات أخرى)', () => {
    for (const line of CSS.split('\n')) {
      if (/^\s*[.#a-z][^{]*\{/.test(line) && !line.trim().startsWith('@')) expect(line, line).toContain(':where(.ds)')
    }
  })
})

describe('بذرة شركاء التجربة (scripts/seed-partners-wall.mjs)', () => {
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
