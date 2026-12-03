'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { PrefetchKind } from 'next/dist/client/components/router-reducer/router-reducer-types'
import { useEffect, useRef, useState } from 'react'

/**
 * الانتقال بين الصفحات (السرعة، 25/11/2026: «routing… super slow… especially the forms»).
 *
 * 1. الصفحة تتحضّر قبل الضغطة: كي يقعد الماوس على رابط (70 جزء من الثانية)، كي يلمسو الصبع على التليفون، ولّا
 *    كي يوصلو الكلافيي، الصفحة الجديدة تتطلب كاملة من الخادم. الضغطة تجي بعدها بقرابة ثلث ثانية على الحاسوب:
 *    برشا مرّات الصفحة تكون وصلت، فتبان فوراً. التحضير يقعد 30 ثانية (staleTimes في next.config.mjs).
 *    على التليفون (السرعة 7، 03/12/2026): الصبع لازم يقعد ساكن 60 جزء من الثانية على الرابط. قبل كانت كلّ لمسة
 *    تحضّر، والسكرول يبدا بلمسة: سجلّات يوم كامل لقات 85 % من طلبات الصفحات من الآيفون تحضير، صفحات كاملة
 *    تترسم في الخادم (ونفس الخادم يستنّى فيه الضغطة الحقيقية) ويقراها التليفون وهو يسكرولي.
 *    Next يحضّر وحدو كلّ رابط في الشاشة، أمّا للصفحات اللي تترسم في كلّ طلب (الموقع الكلّ) ما يجيب منها شيء.
 * 2. خيط رفيع فوق الشاشة من الضغطة حتّى توصل الصفحة؛ ما يبانش كان وصلت في أقلّ من 120 جزء من الثانية.
 * 3. «حفظ» (العمليات): الخيط يبدا من الضغطة، والزرّ يضعف وما يتضغطش مرّة ثانية حتّى يجي الجواب.
 *
 * علاش موش loading.tsx (هيكل الصفحة): جرّبناه، أمّا التحضير الآلي لكلّ رابط ولّى يرسم القائمة كاملة بأرقامها
 * (62 كيلو عوض 218 بايت لكلّ رابط). وما يقعد الخيط أكثر من 12 ثانية مهما صار.
 */

type Phase = 'idle' | 'wait' | 'start' | 'crawl' | 'done'

const SHOW_AFTER_MS = 120
const GIVE_UP_MS = 12_000
const HOVER_MS = 70
const WARM_FOR_MS = 25_000
/** الصبع ساكن على الرابط (ضغطة، موش سكرول): قدّاش يستنّى، وقدّاش يتحرّك ويقعد ضغطة */
const TOUCH_STILL_MS = 60
const TOUCH_SLOP_PX = 8

