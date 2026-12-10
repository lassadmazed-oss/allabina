import Link from 'next/link'
import { Suspense } from 'react'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import DisplaySettings, { SideResizer } from '@/components/DisplaySettings'
import Icon from '@/components/Icon'
import { LangSwitch } from '@/components/NavLinks'
import { BellButton, NotificationCenter } from '@/components/NotificationCenter'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import { logoutAction } from '@/lib/actions/auth'
import { shellVars, type Display } from '@/lib/display'
import type { Dict, Locale } from '@/lib/i18n'
import type { BellData } from '@/lib/notification-queries'
import { adminSearchText } from '@/lib/i18n/v4/admin-search'
import { searchPagesFor } from '@/lib/admin-pages-server'
import AdminSearch from './AdminSearch'
import { BottomDoors, MoreTiles, PathLine, PhonePages, RailDoors, TopTitle } from './AdminNav'
import { MORE_SHEET, type AdminMenu } from './doors'
import { Skel } from './kit/Skeleton'
import Sheet, { SheetButton } from './kit/Sheet'

/** «فضاءاتك» in its own sheet (the space pill opens it) */
export const SPACES_SHEET = 'ak-spaces-sheet'

export type SpaceLink = { key: string; href: string; label: string; current: boolean; unread?: number }

/**
 * The admin's own frame (V4, 07/12/2026). The admin no longer uses components/Shell.tsx (the client and partner spaces keep it).
 *
 * - Order F (owner 07/12/2026, "10 or 100 times easier"): 3 doors, «توّا» · «الملفّات» · «المزيد». «المزيد» is one sheet:
 *   the tiles (every other page, nothing deleted), then the account (other spaces, display, language, site, log out). The
 *   «المزيد» door and the avatar both open it.
 * - Desktop: a slim dark rail with the 3 doors (inside a tile, its pages under «المزيد»), the bell, the account at the bottom.
 * - Phone: a short top bar (back, brand, the door's or tile's name, bell, account), a tile's pages as one row of chips, and
 *   the 3 doors in a bottom bar.
 * - Speed: the frame paints as soon as the session is known. The counters (menu), the bell, the role names and the other
 *   spaces are promises: each part streams in on its own, and the page never waits for them.
 */
