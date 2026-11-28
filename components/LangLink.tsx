'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { carryQuery } from '@/lib/lang-link'

/**
 * رابط اللغة الأخرى اللي يهزّ معاه الاختيارات (?…) والبلاصة في الصفحة (#…) — lib/lang-link.ts.
 * الرابط نفسو يقعد عادي (بلا جافاسكريبت يخدم، والمتصفّح يحضّرو)؛ الاختيارات تتزاد وقت الضغطة.
 */
export default function LangLink({ href, other, className, children }: { href: string; other: 'ar' | 'fr'; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  return (
    <Link
      href={href}
      lang={other}
      data-lang-link=""
      className={className}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        const extra = carryQuery(window.location.search, other) + window.location.hash
        if (!extra) return
        event.preventDefault()
        router.push(href + extra)
      }}
    >
      {children}
    </Link>
  )
}
