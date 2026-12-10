import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AD_SPACES, BANNER_STRIP_VISIBLE, isSpaceShown } from '@/lib/ads'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * كلمة صاحب المشروع، 24/11/2026: «البانيير ببليسيتير نحّيوه، في بالي ماهوش حلو، مش مزيان».
 *
 * الشريط الدوّار تحت الرأس يُخبّى من كلّ الصفحات — ولا يُمحى شيء (قاعدته من 14/11: لا شيء يُمحى).
 * ومعه يتبدّل كلّ ما كان يعد به: ميزة الباك، مساحته في «أعلن معنا»، وجملة البانيير في فضاء الشريك.
 * «الواجهة الكبيرة» في الصفحة الأولى لم تُمسّ.
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('الشريط الدوّار مخبّى بمفتاح واحد', () => {
  it('المفتاح مسكّر، ورأس الصفحات العمومية لا يرسم الشريط إلّا به', () => {
    expect(BANNER_STRIP_VISIBLE).toBe(false)
    const header = read('components/PublicHeader.tsx')
    expect(header).toContain('{BANNER_STRIP_VISIBLE && <BannerStrip locale={locale} t={t} invite={')
    // لا رسم ثانٍ للشريط خارج المفتاح
    expect(header.split('<BannerStrip').length - 1).toBe(1)
  })

  it('لا يُمحى شيء: المكوّن، المساحتان في الكود وفي القاعدة، وجمل الشركاء باقية', () => {
    expect(existsSync('components/BannerStrip.tsx')).toBe(true)
    expect([...AD_SPACES]).toEqual(['vitrine', 'bandeau'])
    expect(read('supabase/migrations/20261129090000_publicite.sql')).toContain("code text primary key check (code in ('vitrine', 'bandeau'))")
    expect(read('lib/actions/partners.ts')).toContain('banner_text')
  })

  it('«الواجهة الكبيرة» في «أعلن معنا» لم تُمسّ، وإعلانها الأوّل في «واجهة الشركاء» بالصفحة الأولى', () => {
    // الصفحة الأولى = تصميمو (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): بطاقة إعلان «الواجهة» بلاصة AdShowcase
    const home = read('app/[locale]/page.tsx')
    expect(home).toContain("const ad = ads.find((x) => x.space_code === 'vitrine') ?? null")
    expect(home).toContain('{showcase.length > 0 && <HomeOffers locale={locale} articles={showcase} categories={categories} stageOf={stageOf} ad={ad} />}')
    // وعد الباك (ar.partners.bBanner): قطع الشركاء اللي باكهم فيه البانيير برك، موش الكاتالوج الكلّ
    expect(home).toContain('const showcase = catalogue.filter((a) => packPartners.has(a.supplier_id))')
    // «أعلن معنا» = تصميمو (07/12/2026): إعلانات «الواجهة الكبيرة» تدور فيها (المتصفّح الصغير والشريط الغامق)
    expect(read('app/[locale]/publicite/page.tsx')).toContain("const ads = shown.filter((x) => x.space_code === 'vitrine')")
    expect(isSpaceShown('vitrine')).toBe(true)
  })
})

