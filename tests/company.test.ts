import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMPANY, OFFICES, capitalLabel, companyPhoneHref, companyPhoneLabel, officeAddress, officeCities, officeMapHref, sellerOf, soonCities } from '@/lib/company'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PUBLIC_SECTIONS, isPublicPath } from '@/lib/public-paths'

/**
 * صاحب المشروع بعث، بلا كلمة، صورتي مضمون السجلّ الوطني للمؤسسات (20/11/2026، ليلاً) — جواباً
 * على ما قلناه له: صفحتا الخصوصية والاتّصال والفاتورة تلزمها الهوية القانونية للشركة.
 */

const read = (file: string) => readFileSync(file, 'utf8')
/** الصفحة ومعاها الملفّ المشترك اللي ترسمو (./models-list، ./partenaires-view…: الصفحة المخبّية وتوأمها، 04/12/2026) */
const withShared = (file: string): string => {
  const source = readFileSync(file, 'utf8')
  const shared = [...source.matchAll(/from '((?:\.\.?\/)+[\w-]+-(?:view|list))'/g)].map((m) => readFileSync(join(dirname(file), `${m[1]}.tsx`), 'utf8'))
  return [source, ...shared].join('\n')
}
const strip = (s: string) => s.replace(/[⁦-⁩]/g, '')
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path, ext) : ext.test(path) ? [path] : []
  })
}

