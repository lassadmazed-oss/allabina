'use client'

import Link from 'next/link'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { logoutAction } from '@/lib/actions/auth'
import { formatNumber } from '@/lib/format'
import type { HeaderAccount } from '@/lib/header-account'
import type { Locale } from '@/lib/i18n'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * الحساب في رأس التصميم (القطع اللي ناقصة في التصميم، بنفس شكلو): «دخول» يولّي اسم صاحب الحساب ورابط فضائه،
 * والسلّة بعددها. الحساب يجي من الخادم ولّا من المتصفّح (components/HeaderAccount.tsx، الصفحات المخبّية).
 */

/** «دخول» (nu-login) — ولّا الاسم ← الفضاء. `visitor`: نسخة الزائر كيما في التصميم */
export function DsLogin({ initial, visitor, className }: { initial?: HeaderAccount | null; visitor: React.ReactNode; className: string }) {
  const user = useHeaderAccount(initial)?.user
  if (!user) return <span className="acct-visitor contents">{visitor}</span>
  const first = user.fullName.trim().split(/\s+/)[0] || user.fullName
  return (
    <Link className={className} href={user.home} title={user.fullName}>
      <span className="nu-av ds-av-letter" aria-hidden="true">
        {first.slice(0, 1)}
      </span>
      <span>{first}</span>
    </Link>
  )
}

/** السلّة بعددها (nu-item) — تبان كان فيها شيء */
export function DsBasket({ locale, initial, label, className = 'nu-item nu-basket' }: { locale: Locale; initial?: HeaderAccount | null; label: string; className?: string }) {
  const account = useHeaderAccount(initial)
  if (!account || account.basket === null) return null
  return (
    <Link className={className} href={`/${locale}${account.basketHref}`} aria-label={`${label}: ${formatNumber(account.basket)}`}>
      <svg className="i" aria-hidden="true">
        <use href={iconHref('shop')} />
      </svg>
      <span className="num">{formatNumber(account.basket)}</span>
    </Link>
  )
}

/** القائمة على الهاتف (mm-actions): «ابدأ مشروعك» + «دخول» — ولّا «فضائي» والخروج */
export function DsMenuAccount({
  locale,
  initial,
  visitor,
  mySpace,
  logoutLabel,
}: {
  locale: Locale
  initial?: HeaderAccount | null
  visitor: React.ReactNode
  mySpace: string
  logoutLabel: string
}) {
  const user = useHeaderAccount(initial)?.user
  if (!user) return <span className="acct-visitor contents">{visitor}</span>
  return (
    <>
      <Link className="btn btn-ghost" href={user.home}>
        {mySpace}
      </Link>
      <form action={logoutAction} className="ds-logout">
        <input type="hidden" name="locale" value={locale} />
        <button type="submit" className="btn btn-ghost">
          {logoutLabel}
        </button>
      </form>
    </>
  )
}

/** «أنشئ حسابك» في القائمة: يتخبّى كي يكون داخل */
export function DsVisitorOnly({ initial, children }: { initial?: HeaderAccount | null; children: React.ReactNode }) {
  const user = useHeaderAccount(initial)?.user
  if (user) return null
  return <span className="acct-visitor contents">{children}</span>
}
