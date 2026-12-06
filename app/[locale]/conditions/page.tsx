import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { COMPANY } from '@/lib/company'
import { formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية: شروط الاستخدام العامّة (CGU) لمنصّة اللَّبنة للبناء والإعمار.
 */
export const revalidate = 300

const TERMS_UPDATED = '2026-12-06'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/conditions', t), title: t.legal.termsTitle }
}

export default async function ConditionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const l = t.legal

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/conditions" />

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{l.termsTitle}</h1>
        <p className="mt-1 text-xs text-muted">
          {l.updated}: <span className="num">{formatDate(TERMS_UPDATED)}</span>
        </p>
        <p className="mt-3 text-sm leading-7 text-ink-soft sm:text-base">{l.termsLede}</p>

        <div className="mt-5 grid gap-3">
          {l.termsSections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-20 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h2 className="display text-base font-bold text-brand sm:text-lg">{s.title}</h2>
              <p className="mt-2 text-sm leading-7 text-ink-soft">{s.body}</p>
            </section>
          ))}
        </div>

        <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link href={`/${locale}/confidentialite`} className="font-semibold text-brand underline underline-offset-4">
            {l.privacyTitle}
          </Link>
          <Link href={`/${locale}/contact#mentions`} className="font-semibold text-brand underline underline-offset-4">
            {l.companyTitle}
          </Link>
          <a href={`mailto:${COMPANY.email}`} dir="ltr" className="font-semibold text-brand underline underline-offset-4">
            {COMPANY.email}
          </a>
        </p>
      </main>
    </div>
  )
}
