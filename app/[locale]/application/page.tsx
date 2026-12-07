import PublicHeader from '@/components/PublicHeader'
import InstallDs from '@/components/ds/b6/InstallDs'
import { Swoosh } from '@/components/ds/b6/parts'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/legal.css'
import '@/styles/ds-b6.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/application', t), title: t.install.title }
}

/** الفوائد الثلاثة بأيقوناتها (نفس ترتيب t.install.benefits) */
const BENEFIT_ICONS = ['blueprint', 'hardhat', 'stopwatch']

/**
 * «نزّل تطبيق اللَّبنة» (25/11/2026) — صفحة يجيها الإشهار مباشرة («ثبّت التطبيق»)، ومن القائمة: زرّ التثبيت متاع
 * أندرويد كي يكون Chrome جاهز، والتعليمات الزوز (أندرويد وآيفون) ديما ظاهرة، ونصيحة لمن هو داخل فيسبوك/إنستغرام.
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026)، كيما «اتّصل بنا»: الواجهة الدافية بالشمس والنقاط، أيقونة التطبيق
 * والشريحة الصفراء والعنوان بكلمتو الذهبية، الفوائد في ثلاث بطاقات بأيقوناتها، «اختار تليفونك» بزوز بطاقات (أندرويد
 * بالـAPK وخطواتو، الآيفون بخطوات Safari — components/ds/b6/InstallDs.tsx)، و«عندك مشكل؟» في البطاقة الغامقة.
 */
export default async function ApplicationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const i = t.install
  const L = pick(locale)

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/application" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg b6-app">
          <section className="lg-hero" aria-labelledby="lg-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container lg-hero-in">
              {/* eslint-disable-next-line @next/next/no-img-element -- أيقونة التطبيق الثابتة في public/icons */}
              <img src="/icons/labina-192.png" alt="" width={96} height={96} className="b6-app-icon" data-up />
              <p className="pt-chip b6-chip-gap" data-up style={v({ '--d': '.04s' })}>
                <Ic3d name="phone" size={36} eager />
                {i.nav}
              </p>
              <h1 id="lg-title" data-up style={v({ '--d': '.08s' })}>
                {L('نزّل تطبيق', 'Installez l’application')}{' '}
                <span className="pt-gold">
                  {L('اللَّبنة', 'AL LABINA')}
                  <Swoosh />
                </span>
              </h1>
              <p className="lg-lead" data-up style={v({ '--d': '.12s' })}>
                {i.lede}
              </p>
              <p className="b6-hero-acts" data-up style={v({ '--d': '.16s' })}>
                <a className="btn btn-primary btn-lg magnetic" href="#installer">
                  {i.installNow}
                  <Ico id="arrow" className="i i-move b6-flip" />
                </a>
              </p>
              <ul className="ct-ways b6-benefits" data-up style={v({ '--d': '.2s' })}>
                {i.benefits.map((benefit, k) => (
                  <li key={benefit} className={`ct-way${k === 0 ? ' ct-way--y' : ''}`}>
                    <div className="ct-way-top">
                      <span className="ct-way-ic" aria-hidden="true">
                        <Ic3d name={BENEFIT_ICONS[k] ?? 'phone'} size={54} eager />
                      </span>
                    </div>
                    <p className="b6-benefit">{benefit}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section id="installer" className="b6-sec" aria-labelledby="installer-t">
            <div className="container">
              <div className="ct-head" data-reveal>
                <h2 id="installer-t">
                  {L('اختار', 'Choisissez')} <span>{L('تليفونك', 'votre téléphone')}</span>
                </h2>
                <p>{L('دقيقة وحدة، وتلقى اللَّبنة على شاشتك كيف أيّ تطبيق.', 'Une minute, et AL LABINA est sur votre écran comme n’importe quelle application.')}</p>
              </div>
              <InstallDs texts={i} locale={locale} />
            </div>
          </section>

          <section className="b6-sec b6-sec--end" aria-label={L('عندك مشكل في التثبيت؟', 'Un souci d’installation ?')}>
            <div className="container">
              <aside className="lg-ask">
                <span className="lg-ask-ic" aria-hidden="true">
                  <Ic3d name="headset" size={64} />
                </span>
                <div>
                  <h2>{L('عندك مشكل في التثبيت؟', 'Un souci pour installer ?')}</h2>
                  <p>{L('عيّطلنا ولّا اكتبلنا، فريق اللّبنة يعاونك خطوة بخطوة.', 'Appelez-nous ou écrivez-nous : l’équipe Al Labina vous guide pas à pas.')}</p>
                </div>
                <div className="lg-ask-acts">
                  <a className="lg-btn lg-btn--y" href={companyPhoneHref()}>
                    <span dir="ltr">{companyPhoneLabel()}</span>
                    <span className="lg-btn-ar" aria-hidden="true">
                      <Ico id="phone" className="i" />
                    </span>
                  </a>
                  <a className="lg-btn lg-btn--ghost" href={`/${locale}/contact`}>
                    {L('اتّصل بنا', t.legal.contactTitle)}
                  </a>
                </div>
              </aside>
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
