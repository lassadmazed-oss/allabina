'use client'

import Link from 'next/link'

/**
 * رابط إشعار (03/12/2026، صاحب المشروع: «كي ننزل على النوتيفيكاسيون … ما يتحليش»).
 *
 * قبل، الضغطة كانت تمشي لـ/notifications/<رقم> اللي يعلّم ويحوّل: الصفحة تتحمّل كاملة من جديد (ثواني على
 * التليفون، والجرس يقعد محلول)، وزادة اللمسة كانت تحضّر الرابط وتعلّم الإشعار قبل الضغطة. توّا الرابط هو الصفحة
 * بعينها، تتحلّ كيما أيّ رابط في التطبيق، والإشعار يتعلّم مقروء في نفس الوقت (POST، keepalive: يكمل حتّى كان
 * الصفحة تبدّلت). `onOpen`: الجرس يتسكّر والرقم ينقص فوراً.
 */
export default function NotificationLink({
  id,
  href,
  locale,
  read,
  className,
  onOpen,
  children,
}: {
  id: number
  href: string
  locale: string
  read: boolean
  className?: string
  onOpen?: (id: number) => void
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={className}
      onClick={(event) => {
        // تاب جديد (ctrl، الوسط…): المتصفّح يحلّ الرابط وحدو، والإشعار يتعلّم كي تتحلّ صفحتو
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        onOpen?.(id)
        if (!read) void fetch(`/${locale}/notifications/${id}`, { method: 'POST', keepalive: true, credentials: 'same-origin' }).catch(() => undefined)
      }}
    >
      {children}
    </Link>
  )
}
