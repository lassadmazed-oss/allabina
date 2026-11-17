import Link from 'next/link'
import { getSession, homeOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { Pill, btnGhost, btnPrimary } from '@/components/ui'

/**
 * الصفحة الأولى — مؤقّتة في المرحلة 1: باب للفضاءات الثلاثة.
 * البوّابة العمومية الكاملة (المحاكي، المطلب، المتابعة) تأتي في المرحلة 4،
 * وفضاء المواطن مكتوبٌ عليه «قريباً» بدل رابطٍ لا يفتح.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()
  const other = locale === 'ar' ? 'fr' : 'ar'

  return (
    <div className="min-h-dvh bg-ground">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <span className="display text-2xl font-extrabold text-brand">{t.brand}</span>
          <div className="flex items-center gap-4">
            <Link href={`/${other}`} className="text-sm font-medium text-muted hover:text-brand">
              {t.common.otherLang}
            </Link>
            {session ? (
              <Link href={homeOf(session, locale)} className={btnPrimary}>
                {session.fullName}
              </Link>
            ) : (
              <Link href={`/${locale}/connexion`} className={btnPrimary}>
                {t.common.login}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <Pill tone="gold">{t.home.version}</Pill>
        <h1 className="display mt-4 text-3xl font-extrabold text-brand sm:text-5xl">{t.home.title}</h1>
        <p className="mt-2 text-lg font-semibold text-gold">{t.tagline}</p>
        <p className="mt-4 max-w-2xl text-muted">{t.home.lede}</p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{t.home.citizenTitle}</h2>
            <p className="mt-1 text-sm text-muted">{t.home.citizenBody}</p>
            <div className="mt-4">
              <Pill tone="gray">{t.common.soon}</Pill>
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
