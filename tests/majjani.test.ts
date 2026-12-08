import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FREE_ARTICLES, articleAllowance } from '@/lib/choices'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { FREE_PHOTOS, photoAllowance } from '@/lib/partners'

/**
 * سيف، 30/11/2026: «خلّي عدد الاختيارات المجانية يتبدّل من الإدارة» — الشريك بلا باك مدفوع يحضّر كاتالوجو بعدد من
 * القطع وصفحتو بعدد من التصاور. كانو 3 و3 في الكود؛ ولّاو في pack_settings ويتبدّلو من «الباكات».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270225090000_majjani_parametre.sql')

describe('العدد بلا باك من الإدارة', () => {
  it('الترحيل: 3 و3 الافتراضي كيما قبل، بين 0 و100', () => {
    expect(SQL).toContain('add column if not exists free_articles smallint not null default 3 check (free_articles between 0 and 100)')
    expect(SQL).toContain('add column if not exists free_photos smallint not null default 3 check (free_photos between 0 and 100)')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270225090000_majjani_parametre.sql')
    // اللي جاو من بعد (المنشورات: الشركاء وتقدّم الأشغال، 30/11/2026) ما يمسّوش العدد.
    // pack_settings تنجم تزيد خانات أخرى (الخصم من المورد، 04/12/2026) أمّا العدد لا.
    for (const f of files.slice(files.indexOf('20270225090000_majjani_parametre.sql') + 1)) {
      const sql = readFileSync(`supabase/migrations/${f}`, 'utf8')
      expect(sql, f).not.toMatch(/free_articles|free_photos/)
      // الفروع (04/12/2026) زادت خانتين في الترحيل اللي يعاود يكتب subscribe_partner: كلّ «alter table pack_settings» زيادة برك
      for (const stmt of sql.replace(/--[^\n]*\n/g, '').match(/alter table pack_settings[^;]*;/g) ?? [])
        expect(stmt, f).toMatch(/^alter table pack_settings\n(\s*add column if not exists \w+ [^\n]+\n?)+$/)
    }
  })

  it('الحساب ياخذ عدد الإدارة؛ الباك المدفوع يقعد كيما هو', () => {
    expect(FREE_ARTICLES).toBe(3)
    expect(FREE_PHOTOS).toBe(3)
    expect(articleAllowance(null)).toBe(3)
    expect(articleAllowance(null, 8)).toBe(8)
    expect(articleAllowance({ max_articles: 2, is_free: true }, 5)).toBe(5)
    expect(articleAllowance({ max_articles: 20, is_free: false }, 5)).toBe(20)
    expect(photoAllowance(null, 0)).toBe(0)
    expect(photoAllowance({ max_photos: 12 }, 4)).toBe(12)
  })

  it('كلّ بلاصة تحسب العدد تقرا الإعداد', () => {
    const articles = read('lib/actions/articles.ts')
    expect(articles.split('articleAllowance(pack, settings.free_articles)').length - 1).toBe(2)
    expect(read('lib/actions/partners.ts')).toContain('photoAllowance(pack, settings.free_photos)')
    // V4 (07/12/2026): the partner space reads the count once (fournisseur/_lib/state.ts); the catalogue door shows it
    expect(read('app/[locale]/fournisseur/_lib/state.ts')).toContain('articleAllowance(pack, settings.free_articles)')
    expect(read('app/[locale]/fournisseur/(portal)/articles/page.tsx')).toContain('const full = c.items >= c.itemsMax')
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).toContain('photoAllowance(pack, packSettings.free_photos)')
    // فضاء الشريك (P1–P5، 07/12/2026): الشاشات متاعو يقراو نفس الحساب (getPartnerState)، والقطعة السريعة تحرسو
    const state = read('lib/esp-partenaire-queries.ts')
    expect(state).toContain('itemsAllowed = articleAllowance(running, settings.free_articles)')
    expect(state).toContain('photosAllowed: photoAllowance(running, settings.free_photos),')
    expect(read('lib/actions/esp-partenaire.ts')).toContain('articleAllowance(pack, settings.free_articles)')
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/photos/page.tsx')).toContain('const allowed = st.photosAllowed')
    expect(read('lib/partner-queries.ts')).toContain('free_articles: num(data?.free_articles ?? FREE_ARTICLES),')
  })

  it('الإدارة تكتبهم في إعدادات الباكات', () => {
    const page = read('app/[locale]/admin/packs/page.tsx')
    expect(page).toContain('<input id="ps-free-articles" name="free_articles"')
    expect(page).toContain('<input id="ps-free-photos" name="free_photos"')
    const action = read('lib/actions/partners.ts')
    expect(action).toContain("const freeArticles = whole(form, 'free_articles', 0, 100)")
    expect(action).toContain('    free_articles: freeArticles,\n    free_photos: freePhotos,')
    for (const k of ['freeArticles', 'freePhotos', 'freeHint'] as const) {
      expect(ar.partners[k], k).toBeTruthy()
      expect(fr.partners[k], k).toBeTruthy()
    }
  })
})
