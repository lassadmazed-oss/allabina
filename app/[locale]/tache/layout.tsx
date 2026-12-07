import '@/styles/v4/espaces.css'
import Link from 'next/link'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import { SpaceIcon } from '@/components/SpaceIcon'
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
 * لغة التصميم (الدفعة 5، 07/12/2026): علامة التصميم، حبّات بإطار رقيق، و`space-shell` باش العناوين والبطاقات والجداول
 * ياخذو نفس قواعد الفضاءات (app/globals.css).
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
    <div className="space-shell tache-shell min-h-dvh bg-ground text-ink">
      <a href="#contenu" className="skip-link">
        {t.common.skip}
      </a>
      <header className="sticky top-0 z-30 bg-ink text-white shadow-[0_1px_0_rgb(255_255_255/0.06)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BackArrow label={t.common.back} signedIn className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/5 text-white hover:bg-white/10" />
            {/* علامة التصميم: الرمز الأصفر بجانب «اللَّبنة» فوق «AL LABINA»، ثمّ الموظّف وشارة المهمّة */}
            <Link href={`/${locale}/tache`} className="sp-brand flex min-w-0 items-center gap-2.5">
              <BrandMark className="size-[30px]" />
              <span className="grid shrink-0 gap-[5px] border-s-[1.5px] border-[#e2ac45] ps-2.5">
                <span className="display text-[1.15rem] leading-none font-bold whitespace-nowrap">{BRAND_AR}</span>
                <span className="text-[0.5rem] leading-none font-medium tracking-[0.34em] whitespace-nowrap text-[#e6e9ec]" dir="ltr">
                  AL LABINA
                </span>
              </span>
            </Link>
            <span className="ms-1 flex min-w-0 items-center gap-2 border-s border-white/15 ps-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white">
                <SpaceIcon name="user" size={24} />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-sm leading-5 font-medium break-words text-white">{session.fullName}</span>
                <span className="block font-display text-[11px] font-medium text-gold-light">{t.tache.spaceBadge}</span>
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showAllLink && (
              <Link href={`/${locale}/tache`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gold-light px-4 font-display text-xs font-medium text-ink hover:bg-[#ffd54a]">
                <Icon name="grid" className="size-4" />
                {t.tache.allMyTasks}
              </Link>
            )}
            {showAdminLink && (
              <Link href={`/${locale}/admin`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 px-4 font-display text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white">
                <Icon name="layers" className="size-4" />
                {t.tache.backAdmin}
              </Link>
            )}
            <span className="grid min-h-10 place-items-center px-1.5">
              <LangSwitch locale={locale} label={t.common.otherLang} />
            </span>
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 px-4 font-display text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white">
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
