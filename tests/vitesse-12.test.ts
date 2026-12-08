import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ROLL_CARD_SIZES, fileImage, gridSizes } from '@/lib/file-image'

/**
 * السرعة 12 (04/12/2026، «كمّل شوف شنوّة يثقّل»): قيس كلّ صفحة عمومية في التليفون، ومقارنة كلّ صورة بالعرض اللي تتعرض بيه:
 * - الشبكات اللي فيها جوز صور في السطر كانت تاخو مقاس الشاشة كاملة (صفحة قصّة نجاح: 23 صورة بـ960 لعرض 155، 2.3 ميغا).
 * - صور صغيرة (48 بيكسل) بإعداد «card» (حتّى 960).
 * - «النماذج»: أوّل صورة في الشريط هي أكبر حاجة في الشاشة الأولى، وكانت «lazy».
 * - الأشرطة اللي تدور: التليفونات الدقيقة (2.625 و3) كانت تاخو 960 لبطاقة 256.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('gridSizes: عرض الصورة حسب أعمدة الشبكة', () => {
  it('من الأعرض للأضيق، والأخير بلا شرط', () => {
    expect(gridSizes({ base: 2, md: 3 })).toBe('(min-width: 768px) 33vw, 50vw')
    expect(gridSizes({ base: 2, sm: 3, xl: 4 })).toBe('(min-width: 1280px) 25vw, (min-width: 640px) 33vw, 50vw')
    expect(gridSizes({ base: 2, lg: 3 })).toBe('(min-width: 1024px) 33vw, 50vw')
    expect(gridSizes({ base: 1 })).toBe('100vw')
  })

  it('تليفون 375 بـ2 بيكسل: جوز صور في السطر ياخو 640 موش 960', () => {
    const img = fileImage('/api/files/site/x', 'card', gridSizes({ base: 2, md: 3 }))
    expect(img.sizes).toBe('(min-width: 768px) 33vw, 50vw')
    // 375 × 50 % × 2 = 375 ← أصغر مقاس يكفي في srcSet هو 640
    expect(img.srcSet).toContain('?w=640 640w')
  })

  it('الأشرطة: 13rem في التليفون (بطاقة 16rem) — 13 × 16 × 3 = 624 ≤ 640', () => {
    expect(ROLL_CARD_SIZES).toBe('(min-width: 1024px) 22rem, (min-width: 640px) 18rem, 13rem')
    expect(13 * 16 * 3).toBeLessThanOrEqual(640)
  })
})

describe('قصّة النجاح كيما التصميم (07/12/2026): شبكة النهار بأعمدتها', () => {
  it('4 أعمدة (3 في التليفون): الخانة العريضة 560 / 92vw، والصغيرة 280 / 31vw — 375 × 31 % × 2 = 233 ≤ 640', async () => {
    const { tileClasses, tileSizes } = await import('@/components/ds/realisations/days')
    const page = read('app/[locale]/realisations/[slug]/page.tsx')
    expect(page).toContain('<ul className="rz-grid">')
    expect(page).toContain('<img src={sizedFile(`/api/files/site/${p.id}`, 640)} sizes={tileSizes(cls)}')
    expect(tileSizes('rz-ph rz-ph--big')).toBe('(max-width: 760px) 92vw, 560px')
    expect(tileSizes('rz-ph')).toBe('(max-width: 760px) 31vw, 280px')
    // نفس كلاسات التصميم للأيّام اللي فيه: 5، 9، 16 و4 صور
    expect(tileClasses(5)[4]).toBe('rz-ph rz-ph--p3')
    expect(tileClasses(9)[8]).toBe('rz-ph rz-ph--p2')
    expect(tileClasses(16)[15]).toBe('rz-ph rz-ph--wide')
    expect(tileClasses(4)[3]).toBe('rz-ph rz-ph--wide')
    expect(tileClasses(1)).toEqual(['rz-ph rz-ph--big'])
  })
})

describe('كلّ شبكة بأعمدتها', () => {
  const cases: [string, string, string][] = [
    // المعرض = modeles.html (07/12/2026): شبكة md-grid (زوز، ثلاثة، أربعة) والمقاسات كيما التصميم
    ['components/ds/modeles/ModelsDs.tsx', 'className="md-grid"', 'sizes="(max-width: 640px) 46vw, (max-width: 1100px) 31vw, 290px"'],
    // صفحة القطعة (catalogue.html، 07/12/2026): «قطع أخرى» ch-list بأربعة أعمدة (زوز تحت 1000 px، ds-extra.css)
    ['app/[locale]/choix/[ref]/page.tsx', 'className="ch-list ds-art-list"', "fileImage(`/api/files/partner/${a.cover}`, 'card', '(max-width: 1000px) 46vw, 290px')"],
    // V4 (agent 2): the item's photos in the spaces' grid (es-grid: 2 on a phone, 4 from 900 px), in the split's wide column
    ['app/[locale]/fournisseur/(portal)/articles/[id]/page.tsx', '<ul id="article-photos" className="es-grid">', "fileImage(`/api/files/partner/${m.id}`, 'card', PHOTO_SIZES)"],
    // V4 (agent 2): «My page» photos in the same spaces' grid (2 on a phone, 4 from 900 px)
    ['app/[locale]/fournisseur/(portal)/vitrine/page.tsx', '<ul id="my-photos" className="es-grid">', "fileImage(`/api/files/partner/${m.id}`, 'card', '(min-width: 900px) 22vw, 46vw')"],
    // الخطوة 3 «صور أعمالك» (P2، 07/12/2026): زوز، ثلاثة، أربعة
    ['app/[locale]/fournisseur/(portal)/vitrine/photos/page.tsx', 'mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4', "fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, sm: 3, lg: 4 }))"],
  ]
  it.each(cases)('%s', (file, grid, call) => {
    const src = read(file)
    expect(src).toContain(grid)
    expect(src).toContain(call)
  })

  it('صفحة الشريك (partenaire.html، 07/12/2026): sizes على أعمدة التصميم — زوز في التليفون، أربعة في الحاسوب', () => {
    const ds = read('components/ds/partenaire/PartnerDs.tsx')
    const css = read('styles/ds/partenaire.css')
    expect(css).toContain(':where(.ds-c-partenaire) .pv-items { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }')
    expect(css).toContain(':where(.ds-c-partenaire) .pv-items, :where(.ds-c-partenaire) .pv-models, :where(.ds-c-partenaire) .pv-others { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }')
    // القطع والشركاء: نصّ الشاشة في التليفون، 200 px في الحاسوب؛ الغلاف: الأولى عرض الشاشة، والزوز الأخرين نصّها
    expect(ds).toContain('<Pic kind="partner" id={a.cover} sizes="(max-width: 760px) 46vw, 200px" />')
    expect(ds).toContain('sizes="(max-width: 760px) 100vw, 820px" eager first')
    expect(ds).toContain('sizes="(max-width: 760px) 50vw, 420px"')
    // كلّ صورة تحت الغلاف «auto» (lazy)
    expect(ds).toContain("sizes={eager ? sizes : `auto, ${sizes}`}")
  })

  it('الصور الصغيرة (48 بيكسل) بـthumb (160)', () => {
    expect(read('components/PendingPicks.tsx')).toContain("fileImage(`/api/files/partner/${a.cover}`, 'thumb')")
    // V4 (07/12/2026): the items are photo cards (2 / 4 per row): the card size, never the full photo
    expect(read('components/espaces/kit.tsx')).toContain("fileImage(src, 'card', '(min-width: 900px) 25vw, 50vw')")
    expect(read('components/espaces/kit.tsx')).toContain("fileImage(img, 'thumb')")
  })
})

describe('«النماذج»: أوّل صورة في الشريط ما تستنّاش', () => {
  it('الشريط فوق الصفحة بـpriority: الأولى high، الثانية eager، والباقي lazy', () => {
    // المعرض = modeles.html (07/12/2026): صورة الواجهة (المروحة) هي اللي ما تستنّاش؛ الشريط تحتها lazy
    expect(read('app/[locale]/modeles/models-list.tsx')).toContain('fetchPriority="high" decoding="async" loading="eager"')
    expect(read('components/ds/modeles/ModelsLatestDs.tsx')).toContain('loading="lazy"')
    const roll = read('components/ModelsRoll.tsx')
    expect(roll).toContain("!priority || i > 1 ? undefined : i === 0 ? 'high' : 'eager'")
    expect(roll).toContain('sizes={ROLL_CARD_SIZES} priority={first} />')
    expect(read('components/ModelCard.tsx')).toContain("loading={priority ? 'eager' : 'lazy'} fetchPriority={priority === 'high' ? 'high' : undefined}")
  })

  it('الصفحة الأولى ما تبدّلتش: شريطها تحت الواجهة، يقعد lazy', () => {
    expect(read('app/[locale]/page.tsx')).not.toMatch(/<ModelsRoll [^>]*priority/)
  })
})
