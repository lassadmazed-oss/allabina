import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, btnGold } from '@/components/ui'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { publicDirectory, publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/financement', t), title: t.bank.title }
}

/**
 * «موّل دارك» — البنوك شريكاً (19/11/2026): «كلّ حدّ يحبّ يتعامل مع بنكة … كونت يجيري لو
 * كونت ولي دوموند نتاع العباد من الانترفاس نتاعنا».
 *
 * البنك شريكٌ كغيره: يظهر متى كان حسابه مفعَّلاً وله باك جارٍ. طلب التمويل يُكتب في صفحته
 * ويصله في فضائه. اللَّبنة تربط فقط: لا مال يمرّ بالمنصّة، ولا رأي في القرض — القرار عند البنك.
 */
export default async function FinancingPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.bank
  const [banks, governorates] = await Promise.all([publicDirectory('banque', undefined, undefined), publicGovernorates()])

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/financement" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{b.title}</h1>
        {/* «بنوك شريكة… اختر البنك» وحتّى بنك ما فمّا كان يناقض «ما ثمّ بنوك» تحتو (أوديت 06/12/2026) */}
        <p className="mt-1 max-w-2xl text-sm leading-7 text-muted">{banks.length > 0 ? b.lede : b.ledeSoon}</p>

        {banks.length === 0 ? (
          <div className="mt-6">
            <Empty>{b.empty}</Empty>
          </div>
        ) : (
          <ul id="banks" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {banks.map((x) => {
              const zone = nameOf(locale, governorates.find((g) => g.code === x.governorate_code))
              return (
                <li key={x.supplier_id} className={`flex flex-col gap-3 rounded-2xl border bg-surface p-5 ${x.featured ? 'border-gold' : 'border-line'}`}>
                  <div className="flex items-center gap-3">
                    <PartnerLogo id={x.logo_media_id} name={x.company_name} size="lg" />
                    <div className="min-w-0">
                      <h2 className="display text-lg font-bold text-brand">{x.company_name}</h2>
                      {zone !== '—' && <p className="text-xs text-muted">{zone}</p>}
                    </div>
                  </div>
                  {x.presentation && <p className="line-clamp-4 text-sm leading-6 text-ink-soft">{x.presentation}</p>}
                  <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}#contact`} className={`${btnGold} mt-auto`}>
                    {b.see}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}

        <p className="mt-8 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{b.notAdvice}</p>

        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-deep px-5 py-6 text-white sm:px-8">
          <div className="min-w-0">
            <h2 className="display text-lg font-bold">{b.joinTitle}</h2>
            <p className="mt-1 text-sm text-white/80">{b.joinBody}</p>
          </div>
          <Link href={`/${locale}/packs`} className={btnGold}>
            {t.partners.becomeCta}
          </Link>
        </section>
      </main>
    </div>
  )
}