/** رابط داخل الموقع لصفحة أخرى (موش ملفّ، موش ونقلة جديدة، موش نفس الصفحة) — ولّا null */
function internalTarget(target: EventTarget | null): string | null {
  const link = (target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return null
  const url = new URL(link.href, window.location.href)
  if (url.origin !== window.location.origin || url.pathname.startsWith('/api/') || OPENS_NOTIFICATION.test(url.pathname)) return null
  if (url.pathname === window.location.pathname && url.search === window.location.search) return null
  return url.pathname + url.search
}

/**
 * /ar/notifications/<رقم> يعلّم الإشعار مقروء ثمّ يحوّل (03/12/2026): ما يتحضّرش قبل الضغطة — اللمسة وحدها كانت
 * تعلّمو وترسم صفحتو، والضغطة تعاود.
 */
const OPENS_NOTIFICATION = /^\/(ar|fr)\/notifications\/\d/

/** عملية خادم (form action={…}): React يحطّ مدخلات $ACTION_ في النموذج */
function isActionForm(form: HTMLFormElement): boolean {
  return (form.getAttribute('action') ?? '').startsWith('javascript:') || !!form.querySelector('input[name^="$ACTION_"]')
}

const SCALE: Record<Phase, number> = { idle: 0, wait: 0, start: 0.04, crawl: 0.85, done: 1 }

export default function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('idle')
  const timers = useRef<number[]>([])
  const where = useRef(`${pathname}?${search}`)
  const pending = useRef<HTMLElement | null>(null)

  const clear = () => {
    for (const id of timers.current) window.clearTimeout(id)
    timers.current = []
  }
  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms))
  }
  const begin = () => {
    clear()
    setPhase('wait')
    later(SHOW_AFTER_MS, () => setPhase((p) => (p === 'wait' ? 'start' : p)))
    // نقطة البداية تترسم، وفي الإطار اللي بعدو يبدا يمشي
    later(SHOW_AFTER_MS + 30, () => setPhase((p) => (p === 'start' ? 'crawl' : p)))
    later(GIVE_UP_MS, finish)
  }
  const finish = () => {
    clear()
    pending.current?.removeAttribute('data-pending')
    pending.current = null
    setPhase((p) => (p === 'start' || p === 'crawl' ? 'done' : 'idle'))
    later(300, () => setPhase((p) => (p === 'done' ? 'idle' : p)))
  }

  useEffect(() => {
    // ── التحضير قبل الضغطة
    const warmed = new Map<string, number>()
    const warm = (href: string | null) => {
      if (!href) return
      const at = warmed.get(href)
      if (at && Date.now() - at < WARM_FOR_MS) return
      warmed.set(href, Date.now())
      router.prefetch(href, { kind: PrefetchKind.FULL })
    }
    let hoverTimer = 0
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const href = internalTarget(event.target)
      window.clearTimeout(hoverTimer)
      if (href) hoverTimer = window.setTimeout(() => warm(href), HOVER_MS)
    }
    // التليفون: التحضير كان الصبع قعد ساكن — حركة، سكرول، ولّا رفع الصبع قبل الوقت يبطّلو (الضغطة تنقل وحدها)
    let touchTimer = 0
    let touchFrom: { x: number; y: number } | null = null
    const stopTouch = () => {
      window.clearTimeout(touchTimer)
      touchFrom = null
    }
    const onTouch = (event: TouchEvent) => {
      stopTouch()
      const href = event.touches.length === 1 ? internalTarget(event.target) : null
      if (!href) return
      touchFrom = { x: event.touches[0].clientX, y: event.touches[0].clientY }
      touchTimer = window.setTimeout(() => {
        touchFrom = null
        warm(href)
      }, TOUCH_STILL_MS)
    }
    const onTouchMove = (event: TouchEvent) => {
      const point = event.touches[0]
      if (touchFrom && (!point || Math.abs(point.clientX - touchFrom.x) > TOUCH_SLOP_PX || Math.abs(point.clientY - touchFrom.y) > TOUCH_SLOP_PX)) stopTouch()
    }
    const onFocus = (event: FocusEvent) => warm(internalTarget(event.target))

    // ── الضغطة على رابط
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (internalTarget(event.target)) begin()
    }

    // ── «حفظ»: الخيط من الضغطة، والزرّ يضعف حتّى يجي الجواب
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null
      if (!form) return
      const action = isActionForm(form)
      // React يوقف الإرسال العادي متاع العمليات (preventDefault) ويبعثها هو — نموذج آخر موقوف ما ينقل لحتّى بلاصة
      if (event.defaultPrevented && !action) return
      begin()
      if (action) {
        const button = (event.submitter as HTMLElement | null) ?? form.querySelector<HTMLElement>('button[type="submit"], button:not([type])')
        if (button) {
          // بعد ما React يقرا النموذج (الزرّ واسمو) — باش الضعف ما يأثّرش في اللي يتبعث
          window.setTimeout(() => {
            button.setAttribute('data-pending', 'true')
            pending.current = button
          }, 0)
        }
      }
    }

    // العملية كملت بلا ما تبدّل الصفحة (ما فمّاش redirect): نكمّلو الخيط كي يجي جوابها
    const realFetch = window.fetch
    const watched: typeof window.fetch = (input, init) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
      const promise = realFetch(input, init)
      if (headers.has('next-action')) promise.finally(() => window.setTimeout(finish, 400))
      return promise
    }
    window.fetch = watched

    document.addEventListener('pointerover', onOver, { passive: true })
    document.addEventListener('touchstart', onTouch, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: true })
    document.addEventListener('touchend', stopTouch, { passive: true })
    document.addEventListener('touchcancel', stopTouch, { passive: true })
    window.addEventListener('scroll', stopTouch, { passive: true, capture: true })
    document.addEventListener('focusin', onFocus)
    // قبل React: Link يوقف الضغطة (preventDefault) باش ينقل هو
    window.addEventListener('click', onClick, true)
    window.addEventListener('submit', onSubmit)
    return () => {
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('touchstart', onTouch)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', stopTouch)
      document.removeEventListener('touchcancel', stopTouch)
      window.removeEventListener('scroll', stopTouch, { capture: true })
      document.removeEventListener('focusin', onFocus)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('submit', onSubmit)
      if (window.fetch === watched) window.fetch = realFetch
      window.clearTimeout(hoverTimer)
      stopTouch()
      clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // الصفحة الجديدة وصلت
  useEffect(() => {
    const now = `${pathname}?${search}`
    if (now === where.current) return
    where.current = now
    finish()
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
