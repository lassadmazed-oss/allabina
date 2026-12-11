import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AD_REQUESTS_PER_DAY, AD_REQUEST_STATUSES, AD_SPACES, adHref, cleanAdLink, isAdRequestStatus, isAdSpace } from '@/lib/ads'
import { UPLOAD_RULES } from '@/lib/files'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * وجهة صاحب المشروع، 19/11/2026 ليلاً (كلام منطوق):
 *   «المساحة الإشهارية بالكلّية نعملوها كبيرة ومحترمة، وفيها لي برودوي: اللي عندو برودوي زادة يبدا
 *   يدور» · «صحيح ما عندناش برودويات: تمشي لجيميناي وتصنع لنا برودويات تونس — دهن، بيبان، أرضيات —
 *   وخلّيهم يدورو» · «تيست واضح، اكتب عليهم تيست» · «وخلّق لنا مساحات إشهارية، على خاطر مش نبيعوها
 *   للعباد احنا زادة».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261129090000_publicite.sql')
const ACTIONS = read('lib/actions/ads.ts')
const QUERIES = read('lib/ad-queries.ts')
const SHOWCASE = read('components/AdShowcase.tsx')
const STRIP = read('components/BannerStrip.tsx')
const PUBLIC_PAGE = read('app/[locale]/publicite/page.tsx')
const ADMIN_PAGE = read('app/[locale]/admin/publicite/page.tsx')
const SEED = read('scripts/seed-ads-test.mjs')
const bodyOf = (src: string, name: string) => {
  const start = src.indexOf(`export async function ${name}(`)
  const next = src.indexOf('\nexport async function ', start + 10)
  return src.slice(start, next < 0 ? undefined : next)
}

