import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import FaqList from '@/components/ds/FaqList'
import { Ic3d, pick } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { faqItems, faqJsonLd } from '@/lib/faq'
import { getDict, toLocale } from '@/lib/i18n'
import { publicSimulatorConfig } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds-faq.css'

/**
 * «الأسئلة المتكرّرة» (Saif 17/12/2026: «بور لا كريديبيليتي»). صفحة عمومية مخبّية كيف «كيف تشتغل»: ما تقراش الجلسة،
 * تتحضّر مرّة وتتجدّد كلّ خمس دقايق. الأسئلة والأجوبة في lib/faq.ts، ونفسهم للـ Google (FAQPage).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/questions', t), title: locale === 'fr' ? 'Questions fréquentes' : 'الأسئلة المتكرّرة' }
}

export default async function FaqPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const items = faqItems({ taqsit: (await publicSimulatorConfig()).facilite.enabled })

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/questions" overlay solid />
      <script id="seo-faq" type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(locale, items)) }} />
      <div className="ds ds-c-faq">
        <main id="main" className="fq">
          <section className="fq-hero" aria-labelledby="fq-title">
            <div className="container">
              <p className="fq-chip">
                <Ic3d name="magnifier" size={30} eager />
                {L('أسئلة وأجوبة', 'Questions et réponses')}
              </p>
              <h1 id="fq-title">{L('الأسئلة المتكرّرة', 'Questions fréquentes')}</h1>
              <p className="fq-lead">
                {L('اللي يسألو عليه الناس قبل ما يبداو، بأجوبة واضحة. ما لقيتش سؤالك؟ كلّمنا.', 'Ce que l’on nous demande avant de commencer, avec des réponses claires. Votre question n’y est pas ? Appelez-nous.')}
              </p>
            </div>
          </section>

          <section className="fq-body" aria-label={L('الأسئلة', 'Les questions')}>
            <div className="container">
              <FaqList locale={locale} items={items} open="garantie" />
              <div className="fq-end">
                <p>{L('سؤالك موش هنا؟', 'Votre question n’est pas ici ?')}</p>
                <a className="fq-call" href={companyPhoneHref()}>
                  <Ic3d name="phone" size={26} />
                  <bdi dir="ltr">{companyPhoneLabel()}</bdi>
                </a>
                <Link className="fq-go" href={to('/contact')}>
                  {L('ابعثلنا', 'Écrivez-nous')}
                </Link>
              </div>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
