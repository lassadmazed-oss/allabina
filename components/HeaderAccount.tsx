'use client'
import Link from 'next/link'
import { useEffect, useSyncExternalStore } from 'react'
import { TabBar, type Tab } from '@/components/AppNav'
import BackArrow from '@/components/BackArrow'
import Icon from '@/components/Icon'
import { btnGhost, btnPrimary } from '@/components/ui'
import { logoutAction } from '@/lib/actions/auth'
import { ACCOUNT_HINT_CLASS, readAccountHint } from '@/lib/account-hint'
import { formatNumber } from '@/lib/format'
import type { HeaderAccount } from '@/lib/header-account'
import type { Locale } from '@/lib/i18n'

/**
 * الحساب في الرأس العمومي (الصفحات العمومية المخبّية، 04/12/2026، «سرعة الصفحات العمومية»).
 *
 * الصفحة الأولى والنماذج تتحضّر مرّة وتتبعث جاهزة ومخبّية لكلّ زائر، فالخادم يرسمها كيف الزائر: «ادخل» و«سجّل»،
 * بلا سلّة. اللي عندو حساب ولّا سلّة (العلامة في lib/account-hint.ts) المتصفّح يطلب حسابو من /api/session
 * ويبدّل القطع هذي. وقتها «ادخل» و«سجّل» يقعدو مخبّيين (الكلاس has-account، app/globals.css) باش ما يبرقوش.
 *
 * الصفحة اللي تعرف الجلسة في الخادم (الصفحات الأخرى) تعطي `initial`: القطع تترسم كاملة من الخادم كيف قبل، وما
 * يتطلب شيء.
 */

const VISITOR: HeaderAccount = { user: null, basket: null, basketHref: '/projet' }

// الحساب، واحد للصفحة الكلّ (الرأس، الورقة، الشريط، وأزرار الصفحة). undefined: مازال ما وصلش
let current: HeaderAccount | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function publish(account: HeaderAccount): void {
  current = account
  // زائر (ولّا سلّة بلا حساب): «ادخل» و«سجّل» يرجعو يبانو
  if (!account.user) document.documentElement.classList.remove(ACCOUNT_HINT_CLASS)
  for (const listener of listeners) listener()
}

/** الحساب كي يكون معروف: `initial` من الخادم، ولّا اللي وصل للمتصفّح. undefined وقت التركيب (كيف الخادم) */
export function useHeaderAccount(initial?: HeaderAccount | null): HeaderAccount | undefined {
  const loaded = useSyncExternalStore(
    subscribe,
    () => current,
    () => undefined,
  )
  return initial ?? loaded
}

const fetchAccount = (locale: Locale): Promise<HeaderAccount> =>
  fetch(`/api/session?locale=${locale}`, { cache: 'no-store', credentials: 'same-origin' })
    .then((response) => (response.ok ? (response.json() as Promise<HeaderAccount>) : VISITOR))
    .catch(() => VISITOR)

/** يجيب الحساب مرّة في كلّ صفحة (الرأس يحطّو). بلا علامة: زائر، بلا طلب */
export function AccountLoader({ locale, initial }: { locale: Locale; initial?: HeaderAccount | null }) {
  useEffect(() => {
    if (initial) {
      publish(initial)
      return
    }
    if (!readAccountHint()) {
      publish(VISITOR)
      return
    }
    let alive = true
    fetchAccount(locale).then((account) => {
      if (alive) publish(account)
    })
    return () => {
      alive = false
    }
  }, [locale, initial])
  return null
}

/**
 * بعد فعل في الصفحة المخبّية (قطعة زادت للسلّة، معماري تختار): الصفحة ترجع هي بيدها، فالرأس ما يتعاودش يتركّب.
 * يعاود يجيب الحساب (عدد السلّة) — حتّى بلا العلامة: أوّل قطعة للزائر تجي قبل ما الـmiddleware يحطّها.
 */
export function reloadHeaderAccount(locale: Locale): void {
  fetchAccount(locale).then(publish)
}

/** السلّة بعددها: في الشريط الفوقاني (الهاتف) ولّا في القائمة (الحاسوب) */
export function HeaderBasket({ locale, initial, variant, label }: { locale: Locale; initial?: HeaderAccount | null; variant: 'bar' | 'nav'; label: string }) {
  const account = useHeaderAccount(initial)
  if (!account || account.basket === null) return null
  const href = `/${locale}${account.basketHref}`
  if (variant === 'bar') {
    return (
      <Link href={href} aria-label={label} className="tap me-1 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gold bg-gold-soft px-3 text-sm font-bold text-brand-deep">
        <Icon name="basket" className="size-5" />
        <span className="num">{formatNumber(account.basket)}</span>
      </Link>
    )
  }
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-gold-soft px-3 py-1 text-sm font-bold text-brand-deep">
      {label} <span className="num">{formatNumber(account.basket)}</span>
    </Link>
  )
}

