import Link from 'next/link'
import { Sheet, SheetButton, TabBar, type Tab } from '@/components/AppNav'
import BackArrow from '@/components/BackArrow'
import { BrandMark } from '@/components/Brand'
import { BRAND_AR } from '@/components/ds/parts'
import { SpaceIcon } from '@/components/SpaceIcon'
import DisplaySettings, { SideResizer } from '@/components/DisplaySettings'
import Icon from '@/components/Icon'
import NavLinks, { LangSwitch, type NavItem } from '@/components/NavLinks'
import { DoorPath, DoorRail, DoorTabs } from '@/components/AdminDoors'
import type { DoorItem } from '@/lib/admin-nav'
import { BellButton, NotificationCenter } from '@/components/NotificationCenter'
import { markMyNotificationsReadAction } from '@/lib/actions/notifications'
import type { BellData } from '@/lib/notification-queries'
import type { SpaceKey } from '@/lib/spaces'
import { logoutAction } from '@/lib/actions/auth'
import { shellVars, type Display } from '@/lib/display'
import type { Dict, Locale } from '@/lib/i18n'

/** باب فضاء من فضاءات الحساب، وإشعاراتو اللي ما تقراوش كي ما يكونش هو المحلول */
export type SpaceLink = { key: string; href: string; label: string; current: boolean; unread?: number }

/**
 * «فضاءاتك» (الحساب الواحد، 26/11/2026): ضغطة وحدة من فضاء لفضاء، بلا خروج. والجرس كلّ فضاء وحدو (04/12/2026):
 * على باب الفضاء الآخر رقم صغير بإشعاراتو اللي ما تقراوش، باش ما يفوتك شيء.
 */
