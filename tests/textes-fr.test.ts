import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { articleIn, articleReadyInFrench, frenchField, frenchMeta, frenchReady, hasArabic, inLocale, partnerFrenchFrom, partnerIn, partnerReadyInFrench, tagsIn, textIn } from '@/lib/french-text'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SITE_URL } from '@/lib/seo'

/**
 * النصوص بالفرنسية (04/12/2026) — «ابدا نشرة الفرنسية»، المشكل 2 في أوديت 04/12:
 * 126 صفحة فرنسية من 155 فيها نصّ عربي (اسم القطعة، اسم الشركة، تقديمها، جدول البلوك).
 * - نصّ الشريك: خانة فرنسية اختيارية بجنبو؛ الصفحة الفرنسية تاخذها، وإلّا ترجع للأصل.
 * - صفحة فرنسية مازالت تعرض العربي: noindex، برّا الـ sitemap، والعربية ما تدلّش عليها.
 * - شركات «مثال» وجدول البلوك: الفرنسية مكتوبة من عندنا.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const MIGRATION = read('supabase/migrations/20270313090000_textes_francais.sql')

const article = (over: Partial<Record<string, string | null>> = {}) => ({
  name: 'باب دخول بلّوط',
  description: 'باب من خشب البلّوط.',
  company_name: 'بيت الأبواب (مثال)',
  name_fr: null as string | null,
  description_fr: null as string | null,
  company_name_fr: null as string | null,
  ...over,
})

const form = (entries: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(entries)) f.set(k, v)
  return f
}

describe('hasArabic / frenchReady', () => {
  it('حرف عربي واحد يكفي', () => {
    expect(hasArabic('Porte en chêne')).toBe(false)
    expect(hasArabic('Porte — باب')).toBe(true)
    expect(hasArabic('ﷺ')).toBe(true)
    expect(hasArabic(null)).toBe(false)
    expect(hasArabic('')).toBe(false)
  })

  it('الأرقام والرموز والفرنسية بحروفها الخاصّة حاضرة', () => {
    expect(frenchReady('Bloc 20 — 6 alvéoles', 'Entraxe 60 cm · 2T10', null, undefined)).toBe(true)
    expect(frenchReady('Bloc 20', 'بلوك')).toBe(false)
  })
})

describe('inLocale: الفرنسية كي تكون، وإلّا الأصل', () => {
  it('على العربية السطر يرجع كيف ما هو', () => {
    const row = article({ name_fr: 'Porte' })
    expect(articleIn('ar', row)).toBe(row)
  })

  it('على الفرنسية كلّ خانة `x_fr` معبّية تاخذ بلاصة `x`', () => {
    const row = article({ name_fr: 'Porte en chêne', company_name_fr: 'La Maison des Portes (exemple)' })
    const out = articleIn('fr', row)
    expect(out.name).toBe('Porte en chêne')
    expect(out.company_name).toBe('La Maison des Portes (exemple)')
    expect(out.description).toBe('باب من خشب البلّوط.')
  })

  it('خانة فرنسية فارغة أو بيضاء ما تبدّل شيء، والسطر الأصلي ما يتمسّش', () => {
    const row = article({ name_fr: '   ', description_fr: '' })
    expect(articleIn('fr', row)).toBe(row)
    const filled = article({ name_fr: 'Porte' })
    articleIn('fr', filled)
    expect(filled.name).toBe('باب دخول بلّوط')
  })

  it('الشريك: الاسم، الجملة والتقديم', () => {
    const p = partnerIn('fr', { company_name: 'بيت الأبواب', tagline: 'باب لكلّ دار', presentation: 'نجارة', company_name_fr: 'Maison des Portes', tagline_fr: null, presentation_fr: 'Menuiserie' })
    expect([p.company_name, p.tagline, p.presentation]).toEqual(['Maison des Portes', 'باب لكلّ دار', 'Menuiserie'])
  })

  it('حقل وحيد (البانيير، الواجهة)', () => {
    expect(inLocale('fr', { company_name: 'شركة', company_name_fr: 'Société' }, ['company_name']).company_name).toBe('Société')
    expect(inLocale('fr', { name: 'قطعة', company_name: 'شركة', name_fr: null, company_name_fr: 'Société' }, ['name', 'company_name'])).toEqual({ name: 'قطعة', company_name: 'Société', name_fr: null, company_name_fr: 'Société' })
  })

  it('tagsIn: الكلمات العربية ما تبانش على الفرنسية', () => {
    expect(tagsIn('fr', ['Portes', 'باب دخول', 'Bois massif'])).toEqual(['Portes', 'Bois massif'])
    expect(tagsIn('ar', ['Portes', 'باب دخول'])).toEqual(['Portes', 'باب دخول'])
  })

  it('textIn: نصّنا بلغتين', () => {
    expect(textIn('ar', 'شرفة', 'Terrasse')).toBe('شرفة')
    expect(textIn('fr', 'شرفة', 'Terrasse')).toBe('Terrasse')
    expect(textIn('fr', 'شرفة', null)).toBe('شرفة')
    expect(textIn('fr', 'شرفة', ' ')).toBe('شرفة')
  })
})

describe('الصفحة الفرنسية «حاضرة»', () => {
  it('القطعة: اسمها ووصفها واسم شركتها بلا حرف عربي', () => {
    expect(articleReadyInFrench(article())).toBe(false)
    expect(articleReadyInFrench(article({ name_fr: 'Porte', description_fr: 'Bois' }))).toBe(false)
    expect(articleReadyInFrench(article({ name_fr: 'Porte', description_fr: 'Bois', company_name_fr: 'Maison' }))).toBe(true)
    // اسم فرنسي من الأصل ووصف فارغ: حاضرة بلا خانات فرنسية
    expect(articleReadyInFrench({ name: 'Porte BT-20', description: null, company_name: 'SOTUPORTE', name_fr: null, description_fr: null, company_name_fr: null })).toBe(true)
  })

  it('الشريك: اسمه وجملته وتقديمه', () => {
    const base = { company_name: 'بيت الأبواب', tagline: null, presentation: 'نجارة', company_name_fr: null, tagline_fr: null, presentation_fr: null }
    expect(partnerReadyInFrench(base)).toBe(false)
    expect(partnerReadyInFrench({ ...base, company_name_fr: 'Maison', presentation_fr: 'Menuiserie' })).toBe(true)
    expect(partnerReadyInFrench({ ...base, company_name_fr: 'Maison', presentation_fr: 'Menuiserie', tagline: 'باب لكلّ دار' })).toBe(false)
  })
})

describe('frenchMeta: Google ما يشوفش صفحة فرنسية بالعربي', () => {
  it('حاضرة: لا شيء يتبدّل', () => {
    expect(frenchMeta('fr', '/choix/art-00012', true)).toEqual({})
    expect(frenchMeta('ar', '/choix/art-00012', true)).toEqual({})
  })

  it('الفرنسية: noindex والروابط تتتبّع', () => {
    expect(frenchMeta('fr', '/choix/art-00012', false)).toEqual({ robots: { index: false, follow: true } })
  })

  it('العربية: canonical لروحها وhreflang بلا fr', () => {
    const meta = frenchMeta('ar', '/partenaires/frn-0018', false)
    const arabic = `${SITE_URL}/ar/partenaires/frn-0018`
    expect(meta).toEqual({ alternates: { canonical: arabic, languages: { ar: arabic, 'x-default': arabic } } })
    expect(JSON.stringify(meta)).not.toContain('/fr/')
  })

  it('صفحة القطعة وصفحة الشريك يستعملوها بالرابط الصغير', () => {
    expect(read('app/[locale]/choix/[ref]/page.tsx')).toContain('...frenchMeta(locale, `/choix/${articleSlug(raw.ref)}`, articleReadyInFrench(raw))')
    expect(read('app/[locale]/partenaires/[ref]/page.tsx')).toContain('...frenchMeta(locale, `/partenaires/${partnerSlug(raw.ref)}`, partnerReadyInFrench(raw))')
  })
})

describe('اسم المعماري تحت النماذج وفي الأولى', () => {
  it('النموذج ياخذ اسم المكتب بالفرنسية، والبطاقة وصفحة النموذج والأولى يعرضوه', () => {
    expect(read('lib/model-queries.ts')).toContain('suppliers(company_name, company_name_fr)')
    expect(read('lib/model-queries.ts')).toContain('architect_name_fr: suppliers?.company_name_fr ?? null')
    expect(read('components/ModelCard.tsx')).toContain("const architect = inLocale(locale, model, ['architect_name']).architect_name")
    expect(read('app/[locale]/modeles/[slug]/page.tsx')).toContain("const architect = inLocale(locale, model, ['architect_name']).architect_name")
    // الأولى = أقسام التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): شريط المعماريين ما عادش فيها؛
    // الأسماء اللي تبان فيها (الشركاء والقطع) تتقرا بالفرنسية كي تكون
    const bottom = read('components/ds/home/HomeBottom.tsx')
    // «شركاؤنا» (07/12/2026): اسم الشريك بالفرنسية كي يكون
    expect(read('app/[locale]/page.tsx')).toContain('name: partnerIn(locale, x).company_name,')
    expect(bottom).toContain("a: inLocale(locale, a, ['name', 'company_name'])")
  })
})

describe('sitemap', () => {
  const SITEMAP = read('app/sitemap.ts')
  it('الشركاء والقطع بالرابط الصغير اللي في الموقع، والفرنسية كي تكون حاضرة برك', () => {
    expect(SITEMAP).toContain('entries(`/partenaires/${partnerSlug(p.ref)}`, { priority: 0.5, changeFrequency: \'weekly\', french: partnerReadyInFrench(p) })')
    expect(SITEMAP).toContain('entries(`/choix/${articleSlug(a.ref)}`, { priority: 0.4, changeFrequency: \'weekly\', french: articleReadyInFrench(a) })')
    expect(SITEMAP).toContain("SEO_LOCALES.filter((locale) => french || locale !== 'fr')")
  })
})

describe('خانات النموذج', () => {
  it('frenchField: فارغة = null، مقصوصة ومحدودة', () => {
    expect(frenchField(form({ name_fr: '  ' }), 'name_fr', 120)).toBeNull()
    expect(frenchField(form({}), 'name_fr', 120)).toBeNull()
    expect(frenchField(form({ name_fr: 'x' }), 'name_fr', 120)).toBeNull()
    expect(frenchField(form({ name_fr: '  Porte  ' }), 'name_fr', 120)).toBe('Porte')
    expect(frenchField(form({ name_fr: 'a'.repeat(300) }), 'name_fr', 120)).toHaveLength(120)
  })

  it('partnerFrenchFrom: نموذج بلا الخانات ما يمسّش الفرنسية', () => {
    expect(partnerFrenchFrom(form({ company_name: 'شركة' }))).toEqual({})
    expect(partnerFrenchFrom(form({ company_name_fr: 'Société', tagline_fr: '', presentation_fr: 'Menuiserie' }))).toEqual({ company_name_fr: 'Société', tagline_fr: null, presentation_fr: 'Menuiserie' })
  })

  it('القطعة: الحفظ ياخذ name_fr وdescription_fr', () => {
    const action = read('lib/actions/articles.ts')
    expect(action).toContain("name_fr: frenchField(form, 'name_fr', 120)")
    expect(action).toContain("description_fr: frenchField(form, 'description_fr', 1200)")
  })

  it('الواجهة وبطاقة المزوّد في الإدارة يحفظو الاسم والجملة والتقديم بالفرنسية', () => {
    expect(read('lib/actions/partners.ts')).toContain('...partnerFrenchFrom(form)')
    expect(read('lib/actions/suppliers.ts')).toContain('...partnerFrenchFrom(form)')
    expect(read('components/admin/areas/partners/FileSection.tsx')).toContain('values={supplier} french />')
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')).toContain('<PartnerFrenchInputs')
  })

  it('خانات الفرنسية مكتوبة من اليسار وبلغتها', () => {
    for (const file of ['components/SupplierFields.tsx', 'app/[locale]/fournisseur/(portal)/articles/page.tsx', 'app/[locale]/fournisseur/(portal)/articles/[id]/page.tsx']) {
      const src = read(file)
      const inputs = src.match(/name="[a-z_]+_fr"[^>]*/g) ?? []
      expect(inputs.length, file).toBeGreaterThan(0)
      for (const input of inputs) expect(input, file).toContain('dir="ltr" lang="fr"')
    }
  })

  it('الكلمات بالعربية والفرنسية', () => {
    expect(Object.keys(ar.common.frenchVersion).sort()).toEqual(Object.keys(fr.common.frenchVersion).sort())
    expect(hasArabic(Object.values(fr.common.frenchVersion).join(' '))).toBe(false)
  })
})

