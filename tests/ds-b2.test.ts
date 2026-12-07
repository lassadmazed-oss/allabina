import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * الدفعة 2 من إعادة التصميم (07/12/2026، «use every design I made exactly… a full remake»): صفحات الشركاء.
 * هنا: «باكات الشركاء» (packs.html)، «اللّبنة للشركاء» (pro.html)، «شكون باش يرسم دارك؟» (architectes.html)
 * وصفحة الشريك (partenaire.html). الدليل، «الدليل» (annuaire)، «الإشهار» والمعماري: tests/ds-b2-*.test.ts.
 * الاختبار يحرس: نفس الأقسام بترتيبها وكلاساتها، الـCSS متاع التصميم، المعطيات من القاعدة، الصفحة مخبّية
 * (بلا جلسة في الخادم)، واللي كانت الصفحات القديمة تعملو (باش ما يضيعش في النقل).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const inOrder = (src: string, parts: string[]) => {
  const at = parts.map((p) => src.indexOf(p))
  expect(at.every((i) => i >= 0), parts.filter((_, k) => at[k] < 0).join(' | ')).toBe(true)
  expect([...at].sort((a, b) => a - b)).toEqual(at)
}
const NO_SESSION = /getSession|cookies\(|headers\(/

describe('«باكات الشركاء» = packs.html', () => {
  const VIEW = read('app/[locale]/packs/packs-view.tsx')
  const DS = read('components/ds/packs/PacksDs.tsx')
  it('الصفحة مخبّية، والـCSS متاع التصميم', () => {
    expect(read('app/[locale]/packs/page.tsx')).toContain('export const revalidate = 300')
    for (const css of ["import '@/styles/ds/packs.css'", "import '@/styles/ds-b2/packs.css'"]) expect(VIEW).toContain(css)
    expect(VIEW).toContain('<div className="ds ds-c-packs">')
    expect(VIEW + DS).not.toMatch(NO_SESSION)
  })
  it('الأقسام بترتيب التصميم', () => {
    inOrder(DS, ['<section className="pa-hero" aria-labelledby="pa-title" data-animate>', '<section className="pa-plans"', '<section className="pa-how" id="ishtirak"'])
    expect(VIEW).toContain('<section className="pa-more"')
  })
  it('الباكات والأسوام من الإدارة (موش packs-data.js)، وكلّ سوم بالحروف تحتو', () => {
    for (const q of ['publicPacks()', 'publicLaunchOffer()', 'publicPackSettings()']) expect(VIEW).toContain(q)
    expect(VIEW + DS).not.toMatch(/from ['"].*packs-data/)
    expect(DS).toContain('<AmountWords amount={price.v} locale={locale} className="ds-words" />')
  })
  it('Packs v2: الجمهور، الحدود الجديدة، الخدمة باللغة، «سعر بعد التجربة»، والملاحظة تحت باكات المعماري', () => {
    const PERKS = read('components/ds/packs/perks.ts')
    // الجمهور يفرز (المعماري ما يشوفش باكات المزوّد)، و«Bureau» المطفي ما يجيش: publicPacks ← getPacks() بالمفعّلين برك
    expect(VIEW).toContain('audience: p.audience,')
    expect(DS).toContain('all.filter((p) => packFitsAudience(p, aud))')
    expect(read('lib/public-cache.ts')).toContain("export const publicPacks = kept('packs', () => getPacks())")
    expect(read('lib/partner-queries.ts')).toMatch(/getPacks = cache\(async \(activeOnly = true\)[\s\S]{0,600}if \(activeOnly\) query = query\.eq\('is_active', true\)/)
    // الحدود: المزوّد (كاتالوجات، تصاور كلّ قطعة، مشاريع مرجعية، طلبات التسعيرة) والمعماري (مشاريع، تصاور كلّ مشروع، مجموعات)
    for (const k of ['pack.max_catalogs', 'pack.max_article_photos', 'pack.max_ref_projects', 'pack.max_projects', 'pack.max_project_photos', 'pack.max_collections']) expect(PERKS).toContain(k)
    expect(PERKS).toContain("const service = locale === 'fr' ? pack.service_fr || pack.service_ar : pack.service_ar || pack.service_fr")
    expect(VIEW).toContain("service: (locale === 'fr' ? p.service_fr || p.service_ar : p.service_ar || p.service_fr) || null,")
    // «سعر يُثبّت بعد التجربة»: لا رقم، لا فاتورة، لا عام
    expect(VIEW).toContain("year: p.sells_annual && !p.price_on_request ? periodPrice(p, 'year', settings.annual_discount_rate) : null,")
    expect(DS).toContain('const quote = pack && !pack.isFree && !pack.priceOnRequest ? quoteSubscription(')
    expect(DS).toContain("<b>{L('سعر يُثبّت بعد التجربة', 'Tarif pilote / sur demande')}</b>")
    // الملاحظة للمعماري والمعماري الداخلي
    expect(DS).toContain('<p className="pa-foot ds-pa-note" id="packs-arch-note">')
    expect(VIEW).toContain('notes={{ architect: t.partners.bArchOptionalSub, interior: t.partners.bArchOptionalSub }}')
    // كلّ مبلغ بحروفو: التخفيض في الفاتورة زادة
    expect(DS).toContain('<AmountWords amount={quote.discount} locale={locale} className="ds-words" />')
  })
})

describe('«اللّبنة للشركاء» = pro.html', () => {
  const PAGE = read('app/[locale]/pro/page.tsx')
  const DS = read('components/ds/pro/ProDs.tsx')
  const LIVE = read('components/ds/pro/ProLive.tsx')
  it('الصفحة مخبّية، الرأس الطافي، والـCSS متاع التصميم', () => {
    expect(PAGE).toContain('export const revalidate = 300')
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path="/pro" overlay solid />')
    for (const css of ["import '@/styles/ds/pro.css'", "import '@/styles/ds-b2/pro.css'"]) expect(PAGE).toContain(css)
    expect(DS).toContain('<div className="ds ds-c-pro">')
    expect(PAGE + DS + LIVE).not.toMatch(NO_SESSION)
  })
  it('الأقسام بترتيب التصميم: الواجهة، «وين يلقاك اللي يبني؟»، الخطوات، الباكات، الآخر', () => {
    inOrder(LIVE, ['<section className="po-hero"', '<section className="po-where" id="win"', '<section className="po-steps" id="steps"', '<section className="po-packs" id="packs"', '<section className="po-end"'])
  })
  it('المعطيات من القاعدة، والتليفون متاع اللّبنة', () => {
    for (const q of ['publicPacks()', 'publicDirectory(undefined, undefined, undefined)']) expect(DS).toContain(q)
    expect(DS).toContain('phone={{ href: companyPhoneHref(), label: companyPhoneLabel() }}')
  })
})

describe('«شكون باش يرسم دارك؟» = architectes.html', () => {
  const VIEW = read('app/[locale]/architectes/architectes-view.tsx')
  it('الصفحة مخبّية، والـCSS متاع التصميم', () => {
    expect(read('app/[locale]/architectes/page.tsx')).toContain('export const revalidate = 300')
    for (const css of ["import '@/styles/ds/architectes.css'", "import '@/styles/ds-b2/architectes.css'"]) expect(VIEW).toContain(css)
    expect(VIEW).toContain('<div className="ds ds-c-architectes">')
  })
  it('الأقسام بترتيب التصميم، والمعماريين من الدليل', () => {
    inOrder(VIEW, ['<section className="ah-hero" aria-labelledby="ah-title" data-animate>', '<section className="ah-list" id="ah-list"', '<section className="ah-pro"'])
    expect(VIEW).toContain("publicDirectory('architecte', undefined, undefined)")
    expect(VIEW).toContain("publicDirectory('architecteinterieur', undefined, undefined)")
  })
})

describe('صفحة الشريك = partenaire.html', () => {
  const PAGE = read('app/[locale]/partenaires/[ref]/page.tsx')
  const DS = read('components/ds/partenaire/PartnerDs.tsx')
  const ASK = read('components/ds/partenaire/PartnerAsk.tsx')
  const PICK = read('components/ds/partenaire/PartnerPick.tsx')
  const LIVE = read('components/ds/partenaire/PartnerLive.tsx')
  const SLOTS = read('components/ds/partenaire/PartnerSlots.tsx')
  const CSS = read('styles/ds-b2/partenaire.css')

  it('المعماري لصفحتو، والباقي (المزوّد، البنك، المعماري الداخلي) لـPartnerDs؛ الرأس الطافي في الصفحة', () => {
    expect(PAGE).toContain("{raw.trade === 'architecte' ? <ArchitectDs locale={locale} slug={slug} /> : <PartnerDs locale={locale} slug={slug} />}")
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path={`/partenaires/${partnerSlug(raw.ref)}`} overlay solid />')
    expect(PAGE).toContain('export const revalidate = 300')
    expect(PAGE + DS).not.toMatch(NO_SESSION)
  })

  it('الغلاف والـCSS متاع التصميم، والأقسام بترتيبها', () => {
    expect(DS).toContain('<div className="ds ds-c-partenaire ds-c-gallery">')
    for (const css of ["import '@/styles/ds/partenaire.css'", "import '@/styles/ds/gallery.css'", "import '@/styles/ds-b2/partenaire.css'"]) expect(DS).toContain(css)
    inOrder(DS, [
      '<main id="main" className="pv">',
      '<section className="pv-hero" aria-labelledby="pv-name" data-animate>',
      '<nav className="pv-bc"',
      'data-cover data-up',
      '<div className="pv-id" id="partner-head"',
      '<div className="pv-acts" id="partner-actions">',
      '<section className="pv-body"',
      '<section className="pv-sec" id="partner-articles"',
      '<ul className="pv-models" id="architect-designs">',
      '<section className="pv-sec pv-info"',
      '<dl className="pv-facts" id="trust">',
      '<section className="pv-sec" id="location"',
      '<ul className="pv-others">',
      '<aside className="pv-side" id="contact"',
      '<Link className="pv-start" href={to(\'/commencer\')}>',
      '<div className="pv-dock" data-dock aria-hidden="true">',
      '<PartnerLive title={name} photos={photos} />',
    ])
  })

  it('«مثال» ظاهرة، ورقم اللّبنة عوض رقم ما ثمّاش', () => {
    expect(DS).toContain('const example = isExampleName(raw.company_name)')
    expect(DS).toContain('<p className="pv-sample">')
    expect(DS).toContain("const telHref = phone ? `tel:+216${phone}` : example ? companyPhoneHref() : null")
    expect(DS).toContain("{isExampleName(x.company_name) && <i className=\"ds-pv-ex\">{L('مثال', 'Exemple')}</i>}")
  })

  it('المنتجات: الثمن والوحدة والمرحلة، المبلغ بالحروف، و«+» على السلّة الحقيقية', () => {
    expect(DS).toContain('<AmountWords amount={a.price} locale={locale} className="ds-words" />')
    expect(DS).toContain('<i>{t.choices.unit[a.quantity_mode]}</i>')
    expect(DS).toContain('const stageOf = (category: string) => stagesForCategory(category, stages)[0]')
    expect(DS).toContain('const articles = catalogue.slice(0, partner.max_articles)')
    expect(PICK).toContain('<form action={pickArticleAction} className="ds-pv-addf">')
    expect(PICK).toContain("fetch('/api/projet/mine'")
    expect(PICK).toContain('if (!force && !readAccountHint()) {')
    expect(PICK).toContain('{sum > 0 && <AmountWords amount={sum} locale={locale} className="ds-words" />}')
  })

  it('الفورم على الفعل الحقيقي: الخانة الخفيّة، Turnstile، المبلغ والمدّة للبنك، ?modele= و?ok/?err', () => {
    expect(ASK).toContain('action={sendPartnerLeadAction}')
    expect(ASK).toContain('<input name="company_url" tabIndex={-1} autoComplete="off" />')
    expect(ASK).toContain('<Turnstile />')
    expect(ASK).toContain('name="amount"')
    expect(ASK).toContain('name="duration_years" defaultValue="15"')
    expect(ASK).toContain("const about = p.designs.find((d) => d.slug === params?.get('modele'))")
    expect(ASK).toContain("const OK = { contact: 'lead_sent', consultation: 'consult_sent', financing: 'financing_sent' } as const")
    expect(DS).toContain("{kind === 'financing' && <p className=\"ds-pv-note\">{t.bank.notAdvice}</p>}")
  })

  it('كانو في الصفحة القديمة: الامتياز، الكلمات، واتساب، الموقع، «اطبع»، الخريطة، الفروع، «موثّق»، المرجع، المراحل', () => {
    for (const s of ['id="partner-perk"', 'id="partner-tags"', 'id="partner-tagline"', 'id="partner-about"', 'id="partner-verified"', 'id="partner-stages"', 'id="partner-catalogue-link"', 'id="works"', 'data-print'])
      expect(DS).toContain(s)
    expect(DS).toContain('<PartnersMap pins={pin} mode="single" className="ds-pv-leaflet"')
    expect(DS).toContain('<ul className="ds-pv-branches"')
    expect(DS).toContain('{L(\'المرجع\', \'Référence\')} <bdi dir="ltr">{partner.ref}</bdi>')
    expect(LIVE).toContain('window.print()')
    // تصاميم المعماري الداخلي: العدد من الإدارة، و«شوف الكلّ» في المتصفّح
    expect(DS).toContain('const shownDesigns = firstModels(designs, modelSettings.architect_designs_count)')
    expect(DS).toContain('<Link id="architect-designs-all" className="pv-more" href={`${here}?tous=1#architect-designs`}>')
  })

  it('«+» يخلّي الصفحة في بلاصتها، والسلّة تتعاود تتقرا حتّى كي الصفحة تتركّب من جديد', () => {
    const PICK = read('components/ds/partenaire/PartnerPick.tsx')
    expect(PICK).toContain('let awaiting: number | null = null')
    expect(PICK).toContain('if (pending) awaiting ??= window.scrollY')
    expect(PICK).toMatch(/window\.scrollTo\(\{ top: y, behavior: 'instant' \}\)\s*load\(true\)\s*reloadHeaderAccount\(locale\)/)
  })

  it('Packs v2 بنفس المعرّفات: خدمات وملفّ أعمال المعماري الداخلي، ومشاريع مرجعية للباقين (موش البنك)', () => {
    for (const id of ['id="architect-services"', 'id="architect-portfolio"', 'id="partner-references"']) expect(SLOTS).toContain(id)
    expect(DS).toContain('<PartnerServices locale={locale} services={services} />')
    expect(DS).toContain("kind !== 'financing' && <PartnerReferences locale={locale} projects={projects} />")
    expect(DS).toContain("arch ? architectWorks(partner, locale, t, zoneOf) : kind !== 'financing' ? referenceWorks(partner, locale, t, zoneOf)")
    const WORKS = read('lib/ds/portfolio.ts')
    // نفس الحدود متاع الصفحة القديمة (afcd229)
    expect(WORKS).toContain('getArchitectCollections(partner.supplier_id, partner.max_collections ?? 2)')
    expect(WORKS).toContain("getPartnerProjects(partner.supplier_id, 'portfolio', { maxProjects: partner.max_projects ?? 6, maxPhotosPerProject: partner.max_project_photos ?? 8 })")
    expect(WORKS).toContain("getPartnerProjects(partner.supplier_id, 'reference', { maxProjects: partner.max_ref_projects ?? 3, maxPhotosPerProject: partner.max_article_photos ?? 4 })")
    expect(WORKS).toContain('t.nav.rfqModes[p.supply_mode]')
    expect(WORKS).toContain('t.nav.projectRoles[r]')
    expect(WORKS).not.toMatch(NO_SESSION)
  })

  it('الفرنسية بالمراية، و44 px للصبع', () => {
    // الأسهم في الفرنسي: قاعدة وحدة للموقع الكلّ (styles/ds-extra.css)، بلا قلب ثاني في الصفحة (يتقلبو مرّتين)
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) :not(.arrow-swap) > svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
    expect(CSS).not.toMatch(/\[dir='ltr'\][^{]*(arrow-swap|i-arrow|\.i)[^{]*\{ (scale|transform: (scaleX|translateX))/)
    expect(CSS).toContain("[dir='ltr'] :where(.ds-c-partenaire) .pv-bc .i { transform: rotate(-90deg); }")
    expect(CSS).toMatch(/@media \(pointer: coarse\) \{[^@]*\.pv-add \{ width: 44px; height: 44px; \}/)
  })
})