describe('ما كان يعد بالشريط يتبدّل معه', () => {
  it('مساحته لا تُعرض ولا تُباع: «أعلن معنا» تقرأ المساحات الظاهرة، والإدارة لا تنشئ فيها ولا تسعّرها', () => {
    expect(isSpaceShown('bandeau')).toBe(false)
    const queries = read('lib/ad-queries.ts')
    expect(queries).toContain('(!activeOnly || isSpaceShown(s.code))')
    // إعلان في مساحة مخبّاة لا يُحسب ظاهراً
    expect(queries).toContain('.filter((x) => isSpaceShown(x.space_code))')
    const admin = read('app/[locale]/admin/publicite/page.tsx')
    expect(admin).toContain('const offered = spaces.filter((s) => isSpaceShown(s.code))')
    expect(admin.split('{offered.map((s) => (').length - 1).toBe(2)
    // الأسماء تبقى من القائمة الكاملة: إعلان قديم في «الشريط» يُسمّى باسمه
    expect(admin).toContain('nameOf(locale, spaces.find((s) => s.code === code))')
  })

  it('وصف «الواجهة الكبيرة» في القاعدة لا يعد بالشريط: هجرة تبدّل النصّ المزروع وحده، ولا تمحو شيئاً', () => {
    const sql = read('supabase/migrations/20261226090000_sans_bandeau.sql')
    expect(sql).toContain("where code = 'vitrine'")
    expect(sql).toContain("and summary_ar = 'بطاقة كبيرة بصورة منتَجك في الصفحة الأولى، تدور مع غيرها — وتدخل الشريط الدوّار كذلك.'")
    const statements = sql.replace(/^--.*$/gm, '')
    expect(statements).not.toMatch(/\b(delete|drop|truncate)\b/i)
    for (const word of ['الشريط', 'bandeau']) expect(statements.split('where')[0]).not.toContain(word)
  })

  it('مصغَّر «أين يظهر إعلانك» بلا سطر الشريط', () => {
    expect(read('components/AdPlacement.tsx')).toContain('{BANNER_STRIP_VISIBLE && (')
  })

  it('جملة البانيير: لا تُطلب من الشريك، ولا تنتظر مصادقة في الإدارة', () => {
    // V4 (agent 2): the slogan is a row under «more» that opens its sheet; row and sheet only while the strip shows
    const page = read('app/[locale]/fournisseur/(portal)/vitrine/page.tsx')
    expect(page).toContain('{BANNER_STRIP_VISIBLE && (\n          <SheetOpen target={SLOGAN} className="es-row">')
    expect(page).toContain('{BANNER_STRIP_VISIBLE && (\n        <Sheet id={SLOGAN}')
    // الخطوة 3 «صور أعمالك» (P2، 07/12/2026)
    expect(read('app/[locale]/fournisseur/(portal)/vitrine/photos/page.tsx')).toContain('{BANNER_STRIP_VISIBLE && (\n        <section id="banniere"')
    expect(read('app/[locale]/admin/packs/page.tsx')).toContain('{BANNER_STRIP_VISIBLE && slogans.length > 0 && (')
  })

  it('الكلام للعموم لا يعد بشريط: الباكات، «أعلن معنا» والصفحة الأولى، باللغتين', () => {
    const publicWords = [ar.partners.bBanner, ar.partners.bBannerLogo, fr.partners.bBannerLogo, ar.ads.lede, ar.ads.packNote, ar.accueil.adsHint, fr.partners.bBanner, fr.ads.lede, fr.ads.packNote, fr.accueil.adsHint]
    for (const text of publicWords) {
      for (const word of ['الشريط', 'بانيير', 'كلّ الصفحات', 'مساحتان', 'bandeau', 'Bannière', 'bannière', 'toutes les pages', 'Deux espaces']) expect(text, text).not.toContain(word)
    }
    // ما يأخذه صاحب الباك فعلاً: قطعه في الواجهة (AdShowcase) وشعاره بين الشركاء (HomePartners)
    expect(ar.partners.bBanner).toContain('واجهة الشركاء')
    expect(fr.partners.bBanner).toContain('vitrine des partenaires')
    expect(read('lib/ad-queries.ts')).toContain('const partners = await getBanners()')
    // العدد من الإدارة (03/12/2026) — tests/partenaires-nombre.test.ts
    // الصفحة الأولى (07/12/2026): الشركاء في «شركاؤنا» (HomeShuraka)، بالعدد متاع الإدارة؛ اللي يخلّص (باك البانيير
    // موش مجّاني) قبل الأجدد، ويبان بشعارو حتّى بلا تصويرة — lib/ds/home-partners.ts (10/12/2026: بالعائلات، وكلّ شريك
    // حقيقي يبان؛ اللي يخلّص قبل)
    expect(read('app/[locale]/page.tsx')).toContain('{show && families.length > 0 && <HomeShuraka locale={locale} t={t} families={families} work={work} />}')
    expect(read('lib/ds/home-partners.ts')).toContain('Number(paying(b)) - Number(paying(a)) ||')
  })
})