describe('الميغراسيون', () => {
  it('الخانات الفرنسية اختيارية بحدودها', () => {
    expect(MIGRATION).toContain('add column if not exists name_fr text check (name_fr is null or length(trim(name_fr)) between 2 and 120)')
    expect(MIGRATION).toContain('add column if not exists description_fr text check (description_fr is null or char_length(description_fr) <= 1200)')
    expect(MIGRATION).toContain('add column if not exists company_name_fr text')
    expect(MIGRATION).toContain('add column if not exists tagline_fr text')
    expect(MIGRATION).toContain('add column if not exists presentation_fr text')
    expect(MIGRATION).not.toMatch(/not null/)
  })

  it('الفيوات الثلاثة تتعاود بالخانات الفرنسية في الآخر (create or replace ما يقبلش غير هكّا)', () => {
    for (const view of ['partner_directory', 'choice_catalogue', 'partner_banners']) {
      expect(MIGRATION).toContain(`create or replace view ${view}\nwith (security_invoker = true) as`)
    }
    expect(MIGRATION).toContain('s.tagline, s.tags, s.opening_hours, s.maps_url,\n  s.company_name_fr, s.tagline_fr, s.presentation_fr\nfrom suppliers s')
    expect(MIGRATION).toContain('x.family, x.logo_media_id,\n  x.name_fr, x.description_fr, x.company_name_fr\nfrom (')
    expect(MIGRATION).toContain("case when s.banner_status = 'published' then s.banner_text end as slogan,\n  d.company_name_fr\nfrom partner_directory d")
  })

  it('جدول البلوك بالفرنسية، بلا حرف عربي', () => {
    const french = MIGRATION.slice(MIGRATION.indexOf('-- ── طرق البناء'))
    const literals = [...french.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1])
    expect(literals.length).toBeGreaterThan(50)
    expect(literals.filter(hasArabic)).toEqual([])
    expect(french).toContain("('commerce', 'Commerces')")
    expect(french).toContain("'excluded_reason_fr'")
  })
})