describe('المساحات الإشهارية: مساحتان تبيعهما اللَّبنة', () => {
  it('المساحتان في القاعدة وفي الكود قائمة واحدة، وبلا ثمن مزروع', () => {
    expect([...AD_SPACES]).toEqual(['vitrine', 'bandeau'])
    expect(SQL).toContain("code text primary key check (code in ('vitrine', 'bandeau'))")
    for (const code of AD_SPACES) expect(isAdSpace(code)).toBe(true)
    expect(isAdSpace('popup')).toBe(false)
    // الثمن يكتبه صاحب المشروع: العمود صفر افتراضاً، والزرع لا يذكره
    expect(SQL).toContain('monthly_price numeric(12, 3) not null default 0 check (monthly_price >= 0)')
    expect(SQL).toContain('insert into ad_spaces (code, name_ar, name_fr, summary_ar, summary_fr, sort) values')
    expect(SQL).not.toMatch(/update ad_spaces set monthly_price/)
  })

  it('الصفحة العمومية لا تكتب ثمناً إلّا إن كُتب في الإدارة؛ وإلّا «اتّصل بنا»', () => {
    expect(PUBLIC_PAGE).toContain('{s.monthly_price > 0 ? (')
    // «اتّصل بنا» بكلام التصميم (07/12/2026، publicite.html: «السوم حسب المدّة — كلّمنا ونتّفقو»)
    expect(PUBLIC_PAGE).toContain("L('السوم: كلّمنا ونتّفقو', 'Prix : appelez-nous, on s’entend')")
    expect(PUBLIC_PAGE).toContain('formatMoney(s.monthly_price, locale)')
    expect(PUBLIC_PAGE).toContain('<AmountWords amount={s.monthly_price} locale={locale} className="ds-words" />')
    // ولا رقم مكتوب باليد في الصفحتين ولا في النصوص
    for (const src of [PUBLIC_PAGE, ADMIN_PAGE, SHOWCASE]) expect(src).not.toMatch(/\b\d{2,}\s*(د\.ت|DT|TND|دينار)/)
    for (const dict of [ar, fr]) expect(JSON.stringify(dict.ads)).not.toMatch(/\d/)
  })

  it('الجداول الثلاثة محروسة، وما يظهر للعموم تقرّره نظرة واحدة', () => {
    for (const table of ['ad_spaces', 'ads', 'ad_requests']) expect(SQL, table).toContain(`alter table ${table} enable row level security;`)
    expect(SQL).not.toMatch(/create policy/)
    const view = SQL.slice(SQL.indexOf('create view ad_showcase'), SQL.indexOf('── 3.'))
    expect(view).toContain('with (security_invoker = true)')
    // مفعَّل، في مدّته، في مساحة مفعَّلة
    expect(view).toContain('join ad_spaces sp on sp.code = a.space_code and sp.is_active')
    expect(view).toContain('where a.is_active and current_date >= a.starts_on and (a.ends_on is null or current_date < a.ends_on)')
    // والنظرة لا تُخرج مسار التخزين
    expect(view).not.toContain('storage_path')
    // القراءة العمومية من النظرة وحدها
    const shown = QUERIES.slice(QUERIES.indexOf('export const getShownAds'), QUERIES.indexOf('export type ShowcaseProduct'))
    expect(shown.match(/from\('(\w+)'\)/g)).toEqual(["from('ad_showcase')"])
  })

  it('«اللي عندو برودوي زادة يبدا يدور»: قطع الشركاء المنشورة تدور في الواجهة، من نظرتي الدليل والكاتالوج', () => {
    const products = QUERIES.slice(QUERIES.indexOf('export const getShowcaseProducts'), QUERIES.indexOf('// ─'))
    expect(products).toContain('const partners = await getBanners()')
    expect(products.match(/from\('(\w+)'\)/g)).toEqual(["from('choice_catalogue')"])
    // لا شريكٌ واحد يملأ الواجهة
    expect(QUERIES).toContain('const PRODUCTS_PER_PARTNER = 3')
    expect(SHOWCASE).toContain('publicShowcaseProducts()')
    expect(read('lib/public-cache.ts')).toContain("kept('showcase-products', () => getShowcaseProducts())")
    expect(SHOWCASE).toContain('`/${locale}/choix/${articleSlug(x.ref)}`')
  })

  it('الواجهة الكبيرة في «أعلن معنا»، إعلانها الأوّل في «واجهة الشركاء» بالصفحة الأولى، والشريط تحت رأس كلّ صفحة عمومية', () => {
    // الصفحة الأولى = تصميمو (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): بطاقة الإعلان في «واجهة الشركاء»
    // تاخو أوّل إعلان «الواجهة الكبيرة»، والواجهة الدوّارة كاملة تقعد في «أعلن معنا»
    const home = read('app/[locale]/page.tsx')
    expect(home).toContain("const ad = ads.find((x) => x.space_code === 'vitrine') ?? null")
    expect(home).toContain('ad={ad}')
    const offers = read('components/ds/home/HomeBottom.tsx')
    expect(offers).toContain('src={sizedFile(`/api/files/ad/${ad.id}`, 160)}')
    // إعلان التجربة بنفس العلامة متاع «أعلن معنا» (AdShowcase): «تجربة · TEST»
    expect(offers).toContain("{ad && !ad.is_test ? L('إعلان', 'Publicité') : L('تجربة · TEST', 'Essai · TEST')}")
    expect(offers).toContain('const link = ad ? adHref(ad, locale) : null')
    // «أعلن معنا» = تصميمو (07/12/2026، publicite.html): إعلانات «الواجهة الكبيرة» تدور في المتصفّح الصغير وفي الشريط الغامق،
    // وإعلان التجربة بعلامتو «تجربة · TEST» (AdShowcase يقعد للّي يحتاجو)
    expect(PUBLIC_PAGE).toContain("const ads = shown.filter((x) => x.space_code === 'vitrine')")
    expect(PUBLIC_PAGE).toContain('<div className="pb-ribbon-track" data-loop="36" data-dir="1">')
    expect(PUBLIC_PAGE).toContain('const testMark = `${a.testTag} · TEST`')
    expect(PUBLIC_PAGE).toContain('{x.is_test && <span className="pb-ad-tag">{testMark}</span>}')
    expect(read('components/PublicHeader.tsx')).toContain('<BannerStrip locale={locale} t={t}')
    // الواجهة: إعلانات «الواجهة الكبيرة» وحدها؛ الشريط: كلّ الإعلانات
    expect(SHOWCASE).toContain("const big = ads.filter((x) => x.space_code === 'vitrine')")
    expect(STRIP).toContain('...ads.map((x) => ({')
    // تدور، وتتوقّف عند المرور ولمن طلب تقليل الحركة
    expect(SHOWCASE).toContain('banner-track banner-track--big')
    // وكلّ نصفٍ من الدورة يملأ أعرض شاشة: لا فراغ في آخرها (فُحص على الحيّ بشاشة 1920)
    expect(SHOWCASE).toContain('const times = Math.max(1, Math.ceil(12 / cards.length))')
    expect(STRIP).toContain('const times = Math.max(1, Math.ceil(14 / items.length))')
    // يدور ويتسحب باليد، ويوقف كي تحطّ عليه صبعك (04/12/2026): components/LoopTrack.tsx — tests/archi-roll.test.ts
    expect(SHOWCASE).toContain('<LoopTrack className="banner-strip" trackClassName="banner-track banner-track--big"')
    expect(read('components/LoopTrack.tsx')).toContain("window.matchMedia('(prefers-reduced-motion: reduce)')")
  })
})

