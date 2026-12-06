import Link from 'next/link'
import Icon from '@/components/Icon'
import LbinaProgram from '@/components/LbinaProgram'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold } from '@/components/ui'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { publicChoiceCategories, publicHasBanks, publicLbina } from '@/lib/public-cache'
import { NOINDEX, pageSeo } from '@/lib/seo'

/** صفحة عمومية مخبّية (كيما /etapes): الأرقام والنصوص تتبدّل من الإدارة («لبنة بلبنة») ← revalidatePublic */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const { enabled } = await publicLbina()
  return { ...pageSeo(locale, '/brique-par-brique', t), title: t.lbina.title, ...(enabled ? {} : NOINDEX) }
}

/**
 * برنامج «لبنة بلبنة» (05/12/2026). صاحب المشروع بعث الملفّ 20.html: «نحبّك تخدمها كيف ما هي … وتربطها بالإدارة وتربطها
 * tous les intervenants … طريقة متناغمة مع منصّة اللَّبنة … وفالوريزيها». الصفحة هي ملفّو: حاسبة «حسب جيبك»، الدار
 * اللي تتبنى في 20 مرحلة، خارطة العشرين وباقات الانطلاق — برأس المنصّة وأسفلها، بألوانها وأرقامها المعزولة.
 * الأرقام والنصوص من الإدارة (/admin/lbina)، كلّ مرحلة مربوطة بناسها (الفريق، المعماريين، الدليل، الشركاء، البنوك)
 * وبأصناف الكاتالوج متاعها، و«ابدأ بأوّل لبنة» يوصّل لاستمارة الطلب بالمساحة والفلوس والملخّص.
 */
export default async function LbinaPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const [config, categories, hasBanks] = await Promise.all([publicLbina(), publicChoiceCategories(), publicHasBanks()])

  if (!config.enabled) {
    // مسكّر من الإدارة (ولّا القاعدة ما جاوبتش): ما نورّيوش أرقام موش مثبّتة
    return (
      <div className="min-h-dvh bg-canvas">
        <PublicHeader locale={locale} t={t} path="/brique-par-brique" />
        <main id="contenu" className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
          <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{t.lbina.title}</h1>
          <p id="lbina-closed" className="mt-4 leading-8 text-ink-soft">
            {t.lbina.closed}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href={`/${locale}/simulateur?kind=construction`} className={`${btnGold} min-h-12 gap-2`}>
              <Icon name="calc" className="size-5" />
              {t.etapes.cta}
            </Link>
            <Link href={`/${locale}/commencer`} className={`${btnGhost} min-h-12`}>
              {t.annuaire.start}
            </Link>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/brique-par-brique" />
      <main id="contenu">
        <LbinaProgram
          locale={locale}
          t={t.lbina}
          params={config.params}
          hasBanks={hasBanks}
          cats={Object.fromEntries(categories.map((c) => [c.code, nameOf(locale, c)]))}
          company={{
            name: COMPANY.legalName[locale],
            form: COMPANY.form[locale],
            rne: COMPANY.rne,
            address: COMPANY.address[locale],
            phone: `+216 ${companyPhoneLabel()}`,
            city: COMPANY.city.fr,
          }}
        />
      </main>
    </div>
  )
}
