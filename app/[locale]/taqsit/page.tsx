import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import TaqsitBoard from '@/components/ds/home/TaqsitBoard'
import { Ic3d } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { TAQSIT_TEXTS } from '@/lib/i18n/taqsit'
import { ecoPricing } from '@/lib/maison-eco/live-pricing'
import { pageSeo } from '@/lib/seo'
import { taqsitCards } from '@/lib/taqsit'
import '@/styles/ds-faq.css'

/**
 * «ابني دارك بالتقسيط» (سيف 22/12/2026): نفس القسم متاع الصفحة الأولى، وتحتو كيفاش تمشي (خمسة خطوات) واللي يسألو عليه
 * الناس. صفحة عمومية مخبّية: ما تقراش الجلسة. التقسيط مسكّر من الإدارة ← صفحة التمويل.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale)
  return { ...pageSeo(locale, '/taqsit', getDict(locale)), title: locale === 'fr' ? 'Construire par mensualités' : 'ابني دارك بالتقسيط' }
}

export default async function TaqsitPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const x = TAQSIT_TEXTS[locale]
  const pricing = await ecoPricing()
  const cards = taqsitCards(pricing)
  if (cards.length === 0) redirect(`/${locale}/financement`)
  const { yearlyRate, cashOff } = pricing.facilite
  const asks = [yearlyRate > 0 ? x.asks.rate : x.asks.free, ...(cashOff > 0 ? [x.asks.kash(cashOff)] : []), ...x.asks.list]

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/taqsit" overlay solid />
      <div className="ds">
        <main id="main">
          <TaqsitBoard locale={locale} cards={cards} facilite={pricing.facilite} page />

          <section className="tq-steps" aria-labelledby="tq-steps-t">
            <div className="container">
              <h2 id="tq-steps-t">{x.steps.title}</h2>
              <ol>
                {x.steps.list.map((s, i) => (
                  <li key={s.icon}>
                    <Ic3d name={s.icon} size={64} />
                    <h3>
                      <bdi>{i + 1}</bdi> {s.t}
                    </h3>
                    <p>{s.p}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="tq-asks" aria-labelledby="tq-asks-t">
            <div className="container">
              <h2 id="tq-asks-t">{x.asks.title}</h2>
              <div className="fq-list">
                {asks.map((it, i) => (
                  <details key={it.q} className="fq-item" open={i === 0 || undefined}>
                    <summary>
                      <span>{it.q}</span>
                      <i className="fq-plus" aria-hidden="true"></i>
                    </summary>
                    <div className="fq-a">
                      <p>{it.a}</p>
                    </div>
                  </details>
                ))}
              </div>
              <div className="fq-end">
                <p>{x.cta.title}</p>
                <a className="fq-call" href={companyPhoneHref()}>
                  <Ic3d name="phone" size={26} />
                  <bdi dir="ltr">{companyPhoneLabel()}</bdi>
                </a>
                <Link className="fq-go" href={`/${locale}/contact`}>
                  {x.cta.write}
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
