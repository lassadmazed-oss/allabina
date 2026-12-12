import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { perkRows, specRows, type PerkPack } from '@/components/ds/packs/perks'
import { packOfferLines, packOfferText } from '@/lib/i18n/v4/pack-offer'

/**
 * صفحة الباكات «أبسط» + «بطاقات اللّبنة» مجّانية (صاحب المشروع 12/12/2026): الأساسي 1، المهني 2، المميّز 4؛
 * الكاتالوجات 5 / 10 / بلا حدّ، والمشاريع المرجعية 3 / 10 / 40.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const base: PerkPack = { max_photos: 6, max_articles: 25, shows_phone: true, has_banner: true, featured: false, max_catalogs: 5, max_article_photos: 4, max_ref_projects: 3, welcome_free_months: 2, free_cards: 1 }
const premium: PerkPack = { ...base, max_photos: Infinity, max_articles: Infinity, max_catalogs: Infinity, max_article_photos: Infinity, max_ref_projects: 40, featured: true, free_cards: 4 }

describe('جدول الأرقام في الكارت', () => {
  it('المزوّد: نفس السطور بنفس الترتيب، والبطاقات في الآخر', () => {
    expect(specRows(base, 'catalogue', 'ar').map((r) => r.k)).toEqual(['photos', 'catalogs', 'articles', 'articlePhotos', 'refProjects', 'cards'])
    expect(specRows(premium, 'catalogue', 'ar').map((r) => r.k)).toEqual(['photos', 'catalogs', 'articles', 'articlePhotos', 'refProjects', 'cards'])
    const v = Object.fromEntries(specRows(premium, 'catalogue', 'ar').map((r) => [r.k, r.v]))
    expect(v.refProjects).toBe(40)
    expect(v.cards).toBe(4)
    expect(Number.isFinite(v.catalogs)).toBe(false)
  })
  it('البنك: التصاور برك، بلا بطاقات (صاحب المشروع: «البنوك لا»)؛ المعماري: ملفّ الأعمال', () => {
    expect(specRows(base, 'bank', 'ar').map((r) => r.k)).toEqual(['photos'])
    expect(read('components/PackBenefits.tsx')).toContain("audience !== 'bank' && (pack.free_cards ?? 0) > 0")
    expect(packOfferLines('ar', { free_cards: 2 }, undefined, { bank: true })).toEqual([])
    expect(specRows({ ...base, max_projects: 6, max_project_photos: 8, max_collections: 2, free_cards: 0 }, 'architect', 'fr').map((r) => r.label)).toEqual([
      'Projets dans votre portfolio',
      'Photos par projet',
      'Collections de projets',
      'Cartes Al Labina offertes',
    ])
  })
  it('السطور القصار: لا رقم من الجدول يتعاود، والهدية تتكتب فوق الجدول', () => {
    const simple = perkRows(base, 'catalogue', 'ar', false, true).map((r) => r.t)
    expect(simple.some((t) => /تصاور|كاتالوج|مشاريع مرجعية|قطعة في كتالوج/.test(t))).toBe(false)
    expect(simple.some((t) => t.includes('بلاش'))).toBe(false)
    expect(simple).toContain('طلبات الحرفاء والتسعيرة توصل لفضاءك')
    expect(simple.length).toBeLessThan(perkRows(base, 'catalogue', 'ar').length)
    // the full list (partner space, tests elsewhere) is unchanged
    expect(perkRows(base, 'catalogue', 'ar')[0].t).toContain('بلاش')
  })
})

describe('«بطاقات اللّبنة» مجّانية', () => {
  it('الكلام بالعدّ التونسي وبالفرنسي', () => {
    const ar = packOfferText('ar').freeCards
    expect([ar(1), ar(2), ar(4)]).toEqual(['بطاقة اللّبنة وحدة مجّانية', 'زوز بطاقات اللّبنة مجّانية', '4 بطاقات اللّبنة مجّانية'])
    expect(packOfferText('fr').freeCards(1)).toBe('1 carte Al Labina offerte')
    expect(packOfferText('fr').freeCards(4)).toBe('4 cartes Al Labina offertes')
  })
  it('سطر في عرض الباك (الإدارة)، وما فمّاش للمستوى المجّاني', () => {
    expect(packOfferLines('ar', { free_cards: 2 })).toContain('زوز بطاقات اللّبنة مجّانية')
    expect(packOfferLines('ar', { free_cards: 2, is_free: true })).toEqual([])
  })
  it('الخانة: migration بـ1 / 2 / 4، تتقرا، وتتكتب من الإدارة', () => {
    const sql = read('supabase/migrations/20270501090000_packs_cartes_offertes.sql')
    expect(sql).toContain('free_cards smallint not null default 0')
    expect(sql).toContain("free_cards = 1 where code = 'essentiel'")
    expect(sql).toContain("free_cards = 2 where code = 'pro'")
    expect(sql).toContain("free_cards = 4 where code = 'premium'")
    expect(sql).not.toMatch(/\bpublic\./)
    expect(read('lib/partner-queries.ts')).toContain('branch_monthly_price, free_cards')
    expect(read('lib/actions/partners.ts')).toContain("whole(form, 'free_cards', 0, 50)")
    expect(read('app/[locale]/admin/packs/page.tsx')).toContain('name="free_cards"')
    expect(read('app/[locale]/packs/packs-view.tsx')).toContain('freeCards: p.free_cards ?? 0')
  })
})

describe('الكارت أبسط', () => {
  const view = read('components/ds/packs/PacksDs.tsx')
  it('التصويرة بالخانات وشريط القطع تنحّاو، والجدول عوضهم', () => {
    expect(view).not.toContain('pa-mosaic')
    expect(view).not.toContain('pa-gauge')
    expect(view).toContain('className="ds-pa-spec"')
    expect(view).toContain('className="ds-pa-gift"')
    expect(view).toContain("perkRows(perkPack(p), aud, locale, price.per === 'year', true)")
    // the card links to the card's page
    expect(view).toContain("to('/carte-labina')")
  })
  it('الأرقام من اليسار لليمين، والآلاف بالفراغ الثابت', () => {
    expect(view).toContain('<bdi dir="ltr">{formatNumber(r.v, 0)}</bdi>')
  })
})

describe('عروض المزوّدين (presentations) بنفس الأرقام', () => {
  it('العربي والفرنسي: 5 / 10 كاتالوجات، 40 مشروع، والبطاقات', () => {
    const ar = read('public/presentations/fournisseurs-ar.html')
    for (const k of ['5 كاتالوجات · 25 منتوج', '10 كاتالوجات · 120 منتوج', '40 مشروع مرجعي', 'بطاقة اللّبنة وحدة مجّانية', 'زوز بطاقات اللّبنة مجّانية', '4 بطاقات اللّبنة مجّانية']) expect(ar).toContain(k)
    expect(ar).not.toContain('2 كاتالوج · 25')
    const fr = read('public/presentations/fournisseurs.html')
    for (const k of ['5 catalogues · 25 produits', '10 catalogues · 120 produits', '40 projets références', '1 carte Al Labina offerte', '4 cartes Al Labina offertes']) expect(fr).toContain(k)
  })
})
