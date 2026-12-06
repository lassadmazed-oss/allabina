import Link from 'next/link'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import Icon from '@/components/Icon'
import { LangSwitch } from '@/components/NavLinks'
import { logoutAction } from '@/lib/actions/auth'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { NOINDEX } from '@/lib/seo'
import { allowedTaches } from '@/lib/tache'

export const metadata = NOINDEX

/**
 * هيكل فضاء المهمّة الواحدة (/[locale]/tache/*):
 * بلا قائمة جانبية مزدحمة — رأس فحمي صافٍ باسم الموظّف وشارة المهمّة، وخلفية حجرية نظيفة ببطاقات بيضاء (60/30/10).
 */
export default async function TacheLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const allowed = allowedTaches(session.permissions)
  const showAllLink = allowed.length > 1
  const showAdminLink = session.permissions.has('users.manage') || allowed.length > 1

  return (
    <div className="min-h-dvh bg-ground text-ink">
      <a href="#contenu" className="skip-link">
        {t.common.skip}
      </a>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <BackArrow label={t.common.back} signedIn className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-white/85 hover:bg-white/10" />
            <Link href={`/${locale}/tache`} className="flex shrink-0 items-center gap-2.5">
              <BrandMark tile className="size-9 shrink-0" />
              <span className="min-w-0">
                <span className="display block text-base leading-5 font-extrabold text-white">{session.fullName}</span>
                <span className="block text-[11px] font-semibold text-white/70">{t.tache.spaceBadge}</span>
              </span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showAllLink && (
              <Link href={`/${locale}/tache`} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-gold-light/40 bg-gold-light/15 px-3 text-xs font-extrabold text-gold-light hover:bg-gold-light/25">
                <Icon name="grid" className="size-4" />
                {t.tache.allMyTasks}
              </Link>
            )}
            {showAdminLink && (
              <Link href={`/${locale}/admin`} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/20 px-3 text-xs font-bold text-white/90 hover:bg-white/10">
                <Icon name="layers" className="size-4" />
                {t.tache.backAdmin}
              </Link>
            )}
            <LangSwitch locale={locale} label={t.common.otherLang} />
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 px-3 text-xs font-bold text-white/90 hover:bg-white/10">
                <Icon name="logout" className="size-3.5" />
                {t.common.logout}
              </button>
            </form>
          </div>
        </div>
      </header>

      <main id="contenu" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {children}
      </main>
    </div>
  )
}
