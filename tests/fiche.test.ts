import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRANCHES_MAX, TAGS_MAX, cleanLine, cleanMapsUrl, cleanTags, isMapsUrl, taglineOf, visibleTags } from '@/lib/partner-profile'

/**
 * صفحة الشركة (صاحب المشروع، 23/11/2026، بصور صفحة شركة في موقع آخر): ما يكتبه الشريك ليتعرّف عليه
 * الحريف — سطر، كلمات، أوقات، خريطة، فروع — وكيف تظهر. الفكرة من هناك، الألوان والنصوص من عندنا،
 * والاتّصال يتعدّى من اللَّبنة أوّلاً.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20261221090000_fiche_entreprise.sql')
// صفحة الشريك = partenaire.html (07/12/2026): الصفحة + PartnerDs (الخادم) + الفورم و«+» (المتصفّح)
const PAGE = ['app/[locale]/partenaires/[ref]/page.tsx', 'components/ds/partenaire/PartnerDs.tsx', 'components/ds/partenaire/PartnerAsk.tsx', 'components/ds/partenaire/PartnerPick.tsx'].map(read).join(' ')
const DIRECTORY = read('app/[locale]/partenaires/partenaires-view.tsx')
const ACTIONS = read('lib/actions/partners.ts')
const bodyOf = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  const next = ACTIONS.indexOf('\nexport async function', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}

describe('ما يكتبه الشريك', () => {
  it('الكلمات: فاصلة عربية أو لاتينية أو سطر، بلا تكرار، ثمانٍ على الأكثر', () => {
    expect(cleanTags('سيمان، حديد, ياجور\nرمل')).toEqual(['سيمان', 'حديد', 'ياجور', 'رمل'])
    expect(cleanTags('باب، باب ، BAB, bab')).toEqual(['باب', 'BAB'])
    expect(cleanTags('#لاكي، ا')).toEqual(['لاكي'])
    expect(cleanTags(Array.from({ length: 12 }, (_, i) => `كلمة ${i}`).join('،')).length).toBe(TAGS_MAX)
    expect(cleanTags('x'.repeat(31))).toEqual([])
    expect(cleanTags(undefined)).toEqual([])
  })

  it('السطر: بلا فراغات زائدة، مقصوص على حدّه، والفارغ لا شيء', () => {
    expect(cleanLine('  أبواب   على القياس  ', 160)).toBe('أبواب على القياس')
    expect(cleanLine('   ', 160)).toBeNull()
    expect(cleanLine('a'.repeat(200), 160)?.length).toBe(160)
  })

  it('رابط الخريطة من Google Maps وحده', () => {
    for (const ok of ['https://maps.app.goo.gl/AbC123', 'https://www.google.com/maps/place/x', 'https://goo.gl/maps/xyz', 'https://maps.google.tn/?q=1'])
      expect(isMapsUrl(ok), ok).toBe(true)
    for (const bad of ['http://maps.app.goo.gl/x', 'https://example.com/maps/x', 'https://maps.app.goo.gl.evil.com/x', 'javascript:alert(1)'])
      expect(isMapsUrl(bad), bad).toBe(false)
    expect(cleanMapsUrl('')).toBeNull()
    expect(cleanMapsUrl('https://evil.example/x')).toBe('invalid')
  })

  it('القاعدة تعيد نفس الحدود', () => {
    expect(SQL).toContain('check (cardinality(tags) <= 8)')
    expect(SQL).toContain('char_length(tagline) <= 160')
    // نفس عبارة الخريطة في العمود وفي الفروع
    expect(SQL.split("maps_url ~ '^https://(www\\.google\\.[a-z.]+/maps|maps\\.google\\.[a-z.]+|maps\\.app\\.goo\\.gl|goo\\.gl/maps)/'").length).toBe(3)
    expect(TAGS_MAX).toBe(8)
  })

  it('بطاقة الدليل: ثلاث كلمات والباقي عدد، والسطر من التعريف إن لم يُكتب', () => {
    expect(visibleTags(['a', 'b', 'c', 'd', 'e'])).toEqual({ shown: ['a', 'b', 'c'], more: 2 })
    expect(visibleTags(null)).toEqual({ shown: [], more: 0 })
    expect(taglineOf({ tagline: 'سطر', presentation: 'تعريف.' })).toBe('سطر')
    expect(taglineOf({ tagline: null, presentation: 'جملة أولى. جملة ثانية.' })).toBe('جملة أولى.')
    expect(taglineOf({ tagline: null, presentation: null })).toBeNull()
  })
})

describe('القاعدة والنظرة', () => {
  it('الفروع: جدول مغلق، والنظرة تحمل الجديد في آخرها', () => {
    expect(SQL).toContain('alter table partner_branches enable row level security')
    expect(SQL).toContain('references suppliers (id) on delete cascade')
    expect(SQL).toMatch(/create or replace view partner_directory\s+with \(security_invoker = true\)/)
    expect(SQL).toContain('p.is_free,\n  s.tagline, s.tags, s.opening_hours, s.maps_url\nfrom suppliers s')
    // الهاتف ما زال يتبع الباك
    expect(SQL).toContain('case when p.shows_phone then s.phone end as phone')
    expect(SQL).not.toMatch(/create policy/i)
  })

  it('الصفحة العمومية تقرأ النظرة، وهاتف الفرع يتبع هاتف الشريك', () => {
    expect(PAGE).not.toContain("from('suppliers')")
    expect(DIRECTORY).not.toContain("from('suppliers')")
    const queries = read('lib/partner-queries.ts')
    expect(queries).toContain("const shown = row.phone ? branches : branches.map((b) => ({ ...b, phone: null }))")
  })
})

describe('الفروع: شركة الجلسة وحدها', () => {
  it('الإضافة والنزع بهويّة الشريك، والنزع مقرون بشركته', () => {
    expect(bodyOf('addPartnerBranchAction')).toContain('await requireSupplier(locale)')
    expect(bodyOf('addPartnerBranchAction')).toContain('supplier_id: session.supplierId')
    expect(bodyOf('addPartnerBranchAction')).not.toMatch(/form\.get\('supplier_id'\)|str\(form, 'supplier_id'\)/)
    expect(bodyOf('removePartnerBranchAction')).toContain(".eq('id', id).eq('supplier_id', session.supplierId)")
    // عشرين من 04/12/2026: البنوك عندها برشا وكالات، والزايد يتخلّص في الباك (tests/fourou.test.ts)
    expect(BRANCHES_MAX).toBe(20)
    expect(bodyOf('addPartnerBranchAction')).toContain('>= BRANCHES_MAX')
  })

  it('الرسالة قبل العلامة #: «?ok=» بعد «#» لا يصل للخادم', () => {
    for (const name of ['addPartnerBranchAction', 'removePartnerBranchAction']) {
      expect(bodyOf(name)).not.toContain('vitrine#branches`')
      expect(bodyOf(name)).toContain('const at = (url: string) => `${url}#branches`')
    }
  })

  it('رابط خريطة غير Google يُرفض قبل الكتابة', () => {
    const save = bodyOf('savePartnerProfileAction')
    expect(save.indexOf("maps === 'invalid'")).toBeGreaterThan(-1)
    // قبل الكتابة (القراءة الأولى للمهنة والحالة تجي قبلها — السيكيوريتي، 24/11/2026)
    expect(save.indexOf("maps === 'invalid'")).toBeLessThan(save.indexOf('.update({ trade'))
  })
})

describe('الصفحة: الفكرة من هناك، والاتّصال من اللَّبنة', () => {
  it('أوّل زرّ في شريط الأفعال «اطلب ديفي من اللَّبنة» (أو الاستشارة، أو التمويل)', () => {
    const bar = PAGE.slice(PAGE.indexOf('id="partner-actions"'))
    expect(bar.indexOf('href="#contact"')).toBeGreaterThan(-1)
    expect(bar.indexOf('href="#contact"')).toBeLessThan(bar.indexOf('href={telHref}'))
  })

  it('لا بريد في الصفحة العمومية؛ واتساب على الرقم العمومي برك (ملفّو، 05/12/2026)', () => {
    // «لا واتساب» كان اختياري (23/11)؛ من 04/12 الحريف والشركة مباشرة، وملفّو «شركاء اللّبنة» فيه «واتساب مباشر»
    expect(PAGE).not.toMatch(/mailto:/)
    expect(PAGE).not.toMatch(/partner\.email/)
    // الشركة «مثال» ما عندهاش رقم حقيقي: واتساب اللّبنة (companyWhatsappHref)
    expect(PAGE).toContain('const whatsapp = example ? null : whatsappOf(partner.phone)')
    expect(PAGE.match(/wa\.me/g)).toHaveLength(1)
  })

  it('الروابط الخارجية لا تحمل الصفحة معها', () => {
    for (const m of PAGE.matchAll(/target="_blank"[^>]*/g)) expect(m[0]).toContain('rel="noopener noreferrer nofollow"')
  })

  it('الكاتالوج في صفحة الشركة يختار للزائر كذلك', () => {
    // الصفحة مخبّية (04/12/2026): الزرّ يتعرف في المتصفّح — الحريف والزائر يختارو، غيرهما لا
    // «+» متاع التصميم على السلّة الحقيقية (PartnerPick، 07/12/2026)
    expect(PAGE).toContain('<PvAdd locale={locale} articleId={a.article_id} back={here}')
    const picks = read('components/ds/partenaire/PartnerPick.tsx')
    expect(picks).toContain('<form action={pickArticleAction} className="ds-pv-addf">')
    expect(picks).toContain('if (user && !user.citizen) return null')
  })

  it('البحث في الدليل يقرأ السطر والكلمات', () => {
    // «شركاء اللّبنة» (05/12/2026): العنوان والامتياز زادة
    // التصميم الجديد (07/12/2026): نفس الحقول مطبّعة مرّة في الخادم، والمتصفّح يلوّج فيها كلمة بكلمة
    expect(DIRECTORY).toContain('normalizeSearch([x.company_name, x.tagline, x.presentation, p.trades[x.trade], x.address, x.perk.label, ...x.tags].filter(Boolean).join(\' \'))')
    expect(read('components/ds/partenaires/filter.ts')).toContain('words.every((x) => p.hay.includes(x))')
  })

  it('النصوص بالعربية والفرنسية', () => {
    for (const f of ['lib/i18n/ar.ts', 'lib/i18n/fr.ts']) {
      const src = read(f)
      for (const key of ['fiche: {', 'maps_invalid:', 'branch_label:', 'branches_full:', 'branchesTitle:', 'mapsUrlHint:']) expect(src.includes(key), `${f}: ${key}`).toBe(true)
    }
  })
})
