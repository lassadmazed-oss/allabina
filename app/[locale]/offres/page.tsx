import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatMoney, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { HOUSING_OFFERS_VISIBLE } from '@/lib/public-paths'
import { sb } from '@/lib/supabase'
import { publicGovernorates } from '@/lib/public-cache'
import { OFFER_CARD_SIZES, fileImage } from '@/lib/file-image'
import { pageSeo } from '@/lib/seo'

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
 */
export default async function OffersPage({ params }: { params: Promise<{ locale: string }> }) {
  // مخبّاة (21/11/2026): «غير موجودة» للعموم، والمعطيات باقية في القاعدة
  if (!HOUSING_OFFERS_VISIBLE) notFound()
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [session, { data }, governorates, levels] = await Promise.all([
    getSession(),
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

  const interest = (id: string): string => {
    const deposit = `/${locale}/citoyen/demandes/nouvelle?offre=${id}`
    if (session?.citizenId) return deposit
    return `/${locale}/citoyen/inscription?next=${encodeURIComponent(deposit)}`
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/offres" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.offers.title}</h1>
        <p className="mt-1 mb-6 max-w-2xl text-sm text-muted">{t.offers.lede}</p>

        {offers.length === 0 ? (
          <>
            <Empty>{t.offers.empty}</Empty>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/${locale}/commencer`} className={btnPrimary}>
                {t.journey.title}
              </Link>
              <Link href={session?.citizenId ? `/${locale}/citoyen/demandes/nouvelle` : `/${locale}/citoyen/inscription`} className={btnGhost}>
                {t.site.heroSecond}
              </Link>
            </div>
          </>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((o) => {
              const title = locale === 'fr' ? o.title_fr : o.title_ar
              const summary = locale === 'fr' ? o.summary_fr : o.summary_ar
              const level = o.finishing_level_code ? levels.find((l) => l.code === o.finishing_level_code) : null
              return (
                <li key={o.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
                  {o.photo_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img {...fileImage(`/api/files/offer/${o.id}?v=${encodeURIComponent(o.updated_at)}`, 'card', OFFER_CARD_SIZES)} alt={title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  ) : (
                    <div className="grid aspect-[4/3] w-full place-items-center bg-brand-soft" aria-hidden="true">
                      <span className="display text-3xl font-extrabold text-brand/30">{t.brand}</span>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap gap-1.5">
                      <Pill tone="blue">{(t.requests.types as Record<string, string>)[o.housing_type] ?? o.housing_type}</Pill>
                      {level && <Pill tone="gold">{nameOf(locale, level)}</Pill>}
                    </div>
                    <h2 className="display mt-2 text-lg font-bold text-brand">{title}</h2>
                    <p className="text-sm text-muted">
                      {nameOf(locale, governorates.find((g) => g.code === o.governorate_code))}
                      {o.locality ? ` · ${o.locality}` : ''}
                    </p>
                    <p className="mt-2 text-sm text-ink-soft">
                      {o.area_m2 !== null && (
                        <>
                          <span className="num font-semibold">{formatQuantity(Number(o.area_m2))}</span> {t.projects.squareMeters}
                        </>
                      )}
                      {o.area_m2 !== null && o.rooms !== null && ' · '}
                      {o.rooms !== null && (
                        <>
                          {t.offers.rooms}: <span className="num font-semibold">{formatQuantity(o.rooms)}</span>
                        </>
                      )}
                    </p>
                    {summary && <p className="mt-2 text-sm leading-6 text-ink-soft">{summary}</p>}
                    <p className="mt-3 text-sm">
                      {o.price_from !== null ? (
                        <>
                          {t.offers.priceFrom} <span className="num display text-lg font-extrabold text-gold">{formatMoney(Number(o.price_from), locale)}</span>
                          {/* «كلّ شيء أورتاكس» (صاحب المشروع، 18/11): كلّ رقم يراه الزائر يقول إنّه دون أداءات */}
                          <span className="ms-2 text-xs text-muted">{t.sim.taxHt}</span>
                        </>
                      ) : (
                        <span className="text-muted">{t.offers.priceOnStudy}</span>
                      )}
                    </p>
                    <div className="mt-auto pt-4">
                      {session && !session.citizenId ? null : (
                        <Link href={interest(o.id)} className={`${btnPrimary} w-full`}>
                          {t.offers.interested}
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </div>
  )
}