describe('هوية الشركة كما في السجلّ', () => {
  it('الاسم، الشكل، رأس المال، المعرّف، النشاط والمقرّ — حرفاً بحرف', () => {
    expect(COMPANY.legalName.ar).toBe('اللبنة للبناء والإعمار')
    expect(COMPANY.legalName.fr.toUpperCase()).toBe('LABINA POUR LA CONSTRUCTION ET LA RECONSTITUTION')
    expect(COMPANY.form.ar).toBe('شركة ذات المسؤولية المحدودة')
    expect(COMPANY.form.fr).toContain('SARL')
    expect(COMPANY.capital).toBe(150000)
    expect(COMPANY.rne).toBe('2005254J')
    expect(COMPANY.activityCode).toBe('4521')
    expect(strip(COMPANY.address.ar)).toBe('شارع الهادي نويرة، عمارة لكوران، الطابق 6، مكتب B02، 3027 صفاقس المدينة، صفاقس')
    for (const part of ['Hédi Nouira', 'La Couronne', '6e étage', 'B02', '3027 Sfax Ville']) expect(COMPANY.address.fr).toContain(part)
    // البريد الذي يرسل منه الموقع ويستقبل عليه الفريق
    expect(COMPANY.email).toBe('contact@allabina.site')
  })

  it('في النصّ العربي: كلّ رقم ورمز لاتيني معزول، فلا يتبادل «B02» و«3027» مكانهما', () => {
    const isolated = COMPANY.address.ar.match(/⁦[^⁩]*⁩/g)
    expect(isolated?.map(strip)).toEqual(['6', 'B02', '3027'])
    expect(strip(capitalLabel('ar'))).toBe('150 000 دينار')
    expect(strip(capitalLabel('fr'))).toBe('150 000 dinars')
  })

  it('صفاقس المقرّ الاجتماعي، وتونس وسوسة «قريبا» (21/12/2026)', () => {
    expect(OFFICES.map((o) => o.key)).toEqual(['sfax', 'tunis', 'sousse'])
    expect(OFFICES.filter((o) => o.seat).map((o) => o.key)).toEqual(['sfax'])
    expect(OFFICES.filter((o) => o.soon).map((o) => o.key)).toEqual(['tunis', 'sousse'])
    expect(officeCities('ar')).toBe('صفاقس · قريبا تونس وسوسة')
    expect(officeCities('fr')).toBe('Sfax · bientôt Tunis et Sousse')
    expect(soonCities('ar')).toBe('تونس وسوسة')
    expect(soonCities('fr')).toBe('Tunis et Sousse')
    const [sfax, tunis, sousse] = OFFICES
    expect(strip(officeAddress(tunis, 'ar'))).toBe('إقامة دار المغاربية، الطابق 2، البحيرة 1، تونس')
    expect(officeAddress(tunis, 'fr')).toBe('Résidence Dar El Magharibya, 2e étage, Lac 1, Tunis')
    expect(strip(officeAddress(sousse, 'ar'))).toBe('عمارة شيماء، الطابق 5، شارع ياسر عرفات، سهلول، سوسة')
    expect(officeAddress(sousse, 'fr')).toBe('Immeuble Chaima, 5e étage, avenue Yasser Arafat, Sahloul, Sousse')
    // المقرّ هو نفسو اللي في السجلّ (الفواتير، الوثائق المطبوعة، المعطيات القانونية)
    for (const l of ['ar', 'fr'] as const) expect(officeAddress(sfax, l)).toBe(COMPANY.address[l])
    for (const o of OFFICES) expect(officeMapHref(o)).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/)
  })

  it('المكاتب بالعربي: كلّ رقم معزول، فلا يتقلب «الطابق 2» ولا «البحيرة 1»', () => {
    expect(OFFICES.map((o) => o.address.ar.match(/⁦[^⁩]*⁩/g)?.map(strip))).toEqual([['6', 'B02', '3027'], ['2', '1'], ['5']])
    // ولا رقم لاتيني خارج العزل
    for (const o of OFFICES) expect(o.address.ar.replace(/⁦[^⁩]*⁩/g, ''), o.key).not.toMatch(/[0-9A-Za-z]/)
  })

  it('المكاتب في أسفل كلّ صفحة، في «اتّصل بنا» (#bureaux)، في «من نحن» ولقوقل', () => {
    const footer = read('components/SiteFooter.tsx')
    expect(footer).toContain('{OFFICES.map((o) => (')
    expect(footer).toContain('<address>{o.address[locale]}</address>')
    // «قريبا»: العنوان والخريطة ورا !o.soon
    expect(footer).toContain('{!o.soon && (')
    expect(read('app/[locale]/contact/page.tsx')).toContain('{!o.soon && (')
    const contact = read('app/[locale]/contact/page.tsx')
    expect(contact).toContain('id="bureaux"')
    expect(contact).toContain('href="#bureaux"')
    expect(contact).toContain('<CopyBtn value={plain(officeAddress(o, locale))}')
    expect(read('app/[locale]/presentation/page.tsx')).toContain('<dd>{soonCities(locale)}</dd>')
    expect(read('lib/seo.ts')).toContain('location: OFFICES.filter((o) => !o.soon).map(')
    const llms = read('public/llms.txt')
    expect(llms).toContain('Offices in Tunis and Sousse are opening soon.')
    expect(llms).not.toContain('Dar El Magharibya')
  })

  it('لا اسم الوكيل ولا هاتف السجلّ في الموقع: لا حاجة للأوّل، والثاني ليس هاتف الشركة', () => {
    // الهوية خالية من أيّ شخص: اسم الوكيل في المضمون لا يُنقل إلى الشفرة (ولا إلى هذا الاختبار)
    expect(Object.keys(COMPANY).sort()).toEqual(['activity', 'activityCode', 'address', 'addressShort', 'capital', 'city', 'email', 'form', 'legalName', 'phone', 'rne', 'website'])
    for (const file of [...files('app', /\.tsx?$/), ...files('components', /\.tsx$/), ...files('lib', /\.ts$/)]) {
      // +216 70 248 170 / 172: هاتف السجلّ الوطني للمؤسسات، مطبوع أسفل المضمون
      expect(read(file), file).not.toMatch(/70\s?248\s?17[02]/)
    }
  })

  it('هاتف الشركة كما أعطاه (20/11/2026): في «اتّصل بنا» وأسفل كلّ صفحة، رقمٌ واحد معزول الاتّجاه', () => {
    expect(COMPANY.phone).toBe('98120630')
    expect(companyPhoneLabel()).toBe('98 120 630')
    expect(companyPhoneHref()).toBe('tel:+21698120630')
    const contact = read('app/[locale]/contact/page.tsx')
    expect(contact).toContain('href={companyPhoneHref()}')
    // contact.html متاع التصميم (07/12/2026): الرقم في بطاقة «عيّطلنا» وبطاقة واتساب، معزول من اليسار لليمين
    expect(contact).toContain('const phone = companyPhoneLabel()')
    expect(contact).toMatch(/<bdi className="ct-way-v" dir="ltr">\s*\{phone\}\s*<\/bdi>/)
    // الأسفل = أسفل التصميم (06/12/2026): بطاقة «اتّصل بنا» — الرقم رابط يطلب، من اليسار لليمين، وزرّ «انسخ» بنفس الرقم
    const footer = read('components/SiteFooter.tsx')
    expect(footer).toContain('const phone = companyPhoneLabel()')
    expect(footer).toMatch(/<a className="fc-link" href=\{companyPhoneHref\(\)\} dir="ltr">\s*\{phone\}\s*<\/a>/)
    expect(footer).toContain('data-copy={phone}')
  })
})

