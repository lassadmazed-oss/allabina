import Link from 'next/link'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import Icon from '@/components/Icon'
import { BellButton, NotificationCenter } from '@/components/NotificationCenter'
import type { SpaceLink } from '@/components/Shell'
import { logoutAction } from '@/lib/actions/auth'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import type { Dict, Locale } from '@/lib/i18n'
import type { BellData } from '@/lib/notification-queries'
import type { SpaceKey } from '@/lib/spaces'
import { Ai } from '../Ai'
import FrameBack from '../FrameBack'
import { Sheet, SheetOpen, UrlSheet } from '../Sheet'
import { HubLang, HubPages, type HubPage } from './HubPages'
import '@/styles/v4/client-space.css'

export type { HubPage } from './HubPages'

/** The client's hub: the sheet the profile chip opens */
export const CLIENT_HUB = 'cx-hub'

/** A page opened inside the frame's sheet (`?embed=1`) shows without the bar, before the first paint (as SpaceFrame) */
const EMBED = "if(/[?&]embed=1(&|$)/.test(location.search))document.documentElement.classList.add('is-embed')"

/** the name's first letter, for the round avatar */
const initialOf = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '•'

/**
 * The client space's own frame (owner, 08/12/2026: «the client espace router should be something like profile that holds
 * all the stuff cleanly … a completely different design for the espace client»). No door bar, no rail: a light top bar
 * with the brand, the bell and the profile chip (the avatar and the first name). The chip opens the hub, a personal
 * account card: who I am, the pages two per row (مشروعي · وثائقي · اختياراتي · الإعدادات), the other spaces of the
 * account, the language, the public site, and «اخرج». The partner space keeps components/espaces/SpaceFrame.tsx.
 *
 * The page sheet (`SheetLink`) and the notification window are the same as in SpaceFrame.
 */
export default function ClientFrame({
  locale,
  t,
  spaceLabel,
  home,
  userName,
  userPhone,
  pages,
  bell,
  spaces,
  children,
}: {
  locale: Locale
  t: Dict
  spaceLabel: string
  /** where the brand goes: «مشروعي» */
  home: string
  userName: string
  userPhone?: string | null
  pages: HubPage[]
  bell?: { data: BellData; allHref: string | null; space: SpaceKey }
  spaces?: SpaceLink[]
  children: React.ReactNode
}) {
  const f = t.v4espaces.frame
  const x = t.v4espaces.cx
  const many = spaces && spaces.length > 1 ? spaces : null
  const initial = initialOf(userName)
  const first = userName.trim().split(/\s+/)[0] ?? userName
  // something waits for the client in a page of the hub (a missing paper): a dot on the chip
  const hot = pages.some((p) => p.count?.hot && p.count.value > 0) || !!many?.some((s) => !s.current && s.unread)
  return (
    <div className="es es-client cx" data-space="client">
      <script dangerouslySetInnerHTML={{ __html: EMBED }} />
      <a href="#contenu" className="es-skip">
        {t.common.skip}
      </a>

      <header className="cx-top">
        <div className="cx-top-in">
          <FrameBack label={t.common.back} homes={pages.map((p) => p.href)} className="cx-round" />
          <Link href={home} className="cx-brand" aria-label={`${BRAND_AR} · ${x.pages.project}`}>
            <BrandMark className="size-[30px]" />
            <span className="cx-brand-words">
              <b>{BRAND_AR}</b>
              <small dir="ltr">AL LABINA</small>
            </span>
          </Link>
          <span className="es-grow" />
          {bell && <BellButton unread={bell.data.unread} label={t.notify.title} className="cx-bell" />}
          <SheetOpen id="cx-me" target={CLIENT_HUB} className="cx-me" label={x.openMenu}>
            <span className="cx-av" aria-hidden="true">
              {initial}
            </span>
            <span className="cx-me-name">{first}</span>
            <Icon name="chevron" className="cx-me-chev size-3.5" />
            {hot ? <span className="cx-me-dot" aria-hidden="true" /> : null}
          </SheetOpen>
        </div>
      </header>

      <main id="contenu" className="cx-main">
        <div className="cx-page">{children}</div>
      </main>

      <Sheet id={CLIENT_HUB} title={x.menu} kicker={spaceLabel} closeLabel={f.close}>
        <div className="cx-who">
          <span className="cx-av cx-av--big" aria-hidden="true">
            {initial}
          </span>
          <span className="cx-who-txt">
            <b>{userName}</b>
            <small>{userPhone ? <bdi dir="ltr">{userPhone}</bdi> : x.client}</small>
          </span>
        </div>
        <HubPages pages={pages} label={x.menu} hereLabel={x.here} />
        {many && (
          <div className="cx-hub-sec">
            <h3>{t.spaces.title}</h3>
            <nav className="cx-spaces" aria-label={t.spaces.title} id="cx-spaces">
              {many.map((s) => (
                <Link key={s.key} href={s.href} aria-current={s.current ? 'page' : undefined} data-space={s.key}>
                  {s.label}
                  {s.unread ? (
                    <span className="cx-count is-hot" aria-label={`${t.notify.unread} ${s.unread}`}>
                      {s.unread > 99 ? '99+' : s.unread}
                    </span>
                  ) : null}
                </Link>
              ))}
            </nav>
          </div>
        )}
        <div className="cx-rows">
          <HubLang locale={locale} label={t.common.otherLang} />
          <Link href={`/${locale}`} className="cx-row" id="cx-site">
            <BrandMark className="size-[24px]" />
            {f.publicSite}
          </Link>
        </div>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="cx-out" id="cx-logout">
            <Ai name="door" size={24} />
            {t.common.logout}
          </button>
        </form>
      </Sheet>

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
