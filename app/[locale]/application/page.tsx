import InstallApp from '@/components/InstallApp'
import PublicHeader from '@/components/PublicHeader'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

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

/**
 * «نزّل تطبيق اللَّبنة» (25/11/2026) — صفحة يجيها الإشهار مباشرة («ثبّت التطبيق»)، ومن القائمة: زرّ التثبيت متاع
 * أندرويد كي يكون Chrome جاهز، والتعليمات الزوز (أندرويد وآيفون) ديما ظاهرة، ونصيحة لمن هو داخل فيسبوك/إنستغرام.
 */
export default async function ApplicationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const i = t.install

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/application" />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- أيقونة ثابتة في public/icons */}
          <img src="/icons/labina-192.png" alt="" width={72} height={72} className="size-16 shrink-0 rounded-2xl shadow-sm sm:size-18" />
          <div>
            <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{i.title}</h1>
            <p className="mt-1 text-sm leading-7 text-ink-soft sm:text-base">{i.lede}</p>
          </div>
        </div>

        <ul className="mt-6 grid gap-2 sm:grid-cols-3">
          {i.benefits.map((benefit) => (
            <li key={benefit} className="rounded-xl border border-line bg-surface px-4 py-3 text-sm leading-6 font-semibold text-ink">
              {benefit}
            </li>
          ))}
        </ul>

        <section id="installer" className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <InstallApp texts={i} mode="inline" />
        </section>
      </main>
    </div>
  )
}