describe('«تيست واضح، اكتب عليهم تيست»', () => {
  it('أينما ظهرت صورة إعلان تجربة، كُتب عليها «تجربة · TEST»', () => {
    expect(ar.ads.testTag).toBe('تجربة')
    expect(fr.ads.testTag).toBe('Essai')
    for (const [name, src, flag] of [
      ['الواجهة', SHOWCASE, '{c.test && <span className="ad-test'],
      ['الشريط', STRIP, '{x.is_test && <span className="ad-test'],
      ['الإدارة', ADMIN_PAGE, '{x.is_test && <span'],
    ] as const) {
      expect(src, name).toContain('/api/files/ad/')
      expect(src, name).toContain(flag)
      expect(src, name).toContain('{a.testTag} · TEST')
    }
    // والعلامة تخرج من النظرة مع الإعلان: لا واجهة تنساها
    expect(SQL).toMatch(/create view ad_showcase[\s\S]*?a\.is_test/)
    expect(QUERIES).toMatch(/from\('ad_showcase'\)\.select\('[^']*is_test/)
    // وتحت الواجهة سطرٌ يشرحها ما دام فيها بطاقة تجربة
    expect(SHOWCASE).toContain('{big.some((x) => x.is_test) && ')
  })

  it('بطاقات التجربة الستّ: صور مولَّدة، كلّها معلَّمة، بلا ثمن ولا علامة ولا رقم', () => {
    const cards = [...SEED.matchAll(/\['([^']+)', '([a-z-]+)'\],/g)].map((m) => ({ title: m[1], slug: m[2] }))
    expect(cards.map((c) => c.slug)).toEqual(['peinture-interieure', 'porte-traditionnelle', 'carrelage-traditionnel', 'peinture-facade', 'porte-moderne', 'carrelage-moderne'])
    for (const c of cards) {
      expect(existsSync(`content/publicite/${c.slug}.webp`), c.slug).toBe(true)
      expect(c.title, c.slug).not.toMatch(/\d/)
      expect(c.title.length, c.slug).toBeLessThanOrEqual(80)
    }
    expect(SEED).toContain('is_test: true,')
    expect(SEED).not.toMatch(/is_test: false/)
    // المعلن «إعلان تجربة»، والبطاقة تفتح صفحة «أعلن معنا»: لا شركة مختلَقة ولا رابط خارجي
    expect(SEED).toContain("const ADVERTISER = 'إعلان تجربة'")
    expect(SEED).toContain("link_url: '/publicite',")
    expect(SEED).not.toMatch(/https?:\/\//)
    // وتُسحب بأمر واحد، بلا محو
    expect(SEED).toContain(".update({ is_active: false }).eq('is_test', true)")
    expect(SEED).not.toMatch(/\.delete\(\)/)
  })

  it('لا تُحمَّل على قاعدة غير محلّية إلّا عمداً', () => {
    const guard = SEED.indexOf("process.env.ALLOW_REMOTE_SEED !== '1'")
    expect(guard).toBeGreaterThan(-1)
    expect(guard).toBeLessThan(SEED.indexOf('createClient('))
    // الصور الأصلية تبقى في المستودع ولا تُرفع مع البناء: تُقرأ من التخزين
    expect(read('.vercelignore')).toContain('content/publicite/**')
  })
})

describe('الإعلان: رابطه وصورته', () => {
  it('الرابط: خارجي آمن أو صفحة من الموقع، ولا شيء غيرهما', () => {
    expect(cleanAdLink('')).toBeNull()
    expect(cleanAdLink('   ')).toBeNull()
    expect(cleanAdLink('https://example.tn/produit?id=4')).toBe('https://example.tn/produit?id=4')
    expect(cleanAdLink('/publicite')).toBe('/publicite')
    expect(cleanAdLink('/choix?categorie=peinture')).toBe('/choix?categorie=peinture')
    for (const bad of ['http://example.tn', 'javascript:alert(1)', 'example.tn', 'data:text/html,x', 'https://a b', '/Admin', '/a.b', '/a#b', `https://${'x'.repeat(300)}`]) expect(cleanAdLink(bad), bad).toBeUndefined()
    // نفس قيد القاعدة
    expect(SQL).toContain("link_url ~ '^https://[^[:space:]]+$' or link_url ~ '^/[a-z0-9/_?=&-]*$'")
    expect(bodyOf(ACTIONS, 'createAdAction')).toContain("if (link === undefined) redirect(fail('ad_link'))")
  })

  it('أين يفتح: الخارجي في تبويب آخر بعلامة «مدفوع»، والداخلي تحت لغة الصفحة', () => {
    expect(adHref({ link_url: 'https://example.tn', partner_ref: null }, 'ar')).toEqual({ href: 'https://example.tn', external: true })
    expect(adHref({ link_url: '/publicite', partner_ref: 'FRN-0001' }, 'fr')).toEqual({ href: '/fr/publicite', external: false })
    // رابط داخلي لا يخرج من الموقع أبداً: يسبقه رمز اللغة
    expect(adHref({ link_url: '//evil', partner_ref: null }, 'ar')?.href.startsWith('/ar/')).toBe(true)
    expect(adHref({ link_url: null, partner_ref: 'FRN-0001' }, 'ar')).toEqual({ href: '/ar/partenaires/frn-0001', external: false })
    expect(adHref({ link_url: null, partner_ref: null }, 'ar')).toBeNull()
    for (const src of [SHOWCASE, STRIP]) expect(src).toContain('target="_blank" rel="noopener sponsored"')
  })

  it('الصورة: صورة وحدها، إلى أربعة ميغا، في سلّة خاصّة', () => {
    expect(UPLOAD_RULES.ad).toEqual({ maxBytes: 4 * 1024 * 1024, accept: ['image/jpeg', 'image/png', 'image/webp'] })
    expect(read('lib/storage.ts')).toContain("ad: 'ad-photos',")
    expect(SQL).toContain("mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp'))")
    const create = bodyOf(ACTIONS, 'createAdAction')
    expect(create).toContain("const stored = await storeUpload('ad', fileOf(form, 'image'))")
    // السطر لم يُكتب؟ الصورة تُسحب من التخزين
    expect(create).toContain("await removeStored('ad', stored.file.path)")
    // والإعلان لا يُمحى: يُخفى
    expect(ACTIONS).not.toMatch(/\.delete\(\)/)
  })

  it('المدّة: يوم البداية، وأوّل يوم خارج الإعلان بعده', () => {
    expect(SQL).toContain('ends_on date check (ends_on is null or ends_on > starts_on)')
    expect(bodyOf(ACTIONS, 'createAdAction')).toContain("if (!DATE.test(startsOn) || (endsOn !== '' && (!DATE.test(endsOn) || endsOn <= startsOn))) redirect(fail('date_bad'))")
  })
})

describe('«أعلن معنا»: طلبٌ بلا حساب يصل الفريق', () => {
  const submit = bodyOf(ACTIONS, 'submitAdRequestAction')

  it('لا جلسة مطلوبة، ولا شيء يُصدَّق بلا فحص', () => {
    expect(submit).not.toMatch(/require(Staff|Supplier|Citizen)\(/)
    expect(submit).toContain("const phone = normalizePhone(str(form, 'phone'))")
    expect(submit).toContain("if (!phone) redirect(fail('phone_invalid'))")
    expect(submit).toContain('space_code: isAdSpace(space) ? space : null,')
    expect(submit).toContain('.slice(0, 600)')
    expect(SQL).toContain("phone text not null check (phone ~ '^[0-9]{8}$')")
  })

  it('خانة الروبوت والحدّ اليومي قبل الكتابة، وجوابهما جواب النجاح نفسه', () => {
    expect(AD_REQUESTS_PER_DAY).toBe(3)
    const trap = submit.indexOf("if (str(form, 'company_url') !== '') redirect(done)")
    const limit = submit.indexOf('if ((count ?? 0) >= AD_REQUESTS_PER_DAY) redirect(done)')
    const write = submit.indexOf('.insert({')
    expect(trap).toBeGreaterThan(-1)
    expect(limit).toBeGreaterThan(trap)
    expect(write).toBeGreaterThan(limit)
    expect(PUBLIC_PAGE).toContain('<input id="f-site" name="company_url" type="text" tabIndex={-1} autoComplete="off" />')
  })

  it('لا دفع على المنصّة: الطلب اسم ورقم ورسالة، لا مبلغ ولا بطاقة', () => {
    const table = SQL.slice(SQL.indexOf('create table ad_requests'), SQL.indexOf('create index ad_requests_status_idx'))
    expect(table).not.toMatch(/amount|price|paid|card|iban/i)
    expect(PUBLIC_PAGE).not.toMatch(/name="(amount|price|card|iban)/)
    for (const dict of [ar, fr]) expect(dict.ads.howBody.length).toBeGreaterThan(20)
    expect(ar.ads.howBody).toContain('الخلاص خارج المنصّة')
  })

  it('حالات الطلب في القاعدة وفي الكود قائمة واحدة، ولكلٍّ اسمها باللغتين', () => {
    expect([...AD_REQUEST_STATUSES]).toEqual(['new', 'contacted', 'closed'])
    expect(SQL).toContain("check (status in ('new', 'contacted', 'closed'))")
    expect(isAdRequestStatus('paid')).toBe(false)
    for (const dict of [ar, fr]) for (const s of AD_REQUEST_STATUSES) expect(dict.ads.requestStatuses[s], s).toBeTruthy()
  })

  it('الإدارة: القراءة لمكتب الشركاء (موش العون التجاري، 11/12/2026)، والتبديل لمن يديرهم — وكلّ تبديل في السجلّ', () => {
    expect(ADMIN_PAGE).toContain('const session = await requirePartnersOffice(locale)')
    expect(ADMIN_PAGE).toContain("const canManage = session.permissions.has('suppliers.ads')")
    for (const [name, action] of [
      ['createAdAction', 'ad.create'],
      ['setAdActiveAction', 'ad.toggle'],
      ['saveAdSpaceAction', 'ad.space'],
      ['setAdRequestStatusAction', 'ad.request_status'],
    ] as const) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain("const actor = await requireStaff(locale, 'suppliers.ads')")
      expect(body, name).toContain(`await audit(actor, '${action}',`)
      expect((ar.journal.actions as Record<string, string>)[action], action).toBeTruthy()
      expect((fr.journal.actions as Record<string, string>)[action], action).toBeTruthy()
    }
    // والقائمة تحمل عدد الطلبات الجديدة
    expect((read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))).toContain('label: t.nav.ads, badge: adRequests || undefined')
  })
})
