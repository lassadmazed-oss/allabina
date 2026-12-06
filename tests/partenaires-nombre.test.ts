import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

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
    // «شركاء اللَّبنة» متاع التصميم (06/12/2026، components/ds/home/HomeBottom.tsx): البطاقة اللي تدور والشريطين.
    // شريك بلا شعار يتكتب بإسمو (بطاقة «الكلمة» متاع التصميم)، فما عادش يتنحّى
    const block = read('components/ds/home/HomeBottom.tsx')
    // hasBanks (أوديت 06/12/2026): «وبنوك» في الجملة كي يكون فمّا بنك برك
    expect(block).toContain('export function HomePartnersDs({ locale, t, partners, hasBanks }: { locale: Locale; t: Dict; partners: Banner[]; hasBanks: boolean })')
    // الاسم بالفرنسية على الصفحة الفرنسية (04/12/2026)
    expect(block).toContain("const shown = partners.map((p) => inLocale(locale, p, ['company_name']))")
    expect(block).toContain("{hasBanks ? L('معماريون، مزوّدون وبنوك'")
    const page = read('app/[locale]/page.tsx')
    expect(page).toContain('{modelSettings.partners_count > 0 && <HomePartnersDs locale={locale} t={t} partners={banners.slice(0, modelSettings.partners_count)} hasBanks={hasBanks} />}')
    expect(page).not.toContain('.slice(0, 12)')
    const q = read('lib/model-queries.ts')
    expect(q).toContain('export const PARTNERS_MAX = 40')
    expect(q).toContain('partners_count: Number(data.partners_count ?? 12)')
    // الحدّ نفسو متاع getBanners: ما فمّاش فايدة في عدد أكبر من اللي يجي من القاعدة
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
  const HOME = read('components/ds/home/HomeBottom.tsx')
  const EXTRA = read('styles/ds-extra.css')

  it('البطاقة: الشعار في لوحة بيضاء + اسم الشركة + الصنف؛ وبلا شعار، الاسم مكتوب كبير', () => {
    expect(HOME).toContain('<Link className="pt-card pt-card--logo" href={href(p)}>')
    expect(HOME).toContain('<span className="ds-logo-tile">')
    expect(HOME).toContain('srcSet={`${logo(p, 160)} 160w, ${src} 320w`}')
    expect(HOME).toMatch(/<b className=\{`ds-pt-name\$\{arabic\(p\.company_name\) \? ' ds-ar' : ''\}`\} dir="auto">\s*\{p\.company_name\}/)
    expect(HOME).toContain('<Link className="pt-card pt-card--word" href={href(p)}>')
  })

  it('بألوانو، بلا رمادي ولا قلب للأبيض (حتّى في البطاقة السوداء في الوسط)، والبطاقة أطول باش يدخل', () => {
    expect(EXTRA).toContain(':where(.ds) .pt-row .pt-card .ds-logo-tile img.ds-logo { width: auto; height: 100%; max-width: 100%; max-height: none; object-fit: contain; border-radius: calc(var(--cw) * .04); filter: none; }')
    expect(EXTRA).toContain(':where(.ds) .pt-row li { height: calc(var(--cw) * .7); margin-top: calc(var(--cw) * -.35); }')
    expect(EXTRA).not.toMatch(/ds-logo[^{]*\{[^}]*grayscale/)
    // في التليفون البطاقة أعرض باش الشعار يكبر
    expect(read('lib/ds/runtime.ts')).toContain('const cw = Math.min(250, row.clientWidth * (row.clientWidth < 520 ? 0.56 : 0.46));')
  })

  it('الشريطين: الشعار بألوانو + اسم الشركة + الصنف', () => {
    expect(HOME).toContain('<img className="ds-logo" src={src} alt="" width={40} height={40} decoding="async" loading="lazy" />')
    expect(HOME).toMatch(/<b className=\{`ds-pill-name\$\{arabic\(p\.company_name\) \? ' ds-ar' : ''\}`\} dir="auto">/)
    expect(EXTRA).toContain(':where(.ds) .pt-pill img.ds-logo { width: 40px; height: 40px; object-fit: contain; border-radius: 10px; background: #fff; filter: none; opacity: 1; }')
  })
})
