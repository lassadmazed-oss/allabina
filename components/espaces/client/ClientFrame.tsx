import Link from 'next/link'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import { BellButton, NotificationCenter } from '@/components/NotificationCenter'
import type { SpaceLink } from '@/components/Shell'
import { logoutAction } from '@/lib/actions/auth'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import type { Dict, Locale } from '@/lib/i18n'
import type { BellData } from '@/lib/notification-queries'
import type { SpaceKey } from '@/lib/spaces'
import { Ai } from '../Ai'
import FrameBack from '../FrameBack'
import { Sheet, UrlSheet } from '../Sheet'
import { MenuRows, SideNav, TabBar } from './ClientNav'
import { HubLang, type HubPage } from './HubPages'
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
 * all the stuff cleanly», then: «I want this to be a side bar on the desktop and a bottom bar on the mobile»). The pages
 * are always in sight, one tap away:
 *  - from 1024 px: a fixed side bar on the start side (right in Arabic): the brand and the bell, who I am, the pages
 *    with their 3D icons (مشروعي · وثائقي · اختياراتي · الإعدادات), then the other spaces, the language, the site, «اخرج»;
 *  - on a phone: the top bar keeps the brand and the bell; a fixed bottom bar has the tabs مشروعي · وثائقي · اختياراتي ·
 *    حسابي, and «حسابي» opens the account sheet (#cx-hub) with the settings and the rest.
 * The open page is gold. The page sheet (`SheetLink`) and the notification window are the same as in SpaceFrame; sheets
 * open above the bars. The partner space keeps components/espaces/SpaceFrame.tsx.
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
  // another space of the account has news: a dot on «حسابي» (the missing papers have their own count on «وثائقي»)
  const hot = !!many?.some((s) => !s.current && s.unread)
  const brand = (
    <Link href={home} className="cx-brand" aria-label={`${BRAND_AR} · ${x.pages.project}`}>
      <BrandMark className="size-[30px]" />
      <span className="cx-brand-words">
        <b>{BRAND_AR}</b>
        <small dir="ltr">AL LABINA</small>
      </span>
    </Link>
  )
  const bellButton = bell ? <BellButton unread={bell.data.unread} label={t.notify.title} className="cx-bell" /> : null
  const who = (big: boolean) => (
    <div className="cx-who">
      <span className={`cx-av${big ? ' cx-av--big' : ''}`} aria-hidden="true">
        {initial}
      </span>
      <span className="cx-who-txt">
        <b>{userName}</b>
        <small>{userPhone ? <bdi dir="ltr">{userPhone}</bdi> : x.client}</small>
      </span>
    </div>
  )
  const spaceLinks = (id: string) =>
    many && (
      <div className="cx-hub-sec">
        <h3>{t.spaces.title}</h3>
        <nav className="cx-spaces" aria-label={t.spaces.title} id={id}>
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
    )
  const ends = (prefix: string) => (
    <>
      <div className="cx-rows">
        <HubLang locale={locale} label={t.common.otherLang} />
        <Link href={`/${locale}`} className="cx-row" id={`${prefix}site`}>
          <BrandMark className="size-[24px]" />
          {f.publicSite}
        </Link>
      </div>
      <form action={logoutAction}>
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="cx-out" id={`${prefix}logout`}>
          <Ai name="door" size={24} />
          {t.common.logout}
        </button>
      </form>
    </>
  )
  return (
    <div className="es es-client cx" data-space="client">
      <script dangerouslySetInnerHTML={{ __html: EMBED }} />
      <a href="#contenu" className="es-skip">
        {t.common.skip}
      </a>

      {/* from 1024 px: the side bar, always there */}
      <aside className="cx-side" aria-label={x.menu} id="cx-side">
        <div className="cx-side-top">
          {brand}
          <span className="es-grow" />
          {bellButton}
        </div>
        {who(false)}
        <SideNav pages={pages} label={x.menu} />
        <span className="es-grow" />
        <div className="cx-side-end">
          {spaceLinks('cx-side-spaces')}
          {ends('cx-side-')}
        </div>
      </aside>

      {/* the phone's top bar: back (under a page), the brand, the bell; on a computer, the back button only */}
      <header className="cx-top">
        <div className="cx-top-in">
          <FrameBack label={t.common.back} homes={pages.map((p) => p.href)} className="cx-round" />
          {brand}
          <span className="es-grow" />
          {bellButton}
        </div>
      </header>

      <main id="contenu" className="cx-main">
        <div className="cx-page">{children}</div>
      </main>

      {/* the phone's bottom bar: the pages one tap away, «حسابي» opens the rest */}
      <TabBar pages={pages} label={x.menu} account={{ target: CLIENT_HUB, label: x.menu, initial, hot }} />

      <Sheet id={CLIENT_HUB} title={x.menu} kicker={spaceLabel} closeLabel={f.close}>
        {who(true)}
        <div className="cx-rows cx-rows--pages">
          <MenuRows pages={pages} />
        </div>
        {spaceLinks('cx-spaces')}
        {ends('cx-')}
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
