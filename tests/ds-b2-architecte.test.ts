import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * صفحة المعماري = architecte.html متاع التصميم (07/12/2026، الدفعة 2، «use every design I made exactly… a full remake»):
 * نفس الأقسام والكلاسات والحركة (architecte.js + gallery.js)، بالمعطيات الحقيقية، والصفحة مخبّية لكلّ زائر.
 * الاختبار يحرس اللي كانت الصفحة القديمة تعملو (التصاميم بالعدد، الفورم، «اختارو»، الخريطة…) باش ما يضيعش في النقل.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const DS = read('components/ds/architecte/ArchitectDs.tsx')
const ASK = read('components/ds/architecte/ArchitectAsk.tsx')
const PICK = read('components/ds/architecte/ArchitectPick.tsx')
const LIVE = read('components/ds/architecte/ArchitectLive.tsx')
const SLOTS = read('components/ds/architecte/ArchitectPortfolio.tsx')
const GALLERY = read('components/ds/architecte/gallery.ts')
const CSS = read('styles/ds-b2/architecte.css')
const PAGE = read('app/[locale]/partenaires/[ref]/page.tsx')

describe('صفحة المعماري كيما التصميم', () => {
  it('المعماري برك يمشي لـArchitectDs، والمعماري الداخلي يقعد على صفحة الشريك (التصميم يبعثو لـpartenaire.html)', () => {
    expect(PAGE).toContain("{raw.trade === 'architecte' ? <ArchitectDs locale={locale} slug={slug} /> : <PartnerDs locale={locale} slug={slug} />}")
    expect(DS).not.toContain('PartnerLegacy')
  })

  it('الغلاف والـCSS متاع التصميم، والأقسام بترتيبها ومعرّفاتها', () => {
    expect(DS).toContain('<div className="ds ds-c-architecte">')
    for (const c of ["import '@/styles/ds/architecte.css'", "import '@/styles/ds/gallery.css'", "import '@/styles/ds-b2/architecte.css'"]) expect(DS).toContain(c)
    expect(DS).toContain('<main id="main" className="aq" data-aq>')
    const order = [
      '<section className="aq-hero" aria-labelledby="aq-name">',
      '<nav className="aq-tabs"',
      '<section className="aq-sec aq-designs" id="designs"',
      '<section className="aq-sec aq-works" id="works"',
      '<article className="aq-where" id="where"',
      '<article className="aq-trust" id="trust"',
      '<section className="aq-sec aq-ask" id="ask"',
      '<section className="aq-sec aq-others"',
      '<div className="aq-dock" data-dock>',
    ].map((s) => DS.indexOf(s))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // التبويبات الخمسة تمشي للأقسام
    for (const tab of ['designs', 'works', 'where', 'trust', 'ask']) expect(DS).toContain(`data-tab="${tab}"`)
    // الروابط القديمة: #architect-designs (القائمة) و#contact (الفورم: ?modele=…#contact من النماذج والاختيارات)
    expect(DS).toContain('<ul className="aq-dz" id="architect-designs">')
    expect(ASK).toContain('<form className="aq-form" id="contact" data-form noValidate action={sendPartnerLeadAction} onSubmit={submit}>')
  })

  it('بطاقة التعريف: الشعار (ولّا الحرف)، «مثال» ولّا «ناشط/موثّق»، الخبرة، الاختصاصات، الهاتف وواتساب للجوّال برك', () => {
    for (const s of ['className="aq-id" data-id-card', 'className="aq-logo"', 'className="ds-aq-mono"', 'className="aq-tag aq-tag--ex"', 'className="aq-tag aq-tag--live"', 'className="aq-stats"', 'className="aq-sp"', 'className="aq-acts" data-acts', 'className="aq-acts2"', 'className="aq-ex-note"'])
      expect(DS).toContain(s)
    expect(DS).toContain("const verified = meta.get(partner.supplier_id)?.verified ?? false")
    // المثال ما عندوش رقم حقيقي: الأزرار تمشي للّبنة؛ واتساب على الجوّال برك (whatsappOf)
    expect(DS).toContain('const phone = example ? null : localDigits(partner.phone)')
    expect(DS).toContain('const wa = example ? null : whatsappOf(partner.phone)')
    expect(DS).toContain('companyWhatsappHref(waText)')
    expect(DS).toContain('to(`/architectes?specialite=${k}`)')
    // اللي كانت في الصفحة القديمة: الامتياز، «مميّز»، الكلمات، «على المكتب»
    for (const id of ['id="partner-perk"', 'id="partner-tags"', 'id="partner-tagline"', 'id="partner-about"', 'className="aq-tag ds-aq-tag-star"']) expect(DS).toContain(id)
  })

  it('تصاميمو: العدد من الإدارة، «شوف الكلّ» (?tous=1) في المتصفّح، وكلفة الهيكل بالحروف — بلا «تشطيب كامل»', () => {
    expect(DS).toContain('const shownDesigns = firstModels(allDesigns, modelSettings.architect_designs_count)')
    expect(DS).toContain('const moreDesigns = allDesigns.slice(shownDesigns.length)')
    expect(DS).toContain('<WhenParam name="tous" value="1">')
    expect(DS).toContain('<WhenParam name="tous" value="1" otherwise={seeAll}>')
    expect(DS).toContain('href={`${here}?tous=1#designs`}')
    expect(DS).toContain("run.result.stages.find((x) => x.stage === 'gros_oeuvre')?.low")
    expect(DS).toContain("readyStages(config, true, hasiba).includes('gros_oeuvre')")
    expect(DS).toContain('<AmountWords amount={d.cost} locale={locale} className="ds-words" />')
    expect(DS).not.toContain("'fini'")
    // بلا تصاميم: الورقة الفارغة و«نماذج جاهزين من معماريين آخرين»
    expect(DS).toContain('className="aq-blank"')
    expect(DS).toContain('<ul className="aq-dz aq-dz--others">')
  })

  it('«من خدمتو» و«يرسم في»: الصور بتعاليقها في العارض، والاختصاصات صور توضيحية محلّية (الـCSP ما يسمحش بـUnsplash)', () => {
    expect(DS).toContain('<ul className="aq-wk" id="partner-photos">')
    expect(DS).toContain('data-gallery="works"')
    expect(DS).toContain('<ul className="aq-spec" data-spec>')
    expect(DS).not.toMatch(/unsplash|openstreetmap\.org\/export\/embed/)
    expect(LIVE).toContain("G()?.set('works', { title, items: works })")
    expect(LIVE).toContain('installGallery()')
    // العارض (gallery.js) منقول، بالفرنسية والمراية
    expect(GALLERY).toContain('export function installGallery()')
    expect(GALLERY).toContain("window.ALB_GALLERY = { open, close: () => close('api'), set, get isOpen() { return Boolean(dlg && dlg.open); } };")
  })

  it('وين تلقاه: الخريطة الحقيقية (Leaflet) والطريق، العنوان والأوقات والموقع والفروع', () => {
    expect(DS).toContain('<PartnersMap pins={pin} mode="single"')
    expect(DS).toContain('const directions = directionsHref(partner)')
    for (const s of ['partner.address', 'partner.opening_hours', 'partner.website', 'partner.branches.map((b) =>', 'partner.order_number']) expect(DS).toContain(s)
    expect(CSS).toContain(':where(.ds-c-architecte) .ds-aq-map-live .shuraka-map')
  })

  it('«استشيرو»: الفعل الحقيقي، الخانة المخبّية وTurnstile، ?modele= من تصاميمو، وجواب الخادم', () => {
    expect(ASK).toContain("import { sendPartnerLeadAction } from '@/lib/actions/partners'")
    for (const n of ['name="locale"', 'name="partner"', 'name="message"', 'name="model"', 'name="company_url"', 'name="full_name"', 'name="phone"']) expect(ASK).toContain(n)
    expect(ASK).toContain('<Turnstile />')
    expect(ASK).toContain("const about = p.designs.find((d) => d.slug === params?.get('modele'))")
    expect(ASK).toContain("ok === 'consult_sent'")
    expect(DS).toContain("flashTexts(t, ['consult_sent', 'architect_chosen']")
    expect(DS).toContain('designs={allDesigns.map((m) => ({ slug: m.slug, title: titleOf(m) }))}')
  })

  it('«اختارو لمشروعي»: الحريف يبعث chooseArchitectAction، الزائر الورقة بالحساب، وحساب آخر ما يشوفوش', () => {
    expect(PICK).toContain("import { chooseArchitectAction } from '@/lib/actions/board'")
    expect(PICK).toContain('<form action={chooseArchitectAction} className="ds-aq-pickform">')
    expect(PICK).toContain('<input type="hidden" name="architect_id" value={architectId} />')
    expect(PICK).toContain('if (user) return null')
    expect(PICK).toContain('sheet.open({')
    expect(PICK).toContain("fetch('/api/projet/mine'")
  })

  it('صفحة مخبّية: بلا جلسة ولا كوكيز ولا عنوان في الخادم', () => {
    expect(DS).not.toMatch(/getSession|cookies\(|headers\(|searchParams/)
    // الرأس الطافي في الصفحة (للزوز: المعماري والشريك)
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path={`/partenaires/${partnerSlug(raw.ref)}`} overlay solid />')
    expect(PAGE).not.toMatch(/getSession|cookies\(|headers\(/)
  })

  it('Packs v2 (portfolio architecte): الخدمات من mission_types، المجموعات ومشاريع ملفّ الأعمال', () => {
    expect(SLOTS).toContain('<div id="architect-services" className="ds-aq-services">')
    expect(SLOTS).toContain('<div id="architect-portfolio" className="ds-aq-portfolio">')
    expect(DS).toContain('<ArchitectServices locale={locale} services={services} />')
    expect(DS).toContain('<ArchitectPortfolio locale={locale} collections={collections} projects={projects} />')
    expect(DS).toContain('architectWorks(partner, locale, t, zoneOf)')
    const WORKS = read('lib/ds/portfolio.ts')
    expect(WORKS).toContain('const missions = t.archi.missions as Record<string, string>')
    expect(WORKS).toContain('partner.mission_types ?? []')
  })

  it('الفرنسية بالمراية، و44 px للصبع', () => {
    // الأسهم في الفرنسي: قاعدة وحدة للموقع الكلّ (styles/ds-extra.css)، بلا قلب ثاني في الصفحة (يتقلبو مرّتين)
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) :not(.arrow-swap) > svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
    expect(CSS).not.toMatch(/\[dir='ltr'\][^{]*(arrow-swap|i-arrow|\.i)[^{]*\{ (scale|transform: (scaleX|translateX))/)
    expect(CSS).toContain('@media (pointer: coarse)')
    expect(DS).toMatch(/L\('استشيرو', 'Le consulter'\)/)
  })
})
