import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import Steps from '@/components/Steps'
import { btnGhost, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).site.how }
}

/** «Comment ça marche» (§12.1): الطريق في أربع خطوات، وماذا يُطلب من المواطن ومتى */
export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/comment-ca-marche" />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        <h1 className="display text-3xl font-extrabold text-brand sm:text-4xl">{t.site.how}</h1>
        <p className="mt-2 mb-8 text-ink-soft">{t.site.howLede}</p>

        <Steps t={t} />

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.site.howNeed}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">{t.site.howNeedBody}</p>
          </section>
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.site.howForgot}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">{t.site.howForgotBody}</p>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          <Link href={`/${locale}/simulateur`} className={btnPrimary}>
            {t.site.heroCta}
          </Link>
          <Link href={session?.kind === 'citizen' ? `/${locale}/citoyen/demandes/nouvelle` : `/${locale}/citoyen/inscription`} className={btnGhost}>
            {t.site.heroSecond}
          </Link>
        </div>
      </main>
    </div>
  )
}
