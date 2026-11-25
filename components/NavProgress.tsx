'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

/**
 * خيط رفيع فوق الشاشة كي تضغط على رابط (السرعة، 25/11/2026).
 *
 * الضغطة تبان فوراً: الخيط يمشي حتّى توصل الصفحة الجديدة، ومن بعد يكمل ويغيب، والصفحة القديمة تقعد حتّى تجي
 * الجديدة كاملة. ما يبانش كان الصفحة جات في أقلّ من 120 جزء من الثانية، وما يقعدش أكثر من 12 ثانية مهما صار.
 *
 * علاش موش loading.tsx (هيكل الصفحة): جرّبناه، والضغطة تبان زادة، أمّا Next يحضّر مسبقاً كلّ رابط في الشاشة،
 * ومع loading.tsx كلّ تحضير يرسم القائمة كاملة بأرقامها (62 كيلو عوض 218 بايت): صفحة فيها خمسين رابط =
 * خمسين مرّة القائمة على الخادم والقاعدة. الخيط ما يكلّف الخادم شيء.
 */

type Phase = 'idle' | 'wait' | 'start' | 'crawl' | 'done'

const SHOW_AFTER_MS = 120
const GIVE_UP_MS = 12_000

/** ضغطة على رابط داخل الموقع لصفحة أخرى (موش ملفّ، موش ونقلة جديدة، موش نفس الصفحة) */
function startsNavigation(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return false
  const url = new URL(link.href, window.location.href)
  if (url.origin !== window.location.origin || url.pathname.startsWith('/api/')) return false
  return url.pathname !== window.location.pathname || url.search !== window.location.search
}

const SCALE: Record<Phase, number> = { idle: 0, wait: 0, start: 0.04, crawl: 0.85, done: 1 }

export default function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const [phase, setPhase] = useState<Phase>('idle')
  const timers = useRef<number[]>([])
  const where = useRef(`${pathname}?${search}`)

  const clear = () => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current = []
  }
  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms))
  }

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!startsNavigation(event)) return
      clear()
      setPhase('wait')
      later(SHOW_AFTER_MS, () => setPhase((p) => (p === 'wait' ? 'start' : p)))
      // نقطة البداية تترسم، وفي الإطار اللي بعدو يبدا يمشي
      later(SHOW_AFTER_MS + 30, () => setPhase((p) => (p === 'start' ? 'crawl' : p)))
      later(GIVE_UP_MS, () => setPhase('idle'))
    }
    // قبل React: Link يوقف الضغطة (preventDefault) باش ينقل هو
    window.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('click', onClick, true)
      clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // الصفحة الجديدة وصلت
  useEffect(() => {
    const now = `${pathname}?${search}`
    if (now === where.current) return
    where.current = now
    clear()
    setPhase((p) => (p === 'start' || p === 'crawl' ? 'done' : 'idle'))
    later(300, () => setPhase((p) => (p === 'done' ? 'idle' : p)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search])

  if (phase === 'idle' || phase === 'wait') return null
  const rtl = document.documentElement.dir === 'rtl'
  const transition =
    phase === 'crawl' ? 'transform 8s cubic-bezier(0.1, 0.7, 0.2, 1)' : phase === 'done' ? 'transform 150ms ease-out, opacity 200ms ease 100ms' : 'none'
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className="h-full bg-gold-light"
        style={{ transformOrigin: rtl ? 'right' : 'left', transform: `scaleX(${SCALE[phase]})`, opacity: phase === 'done' ? 0 : 1, transition }}
      />
    </div>
  )
}
