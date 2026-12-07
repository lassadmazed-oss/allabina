import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import PublicHeader from '@/components/PublicHeader'
import OfferInterest from '@/components/ds/b6/OfferInterest'
import { Swoosh } from '@/components/ds/b6/parts'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { formatMoney, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { HOUSING_OFFERS_VISIBLE } from '@/lib/public-paths'
import { sb } from '@/lib/supabase'
import { publicGovernorates } from '@/lib/public-cache'
import { OFFER_CARD_SIZES, fileImage } from '@/lib/file-image'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/legal.css'
import '@/styles/ds/modeles.css'
import '@/styles/ds-b6.css'

/**
 * صفحة عمومية مخبّية (الدفعة 6، 07/12/2026): ما تقراش الجلسة، فتتحضّر مرّة وتتبعث جاهزة؛ تتجدّد كي الإدارة تنشر
 * ولّا تسحب عرض (lib/actions/offers.ts) وإلّا كلّ خمس دقايق. «يهمّني» يتبدّل في المتصفّح حسب الحساب (OfferInterest).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/offres', t), title: t.offers.title }
}

type Offer = {
  id: string
  title_ar: string
  title_fr: string
  summary_ar: string | null
  summary_fr: string | null
  housing_type: string
  governorate_code: string
  locality: string | null
  area_m2: number | null
  rooms: number | null
  finishing_level_code: string | null
  price_from: number | null
  photo_path: string | null
  updated_at: string
}

/**
 * «Nos offres de logement» (§12.1): المنشور فقط، بلا حساب. «يهمّني» يفتح
 * مطلباً مربوطاً بالعرض — بعد الدخول أو التسجيل، ثمّ يرجع إلى نفس الخطوة.
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026): الواجهة الدافية بالشمس والنقاط والعنوان بكلمتو الذهبية، والعروض في
 * بطاقات «النماذج» (modeles.css: الصورة بشريحة المساحة الصفراء، المكان، العنوان، الكبسولات)، والسعر بحروفو تحتو.
 */
export default async function OffersPage({ params }: { params: Promise<{ locale: string }> }) {
  // مخبّاة (21/11/2026): «غير موجودة» للعموم، والمعطيات باقية في القاعدة
  if (!HOUSING_OFFERS_VISIBLE) notFound()
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const [{ data }, governorates, levels] = await Promise.all([
    sb()
      .from('housing_offers')
      .select('id, title_ar, title_fr, summary_ar, summary_fr, housing_type, governorate_code, locality, area_m2, rooms, finishing_level_code, price_from, photo_path, updated_at')
      .eq('status', 'published')
      .order('sort')
      .order('published_at', { ascending: false }),
    publicGovernorates(),
    getFinishingLevels(),
  ])
  const offers = (data ?? []) as Offer[]
  const deposit = (id: string) => `/${locale}/citoyen/demandes/nouvelle?offre=${id}`

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/offres" overlay solid />
      <div className="ds ds-c-legal ds-c-modeles">
        <main id="main" className="lg b6-offres">
          <section className="lg-hero" aria-labelledby="lg-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container lg-hero-in">
              <p className="pt-chip b6-chip-gap" data-up>
                <Ic3d name="key-gold" size={36} eager />
                {L('عروض اللَّبنة', 'Les offres AL LABINA')}
              </p>
              <h1 id="lg-title" data-up style={v({ '--d': '.06s' })}>
                {L('العروض', 'Nos offres')}{' '}
                <span className="pt-gold">
                  {L('السكنية', 'de logement')}
                  <Swoosh />
                </span>
              </h1>
              <p className="lg-lead" data-up style={v({ '--d': '.1s' })}>
                {t.offers.lede}
              </p>
            </div>
          </section>

          <section className="b6-sec b6-sec--end" aria-label={t.offers.title}>
            <div className="container">
              {offers.length === 0 ? (
                <div className="b6-done">
                  <Ic3d name="key" size={88} />
                  <p>{t.offers.empty}</p>
                  <p className="b6-acts">
                    <Link href={`/${locale}/commencer`} className="btn btn-primary btn-lg">
                      {t.journey.title}
                      <Ico id="arrow" className="i i-move b6-flip" />
                    </Link>
                    <Link href={`/${locale}/citoyen/entrer?next=${encodeURIComponent(`/${locale}/citoyen/demandes/nouvelle`)}`} className="btn btn-outline-dark btn-lg">
                      {t.site.heroSecond}
                    </Link>
                  </p>
                </div>
              ) : (
                <ul className="b6-offers">
                  {offers.map((o, k) => {
                    const title = locale === 'fr' ? o.title_fr : o.title_ar
                    const summary = locale === 'fr' ? o.summary_fr : o.summary_ar
                    const level = o.finishing_level_code ? levels.find((l) => l.code === o.finishing_level_code) : null
                    return (
                      <li key={o.id} className="md-card" style={v({ '--k': Math.min(k, 12) })}>
                        <article className="md-open b6-offer" aria-labelledby={`offre-${o.id}`}>
                          <span className="md-ph">
                            {o.photo_path ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img {...fileImage(`/api/files/offer/${o.id}?v=${encodeURIComponent(o.updated_at)}`, 'card', OFFER_CARD_SIZES)} alt={title} loading={k < 3 ? 'eager' : 'lazy'} className="md-ph-a" />
                            ) : (
                              <span className="b6-offer-noph" aria-hidden="true">
                                <Ic3d name="house" size={96} />
                              </span>
                            )}
                            {o.area_m2 !== null && (
                              <span className="md-m2">
                                <bdi className="num">{formatQuantity(Number(o.area_m2))}</bdi>
                                <small>{t.projects.squareMeters}</small>
                              </span>
                            )}
                          </span>
                          <div className="md-body">
                            <p className="md-by">
                              <Ico id="pin" className="ico" />
                              <span>
                                {nameOf(locale, governorates.find((g) => g.code === o.governorate_code))}
                                {o.locality ? ` · ${o.locality}` : ''}
                              </span>
                            </p>
                            <h2 id={`offre-${o.id}`} className="b6-offer-t">
                              {title}
                            </h2>
                            {summary && <p className="b6-offer-sum">{summary}</p>}
                            <p className="md-specs">
                              <span>{(t.requests.types as Record<string, string>)[o.housing_type] ?? o.housing_type}</span>
                              {level && <span>{nameOf(locale, level)}</span>}
                              {o.rooms !== null && (
                                <span>
                                  {t.offers.rooms}: <bdi className="num">{formatQuantity(o.rooms)}</bdi>
                                </span>
                              )}
                            </p>
                            <div className="b6-offer-price">
                              {o.price_from !== null ? (
                                <>
                                  <small>{t.offers.priceFrom}</small>
                                  <b className="num">{formatMoney(Number(o.price_from), locale)}</b>
                                  <AmountWords amount={Number(o.price_from)} locale={locale} />
                                  {/* «كلّ شيء أورتاكس» (صاحب المشروع، 18/11): كلّ رقم يراه الزائر يقول إنّه دون أداءات */}
                                  <em>{t.sim.taxHt}</em>
                                </>
                              ) : (
                                <b className="b6-offer-study">{t.offers.priceOnStudy}</b>
                              )}
                            </div>
                            <OfferInterest depositHref={deposit(o.id)} visitorHref={`/${locale}/citoyen/entrer?next=${encodeURIComponent(deposit(o.id))}`} label={t.offers.interested} />
                          </div>
                        </article>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