export default function AdminShell({
  locale,
  t,
  userName,
  userId,
  menu,
  role,
  bell,
  spaces,
  display,
  children,
}: {
  locale: Locale
  t: Dict
  userName: string
  /** the search's «recent» list is kept per account on a shared computer */
  userId: string
  menu: Promise<AdminMenu>
  role: Promise<string>
  bell: Promise<BellData> | null
  spaces: Promise<SpaceLink[]>
  display: Display
  children: React.ReactNode
}) {
  const v = t.v4admin
  const d = t.display
  const displayWords = { button: d.button, title: d.title, text: d.text, smaller: d.smaller, larger: d.larger, side: d.side, sideHint: d.sideHint, page: d.page, pageNormal: d.pageNormal, pageWide: d.pageWide, pageFull: d.pageFull, reset: d.reset, close: v.close }
  const initial = [...(userName.trim() || '·')][0].toLocaleUpperCase(locale)
  // the admin search (10/12/2026): a field in the desktop path row, an icon in the phone top bar
  const sw = adminSearchText(locale)
  // the search box's pages: from the same menu, for the same account; the box never waits for it (lib/admin-pages.ts)
  const pages = searchPagesFor(menu, locale)

  return (
    <div className="space-shell ak-shell" data-scale={String(display.scale)} style={shellVars(display) as React.CSSProperties}>
      <a href="#contenu" className="skip-link">
        {v.skip}
      </a>

      {/* phone and tablet: the top bar */}
      <header className="ak-top no-print">
        <BackArrow label={v.back} signedIn className="ak-top-btn" />
        <Link href={`/${locale}/admin`} className="ak-top-brand" aria-label={BRAND_AR}>
          <BrandMark className="size-[26px]" />
        </Link>
        <Suspense fallback={null}>
          <SpaceChipSlot spaces={spaces} id="space-chip" label={v.space} title={t.spaces.title} />
        </Suspense>
        <Suspense fallback={<span className="ak-top-title">{v.space}</span>}>
          <TopTitleSlot menu={menu} fallback={v.space} />
        </Suspense>
        <span className="ak-top-end">
          <AdminSearch variant="sheet" locale={locale} w={sw} who={userId} pages={pages} />
          <Suspense fallback={null}>
            <BellSlot bell={bell} label={t.notify.title} />
          </Suspense>
          <SheetButton target={MORE_SHEET} label={v.accountOpen} className="ak-me">
            <span aria-hidden="true">{initial}</span>
          </SheetButton>
        </span>
      </header>

      {/* desktop: the rail */}
      <div className="ak-rail no-print">
        <div className="ak-rail-head">
          <Link href={`/${locale}/admin`} className="ak-brand">
            <BrandMark className="size-[30px]" />
            <span className="ak-brand-txt">
              <b>{BRAND_AR}</b>
              <small>{v.space}</small>
            </span>
          </Link>
          <Suspense fallback={null}>
            <BellSlot bell={bell} label={t.notify.title} />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <SpaceChipSlot spaces={spaces} id="space-chip-rail" label={v.space} title={t.spaces.title} rail />
        </Suspense>
        <Suspense fallback={<RailSkeleton />}>
          <RailSlot menu={menu} label={v.doorsLabel} pagesLabel={v.pagesLabel} />
        </Suspense>
        <SheetButton target={MORE_SHEET} label={v.accountOpen} className="ak-rail-me">
          <span className="ak-me" aria-hidden="true">
            {initial}
          </span>
          <span className="ak-rail-me-txt">
            <b>{userName}</b>
            <Suspense fallback={<small>{v.account}</small>}>
              <RoleSlot role={role} fallback={v.account} />
            </Suspense>
          </span>
          <Icon name="more" className="ak-rail-me-more" />
        </SheetButton>
        <SideResizer label={d.resize} />
      </div>

      <main id="contenu" className="ak-main">
        <div className="ak-page">
          <div className="ak-pathbar no-print">
            <Suspense fallback={<div className="ak-path" />}>
              <PathSlot menu={menu} back={v.back} label={v.pagesLabel} />
            </Suspense>
            <AdminSearch variant="bar" locale={locale} w={sw} who={userId} pages={pages} />
          </div>
          <Suspense fallback={null}>
            <PhonePagesSlot menu={menu} label={v.pagesLabel} />
          </Suspense>
          {children}
        </div>
      </main>

      <Suspense fallback={<div className="ak-tabbar ak-tabbar--skel" aria-hidden="true" />}>
        <BottomSlot menu={menu} label={v.doorsLabel} />
      </Suspense>

      <Sheet id={MORE_SHEET} title={v.nav.more} kicker={userName} closeLabel={v.close}>
        <div className="ak-account">
          <Suspense fallback={<Skel h="12rem" r="18px" />}>
            <MoreSlot menu={menu} label={v.nav.more} />
          </Suspense>
          <Suspense fallback={null}>
            <SpacesSlot spaces={spaces} title={v.otherSpaces} unreadLabel={t.notify.unread} />
          </Suspense>
          <div className="ak-account-row">
            <DisplaySettings initial={display} locale={locale} w={displayWords} />
            <LangSwitch locale={locale} label={v.language} />
          </div>
          <div className="ak-account-row">
            <Link href={`/${locale}`} className="ak-btn ak-btn--line">
              <Icon name="home" />
              <span>{v.publicSite}</span>
            </Link>
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="ak-btn ak-btn--line">
                <Icon name="logout" />
                <span>{v.logout}</span>
              </button>
            </form>
          </div>
        </div>
      </Sheet>

      <Suspense fallback={null}>
        <SpacesSheetSlot spaces={spaces} title={t.spaces.title} closeLabel={v.close} unreadLabel={t.notify.unread} />
      </Suspense>

      <Suspense fallback={null}>
        <BellCenterSlot
          bell={bell}
          locale={locale}
          allHref={`/${locale}/admin/notifications`}
          labels={{ title: t.notify.title, open: t.notify.open, empty: t.notify.empty, all: t.notify.all, markRead: t.notify.markRead, close: v.close, unread: t.notify.unread }}
        />
      </Suspense>
    </div>
  )
}

/* ---- the streamed parts: each waits for its own promise ---- */