describe('الفاتورة: الشركة بائعةً ما لم يُكتب غيرها', () => {
  const empty = { seller_name: null, seller_tax_id: null, seller_address: null }

  it('إعدادات فارغة ← الشركة كما في السجلّ؛ وما يُكتب في الإعدادات يغلب', () => {
    expect(sellerOf(empty, 'ar')).toEqual({ name: COMPANY.legalName.ar, taxId: COMPANY.rne, address: COMPANY.address.ar })
    expect(sellerOf(empty, 'fr').name).toBe(COMPANY.legalName.fr)
    expect(sellerOf({ seller_name: 'X', seller_tax_id: '1234567A/A/M/000', seller_address: 'Y' }, 'ar')).toEqual({ name: 'X', taxId: '1234567A/A/M/000', address: 'Y' })
  })

  it('الفاتورة تقرأ البائع من هنا وحده، والتحذير «معطيات البائع ناقصة» راح', () => {
    const doc = read('components/PackInvoice.tsx')
    expect(doc).toContain('const seller = sellerOf(settings, locale)')
    expect(doc).not.toMatch(/settings\.seller_(name|tax_id|address)/)
    expect(read('app/[locale]/admin/factures/[id]/page.tsx')).not.toContain('sellerMissing')
    for (const dict of [ar, fr]) expect('sellerMissing' in dict.partners).toBe(false)
    // والإدارة ترى في الخانات الفارغة ما سيُكتب
    const admin = read('app/[locale]/admin/packs/page.tsx')
    for (const ph of ['placeholder={COMPANY.legalName[locale]}', 'placeholder={COMPANY.rne}', 'placeholder={COMPANY.address[locale]}']) expect(admin, ph).toContain(ph)
  })
})

describe('أسفل الصفحات العمومية', () => {
  it('كلّ صفحة تحمل رأس الموقع تحمل أسفله — ولا صفحة غيرها', () => {
    const withHeader = files('app/[locale]', /page\.tsx$/)
      .map((p) => p.replace(/\\/g, '/'))
      .filter((p) => withShared(p).includes('<PublicHeader '))
      .map((p) => p.replace('app/[locale]/', '').split('/')[0].replace('page.tsx', ''))
    expect([...new Set(withHeader)].sort()).toEqual([...PUBLIC_SECTIONS].sort())
    for (const path of ['/ar', '/fr', '/ar/contact', '/ar/confidentialite', '/ar/modeles/maison-70', '/fr/projet/abc']) expect(isPublicPath(path), path).toBe(true)
    for (const path of ['/ar/admin', '/ar/client', '/ar/client/inscription', '/ar/fournisseur', '/ar/fournisseur/inscription', '/ar/connexion', '/ar/interdit', '/api/files/ad/x', '/', '/en']) expect(isPublicPath(path), path).toBe(false)
  })

  it('في التخطيط مرّة واحدة، وفيه الشركة والاتّصال والخصوصية', () => {
    const layout = read('app/[locale]/layout.tsx')
    expect(layout).toMatch(/<PublicOnly>\s+<SiteFooter locale=\{locale\} t=\{getDict\(locale\)\} cardOpen=\{cardOpen\} \/>\s+<\/PublicOnly>/)
    const footer = read('components/SiteFooter.tsx')
    // أسفل التصميم (06/12/2026): المعرّف معزول بـ<bdi>، والمكتب سطر قصير يفتح «اتّصل بنا» (العنوان كامل غادي)
    for (const piece of ['COMPANY.legalName[locale]', 'COMPANY.form[locale]', '<bdi>{COMPANY.rne}</bdi>', 'mailto:${COMPANY.email}', "to('/contact')", "to('/confidentialite')"]) expect(footer, piece).toContain(piece)
    // «مكاتبنا» (08/12/2026): المدن الثلاثة تفتح عناوينهم في «اتّصل بنا»
    expect(footer).toMatch(/<Link className="fc-link" href=\{to\('\/contact#bureaux'\)\}>\s*\{officeCities\(locale\)\}/)
    expect(read('app/[locale]/contact/page.tsx')).toContain('COMPANY.address[locale]')
    expect(footer).toContain('className="ds ds-chrome ds-foot no-print"')
  })
})

