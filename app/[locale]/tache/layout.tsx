import '@/styles/v4/espaces.css'
import '@/styles/v4/tache.css'
import Link from 'next/link'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import { SpaceIcon } from '@/components/SpaceIcon'
import Icon from '@/components/Icon'
import { LangSwitch } from '@/components/NavLinks'
import { logoutAction } from '@/lib/actions/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { NOINDEX } from '@/lib/seo'
import { hasTeamRights, myTaches } from '@/lib/tache'
import { requireTaskSpace } from '@/lib/tache-access'

export const metadata = NOINDEX

/**
 * فضاء المهام بالكعبة (/[locale]/tache/*، T1 … T8 — 07/12/2026): الشخص يشوف شاشات مهامو المخزّنة برك، بلا قائمة
 * إدارة. رأس فحمي صافٍ: سهم الرجوع، العلامة، اسم الشخص وشارة المهمّة، «كلّ مهامي»، وباب الإدارة ولّا فضاء الحريف
 * كان الحساب عندو. حساب مهام برك ما عندو حتّى باب للإدارة (lib/auth.ts · requireStaff يردّو لهنا).
 */
export default async function TacheLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const w = equipeDict(locale)
  const session = await requireTaskSpace(locale)
  const mine = myTaches(session)
  const admin = hasTeamRights(session)

  return (
    <div className="space-shell tache-shell min-h-dvh bg-ground text-ink">
      <a href="#contenu" className="skip-link">
        {t.common.skip}
      </a>
      <header className="sticky top-0 z-30 bg-ink text-white shadow-[0_1px_0_rgb(255_255_255/0.06)]">
        {/* compact (09/12/2026): on a phone two lines, the actions by their icon (their words stay their names) */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BackArrow label={t.common.back} signedIn className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/5 text-white hover:bg-white/10" />
            <Link href={`/${locale}/tache`} className="sp-brand flex min-w-0 items-center gap-2.5">
              <BrandMark className="size-[30px]" />
              <span className="hidden shrink-0 gap-[5px] border-s-[1.5px] border-[#e2ac45] ps-2.5 sm:grid">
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
                <span id="tache-person" className="block font-display text-sm leading-5 font-medium break-words text-white">
                  {session.fullName}
                </span>
                <span className="block font-display text-[11px] font-medium text-gold-light max-sm:truncate">{w.spaceBadge}</span>
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mine.length > 1 && (
              <Link href={`/${locale}/tache`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-gold-light px-4 font-display text-xs font-medium text-ink hover:bg-[#ffd54a] max-sm:px-3">
                <Icon name="grid" className="size-4" />
                <span className="max-sm:sr-only">{w.allMyTasks}</span>
              </Link>
            )}
            {admin && (
              <Link id="tache-to-admin" href={`/${locale}/admin`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 px-4 font-display text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white max-sm:px-3">
                <Icon name="layers" className="size-4" />
                <span className="max-sm:sr-only">{w.admin}</span>
              </Link>
            )}
            {session.citizenId && (
              <Link href={`/${locale}/citoyen`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/20 px-4 font-display text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white max-sm:px-3">
                <Icon name="home" className="size-4" />
                <span className="max-sm:sr-only">{w.client}</span>
              </Link>
            )}
            <span className="grid min-h-10 place-items-center px-1.5">
              <LangSwitch locale={locale} label={t.common.otherLang} />
            </span>
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 px-4 font-display text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white max-sm:px-3">
                <Icon name="logout" className="size-3.5" />
                <span className="max-sm:sr-only">{t.common.logout}</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main id="contenu" className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
        {children}
      </main>
    </div>
  )
}
