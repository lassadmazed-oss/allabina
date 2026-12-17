import type { CSSProperties } from 'react'
import PublicHeader from '@/components/PublicHeader'
import PacksDs, { type DsPack, type FanPic } from '@/components/ds/packs/PacksDs'
import { Ic3d, Ico } from '@/components/ds/packs/bits'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { sizedFile } from '@/lib/file-image'
import { articleIn, partnerIn } from '@/lib/french-text'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { coverOf } from '@/lib/models'
import { publicCardOpen, publicCatalogue, publicDirectory, publicLaunchOffer, publicModels, publicPackSettings, publicPacks, publicTrialOffer } from '@/lib/public-cache'
import { launchLeft, launchOpen, periodPrice, type PackAudience } from '@/lib/partners'
import '@/styles/ds/packs.css'
import '@/styles/ds-b2/packs.css'

/**
 * «باكات الشركاء» = packs.html متاع التصميم (07/12/2026، إعادة التصميم الكاملة): الواجهة بالمهنة والشهر/العام ومروحة التصاور،
 * الباكات، «كيفاش تشترك» بالفاتورة، والأسئلة الأخرى. الجزء اللي يتحرّك (المهنة، الباك، الفاتورة) في
 * components/ds/packs/PacksDs.tsx (packs.js)، والباقي هنا.
 *
 * «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (19/11/2026): الزائر يختار مهنتو فيقرا الباك بلغتو. الأثمان والحدود من
 * الإدارة (/admin/packs)؛ عرض الانطلاق، المستوى المجّاني وتخفيض العام ما يتعلنو كان كي يتشغّلو ولّا تتكتب شروطهم غادي:
 * لا وعد تجاري مكتوب في البرنامج. والاشتراك ما يتخلّصش هنا: يتطلب من فضاء الشريك، ويتفوتر باليد.
 *
 * صفحة عمومية مخبّية (04/12/2026): «/packs» للمزوّدين، و«/packs?metier=…» للمعماري والمعماري الداخلي والبنك يبعثهم
 * الـmiddleware لـ«/packs/m/…» — كلّ جمهور يتحضّر مرّة. المهنة تتبدّل في المتصفّح بلا رجوع للخادم (الباكات الكلّ في
 * الصفحة، صغار)، والعنوان يتبدّل معاها (?metier=…). الحساب (اشتراكي ولّا سجّل) يجي في المتصفّح.
 */

/** تصاور التصميم (images/px) كي القاعدة ما فيهاش تصاور للمهنة — والبنك ديما بيهم (packs-data.js) */
const LOCAL: { src: string; ar: string; fr: string }[] = [
  { src: '/ds/images/px/proj-house-480.webp', ar: 'قرض بناء دار', fr: 'Prêt construction' },
  { src: '/ds/images/px/maison-900.webp', ar: 'شراء أرض وبناء', fr: 'Terrain et construction' },
  { src: '/ds/images/px/proj-extension-480.webp', ar: 'قرض توسعة', fr: 'Prêt extension' },
  { src: '/ds/images/px/immeuble-480.webp', ar: 'تمويل عمارة', fr: 'Financement d’immeuble' },
  { src: '/ds/images/px/apropos-480.webp', ar: 'مرافقة المشروع', fr: 'Accompagnement du projet' },
  { src: '/ds/images/px/proj-building-480.webp', ar: 'قرض تهيئة', fr: 'Prêt aménagement' },
]

