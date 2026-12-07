import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import BriqueProgram from '@/components/ds/brique/BriqueProgram'
import { Arrow, Ic3d, pick } from '@/components/ds/parts'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { BQ_WA, bqData } from '@/lib/ds/brique-design'
import { LBINA_STAGES } from '@/lib/lbina'
import { fill } from '@/lib/lbina-text'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicChoiceCategories, publicHasBanks, publicLbina } from '@/lib/public-cache'
import { NOINDEX, pageSeo } from '@/lib/seo'
import '@/styles/ds/brique.css'
import '@/styles/ds-b3.css'

/** صفحة عمومية مخبّية (كيما /etapes): الأرقام والنصوص تتبدّل من الإدارة («لبنة بلبنة») ← revalidatePublic */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const { enabled } = await publicLbina()
  return { ...pageSeo(locale, '/brique-par-brique', t), title: t.lbina.title, ...(enabled ? {} : NOINDEX) }
}

/**
 * برنامج «لبنة بلبنة» = brique-par-brique.html متاع التصميم الجديد (07/12/2026، «استعمل كلّ تصميم عملتو كيما هو»): حاسبة
 * واحدة بجواب واضح، العشرين لبنة حيط والتفصيل جنبو، الباقات، شكون معاك، والنداء الأخير. الحركة والحساب في
 * components/ds/brique/BriqueProgram.tsx (brique.js)، والأرقام والنصوص من الإدارة (/admin/lbina، lib/ds/brique-design.ts):
 * كلّ لبنة مربوطة بناسها (الفريق، المعماريين، الدليل، الشركاء، والبنوك كي يمضي أوّل بنك) وبأصناف الكاتالوج متاعها،
 * و«نبداو باللبنة الأولى» يوصّل لاستمارة الطلب بالمساحة والفلوس والملخّص. البرنامج مسكّر من الإدارة: ما نورّيوش أرقام.
 */
export default async function LbinaPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)
  const [config, categories, hasBanks] = await Promise.all([publicLbina(), publicChoiceCategories(), publicHasBanks()])

  if (!config.enabled) {
    // مسكّر من الإدارة (ولّا القاعدة ما جاوبتش): الواجهة برك، بلا أرقام موش مثبّتة
    return (
      <>
        <PublicHeader locale={locale} t={t} path="/brique-par-brique" overlay solid />
        <div className="ds ds-c-brique">
          <main id="main" className="bq">
            <section className="bq-hero" aria-labelledby="bq-title" data-animate>
              <span className="pt-sun" aria-hidden="true" />
              <span className="pt-dotgrid" aria-hidden="true" />
              <div className="container">
                <header className="bq-head">
                  <p className="pt-chip" data-up>
                    <Ic3d name="bricks" size={36} eager />
                    {L('برنامج «لبنة بلبنة»', 'Le programme « Brique par brique »')}
                  </p>
                  <h1 id="bq-title" data-up>
                    {t.lbina.title}
                  </h1>
                  <p id="lbina-closed" className="bq-lead" data-up>
                    {t.lbina.closed}
                  </p>
                </header>
                <div className="bq-closed-acts" data-up>
                  <Link className="bq-btn bq-btn--y" href={`/${locale}/simulateur?kind=construction`}>
                    <span>{t.etapes.cta}</span>
                    <span className="bq-btn-ar" aria-hidden="true">
                      <Arrow />
                    </span>
                  </Link>
                  <Link className="bq-btn bq-btn--ghost" href={`/${locale}/commencer`}>
                    {t.annuaire.start}
                  </Link>
                </div>
              </div>
            </section>
          </main>
        </div>
      </>
    )
  }

  const l = t.lbina
  const data = bqData(config.params, locale, { hasBanks, cats: Object.fromEntries(categories.map((c) => [c.code, nameOf(locale, c)])) })

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/brique-par-brique" overlay solid />
      <div className="ds ds-c-brique">
        <main id="main" className="bq">
          <BriqueProgram
            locale={locale}
            data={data}
            hasBanks={hasBanks}
            company={{
              name: COMPANY.legalName[locale],
              form: COMPANY.form[locale],
              rne: COMPANY.rne,
              address: COMPANY.address[locale],
              phone: `+216 ${companyPhoneLabel()}`,
              city: COMPANY.city.fr,
            }}
            copy={{
              // بالعربي رسائل التصميم (brique.js)، بالفرنسي رسائل القاموس
              waHead: locale === 'fr' ? l.waHeader : BQ_WA.head,
              waStage: locale === 'fr' ? l.waStage : BQ_WA.stage,
              bankLink: l.bankLink,
              houseLabel: fill(l.houseLabel, { stages: LBINA_STAGES }),
              svg: { soil: l.svg.soil, permit: l.svg.permit, plans: l.svg.plans, congrats: l.svg.congrats, done: fill(l.svg.done, { stages: LBINA_STAGES }) },
              booklet: { program: l.booklet.program, date: l.booklet.date, phone: l.booklet.phone, principle: l.booklet.principle, stamp: l.booklet.stamp },
            }}
          />
        </main>
      </div>
    </>
  )
}