/** الحاسوب: اسمو وفضاؤه والخروج — ولّا «سجّل» و«ادخل» (يجيو من الخادم في `visitor`) */
export function HeaderUser({ locale, initial, visitor, logoutLabel }: { locale: Locale; initial?: HeaderAccount | null; visitor: React.ReactNode; logoutLabel: string }) {
  const user = useHeaderAccount(initial)?.user
  if (!user) return <span className="acct-visitor contents">{visitor}</span>
  return (
    <>
      <Link href={user.home} className={btnPrimary}>
        {user.fullName}
      </Link>
      {/* الخروج من هنا أيضاً: من يريد حساباً آخر لا يبحث عنه داخل فضائه */}
      <form action={logoutAction}>
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="cursor-pointer text-sm font-medium text-muted underline-offset-4 hover:text-brand hover:underline">
          {logoutLabel}
        </button>
      </form>
    </>
  )
}

/** ورقة القائمة: من دخل يجد فضاءه وخروجه، ومن لم يدخل يجد الدخول والتسجيل (`visitor`) */
export function SheetUser({ locale, initial, visitor, mySpace, logoutLabel }: { locale: Locale; initial?: HeaderAccount | null; visitor: React.ReactNode; mySpace: string; logoutLabel: string }) {
  const user = useHeaderAccount(initial)?.user
  if (!user) return <div className="acct-visitor">{visitor}</div>
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-3">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white">
          <Icon name="user" className="size-5" />
        </span>
        <span className="display min-w-0 truncate text-sm font-bold text-brand">{user.fullName}</span>
      </span>
      <span className="flex items-center gap-2">
        <Link href={user.home} className={btnPrimary}>
          {mySpace}
        </Link>
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className={btnGhost}>
            {logoutLabel}
          </button>
        </form>
      </span>
    </div>
  )
}

/** الشريط السفلي: الباب الأخير فضاؤه إن دخل، وإلّا الدخول */
export function HeaderTabBar({ initial, tabs, visitorTab, accountLabel, label }: { initial?: HeaderAccount | null; tabs: Tab[]; visitorTab: Tab; accountLabel: string; label: string }) {
  const user = useHeaderAccount(initial)?.user
  return <TabBar tabs={[...tabs, user ? { href: user.home, label: accountLabel, icon: 'user' } : visitorTab]} label={label} />
}

/** سهم الرجوع: وين يرجّع كي ما فمّاش صفحة قبلها يتبدّل حسب الحساب */
export function HeaderBack({ initial, label, className }: { initial?: HeaderAccount | null; label: string; className: string }) {
  const account = useHeaderAccount(initial)
  return <BackArrow label={label} signedIn={!!account?.user} className={className} />
}

/** رابط يمشي لفضاء الحريف كي يكون حريف داخل، وإلّا للتسجيل (أزرار الصفحة المخبّية) */
export function CitizenLink({ citizenHref, visitorHref, className, children, id }: { citizenHref: string; visitorHref: string; className: string; children: React.ReactNode; id?: string }) {
  const user = useHeaderAccount()?.user
  return (
    <Link id={id} href={user?.citizen ? citizenHref : visitorHref} className={className}>
      {children}
    </Link>
  )
}

/** يبان للزائر وللحريف، ويتخبّى على الحساب اللي موش حريف (فريق، شركة) */
export function CitizenOrVisitor({ children }: { children: React.ReactNode }) {
  const user = useHeaderAccount()?.user
  return user && !user.citizen ? null : children
}

/** رابط يمشي لفضاء الشريك كي يكون عندو شركة، وإلّا للتسجيل (pro، الباكات — المرحلة 2 من الصفحات المخبّية) */
export function SupplierLink({ supplierHref, visitorHref, supplierLabel, visitorLabel, className, id }: { supplierHref: string; visitorHref: string; supplierLabel: React.ReactNode; visitorLabel: React.ReactNode; className: string; id?: string }) {
  const supplier = !!useHeaderAccount()?.user?.supplier
  return (
    <Link id={id} href={supplier ? supplierHref : visitorHref} className={className}>
      {supplier ? supplierLabel : visitorLabel}
    </Link>
  )
}
