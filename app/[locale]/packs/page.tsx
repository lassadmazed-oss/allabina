import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPacks } from '@/lib/partner-queries'
import { launchLeft, launchOpen } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.packsTitle }
}

/**
 * باكات الشركاء — ما تبيعه المنصّة لمن عنده منتَج أو خدمة.
 *
 * الأثمان والحدود من الإدارة (/admin/packs). عرض الانطلاق لا يُعلَن إلّا إذا كُتبت
 * شروطه هناك وبقيت أماكن: لا وعد تجاري مكتوب في البرنامج.
 * والاشتراك لا يُدفع هنا: يُطلب من فضاء الشريك، ويُفوتَر باليد.
 */
export default async function PacksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.partners
  const [session, packs, offer] = await Promise.all([getSession(), getPacks(), getLaunchOffer()])
  const cta = session?.kind === 'supplier' ? { href: `/${locale}/fournisseur/abonnement`, label: p.mySubscription } : { href: `/${locale}/fournisseur/inscription`, label: p.signup }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/packs" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.packsTitle}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{p.packsLede}</p>

        {launchOpen(offer) && (
          <section id="launch-offer" className="mt-5 rounded-2xl border border-gold bg-gold-soft p-4">
            <h2 className="display text-base font-bold text-brand-deep">{p.launchTitle}</h2>
            <p className="mt-1 text-sm text-ink">
              {p.launchRate} <span className="num font-bold">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num font-bold">{formatQuantity(offer.months)}</span>.{' '}
              {p.launchLeft}: <span className="num font-bold">{formatQuantity(launchLeft(offer))}</span>
            </p>
          </section>
        )}

        <ul id="packs" className="mt-6 grid gap-4 md:grid-cols-3">
          {packs.map((pack) => (
            <li key={pack.code} className={`flex flex-col rounded-2xl border bg-surface p-5 ${pack.featured ? 'border-gold' : 'border-line'}`}>
              <h2 className="display text-xl font-extrabold text-brand">{nameOf(locale, pack)}</h2>
              <p className="mt-2">
                <span className="num display text-3xl font-extrabold text-gold">{formatMoney(pack.monthly_price, locale)}</span>
                <span className="ms-2 text-sm text-muted">{p.perMonth}</span>
              </p>
              <p className="text-xs text-muted">{t.sim.taxHt}</p>
              <ul className="mt-4 grid gap-2 text-sm text-ink">
                <li>
                  {p.photosUpTo} <span className="num font-bold">{formatQuantity(pack.max_photos)}</span>
                </li>
                <li>
                  {p.articlesUpTo} <span className="num font-bold">{formatQuantity(pack.max_articles)}</span>
                </li>
                <li>{pack.shows_phone ? p.showsPhone : p.leadsOnly}</li>
                {pack.featured && <li className="font-semibold text-gold">{p.isFeatured}</li>}
              </ul>
              <div className="mt-auto pt-5">
                <Link href={cta.href} className={pack.featured ? btnGold : btnPrimary}>
                  {cta.label}
                </Link>
              </div>
            </li>
          ))}
        </ul>

        <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <h2 className="display text-lg font-bold text-brand">{p.howTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm leading-7 text-ink-soft">{p.howBody}</p>
          <div className="mt-3">
            <Link href={`/${locale}/partenaires`} className={btnGhost}>
              {p.title}
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
