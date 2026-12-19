import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { UPLOAD_RULES } from '@/lib/files'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { ARCHITECT_TRADES, TRADES, UNLIMITED_ARTICLES, isTrade, isUnlimited } from '@/lib/partners'
import { ABOUT_MIN, APPLICATIONS_PER_DAY, CRAFTS, PRO_STATUSES, cleanExperience, isCraft, isProStatus } from '@/lib/pros'

/**
 * وجهة صاحب المشروع، 19/11/2026 مساءً (كلام منطوق):
 *   «في ليزوفر ما فمّاش مهني: فمّا مزوّد، ديزارشيتاكت، وبنوك» · «المهني اللي يحبّ يخدم يبعث لنا السي في
 *   نتاعو للإدارة؛ كان شافت يستحقّ، نكلّموه — حتّى واحد ترونسبورتور» · «الـ199 نخلّيو له إيليميتي،
 *   الـ119 ستّين، الـ59 عشرة» · «بانيير إشهاري للّي يشري باك، ديما موجود، رولون» · «كلّ نموذج فوق
 *   منّو الأرشيتاكت X مثلاً» · «عندنا الأرشيتاكت انتيريور» · «ديمونستراسيون حقيقية كيفاش يتبنى».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261128090000_pros_bannieres.sql')
const PARTNERS = read('lib/actions/partners.ts')
const PROS = read('lib/actions/pros.ts')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('الشركاء: مزوّدون بكلّ أنواعهم، معماريون، معماريون داخليون، وبنوك', () => {
  it('ثلاث مهن تُزاد، ولا واحدة تُسحب', () => {
    for (const trade of ['architecteinterieur', 'aluminium', 'vitrerie']) {
      expect(isTrade(trade), trade).toBe(true)
      expect((ar.partners.trades as Record<string, string>)[trade], trade).toBeTruthy()
      expect((fr.partners.trades as Record<string, string>)[trade], trade).toBeTruthy()
    }
    const before = read('supabase/migrations/20261124090000_architectes_banques.sql').match(/check \(trade in \(([\s\S]*?)\)\)/)
    for (const m of before![1].matchAll(/'([a-z]+)'/g)) expect(TRADES as readonly string[], m[1]).toContain(m[1])
    // ومعها «مزوّد» للتسجيل بلا مهنة، وثمانية وثلاثون صنف مزوّد (24/11/2026)
    expect(TRADES.length).toBe(54)
  })

  it('المعماري الداخلي مهنة قائمة بذاتها، تظهر في «اختر معماريك»', () => {
    expect([...ARCHITECT_TRADES]).toEqual(['architecte', 'architecteinterieur'])
    const page = read('app/[locale]/architectes/architectes-view.tsx')
    // architectes.html (07/12/2026): الزوز في نفس القائمة، و«تصميم داخلي» (?type=interieur) = المعماري الداخلي ولّا اختصاص الديكور
    expect(page).toContain("publicDirectory('architecte', undefined, undefined), publicDirectory('architecteinterieur', undefined, undefined)")
    expect(page).toContain("const isInterior = (x: Office) => x.trade === 'architecteinterieur' || x.specialties.includes('interieur')")
    expect(page).toContain("const type = sp.type === 'interieur' ? 'interieur' : ''")
    expect(page).toContain("const specialty = sp.specialite && isSpecialty(sp.specialite) ? sp.specialite : ''")
    for (const dict of [ar, fr]) for (const k of ARCHITECT_TRADES) expect(dict.archi.kinds[k], k).toBeTruthy()
    // ولوحة الحريف لا تقبل معمارياً للمشروع غير «architecte»: الداخلي لا يأخذ الرخصة
    expect(read('lib/actions/board.ts')).toContain(".eq('trade', 'architecte')")
  })
})

describe('الكاتالوج: 10 · 60 · بلا حدّ', () => {
  it('الباك الأعلى بلا حدّ؛ الآخران كما هما', () => {
    expect(SQL).toContain("update packs set max_articles = 5000 where code = 'premium';")
    expect(SQL).not.toMatch(/update packs set max_articles = \d+ where code = '(essentiel|pro)'/)
    const first = read('supabase/migrations/20261122090000_partenaires_packs.sql')
    expect(first).toMatch(/\('essentiel',[^)]*\b59,\s+6,\s+10,/)
    expect(first).toMatch(/\('pro',[^)]*\b119,\s+20,\s+60,/)
    expect(UNLIMITED_ARTICLES).toBe(5000)
    expect(isUnlimited(5000)).toBe(true)
    expect(isUnlimited(300)).toBe(false)
    // «بلا حدّ» يُكتب كلاماً في الصفحة، لا رقماً
    expect(read('components/PackBenefits.tsx')).toContain('{isUnlimited(pack.max_articles) ? (')
    expect(ar.partners.articlesUnlimited).toContain('بلا حدّ')
  })
})

describe('البانيير الإشهاري: ميزة من يشري باكاً، دوّار، ديما موجود', () => {
  it('كلّ باك مدفوع يحمله، المجّاني لا — ويُبدَّل لكلّ باك من اللوحة', () => {
    expect(SQL).toContain('add column has_banner boolean not null default false')
    expect(SQL).toContain('update packs set has_banner = true where not is_free;')
    expect(bodyOf(PARTNERS, 'savePackAction')).toContain("has_banner: fixed ? false : str(form, 'has_banner') === 'on'")
    // a bank or an architect has no items in the showcase: the logo only (10/12/2026)
    expect(read('components/PackBenefits.tsx')).toContain("{pack.has_banner && <li>{audience === 'catalogue' ? p.bBanner : p.bBannerLogo}</li>}")
  })

  it('من يدور يُقرأ من نظرة واحدة: شريكٌ ظاهر باكُه يحمل البانيير', () => {
    expect(SQL).toMatch(/create view partner_banners\s+with \(security_invoker = true\)/)
    expect(SQL).toContain('from partner_directory d')
    expect(SQL).toContain('where p.has_banner;')
    const strip = read('components/BannerStrip.tsx')
    expect(read('lib/partner-queries.ts')).toContain(".from('partner_banners')")
    expect(strip).not.toMatch(/from\('suppliers'\)|sb\(\)/)
    // البانيير يفتح صفحة الشريك في المنصّة: لا رابط خارجي ولا صورة مرفوعة
    expect(strip).toContain('href={`/${locale}/partenaires/${partnerSlug(b.ref)}`}')
    expect(strip).not.toMatch(/https?:\/\//)
  })

  it('الجملة لا تظهر قبل مصادقة الفريق', () => {
    expect(SQL).toContain("case when s.banner_status = 'published' then s.banner_text end as slogan")
    const save = bodyOf(PARTNERS, 'saveBannerSloganAction')
    expect(save).toContain('await requireSupplier(locale)')
    expect(save).toContain("banner_status: 'pending'")
    expect(save).toContain(".eq('id', session.supplierId)")
    expect(save).not.toMatch(/str\(form, 'supplier_id'\)/)
    const decide = bodyOf(PARTNERS, 'decideBannerSloganAction')
    expect(decide).toContain("await requireStaff(locale, 'suppliers.content')")
    expect(decide).toContain(".eq('banner_status', 'pending')")
    expect(decide).toContain("if (!publish && reason.length < 3)")
    for (const dict of [ar, fr]) {
      expect(dict.journal.actions['partner.slogan']).toBeTruthy()
      expect(dict.journal.actions['partner.slogan_decide']).toBeTruthy()
    }
  })

  it('في كلّ صفحة عمومية، والحركة تتوقّف لمن طلب تقليلها', () => {
    const header = read('components/PublicHeader.tsx')
    expect(header).toContain('<BannerStrip locale={locale} t={t} invite={')
    // 04/12/2026: الدوران ولّا في المتصفّح (components/LoopTrack.tsx) والسطر يتسحب باليد؛ «حركة أقلّ» = بلا دوران
    const css = read('app/globals.css')
    expect(css).not.toContain('@keyframes banner-roll-rtl')
    expect(css).toMatch(/\.banner-strip \{\s+overflow-x: auto;/)
    expect(read('components/LoopTrack.tsx')).toContain('if (reduce.matches || hover || hold || focus || time - touched < RESUME_MS')
  })
})

describe('«مهني تحبّ تخدم؟»: طلبٌ للإدارة، لا باك ولا صفحة عمومية', () => {
  it('الحِرف والحالات: نفس القوائم في الشفرة والنصوص وقيد القاعدة', () => {
    expect(CRAFTS).toContain('transporteur')
    expect(CRAFTS[CRAFTS.length - 1]).toBe('autre')
    for (const dict of [ar, fr]) {
      for (const craft of CRAFTS) expect((dict.pros.crafts as Record<string, string>)[craft], craft).toBeTruthy()
      for (const status of PRO_STATUSES) expect(dict.pros.statuses[status], status).toBeTruthy()
    }
    expect(SQL).toContain("check (status in ('new', 'contacted', 'accepted', 'refused'))")
    expect(isCraft('macon')).toBe(true)
    expect(isCraft('notaire')).toBe(false)
    expect(isProStatus('accepted')).toBe(true)
    expect(isProStatus('deleted')).toBe(false)
    expect(cleanExperience('')).toBeNull()
    expect(cleanExperience('12')).toBe(12)
    expect(cleanExperience('99')).toBeUndefined()
    expect(cleanExperience('1 an')).toBeUndefined()
  })

  it('بلا حساب، فلا يُصدَّق إلّا ما يُفحص: خانة خفيّة، حدٌّ في اليوم، والملفّ يُفحص قبل الكتابة', () => {
    const body = bodyOf(PROS, 'submitProApplicationAction')
    expect(body).not.toMatch(/require(Staff|Supplier|Citizen)\(/)
    expect(body).toContain('normalizePhone(')
    expect(body).toContain("if (str(form, 'company_url') !== '') redirect(done)")
    expect(body).toContain('APPLICATIONS_PER_DAY')
    expect(APPLICATIONS_PER_DAY).toBeLessThanOrEqual(3)
    expect(ABOUT_MIN).toBeGreaterThanOrEqual(10)
    // الترتيب: الحدّ ← فحص الملفّ وتخزينه ← الكتابة؛ وإن فشلت الكتابة يُمحى الملفّ
    expect(body.indexOf('APPLICATIONS_PER_DAY')).toBeLessThan(body.indexOf("storeUpload('candidature'"))
    expect(body.indexOf("storeUpload('candidature'")).toBeLessThan(body.indexOf(".from('pro_applications')\n    .insert("))
    expect(body).toContain("if (stored?.ok) await removeStored('candidature', stored.file.path)")
    expect(read('app/[locale]/professionnels/page.tsx')).toContain('name="company_url"')
    // ملفّ واحد صغير: PDF أو صورة، إلى أربعة ميغا
    expect(UPLOAD_RULES.candidature.maxBytes).toBe(4 * 1024 * 1024)
    expect([...UPLOAD_RULES.candidature.accept].sort()).toEqual(['application/pdf', 'image/jpeg', 'image/png'])
  })

  it('لا يُنشر شيء: الجدول مقفل، الملفّ للفريق وحده، والقرار بصلاحية إدارة الشركاء', () => {
    expect(SQL).toContain('alter table pro_applications enable row level security;')
    const route = read('app/api/files/[kind]/[id]/route.ts')
    const branch = route.slice(route.indexOf("if (kind === 'candidature') {"))
    expect(branch).toContain("if (session.kind !== 'staff' || !partnersOffice(session.permissions)) return notFound()")
    // بعد فحص الجلسة، لا قبله: ليس من الملفّات العمومية
    expect(route.indexOf("if (kind === 'candidature') {")).toBeGreaterThan(route.indexOf('if (!session) return new Response(null, { status: 401 })'))
    const status = bodyOf(PROS, 'setProApplicationStatusAction')
    expect(status).toContain("await requireStaff(locale, 'suppliers.followup')")
    expect(status).toContain("audit(actor, 'pro.status', 'pro_application'")
    // the partners' office, not the sales agent (lib/partner-office-guard.ts, 11/12/2026)
    expect(read('app/[locale]/admin/candidatures/page.tsx')).toContain('await requirePartnersOffice(locale)')
    // ولا صفحة عمومية تقرأ الطلبات
    for (const page of ['app/[locale]/professionnels/page.tsx', 'app/[locale]/page.tsx', 'app/[locale]/packs/packs-view.tsx']) expect(read(page), page).not.toMatch(/pro_applications|getProApplications/)
    for (const dict of [ar, fr]) {
      expect(dict.journal.actions['pro.status']).toBeTruthy()
      expect((dict.journal.entities as Record<string, string>).pro_application).toBeTruthy()
    }
  })

  it('المهني لا يشري باكاً: قسمه في الصفحة الأولى يحيله إلى صفحته، وما عادش في /pro ولا في /packs', () => {
    // Saif 19/12/2026: «تخدم بيديك؟» out of /pro and /packs, its own section on the home page after the team
    const section = read('components/ds/home/HomeHirafiyin.tsx')
    expect(section).toContain("const page = `/${locale}/professionnels`")
    expect(section).toContain('href={`${page}#form`}')
    const home = read('app/[locale]/page.tsx')
    expect(home.indexOf('<HomeHirafiyin locale={locale} />')).toBeGreaterThan(home.indexOf('<HomeTeam locale={locale} />'))
    expect(home.indexOf('<HomeHirafiyin locale={locale} />')).toBeLessThan(home.indexOf('<HomeFaq locale={locale} />'))
    for (const f of ['app/[locale]/packs/packs-view.tsx', 'components/ds/pro/ProLive.tsx']) {
      expect(read(f), f).not.toContain('/professionnels')
      expect(read(f), f).not.toContain('تخدم بيديك')
    }
    expect(read('components/SiteFooter.tsx')).toContain("to('/professionnels')")
    expect(ar.pros.notPack).toContain('ليس باكاً')
    expect(ar.pros.lede).toContain('ناقل')
  })
})

describe('النماذج: «المعماري X» مثالاً، بلا اسم مخترَع يُقدَّم كأنّه حقيقي', () => {
  it('نموذجٌ بلا معماري حقيقي يحمل المثال مع كلمة «مثال»، في البطاقة وفي صفحته', () => {
    const card = read('components/ModelCard.tsx')
    // الاسم بالفرنسية كي يكون (النصوص بالفرنسية، 04/12/2026): architect = inLocale(…architect_name)
    expect(card).toContain('{architect ?? t.archi.exampleName}')
    expect(card).toContain('{!model.architect_name && <span')
    expect(card).toContain('{t.archi.exampleTag}')
    const page = read('app/[locale]/modeles/[slug]/page.tsx')
    expect(page).toContain('id="model-author-example"')
    expect(page).toContain('{t.archi.exampleNote}')
    expect(page).toContain('href={`/${locale}/packs?metier=architecte`}')
    expect(ar.archi.exampleTag).toBe('مثال')
    expect(ar.archi.exampleNote).toContain('تحضير اللَّبنة')
    expect(fr.archi.exampleTag).toBe('Exemple')
  })
})

describe('العرض الحقيقي: حضائر بُنيت بالطريقة، في صفحتها', () => {
  it('القصص المنشورة وحدها، لمشاريع بهذه الطريقة — ومكانها محفوظ إلى أن تصل', () => {
    const queries = read('lib/site-queries.ts')
    const fn = queries.slice(queries.indexOf('export async function getStoriesByMethod('), queries.indexOf('export async function getPublishedStory('))
    expect(fn).toContain(".eq('construction_method', methodCode)")
    expect(fn).toContain(".eq('status', 'published')")
    const page = read('app/[locale]/methodes/[code]/page.tsx')
    // من حافظة الواجهة (السرعة، 25/11/2026)، اللي تقرا getStoriesByMethod نفسها
    expect(page).toContain('publicStoriesByMethod(code)')
    expect(read('lib/public-cache.ts')).toContain("kept('stories-by-method', (code: string) => getStoriesByMethod(code))")
    // التصميم (methode-*.html، 07/12/2026): بطاقة «قريباً» في «شنوّا بعد» حتّى توصل أوّل قصّة، وبعدها القصص في قسمها
    expect(page).toContain('const storyCard = stories.length === 0 ? (')
    expect(page).toContain('{stories.length > 0 && (')
    for (const dict of [ar, fr]) expect(dict.build.storiesTitle).toBeTruthy()
  })
})
