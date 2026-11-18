import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).site.about }
}

/** «Présentation de AL LABINA» (§12.1): ما هي، لمن، وكيف تشتغل — بلا وعد لا تسنده المنصّة */
export default async function PresentationPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()

  const blocks = [
    [t.site.aboutCitizenTitle, t.site.aboutCitizenBody],
    [t.site.aboutSupplierTitle, t.site.aboutSupplierBody],
    [t.site.aboutMethodTitle, t.site.aboutMethodBody],
  ] as const

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/presentation" />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{t.site.aboutTitle}</h1>
        <p className="mt-1 text-lg font-semibold text-gold">{t.tagline}</p>
        <p className="mt-4 text-ink-soft">{t.site.aboutLede}</p>

        <div className="mt-8 grid gap-4">
          {blocks.map(([title, body]) => (
            <section key={title} className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="display text-lg font-bold text-brand">{title}</h2>
              <p className="mt-1 text-sm leading-7 text-ink-soft">{body}</p>
            </section>
          ))}
        </div>

        <p className="mt-6 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{t.site.aboutNote}</p>

        <div className="mt-8 flex flex-wrap gap-2">
          <Link href={`/${locale}/simulateur`} className={btnPrimary}>
            {t.site.heroCta}
          </Link>
          <Link href={`/${locale}/comment-ca-marche`} className={btnGhost}>
            {t.site.how}
          </Link>
        </div>
      </main>
    </div>
  )
}