describe('«اتّصل بنا» و«سياسة الخصوصية»: الرابطان اللذان يطلبهما المتجران', () => {
  const contact = read('app/[locale]/contact/page.tsx')
  const privacy = read('app/[locale]/confidentialite/page.tsx')

  it('مفتوحتان للجميع بلا دخول', () => {
    for (const src of [contact, privacy]) expect(src).not.toMatch(/require(Staff|Supplier|Citizen)\(/)
    const access = read('scripts/check-access.mjs')
    for (const path of ['/ar/contact', '/ar/confidentialite']) expect(access).toContain(`['${path}', { direction: 'ok', fournisseur: 'ok', citoyen: 'ok', anonyme: 'ok' }]`)
  })

  it('صفحة الاتّصال: البريد، العنوان، والمعطيات القانونية كلّها', () => {
    expect(contact).toContain('href={`mailto:${COMPANY.email}`}')
    // المعطيات القانونية كيما contact.html (07/12/2026): رأس المال والمعرّف الوحيد معزولين في <bdi>
    for (const piece of ['COMPANY.legalName.ar', 'COMPANY.form[locale]', '<bdi>{formatNumber(COMPANY.capital)}</bdi>', '<bdi>{COMPANY.rne}</bdi>', 'COMPANY.activity[locale]', 'COMPANY.address[locale]']) expect(contact, piece).toContain(piece)
    expect(contact).toContain('id="legal"')
    expect(contact).toContain('id="mentions"')
  })

  it('سياسة الخصوصية تقول ما تفعله المنصّة فعلاً', () => {
    // المزوّدون التقنيون الثلاثة، كما في الشفرة والإعدادات
    for (const dict of [ar, fr]) for (const name of ['Vercel', 'Supabase', 'Hostinger']) expect(JSON.stringify(dict.legal), name).toContain(name)
    expect(read('lib/email-core.ts')).toMatch(/smtp/i)
    // كعكة واحدة: كعكة الجلسة. لا مكتبة تتبّع ولا إشهار في المشروع
    expect(read('lib/session-cookie.ts')).toContain('labina-session')
    const pkg = read('package.json')
    expect(pkg).not.toMatch(/analytics|gtag|tagmanager|plausible|posthog|mixpanel|hotjar|facebook/i)
    for (const file of [...files('app', /\.tsx?$/), ...files('components', /\.tsx$/)]) expect(read(file), file).not.toMatch(/localStorage|document\.cookie/)
    // الكعكة الوحيدة اللي تتقرا في المتصفّح: علامة «عندو حساب ولّا سلّة» (04/12/2026)، «1» وبرك، مذكورة في السياسة
    expect(read('lib/account-hint.ts')).toContain('export const readAccountHint = (): boolean => hasAccountHint(document.cookie)')
    expect(ar.legal.cookies).toContain('ستّ كعكات')
    expect(fr.legal.cookies).toContain('Six cookies')
    // المعطيات المالية والوثائق مذكورة: هي أحسّ ما يُطلب
    expect(ar.legal.collect.join(' ')).toContain('مداخيلك')
    expect(ar.legal.collect.join(' ')).toContain('بطاقة التعريف')
    // الحقوق، والبريد لطلبها، وتاريخ آخر تحديث
    expect(ar.legal.rights).toContain('عدد 63 لسنة 2004')
    expect(privacy).toContain('mailto:${COMPANY.email}')
    // confidentialite.html (07/12/2026): نفس المضمون مكتوب في الصفحة — الكعكات الخمسة، المزوّدون الثلاثة، المعطيات المالية والقانون
    for (const piece of ['Vercel', 'Supabase', 'Hostinger', 'مداخيلك', 'بطاقة التعريف', 'لا كعكات إشهار', '<bdi>63</bdi>']) expect(privacy, piece).toContain(piece)
    // السادسة (07/12/2026): الإحالة من رابط شريك (P5)، 60 يوماً، ما تتحطّ كان من الرابط
    expect(privacy.match(/\{cookie\(/g)?.length).toBe(6)
    expect(privacy).toMatch(/const PRIVACY_UPDATED = '\d{4}-\d{2}-\d{2}'/)
    expect(privacy).not.toMatch(/export const PRIVACY_UPDATED/)
  })

  it('في أسفل كلّ صفحة (والأسفل يبان على الهاتف زادة)', () => {
    // قائمة الهاتف ولّات الستّة متاع التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»)؛ الرابطان في الأسفل
    const footer = read('components/SiteFooter.tsx')
    expect(footer).toContain("{ href: to('/contact'), label: L('اتّصل بنا', t.legal.contactTitle) },")
    expect(footer).toContain("<Link href={to('/confidentialite')}>{L('سياسة الخصوصية', t.legal.privacyTitle)}</Link>")
    expect(footer).toContain("<Link href={to('/conditions')}>{L('شروط الاستخدام', t.legal.termsTitle)}</Link>")
  })
})