export default async function PacksView({ locale, audience }: { locale: Locale; audience: PackAudience }) {
  const t = getDict(locale)
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const to = (p: string) => `/${locale}${p}`
  const [allPacks, offer, settings, catalogue, models, directory, trial] = await Promise.all([
    publicPacks(),
    publicLaunchOffer(),
    publicPackSettings(),
    publicCatalogue(undefined, undefined),
    publicModels(),
    publicDirectory(undefined, undefined, undefined),
    publicTrialOffer(),
  ])

  // الباكات الكلّ (للمهن الأربعة): المهنة تتبدّل في المتصفّح، وكلّ مهنة تشوف اللي يخصّها (packFitsAudience بـ`audience` متاع
  // Packs v2). publicPacks ← getPacks() يجيب المفعّلين برك: «Bureau» المؤجّل (is_active = false) ما يبانش
  const packs: DsPack[] = allPacks.map((p) => ({
    code: p.code,
    name: nameOf(locale, p),
    monthly: p.monthly_price,
    year: p.sells_annual && !p.price_on_request ? periodPrice(p, 'year', settings.annual_discount_rate) : null,
    annualPrice: p.annual_price,
    sellsMonthly: p.sells_monthly,
    sellsAnnual: p.sells_annual,
    isFree: p.is_free,
    featured: p.featured,
    photos: p.max_photos,
    articles: p.max_articles,
    showsPhone: p.shows_phone,
    hasBanner: p.has_banner,
    trades: p.trades,
    audience: p.audience,
    catalogs: p.max_catalogs ?? 0,
    articlePhotos: p.max_article_photos ?? 0,
    refProjects: p.max_ref_projects ?? 0,
    collections: p.max_collections ?? 0,
    projects: p.max_projects ?? 0,
    projectPhotos: p.max_project_photos ?? 0,
    service: (locale === 'fr' ? p.service_fr || p.service_ar : p.service_ar || p.service_fr) || null,
    priceOnRequest: p.price_on_request === true,
    welcomeMonths: p.welcome_free_months ?? 0,
    branchesIncluded: p.branches_included ?? 0,
    branchPrice: p.branch_monthly_price ?? null,
    freeCards: p.free_cards ?? 0,
  }))
  // «عام كامل −…»: أكبر تخفيض للعام بين الباكات (التخفيض العامّ، ولّا ثمن العام المكتوب أقلّ من 12 شهر). ما يتعلنش كان موجب
  const offs = packs.filter((p) => !p.isFree && !p.priceOnRequest && p.monthly > 0 && p.year !== null).map((p) => 1 - (p.year as number) / (p.monthly * 12))
  const written = offs.some((x) => x > 0.004)
  const yearOff = settings.annual_discount_rate > 0 || written ? Math.max(settings.annual_discount_rate / 100, ...offs) : 0

  // المروحة وتصويرة كلّ باك: خدمة المهنة من القاعدة (قطع الكاتالوج، النماذج، أعمال المعماريين الداخليين)
  const local = LOCAL.map((x) => ({ src: x.src, cap: L(x.ar, x.fr) }))
  const fill = (real: FanPic[]): FanPic[] => (real.length >= 3 ? real.slice(0, 6) : [...real, ...local].slice(0, 6))
  const pics: Record<PackAudience, FanPic[]> = {
    catalogue: fill(catalogue.filter((a) => a.cover).map((a) => ({ src: sizedFile(`/api/files/partner/${a.cover}`, 640), cap: articleIn(locale, a).name }))),
    architect: fill(
      models.flatMap((m) => {
        const cover = coverOf(m.images)
        return cover ? [{ src: sizedFile(`/api/files/model/${cover.id}`, 640), cap: locale === 'fr' ? m.title_fr : m.title_ar }] : []
      }),
    ),
    interior: fill(directory.filter((x) => x.trade === 'architecteinterieur' && x.cover).map((x) => ({ src: sizedFile(`/api/files/partner/${x.cover}`, 640), cap: partnerIn(locale, x).company_name }))),
    bank: local,
  }

  // Saif 17/12/2026: «بطاقة اللّبنة» مخبّية حتّى يكثرو الشركاء — سطر «البطاقات» يقعد بلا رابط لصفحتها
  const cardOpen = await publicCardOpen()

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/packs" overlay solid />
      <div className="ds ds-c-packs">
        <main id="main" className="pa">
          <PacksDs
            locale={locale}
            audience={audience}
            packs={packs}
            pics={pics}
            annualRate={settings.annual_discount_rate}
            yearOff={yearOff}
            launch={launchOpen(offer) ? { rate: offer.rate, months: offer.months, left: launchLeft(offer) } : null}
            trial={trial}
            // the branches are per pack now (owner 10/12/2026): each pack's own line in its perks, not one footer for all
            branch={null}
            notes={{ architect: t.partners.bArchOptionalSub, interior: t.partners.bArchOptionalSub }}
            cardLink={cardOpen}
          />

          <section className="pa-more" aria-label={L('أسئلة أخرى', 'Autres questions')} data-animate>
            <div className="container pa-more-g">
              {/* «في ليزوفر ما فمّاش مهني»: اللي يخدم بيديه ما يشريش باك — يبعث طلبو للإدارة */}
              <a className="pa-craft" href={`/${locale}/professionnels`} data-up>
                {/* eslint-disable-next-line @next/next/no-img-element -- صورة التصميم كيما هي */}
                <img className="pa-craft-ph" src="/ds/images/px/chantier-2-480.webp" alt="" width={480} height={640} loading="lazy" decoding="async" />
                <span className="pa-craft-t">
                  <b>{L('تخدم بيديك؟', 'Vous travaillez de vos mains ?')}</b>
                  <small>{L('بنّاء، كهربائي، ناقل… الباكات للمزوّدين والمعماريين والبنوك، إنتي ما تشريش باك. ابعثلنا شنوّة تتقن.', 'Maçon, électricien, transporteur… Les packs sont pour les fournisseurs, les architectes et les banques : vous n’achetez pas de pack. Dites-nous ce que vous savez faire.')}</small>
                  <span className="pa-go">
                    {L('ابعثلنا', 'Écrivez-nous')} <Ico id="arrow" />
                  </span>
                </span>
              </a>
              <a className="pa-mini pa-mini--call" href={companyPhoneHref()} data-up style={{ '--d': '.06s' } as CSSProperties}>
                <span className="pa-mini-ic">
                  <Ic3d name="phone" size={48} />
                </span>
                <span>
                  <b>{L('عندك سؤال على الباكات؟', 'Une question sur les packs ?')}</b>
                  <small>
                    {L('كلّمنا على', 'Appelez-nous au')} <bdi dir="ltr">{companyPhoneLabel()}</bdi>
                  </small>
                </span>
              </a>
              <a className="pa-mini" href={to('/pro')} data-up style={{ '--d': '.12s' } as CSSProperties}>
                <span className="pa-mini-ic">
                  <Ic3d name="shop" size={48} />
                </span>
                <span>
                  <b>{L('شنوّة تربح كي تحلّ شركتك؟', 'Que gagnez-vous à ouvrir votre entreprise ?')}</b>
                  <small>{L('صفحتك، وين تبان، وكيفاش تتحلّ.', 'Votre page, où elle apparaît, et comment l’ouvrir.')}</small>
                </span>
                <span className="pa-go" aria-hidden="true">
                  <Ico id="arrow" />
                </span>
              </a>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
