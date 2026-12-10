'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { clientDoor } from '@/lib/sms'

/**
 * نسخة «ادخل» المخبّية (app/[locale]/connexion/porte، السرعة #4، المدير 10/12/2026): الصفحة تتحضّر مرّة ما تقرا شيء
 * في الخادم، فاللي يتبدّل من زائر لزائر يتكمّل هنا في المتصفّح:
 *  · «next» (وين يرجع بعد الدخول) يتقرا من العنوان: في النموذج (NextFromUrl) وفي رابطي الكود والتسجيل (LinkWithNext).
 *    الخادم يعاود يفحصو كيما قبل (citizenNext في lib/actions/auth.ts): العنوان ما يعطي حتّى حقّ.
 *  · باب الكود (CodeDoor): يبان كيما اليوم، ويتنحّى برك كي يقول الخادم إنّو مسكّر (الإعداد ولّا السقف اليومي).
 * الرابط موجود في الصفحة من الأوّل (Suspense بنفس الرابط بلا next): ما فمّا حتّى قفزة.
 */

/** وين يمشي الرابط: «ادخل بكود SMS» ولّا «أنشئ واحد»، بنفس «next» */
const hrefFor = (to: 'code' | 'signup', locale: string, next: string): string =>
  to === 'code' ? clientDoor(locale, next, true) : `/${locale}/citoyen/entrer${next ? `?next=${encodeURIComponent(next)}` : ''}`

type LinkProps = { id: string; to: 'code' | 'signup'; locale: string; className?: string; children: ReactNode }

function LinkFromUrl({ id, to, locale, className, children }: LinkProps) {
  const next = useSearchParams().get('next') ?? ''
  return (
    <Link id={id} href={hrefFor(to, locale, next)} className={className}>
      {children}
    </Link>
  )
}

export function LinkWithNext(props: LinkProps) {
  const { id, to, locale, className, children } = props
  return (
    <Suspense
      fallback={
        <Link id={id} href={hrefFor(to, locale, '')} className={className}>
          {children}
        </Link>
      }
    >
      <LinkFromUrl {...props} />
    </Suspense>
  )
}

function NextField() {
  const next = useSearchParams().get('next')
  return next ? <input type="hidden" name="next" value={next} /> : null
}

/** حقل «next» المخفي في نموذج الدخول، من العنوان */
export function NextFromUrl() {
  return (
    <Suspense fallback={null}>
      <NextField />
    </Suspense>
  )
}

/** باب الكود: في الصفحة الحيّة يتعرض كيما هو؛ في المخبّية يتنحّى كي /api/code-door يقول «مسكّر» */
export function CodeDoor({ check, children }: { check: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  useEffect(() => {
    if (!check) return
    let live = true
    fetch('/api/code-door', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { code?: boolean } | null) => {
        if (live && d?.code === false) setOpen(false)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [check])
  return open ? children : null
}
