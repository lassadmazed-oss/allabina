import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { getSession } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { Pill, btnGhost, btnGold, btnPrimary } from '@/components/ui'

/**
 * الصفحة الأولى: باب للفضاءات الثلاثة. المواطن يبدأ من المحاكي أو من حسابه
 * (المرحلة 4). صفحات التقديم والعروض السكنية (§12.1) في الشطر الثاني.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()

  return (
    <div className="min-h-dvh bg-ground">
      <PublicHeader locale={locale} t={t} session={session} />

      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <Pill tone="gold">{t.home.version}</Pill>
        <h1 className="display mt-4 text-3xl font-extrabold text-brand sm:text-5xl">{t.home.title}</h1>
        <p className="mt-2 text-lg font-semibold text-gold">{t.tagline}</p>
        <p className="mt-4 max-w-2xl text-muted">{t.home.lede}</p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.home.citizenTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.home.citizenBody}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/${locale}/simulateur`} className={btnGold}>
                {t.home.citizenCta}
              </Link>
              {session?.kind === 'citizen' ? (
                <Link href={`/${locale}/citoyen`} className={btnGhost}>
                  {t.nav.myDossier}
                </Link>
              ) : (
                !session && (
                  <Link href={`/${locale}/citoyen/inscription`} className={btnGhost}>
                    {t.home.citizenSignup}
                  </Link>
                )
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.home.supplierTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.home.supplierBody}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/${locale}/fournisseur/inscription`} className={btnPrimary}>
                {t.home.supplierCta}
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.home.adminTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.home.adminBody}</p>
            <div className="mt-4">
              <Link href={`/${locale}/connexion`} className={btnGhost}>
                {t.common.login}
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