function SpaceSwitch({ spaces, title, id, tone, unreadLabel }: { spaces: SpaceLink[]; title: string; id: string; tone: 'dark' | 'light'; unreadLabel: string }) {
  // التصميم: حبّات — المفتوح أصفر على الفحمي وفحمي على الفاتح (.po-trades)
  const pill = (current: boolean): string =>
    tone === 'dark'
      ? current
        ? 'bg-gold-light text-ink'
        : 'border border-white/20 text-white/85 hover:bg-white/10 hover:text-white'
      : current
        ? 'bg-ink text-white'
        : 'border-[1.5px] border-line bg-white text-ink hover:border-ink'
  return (
    <nav id={id} aria-label={title} className="grid gap-1.5">
      <span className={`block font-display text-xs font-medium ${tone === 'dark' ? 'text-[#b4bac1]' : 'text-muted'}`}>{title}</span>
      <ul className="flex flex-wrap gap-1.5">
        {spaces.map((s) => (
          <li key={s.key}>
            <Link
              href={s.href}
              aria-current={s.current ? 'page' : undefined}
              aria-label={s.unread ? `${s.label} · ${unreadLabel} ${s.unread}` : undefined}
              data-space={s.key}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 font-display text-xs font-medium transition ${pill(s.current)}`}
            >
              <span>{s.label}</span>
              {s.unread ? (
                <span data-space-unread={s.key} className={`num min-w-5 rounded-full px-1 text-center text-[11px] leading-5 font-bold ${s.current && tone === 'dark' ? 'bg-ink text-gold-light' : 'bg-gold-light text-ink'}`} aria-hidden="true">
                  {s.unread > 99 ? '99+' : s.unread}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** العلامة كيما رأس التصميم (style.css .brand): الرمز الأصفر، وجنبو «اللَّبنة» فوق «AL LABINA» بخطّ أصفر قبلهم */
function SpaceBrand({ locale, small = false }: { locale: Locale; small?: boolean }) {
  return (
    <Link href={`/${locale}`} className="sp-brand flex min-w-0 shrink-0 items-center gap-2.5">
      <BrandMark className={small ? 'size-[30px]' : 'size-[34px]'} />
      <span className="grid gap-[5px] border-s-[1.5px] border-[#e2ac45] ps-2.5">
        <span className={`display leading-none font-bold whitespace-nowrap ${small ? 'text-[1.15rem]' : 'text-[1.3rem]'}`}>{BRAND_AR}</span>
        <span className="text-[0.5rem] leading-none font-medium tracking-[0.34em] whitespace-nowrap text-[#e6e9ec]" dir="ltr">
          AL LABINA
        </span>
      </span>
    </Link>
  )
}

/** ورقة قائمة الفضاء على الهاتف */
export const SPACE_MENU = 'space-menu'
/** كم باباً في الشريط السفلي: خمسة على الأكثر، والخامس «المزيد» إن بقي شيء */
const TABS_MAX = 5

/**
 * هيكل الفضاءات (الإدارة، المزوّد، المواطن): قائمة زرقاء، أرضية بيضاء، وعلامة ذهبية
 * على العنصر المفتوح.
 *
 * على الحاسوب: قائمة جانبية. على الهاتف واللوحة (19/11/2026، «نحبّوها منظّمة … تتقبل عند
 * المتاجر»): شكل تطبيق — رأس قصير ثابت، شريط أبواب من تحت لأوّل الصفحات، وورقة «المزيد» فيها
 * كلّ الصفحات وصاحب الحساب وخروجه. الشريط الأفقي الذي يُسحب راح: خمس وعشرون صفحة لا تُسحب.
 *
 * والقائمة لا تعرض إلّا ما بُني فعلاً وما يحقّ لصاحب الحساب: لا رابط ميّت.
 */
export default function Shell({
  locale,
  t,
  spaceLabel,
  userName,
  userRole,
  items,
  bell,
  display,
  spaces,
  doors,
  children,
}: {
  locale: Locale
  t: Dict
  spaceLabel: string
  userName: string
  userRole?: string
  items: NavItem[]
  /** الإشعارات: الجرس في الرأس، والنافذة تطلع وحدها لما لم يُقرأ (21/11/2026) — إشعارات هالفضاء برك (04/12/2026) */
  bell?: { data: BellData; allHref: string | null; space: SpaceKey }
  /** «العرض»: حجم الكتابة، عرض القائمة وعرض الصفحة، من حساب صاحبها (فضاء الإدارة، 21/11/2026) */
  display?: Display
  /** فضاءات نفس الحساب (الحساب الواحد، 26/11/2026): الحريف · الشركة · الإدارة. تبان كان فمّا أكثر من واحد */
  spaces?: SpaceLink[]
  /** الإدارة بخمسة أبواب (النموذج V3، 02/12/2026): القائمة الجانبية أبواب، وعلى التليفون سطر فوق بلاصة الشريط اللوطاني */
  doors?: DoorItem[]
  children: React.ReactNode
}) {
  const a = t.app
  const many = spaces && spaces.length > 1 ? spaces : null
  // كلّ الصفحات تدخل الشريط إن كانت خمساً أو أقلّ؛ وإلّا الأربع الأولى ثمّ «المزيد»
  const all = items.length <= TABS_MAX
  const tabs: Tab[] = items.slice(0, all ? TABS_MAX : TABS_MAX - 1).map((item) => ({ href: item.href, label: item.short ?? item.label, icon: item.icon ?? 'file', badge: item.badge, exact: item.exact, also: item.also }))
  // رقمٌ ينتظر في صفحةٍ ليست في الشريط: يظهر على «المزيد» حتّى لا يُنسى
  const hidden = all ? 0 : items.slice(TABS_MAX - 1).reduce((sum, item) => sum + (typeof item.badge === 'number' ? item.badge : 0), 0)
  const d = t.display
  const displayWords = { button: d.button, title: d.title, text: d.text, smaller: d.smaller, larger: d.larger, side: d.side, sideHint: d.sideHint, page: d.page, pageNormal: d.pageNormal, pageWide: d.pageWide, pageFull: d.pageFull, reset: d.reset, close: a.close }

  return (
    <div className="space-shell min-h-dvh bg-ground lg:flex" data-scale={display ? String(display.scale) : undefined} style={display ? (shellVars(display) as React.CSSProperties) : undefined}>
      {/* الوصول (04/12/2026): «انتقل إلى المحتوى» يفوت الرأس والقائمة الجانبية */}
      <a href="#contenu" className="skip-link">
        {t.common.skip}
      </a>
      {/* الهاتف واللوحة: رأس تطبيق */}
      <header className="app-bar sticky top-0 z-30 bg-brand text-white lg:hidden">
        <div className="flex h-16 items-center justify-between gap-2 ps-3 pe-2">
          {/* «ديما ثمّ فلاش يرجّعني» (24/11/2026): أوّل ما في الرأس، في كلّ صفحة من الفضاء */}
          <div className="flex min-w-0 items-center gap-1.5">
            <BackArrow label={t.common.back} signedIn className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/15 bg-white/5 hover:bg-white/10" />
            <SpaceBrand locale={locale} small />
            <span className="ms-1 hidden min-w-0 truncate rounded-full bg-gold-light/12 px-2.5 py-0.5 font-display text-[0.7rem] font-medium text-gold-light min-[400px]:inline">{spaceLabel}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {bell && <BellButton unread={bell.data.unread} label={t.notify.title} />}
            <span className="grid min-h-11 place-items-center px-1.5">
              <LangSwitch locale={locale} label={a.langShort} />
            </span>
            {/* التصميم (.nav-toggle): دائرة بإطار رقيق */}
            <SheetButton target={SPACE_MENU} label={a.menu} className="relative grid size-11 cursor-pointer place-items-center rounded-full border border-white/20 bg-white/5 hover:bg-white/10">
              <Icon name="menu" />
              {hidden > 0 && <span className="absolute end-1 top-1 size-2.5 rounded-full bg-gold-light" aria-hidden="true" />}
            </SheetButton>
          </div>
        </div>
        {doors && <DoorTabs doors={doors} label={t.admin3.doorsLabel} />}
      </header>

      {/* الحاسوب: القائمة الجانبية */}
      <aside className="relative hidden bg-brand text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-(--side-w,15rem) lg:shrink-0 lg:flex-col">
        {display && <SideResizer label={d.resize} />}
        {/* اسم الفضاء في سطرو تحت الشعار: يقعد كامل مهما كان عرض القائمة وحجم الكتابة */}
        <div className="grid gap-3 px-4 pt-5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <SpaceBrand locale={locale} />
            {bell && <BellButton unread={bell.data.unread} label={t.notify.title} className="shrink-0" />}
          </div>
          {/* كيما .kicker في التصميم: لبنة صفراء صغيرة قبل اسم الفضاء */}
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-gold-light/25 bg-gold-light/10 py-1 ps-2.5 pe-3 font-display text-xs leading-5 font-medium text-gold-light">
            <span className="h-[7px] w-3 shrink-0 rounded-[2px] bg-gold-light" aria-hidden="true" />
            {spaceLabel}
          </span>
          {many && (
            <div className="mt-1.5">
              <SpaceSwitch spaces={many} title={t.spaces.title} id="space-switch" tone="dark" unreadLabel={t.notify.unread} />
            </div>
          )}
        </div>

        <div className="lg:flex-1 lg:overflow-x-hidden lg:overflow-y-auto">
          {doors ? <DoorRail doors={doors} label={t.admin3.doorsLabel} /> : <NavLinks items={items} />}
        </div>

        {/* صاحب الحساب: قرص فاتح بأيقونتو، الاسم بـReadex، والأفعال حبّات رقيقة */}
        <div className="grid gap-3 border-t border-white/10 px-4 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white">
              <SpaceIcon name="user" size={24} />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-sm leading-6 font-medium break-words">{userName}</span>
              {userRole && <span className="block text-xs leading-5 break-words text-[#b4bac1]">{userRole}</span>}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {display && <DisplaySettings initial={display} locale={locale} w={displayWords} />}
            <LangSwitch locale={locale} label={t.common.otherLang} />
            <form action={logoutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button type="submit" className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 px-3 font-display text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white">
                <Icon name="logout" className="size-3.5" />
                {t.common.logout}
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main id="contenu" className="min-w-0 flex-1 scroll-mt-14 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        {/* @container: الأسطر ذات الأعمدة الثابتة تتبدّل حسب عرض الصفحة لا الشاشة (القائمة تتكبّر وتتصغّر) */}
        <div className="@container mx-auto max-w-(--page-max,72rem)">
          {/* الحاسوب: الفلاش فوق عنوان الصفحة (على الهاتف هو في الرأس). الإخفاء على الغلاف: `inline-flex` يغلب `hidden` */}
          <div className="no-print mb-3 hidden lg:block">
            {/* التصميم (auth.css .ax-back): حبّة بيضاء بإطار رقيق */}
            <BackArrow label={t.common.back} signedIn text className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white ps-2.5 pe-4 font-display text-sm font-medium text-ink shadow-[inset_0_0_0_1.5px_var(--color-line)] transition hover:shadow-[inset_0_0_0_1.5px_var(--color-ink)]" />
          </div>
          {doors && <DoorPath doors={doors} items={items} labels={{ path: t.admin3.path, subnav: t.admin3.subnav, overview: t.admin3.overview }} />}
          {children}
        </div>
      </main>

      {/* ورقة الفضاء: صاحب الحساب، كلّ الصفحات بأرقامها، الموقع العمومي، والخروج */}
      <Sheet id={SPACE_MENU} title={spaceLabel} closeLabel={a.close}>
        {/* صاحب الحساب: بطاقة فحمية كيما .dd-feature في التصميم */}
        <div className="flex items-center gap-3 rounded-[20px] bg-ink p-3.5 text-white">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white">
            <SpaceIcon name="user" size={30} />
          </span>
          <span className="min-w-0">
            <span className="display block text-sm font-semibold break-words">{userName}</span>
            {userRole && <span className="block text-xs break-words text-[#b4bac1]">{userRole}</span>}
          </span>
        </div>

        {many && (
          <div className="mt-4">
            <SpaceSwitch spaces={many} title={t.spaces.title} id="space-switch-phone" tone="light" unreadLabel={t.notify.unread} />
          </div>
        )}

        <ul id="space-menu-items" className="mt-4 grid grid-cols-2 gap-2">
          {items.map((item, index) => (
            <li key={item.href} className={item.group && item.group !== items[index - 1]?.group ? 'contents' : undefined}>
              {/* عنوان المجموعة على الهاتف أيضاً (21/11/2026): سطر كامل فوق أوّل باب فيها */}
              {item.group && item.group !== items[index - 1]?.group && (
                <span className="col-span-2 mt-2 flex items-center gap-2 font-display text-xs font-medium text-muted">
                  <span className="h-[7px] w-3 shrink-0 rounded-[2px] bg-gold-light" aria-hidden="true" />
                  {item.group}
                </span>
              )}
              {/* التصميم (.dd-link): الأيقونة ثلاثية الأبعاد على مربّع ورقي، والسطر يصفار شويّة عند الضغط */}
              <Link href={item.href} className="flex h-full min-h-14 items-center justify-between gap-2 rounded-[18px] border border-line bg-white p-2 pe-3 font-display text-sm leading-5 font-medium text-ink transition active:bg-[#fbf5e4]">
                <span className="flex min-w-0 items-center gap-2.5">
                  {item.icon && (
                    <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-ground">
                      <SpaceIcon name={item.icon} size={28} />
                    </span>
                  )}
                  <span className="min-w-0">{item.label}</span>
                </span>
                {item.badge ? <span className="num shrink-0 rounded-full bg-gold-light px-2 text-xs font-bold text-ink">{item.badge}</span> : null}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Link href={`/${locale}`} className="flex min-h-12 items-center justify-center gap-2 rounded-full border-[1.5px] border-ink/20 font-display text-sm font-medium text-ink">
            <Icon name="home" className="size-5" />
            {a.publicSite}
          </Link>
          <form action={logoutAction}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-ink/20 font-display text-sm font-medium text-ink">
              <Icon name="logout" className="size-5" />
              {t.common.logout}
            </button>
          </form>
        </div>
      </Sheet>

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

      {!doors && <TabBar tabs={tabs} label={a.tabs} more={all ? undefined : { target: SPACE_MENU, label: a.more, badge: hidden || undefined }} />}
    </div>
  )
}
