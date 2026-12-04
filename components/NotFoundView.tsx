'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import BackArrow from '@/components/BackArrow'
import { AccountLoader, useHeaderAccount } from '@/components/HeaderAccount'
import Icon from '@/components/Icon'
import { btnGhost, btnPrimary } from '@/components/ui'
import { localeOf } from '@/lib/back'

export type NotFoundTexts = { title: string; body: string; /** للزائر */ home: string; /** لمن هو داخل */ goHome: string; contact: string; back: string }
type Both<T> = { ar: T; fr: T }

/**
 * «ما لقيناهاش» (25/11/2026، «إيه، زيد صفحة ما لقيناهاش بالعربي»): في بلاصة صفحة Next البيضاء بالإنجليزي.
 * `not-found.tsx` ما ياخذش اللغة من المسار، فالكلمات تجي باللغتين واللغة تتقرا من العنوان هنا.
 * الفلاش يطفو كيما صفحات الدخول (ما فمّاش رأس هنا)، ويطلع للصفحة الأمّ متاع الرابط المكسور.
 *
 * من هو داخل يرجع لفضائه: الحساب يتعرف في المتصفّح (components/HeaderAccount.tsx، 04/12/2026)، باش الصفحات
 * العمومية تنجّم تتخبّى (app/[locale]/not-found.tsx).
 */
export default function NotFoundView({ texts }: { texts: Both<NotFoundTexts> }) {
  const pathname = usePathname() ?? '/ar'
  const locale = localeOf(pathname) === 'fr' ? 'fr' : 'ar'
  const x = texts[locale]
  const user = useHeaderAccount()?.user ?? null
  const signedIn = user !== null

  return (
    <div id="introuvable" className="grid min-h-dvh place-items-center bg-canvas px-4 py-16">
      <AccountLoader locale={locale} />
      <div className="no-print fixed start-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30">
        <BackArrow label={x.back} signedIn={signedIn} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-brand shadow-sm hover:bg-surface-2" />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center sm:p-8">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-gold-soft text-gold" aria-hidden>
          <Icon name="search" className="size-7" />
        </span>
        <h1 className="display mt-4 text-xl font-bold text-brand">{x.title}</h1>
        <p className="mt-2 text-sm leading-7 text-muted">{x.body}</p>
        <div className="mt-6 grid gap-2 sm:flex sm:justify-center">
          <Link id="introuvable-home" href={user ? user.home : `/${locale}`} className={btnPrimary}>
            {signedIn ? x.goHome : x.home}
          </Link>
          <Link id="introuvable-contact" href={`/${locale}/contact`} className={btnGhost}>
            {x.contact}
          </Link>
        </div>
      </div>
    </div>
  )
}
