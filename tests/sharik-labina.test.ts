import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pickHomeFamilies, type HomePartnerRow } from '@/lib/ds/home-partners'
import { v4publicAr, v4publicFr } from '@/lib/i18n/v4/public'

/**
 * «شريك اللَّبنة» (Saif 24/12/2026: «make sure they are in the top always and valorise them in the section of the pages»،
 * ثمّ «even in the landing page»): الشريك اللي الفريق ثبّتو (suppliers.pinned_at) يبان الأوّل في كلّ قائمة شركاء، قبل
 * المميّز، وبطاقتو بشريطة «✓ شريك اللَّبنة».
 */

const read = (f: string) => readFileSync(f, 'utf8')
type Row = HomePartnerRow & { cover: string | null }
const row = (ref: string, over: Partial<Row> = {}): Row => ({ supplier_id: ref, ref, company_name: `شركة ${ref}`, trade: 'materiaux', featured: false, is_free: false, pack_sort: 2, cover: `c-${ref}`, ...over })
const refs = (rows: { ref: string }[]) => rows.map((r) => r.ref)
const pick = (rows: Row[], limit = 8) => pickHomeFamilies(rows, (r) => r.cover, limit)[0]?.cards ?? []

describe('الصفحة الأولى: المثبّت قبل الكلّ', () => {
  it('قبل المميّز (premium) وقبل الأجدد، وبالدور اللي تثبّتو بيه', () => {
    const rows = [
      row('frn-0039', { featured: true, pack_sort: 3 }),
      row('frn-0054', { pinned_at: '2026-12-24T18:00:01Z' }),
      row('frn-0060'),
      row('frn-0053', { pinned_at: '2026-12-24T18:00:00Z' }),
      row('frn-0055', { pinned_at: '2026-12-24T18:00:02Z', cover: null }),
    ]
    expect(refs(pick(rows))).toEqual(['frn-0053', 'frn-0054', 'frn-0055', 'frn-0039', 'frn-0060'])
  })

  it('صفّ بأربعة: المثبّتين يدخلو ديما', () => {
    const rows = [row('frn-0001', { featured: true }), row('frn-0002', { featured: true }), row('frn-0003', { featured: true }), row('frn-0004', { featured: true }), row('frn-0009', { pinned_at: '2026-12-24T18:00:00Z' })]
    expect(refs(pick(rows, 4))[0]).toBe('frn-0009')
  })

  it('«مثال» ما يبانش حتّى كان مثبّت بالغلط', () => {
    expect(refs(pick([row('frn-0001', { company_name: 'مستودع (مثال)', pinned_at: '2026-12-24T18:00:00Z' }), row('frn-0002')]))).toEqual(['frn-0002'])
  })
})

describe('الدليل والصفحات', () => {
  it('getDirectory: pinned_at قبل featured (NULLS LAST)', () => {
    const q = read('lib/partner-queries.ts')
    expect(q).toMatch(/\.order\('pinned_at', \{ ascending: true, nullsFirst: false \}\)\s*\.order\('featured'/)
    expect(q).toMatch(/const DIRECTORY_BASE = '[^']*pinned_at'/)
  })

  it('العائلات في /partenaires: المثبّت في الأوّل، وبطاقتو pn-card--top بالشريطة', () => {
    const f = read('app/[locale]/partenaires/families-view.tsx')
    expect(f).toContain('const rank = (c: Card): number => (c.top ? 0 : 4) + (c.featured ? 0 : 2) + (c.example ? 1 : 0)')
    expect(f).toContain("c.top ? ' pn-card--top'")
    expect(f).toContain('<TopRibbon label={top} />')
  })

  it('الصفحة الأولى والقائمة بالفرز وصفحة الشريك فيهم الشريطة', () => {
    expect(read('components/ds/home/HomeShuraka.tsx')).toContain('<TopRibbon label={x.top} />')
    expect(read('app/[locale]/page.tsx')).toContain('top: !!x.pinned_at,')
    expect(read('components/ds/partenaires/PartnersDirectory.tsx')).toContain('<TopRibbon label={w.top} className="pc-top" />')
    expect(read('components/ds/partenaire/PartnerDs.tsx')).toContain('<span className="pv-top">')
  })

  it('الكلام بالعربي والفرنسي', () => {
    expect(v4publicAr.home.top).toBe('شريك اللَّبنة')
    expect(v4publicFr.home.top).toBe('Partenaire Al Labina')
  })

  it('الشريطة فوق التصويرة (الشعار راكب على أسفلها) وما تتنحّاش وحدها كيف «موثّق»', () => {
    expect(read('styles/ds/partners-home.css')).toMatch(/\.pn-top \{\s*position: absolute; top: 0; inset-inline: 0;/)
    const mig = read('supabase/migrations/20270518090000_sharik_labina.sql')
    expect(mig).toContain('alter table suppliers add column if not exists pinned_at timestamptz;')
    expect(mig).toMatch(/s\.is_house,\s*s\.pinned_at\s*from suppliers s/)
    for (const f of ['lib/actions/esp-partenaire.ts', 'lib/actions/partner-page.ts', 'lib/actions/portal.ts']) expect(read(f), f).not.toContain('pinned_at')
  })
})
