import Image from 'next/image'
import Link from 'next/link'
import LaunchOfferCard from '@/components/LaunchOfferCard'
import Icon from '@/components/Icon'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getLaunchOffer } from '@/lib/partner-queries'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/pro', t), title: t.proSpace.title }
}

/**
 * «شركتك عندها فترينة في اللَّبنة» — صفحة الشركاء على طريقة «Pro» في مزاد (صاحب المشروع، 03/12/2026: «l'expérience
 * نتاع اللي عنده المزوّد … نحبها كيما l'expérience نتاع مزاد»).
 *
 * فوق: الوعد، عرض الانطلاق (من «الباكات والأثمان»، ولا كلمة كي يكون مسكّر)، «افتح شركتك» (ولّا «فضاء شركتي» للّي
 * عندو شركة)، والتليفون متاع اللَّبنة؛ وعلى الجنب كيفاش تبان صفحتو. تحت: الخطوات الثلاثة والباكات بالتفصيل.
 */
export default async function ProPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const s = t.proSpace
  const [session, offer] = await Promise.all([getSession(), getLaunchOffer()])
  const cta = session?.supplierId ? { href: `/${locale}/fournisseur`, label: s.mySpace } : { href: `/${locale}/fournisseur/inscription`, label: s.cta }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/pro" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
        <section className="grid items-center gap-8 rounded-3xl bg-surface-2 p-5 sm:p-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-muted uppercase">{s.eyebrow}</p>
            <h1 className="display mt-3 text-3xl leading-tight font-extrabold text-ink sm:text-5xl">{s.heroTitle}</h1>
            <p className="mt-4 max-w-xl text-base leading-8 text-ink-soft">{s.lede}</p>
            <div className="mt-6 max-w-xl">
              <LaunchOfferCard offer={offer} t={t} />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link id="pro-cta" href={cta.href} className={`${btnPrimary} min-h-12 px-6`}>
                {cta.label} ↗
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted">
              {s.question}{' '}
              <a href={companyPhoneHref()} className="num font-bold text-ink underline-offset-4 hover:underline">
                {ltr(companyPhoneLabel())}
              </a>
            </p>
          </div>

          {/* كيفاش تبان صفحتو: تصويرة، شعار، «موثّق»، وبلايص القطع */}
          <div aria-hidden className="overflow-hidden rounded-3xl border border-line bg-surface shadow-sm">
            <div className="relative h-40 sm:h-48">
              <Image src="/accueil/maison.webp" alt="" fill sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
            </div>
            <div className="relative z-10 -mt-7 flex items-start gap-3 px-5">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-line bg-surface text-brand shadow-sm">
                <Icon name="store" className="size-7" />
              </span>
              <span className="mt-8">
                <span className="flex items-center gap-2">
                  <span className="display text-base font-extrabold text-ink">{s.previewName}</span>
                  <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">✓ {s.previewVerified}</span>
                </span>
                <span className="block text-xs text-muted">{s.previewItems}</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 p-5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="grid gap-2">
                  <span className="aspect-[4/3] rounded-xl bg-surface-2" />
                  <span className="h-2 w-3/4 rounded bg-surface-2" />
                  <span className="h-2 w-1/2 rounded bg-surface-2" />
                </span>
              ))}
            </div>
          </div>
        </section>

        <section id="pro-how" className="mt-8 rounded-3xl border border-line bg-surface p-5 sm:p-8">
          <h2 className="display text-xl font-extrabold text-ink">{s.howTitle}</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            {[s.how1, s.how2, s.how3].map((line, i) => (
              <li key={line} className="flex gap-3 rounded-2xl bg-surface-2 p-4">
                <span className="num grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
                <span className="text-sm leading-7 text-ink">{line}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={cta.href} className={btnPrimary}>
              {cta.label}
            </Link>
            <Link href={`/${locale}/packs`} className={btnGhost}>
              {s.packsLink}
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