async function RailSlot({ menu, label, pagesLabel }: { menu: Promise<AdminMenu>; label: string; pagesLabel: string }) {
  return <RailDoors menu={await menu} label={label} pagesLabel={pagesLabel} />
}
async function BottomSlot({ menu, label }: { menu: Promise<AdminMenu>; label: string }) {
  return <BottomDoors menu={await menu} label={label} />
}
async function PhonePagesSlot({ menu, label }: { menu: Promise<AdminMenu>; label: string }) {
  return <PhonePages menu={await menu} label={label} />
}
async function PathSlot({ menu, back, label }: { menu: Promise<AdminMenu>; back: string; label: string }) {
  return <PathLine menu={await menu} back={back} label={label} />
}
async function TopTitleSlot({ menu, fallback }: { menu: Promise<AdminMenu>; fallback: string }) {
  return <TopTitle menu={await menu} fallback={fallback} />
}
async function MoreSlot({ menu, label }: { menu: Promise<AdminMenu>; label: string }) {
  return <MoreTiles menu={await menu} label={label} />
}
async function RoleSlot({ role, fallback }: { role: Promise<string>; fallback: string }) {
  return <small>{(await role) || fallback}</small>
}
async function BellSlot({ bell, label }: { bell: Promise<BellData> | null; label: string }) {
  const data = bell ? await bell : null
  if (!data) return null
  return <BellButton unread={data.unread} label={label} className="ak-bell" />
}
async function BellCenterSlot({
  bell,
  locale,
  allHref,
  labels,
}: {
  bell: Promise<BellData> | null
  locale: Locale
  allHref: string
  labels: { title: string; open: string; empty: string; all: string; markRead: string; close: string; unread: string }
}) {
  const data = bell ? await bell : null
  if (!data) return null
  return <NotificationCenter items={data.items} unread={data.unread} locale={locale} allHref={allHref} labels={labels} markRead={markMyNotificationsReadAction} space="admin" />
}
async function SpacesSlot({ spaces, title, unreadLabel }: { spaces: Promise<SpaceLink[]>; title: string; unreadLabel: string }) {
  const list = await spaces
  if (list.length < 2) return null
  return (
    <nav aria-label={title} className="ak-spaces">
      <span className="ak-kicker">{title}</span>
      <ul>
        {list.map((s) => (
          <li key={s.key}>
            <Link href={s.href} aria-current={s.current ? 'page' : undefined} data-space={s.key} aria-label={s.unread ? `${s.label} · ${unreadLabel} ${s.unread}` : undefined} className="ak-chip">
              <span>{s.label}</span>
              {s.unread ? (
                <b className="ak-count ak-count--gold num" data-space-unread={s.key} aria-hidden="true">
                  {s.unread > 99 ? '99+' : s.unread}
                </b>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The space pill IS the switch when the account has 2+ spaces (manager 07/12, after agent 2's SpaceFrame; the owner:
 * «how to access the spaces … it don't make any sense»): «الإدارة» ▾, a red dot when another space has news, and one tap
 * opens «فضاءاتك» as big rows. With one space nothing shows. The «المزيد» row stays.
 */
async function SpaceChipSlot({ spaces, id, label, title, rail = false }: { spaces: Promise<SpaceLink[]>; id: string; label: string; title: string; rail?: boolean }) {
  const list = await spaces
  if (list.length < 2) return null
  const news = list.some((s) => !s.current && s.unread)
  return (
    <SheetButton target={SPACES_SHEET} id={id} className={`ak-space-chip${rail ? ' ak-space-chip--rail' : ''}`} label={`${label} · ${title}`}>
      <span className="ak-space-brick" aria-hidden="true" />
      <span className="ak-space-chip-l">{label}</span>
      {news ? <span className="ak-space-dot" data-space-news="1" aria-hidden="true" /> : null}
      <Icon name="chevron" className="ak-space-more" />
    </SheetButton>
  )
}

async function SpacesSheetSlot({ spaces, title, closeLabel, unreadLabel }: { spaces: Promise<SpaceLink[]>; title: string; closeLabel: string; unreadLabel: string }) {
  const list = await spaces
  if (list.length < 2) return null
  return (
    // 2 or 3 links: drawn at once (lazy={false}), so the rows are there the moment the pill is tapped
    <Sheet id={SPACES_SHEET} title={title} closeLabel={closeLabel} lazy={false}>
      <nav id="space-switch-sheet" aria-label={title} className="ak-space-rows">
        {list.map((s) => (
          <Link key={s.key} href={s.href} aria-current={s.current ? 'page' : undefined} data-space={s.key} aria-label={s.unread ? `${s.label} · ${unreadLabel} ${s.unread}` : undefined}>
            <span>{s.label}</span>
            {s.unread ? (
              <b className="ak-count ak-count--gold num" data-space-unread={s.key} aria-hidden="true">
                {s.unread > 99 ? '99+' : s.unread}
              </b>
            ) : null}
          </Link>
        ))}
      </nav>
    </Sheet>
  )
}

function RailSkeleton() {
  return (
    <div className="ak-rail-nav" aria-hidden="true">
      {Array.from({ length: 3 }, (_, i) => (
        <span key={i} className="ak-door ak-door--skel">
          <span className="ak-door-ic" />
          <span className="ak-skel ak-skel--dark" style={{ width: `${50 + ((i * 13) % 30)}%`, height: '.75rem' }} />
        </span>
      ))}
    </div>
  )
}
