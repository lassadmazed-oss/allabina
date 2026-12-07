import Link from 'next/link'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import Icon from '@/components/Icon'
import { LangSwitch } from '@/components/NavLinks'
import { BellButton, NotificationCenter } from '@/components/NotificationCenter'
import type { SpaceLink } from '@/components/Shell'
import { logoutAction } from '@/lib/actions/auth'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import type { Dict, Locale } from '@/lib/i18n'
import type { BellData } from '@/lib/notification-queries'
import type { SpaceKey } from '@/lib/spaces'
import { Ai } from './Ai'
import FrameBack from './FrameBack'
import { DoorRail, DoorTabs, type Door } from './DoorNav'
import { Sheet, SheetOpen, UrlSheet } from './Sheet'

export type { Door } from './DoorNav'

/** The account sheet of the frame */
export const ACCOUNT_SHEET = 'es-account'
/** «فضاءاتك» in its own sheet: the space's pill opens it when the account has more than one space */
export const SPACES_SHEET = 'es-spaces-sheet'

/** A page opened inside the frame's sheet (`?embed=1`) shows without the bars, before the first paint */
const EMBED = "if(/[?&]embed=1(&|$)/.test(location.search))document.documentElement.classList.add('is-embed')"

/** «فضاءاتك»: one tap from a space to another of the same account, with what is unread there */
function SpaceSwitch({ spaces, title, id, unreadLabel, big = false }: { spaces: SpaceLink[]; title: string; id: string; unreadLabel: string; big?: boolean }) {
  return (
    <nav id={id} aria-label={title} className={`es-spaces${big ? ' is-big' : ''}`}>
      {spaces.map((s) => (
        <Link
          key={s.key}
          href={s.href}
          aria-current={s.current ? 'page' : undefined}
          aria-label={s.unread ? `${s.label} · ${unreadLabel} ${s.unread}` : undefined}
          data-space={s.key}
        >
          <span>{s.label}</span>
          {s.unread ? (
            <span data-space-unread={s.key} className="es-unread" aria-hidden="true">
              {s.unread > 99 ? '99+' : s.unread}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  )
}

/**
 * One frame for the three spaces (client, partner, team tasks), V4.
 * A slim dark bar (back, brand, space, other spaces, bell, language, account), exactly five doors with their 3D icon
 * and live counter (a rail on a computer, a tab bar on a phone), the page, and the sheets.
 * The admin keeps components/Shell.tsx until its own frame lands.
 */
export default function SpaceFrame({
  locale,
  t,
  space,
  spaceLabel,
  home,
  userName,
  userRole,
  doors,
  bell,
  spaces,
  notice,
  extra,
  lean = false,
  children,
}: {
  locale: Locale
  t: Dict
  space: SpaceKey | 'tasks'
  spaceLabel: string
  /** where the brand goes: the space's first door */
  home: string
  userName: string
  userRole?: string
  doors: Door[]
  bell?: { data: BellData; allHref: string | null; space: SpaceKey }
  spaces?: SpaceLink[]
  /** a notice above every page (pending, refused, suspended) */
  notice?: React.ReactNode
  /** more links in the account sheet (e.g. the admin, for a team member) */
  extra?: { href: string; label: string }[]
  /** order F (owner's go, 07/12): no back arrow on a door's own page (it stays on every page under it), the language in the account sheet */
  lean?: boolean
  children: React.ReactNode
}) {
  const f = t.v4espaces.frame
  const many = spaces && spaces.length > 1 ? spaces : null
  return (
    <div className={`es es-${space}`} data-space={space}>
      <script dangerouslySetInnerHTML={{ __html: EMBED }} />
      <a href="#contenu" className="es-skip">
        {t.common.skip}
      </a>

      <header className="es-top">
        <div className="es-top-in">
          {lean ? (
            <FrameBack label={t.common.back} homes={doors.map((d) => d.href)} className="es-round" />
          ) : (
            <BackArrow label={t.common.back} signedIn className="es-round" />
          )}
          <Link href={home} className="es-brand">
            <BrandMark className="size-[32px]" />
            <span className="es-brand-words">
              <b>{BRAND_AR}</b>
              <small dir="ltr">AL LABINA</small>
            </span>
          </Link>
          {many ? (
            // the owner (07/12/2026, «how to access the spaces … it don't make any sense»): the pill looked like a
            // button and did nothing. With more than one space it IS the switch, on a phone too
            <SheetOpen id="space-chip" target={SPACES_SHEET} className="es-chip is-switch" label={`${spaceLabel} · ${t.spaces.title}`}>
              <span className="es-brick" aria-hidden="true" />
              {spaceLabel}
              {many.some((s) => !s.current && s.unread) ? <span className="es-chip-dot" aria-hidden="true" /> : null}
              <Icon name="chevron" className="es-chip-more size-3.5" />
            </SheetOpen>
          ) : (
            <span className="es-chip">
              <span className="es-brick" aria-hidden="true" />
              {spaceLabel}
            </span>
          )}
          <span className="es-grow" />
          {many && <SpaceSwitch spaces={many} title={t.spaces.title} id="space-switch" unreadLabel={t.notify.unread} />}
          {bell && <BellButton unread={bell.data.unread} label={t.notify.title} className="es-bell" />}
          {!lean && (
            <span className="es-lang">
              <LangSwitch locale={locale} label={t.common.otherLang} />
            </span>
          )}
          <SheetOpen target={ACCOUNT_SHEET} className="es-me" label={f.account}>
            <span className="es-me-disc">
              <Ai name="avatar" size={26} />
            </span>
            <span className="es-me-name">{userName}</span>
          </SheetOpen>
        </div>
      </header>

      <div className="es-body">
        <DoorRail doors={doors} label={f.doors} />
        <main id="contenu" className="es-main">
          <div className="es-page">
            {notice}
            {children}
          </div>
        </main>
      </div>

      <DoorTabs doors={doors} label={f.doors} />

      <Sheet id={ACCOUNT_SHEET} title={f.account} kicker={spaceLabel} closeLabel={f.close}>
        <div className="es-who">
          <span className="es-who-disc">
            <Ai name="avatar" size={32} />
          </span>
          <span>
            <b>{userName}</b>
            {userRole && <small>{userRole}</small>}
          </span>
        </div>
        {many && (
          <div className="es-sheet-sec">
            <h3>
              <span className="es-brick" aria-hidden="true" />
              {t.spaces.title}
            </h3>
            <SpaceSwitch spaces={many} title={t.spaces.title} id="space-switch-phone" unreadLabel={t.notify.unread} />
          </div>
        )}
        <div className="es-sheet-sec es-sheet-row">
          {extra?.map((x) => (
            <Link key={x.href} href={x.href} className="es-btn es-btn-line">
              {x.label}
            </Link>
          ))}
          {lean && (
            <span className="es-btn es-btn-line">
              <LangSwitch locale={locale} label={t.common.otherLang} />
            </span>
          )}
          <Link href={`/${locale}`} className="es-btn es-btn-line">
            <Icon name="home" className="size-4" />
            {f.publicSite}
          </Link>
          <form action={logoutAction}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              <Icon name="logout" className="size-4" />
              {t.common.logout}
            </button>
          </form>
        </div>
      </Sheet>

      {many && (
        <Sheet id={SPACES_SHEET} title={t.spaces.title} closeLabel={f.close}>
          <SpaceSwitch spaces={many} title={t.spaces.title} id="space-switch-sheet" unreadLabel={t.notify.unread} big />
        </Sheet>
      )}

      <UrlSheet closeLabel={f.close} fullLabel={f.fullPage} loadingLabel={f.loading} />

      {bell && (
        <NotificationCenter
          items={bell.data.items}
          unread={bell.data.unread}
          locale={locale}
          allHref={bell.allHref}
          labels={{ title: t.notify.title, open: t.notify.open, empty: t.notify.empty, all: t.notify.all, markRead: t.notify.markRead, close: t.app.close, unread: t.notify.unread }}
          markRead={markMyNotificationsReadAction}
          space={bell.space}
        />
      )}
    </div>
  )
}
