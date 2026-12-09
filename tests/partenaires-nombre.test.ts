import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { homePartnersLimit } from '@/lib/ds/home-partners'

/**
 * سيف، 03/12/2026: «خلّي عدد الشركاء في الصفحة الأولى يتبدّل من الإدارة» — بلوك «شركاء اللَّبنة» (الشعارات، الحاسوب)
 * كان 12 مكتوب في الكود. توّا model_settings.partners_count، في نفس بطاقة «العدد في الصفحات العمومية».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270309090000_partenaires_nombre.sql')

describe('عدد الشركاء في الصفحة الأولى من الإدارة', () => {
  it('الترحيل: 12 كيما قبل، بين 0 و40؛ اللي يجيو من بعد ما يمسّوهش', () => {
    expect(SQL).toContain('add column if not exists partners_count smallint not null default 12 check (partners_count between 0 and 40);')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270309090000_partenaires_nombre.sql')
    for (const f of files.slice(files.indexOf('20270309090000_partenaires_nombre.sql') + 1)) {
      expect(read(`supabase/migrations/${f}`), f).not.toMatch(/partners_count/)
    }
  })

  it('البلوك يقصّ بالعدد اللي يجيه؛ صفر = بلا قسم', () => {
    // 07/12/2026: «شركاء اللَّبنة» (الشعارات تحت الفريق) تلمّ في «شركاؤنا»، القسم الثاني (components/ds/home/HomeShuraka.tsx).
    // نفس العدد متاع الإدارة، في حدود 8 بطاقات (أربعة في السطر، زوز سطور) — homePartnersLimit
    const page = read('app/[locale]/page.tsx')
    // 10/12/2026: بالعائلات، والعدد لكلّ عائلة (tests/v4-home-partners.test.ts)
    expect(page).toContain('const show = modelSettings.partners_count > 0')
    expect(page).toContain('{show && families.length > 0 && <HomeShuraka locale={locale} t={t} families={families} work={work} />}')
    expect(page).toContain('homePartnersLimit(modelSettings.partners_count)')
    expect(page).not.toContain('.slice(0, 12)')
    expect([0, -3, 3, 8, 12, 40].map(homePartnersLimit)).toEqual([0, 0, 3, 8, 8, 8])
    const q = read('lib/model-queries.ts')
    expect(q).toContain('export const PARTNERS_MAX = 40')
    expect(q).toContain('partners_count: Number(data.partners_count ?? 12)')
    // getBanners يقعد لـ«واجهة الشركاء» (قطع أصحاب باك البانيير)، بنفس الحدّ
    expect(read('lib/partner-queries.ts')).toMatch(/\.from\('partner_banners'\)[\s\S]*?\.limit\(40\)/)
  })

  it('الإدارة تكتبو مع بقيّة الأعداد', () => {
    expect(read('app/[locale]/admin/modeles/page.tsx')).toContain('<input id="ms-partners" name="partners_count"')
    const action = read('lib/actions/models.ts')
    expect(action).toContain('const partners = partnersRaw !== null && partnersRaw <= PARTNERS_MAX ? partnersRaw : null')
    expect(action).toMatch(/partners_count: partners, (architects_count: architects, )?(architect_designs_count: designs, )?updated_by: actor\.userId/)
    expect(action).toMatch(/partners === null( \|\| architects === null)?( \|\| designs === null)?\)/)
    for (const k of ['partnersCount', 'partnersCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
  })
})

/**
 * سيف، 06/12/2026 (صورة البطاقات الفارغة): «نحبّ الشعارات هنا». شعارات الشركاء تصاور مربّعة: كانت في 40 px وبالرمادي،
 * فالبطاقات تبان فارغة. توّا الشعار كبير وبألوانو فوق لوحة بيضاء، واسم الشركة تحتو، وفي الشريطين نفس الشيء.
 */
describe('«شركاء اللَّبنة»: الشعارات تبان', () => {
  // 07/12/2026: نفس الطلب في «شركاؤنا» — الشعار بألوانو على طرف التصويرة، واسم الشركة والمهنة تحتو
  const CARD = read('components/ds/home/HomeShuraka.tsx')
  const CSS = read('styles/ds/partners-home.css')

  it('البطاقة: الشعار على طرف التصويرة + اسم الشركة + الصنف؛ وبلا شعار، أيقونة صنعتو في بلاصتو (10/12/2026: موش حرف)', () => {
    expect(CARD).toContain("<span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>")
    expect(CARD).toContain('src={sizedFile(c.logo, 160)} srcSet={`${sizedFile(c.logo, 320)} 2x`}')
    expect(CARD).toContain('<Ic3d name={metierIcon(c.trade)} size={40} />')
    expect(CARD).toContain('const tradeName = (trade: string) => (isTrade(trade) ? t.partners.trades[trade] : trade)')
  })

  it('بألوانو، بلا رمادي', () => {
    expect(CSS).not.toMatch(/grayscale/)
    expect(read('styles/ds-extra.css')).not.toMatch(/ds-logo[^{]*\{[^}]*grayscale/)
  })
})