describe('شركات «مثال» بالفرنسية', () => {
  type Company = { slug: string; company: string; company_fr?: string; tagline?: string; tagline_fr?: string; presentation_fr?: string; articles?: { name: string; name_fr?: string; desc?: string; desc_fr?: string }[] }
  const companies = JSON.parse(read('content/exemples/exemples.json')) as Company[]
  const DISCLAIMERS = ["Entreprise fictive créée par AL LABINA, ce n'est pas une vraie entreprise.", "Bureau fictif créé par AL LABINA, ce n'est pas un vrai bureau."]

  it.each(companies.map((c) => [c.slug, c] as const))('%s: اسم وتقديم بعلامة المثال، بلا حرف عربي', (_slug, c) => {
    expect(c.company_fr).toMatch(/\(exemple\)$/)
    expect(DISCLAIMERS.some((d) => c.presentation_fr?.startsWith(d))).toBe(true)
    if (c.tagline) expect(c.tagline_fr).toBeTruthy()
    const texts = [c.company_fr, c.tagline_fr, c.presentation_fr, ...(c.articles ?? []).flatMap((a) => [a.name_fr, a.desc_fr])]
    expect(texts.filter(hasArabic)).toEqual([])
    for (const a of c.articles ?? []) {
      expect(a.name_fr, a.name).toBeTruthy()
      if (a.desc) expect(a.desc_fr, a.name).toBeTruthy()
    }
  })

  it('السكربت يكتب الفرنسية ويفحص علامتها', () => {
    const seed = read('scripts/seed-examples.mjs')
    expect(seed).toContain('company_name_fr: c.company_fr ?? null')
    expect(seed).toContain('presentation_fr: c.presentation_fr ?? null')
    expect(seed).toContain("name_fr: a.name_fr ?? null, description_fr: a.desc_fr ?? null")
    expect(seed).toContain("const MARK_FR = '(exemple)'")
  })
})
