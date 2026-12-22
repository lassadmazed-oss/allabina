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
 * 2. خيط ذهبي فوق الشاشة من الضغطة حتّى توصل الصفحة. صاحب المشروع 08/12/2026 («routing is super super slow»):
 *    كان يستنّى 120 جزء من الثانية ويبدا من 4 % (ما يتشافش)، فالضغطة كانت تبان ما عملت شيء. توّا يبان في نفس
 *    الضغطة، من 12 %، بضوّ خفيف، وتحت نتوء التليفون (safe-area)؛ والرابط المضغوط يضعف (data-pending، كيما «حفظ»)
 *    حتّى تبان الصفحة. والصفحات العمومية اللي تقرا القاعدة عندها هيكل (loading.tsx، components/PageSkeleton.tsx).
 * 3. «حفظ» (العمليات): الخيط يبدا من الضغطة، والزرّ يضعف وما يتضغطش مرّة ثانية حتّى يجي الجواب.
 *
 * loading.tsx: جرّبناه فوق الهيكل المشترك (25/11)، والتحضير الآلي لكلّ رابط ولّى يرسم القائمة كاملة بأرقامها (62 كيلو
 * عوض 218 بايت). توّا (08/12) كلّ هيكل في دوسي صفحتو، تحت تخطيط [locale]، والصفحات هاذيكا مخبّية (revalidate):
 * التحضير يجيبها كاملة من قبل، فالهيكل ما يزيدش فيه كان شويّة. وما يقعد الخيط أكثر من 12 ثانية مهما صار.
 */

type Phase = 'idle' | 'wait' | 'start' | 'crawl' | 'done'

/** يبان في نفس الضغطة (كان 120: الضغطة كانت تبان ما عملت شيء) */
const SHOW_AFTER_MS = 0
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

/** الفضاءات والدخول: ما تتحضّرش وقت الفراغ (تقرا الجلسة، وتترسم في كلّ طلب) */
const PRIVATE = /^\/(ar|fr)\/(admin|client|fournisseur|connexion|tache|notifications)(\/|$)/
/** وقت الفراغ: قدّاش من صفحة، وقدّاش بين وحدة ووحدة */
const IDLE_MAX = 18
const IDLE_GAP_MS = 150

/** عملية خادم (form action={…}): React يحطّ مدخلات $ACTION_ في النموذج */
function isActionForm(form: HTMLFormElement): boolean {
  return (form.getAttribute('action') ?? '').startsWith('javascript:') || !!form.querySelector('input[name^="$ACTION_"]')
}

const SCALE: Record<Phase, number> = { idle: 0, wait: 0, start: 0.12, crawl: 0.85, done: 1 }

/**
 * «حفظ» مقفول حتّى يجي الجواب كامل (صاحب المشروع 09/12/2026: «ساعات يقلّي عملتها من قبل»). قبل كان الزرّ يرجع
 * يتضغط 400 جزء من الثانية بعد أوّل سطر من الجواب (موش كي توصل الصفحة الجديدة)، ولّا بعد 12 ثانية مهما صار:
 * في لحظة ثقيلة الحالة القديمة تقعد ظاهرة، يعاود يضغط، والقاعدة تقول «تقرّر من قبل». توّا النموذج الكلّ يتقفل
 * (كلّ أزرارو، وEntrée زادة) حتّى يتقرا الجواب كامل ويترسم، ولّا تتبدّل الصفحة؛ 90 ثانية أقصى حدّ.
 */
const LOCK_MAX_MS = 90_000
/** نموذج بعملية من المتصفّح برك (ما يمشيش للخادم): ما فمّا شيء نستنّاوه */
const LOCAL_ACTION_MS = 1_500
/** العملية حوّلت لصفحة أخرى: نستنّاو الصفحة، وإذا ما تبدّلت (نفس الرابط) نحلّو بعد هذا */
const REDIRECT_WAIT_MS = 5_000

/** أزرار الإرسال متاع النموذج، واللي برّاه ومربوطة بيه (form="…") */
function submitButtons(form: HTMLFormElement): HTMLElement[] {
  const inside = [...form.querySelectorAll<HTMLElement>('button:not([type="button"]):not([type="reset"]), input[type="submit"]')]
  const outside = form.id ? [...document.querySelectorAll<HTMLElement>(`button[form="${CSS.escape(form.id)}"], input[type="submit"][form="${CSS.escape(form.id)}"]`)] : []
  return [...inside, ...outside]
}

export default function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('idle')
  const timers = useRef<number[]>([])
  const where = useRef(`${pathname}?${search}`)
  const pending = useRef<HTMLElement | null>(null)
  const locks = useRef(new Set<HTMLFormElement>())
  /** when a form marked data-keep-scroll was sent: the address it brings keeps the page where it is */
  const keepScroll = useRef(0)

  const unlock = () => {
    for (const form of locks.current) {
      delete form.dataset.busy
      for (const button of submitButtons(form)) button.removeAttribute('data-pending')
    }
    locks.current.clear()
  }
  const lock = (form: HTMLFormElement) => {
    form.dataset.busy = 'true'
    locks.current.add(form)
  }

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
      if (!internalTarget(event.target)) return
      begin()
      // الرابط المضغوط يضعف حتّى تبان الصفحة (app/globals.css [data-pending='true']): الصبع يشوف وين ضغط
      const link = (event.target as Element).closest<HTMLElement>('a[href]')
      pending.current?.removeAttribute('data-pending') // ضغطة ثانية قبل ما توصل الأولى
      if (link) {
        link.setAttribute('data-pending', 'true')
        pending.current = link
      }
    }

    // عمليات الخادم اللي مازال جوابها ما وصلش كامل
    let inflight = 0

    // ── «حفظ»: الخيط من الضغطة، والزرّ يضعف حتّى يجي الجواب
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null
      if (!form) return
      // a form that only changes an answer in this page's address (data-keep-scroll: «ابعثلنا»'s «بدّل», 09/12/2026)
      if (form.dataset.keepScroll === 'true') keepScroll.current = Date.now()
      const action = isActionForm(form)
      // React يوقف الإرسال العادي متاع العمليات (preventDefault) ويبعثها هو — نموذج آخر موقوف ما ينقل لحتّى بلاصة
      if (event.defaultPrevented && !action) return
      begin()
      if (action) {
        lock(form)
        // بعد ما React يقرا النموذج (الزرّ واسمو) — باش الضعف ما يأثّرش في اللي يتبعث. النموذج الكلّ، موش الزرّ وحدو
        window.setTimeout(() => {
          if (!form.dataset.busy) return
          for (const button of submitButtons(form)) button.setAttribute('data-pending', 'true')
        }, 0)
        // الصفحة رفضت الإرسال هي (preventDefault بلا ما تبعث للخادم، مثلاً ورقة «أكمل إيميلك» ولّا AuthRuntime): ما تبدا
        // حتّى عملية، فالقفل يتحلّ في إطارين عوض 1.5 ثانية — باش ضغطة صحيحة بعدها فوراً ما تتضيّعش (QA 10/12، #8).
        // عملية حقيقية تبعث fetch (next-action) من قبل، فيولّي inflight أكبر من صفر: هاذيكا ما تتحلّش.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (form.dataset.busy && inflight === 0) unlock()
          }),
        )
        window.setTimeout(() => {
          if (inflight === 0) unlock()
        }, LOCAL_ACTION_MS)
        window.setTimeout(() => {
          if (form.dataset.busy) unlock()
        }, LOCK_MAX_MS)
      }
    }
    // نفس النموذج وهو يستنّى (ضغطة ثانية، Entrée): يتوقف قبل React
    const onSubmitGuard = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null
      if (!form?.dataset.busy) return
      event.preventDefault()
      event.stopImmediatePropagation()
    }

    // العملية كملت: الخيط يكمل والنموذج يتحلّ كي يتقرا الجواب كامل (موش أوّل سطر منو) ويترسم
    const realFetch = window.fetch
    const watched: typeof window.fetch = (input, init) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
      const promise = realFetch(input, init)
      if (headers.has('next-action')) {
        inflight += 1
        let redirect = false
        promise
          .then((response) => {
            redirect = response.headers.has('x-action-redirect')
            return response.clone().arrayBuffer()
          })
          .catch(() => undefined)
          .finally(() => {
            inflight = Math.max(0, inflight - 1)
            // The bar ends now, not 400 ms later (22/12/2026). Measured: with a redirect, React keeps the new page ready but
            // paints it only at the next state change on the screen, and that was this finish(): every «صادق» and «حفظ»
            // waited those 400 ms for nothing. finish() changes the state again 300 ms later, for a slow phone.
            finish()
            window.setTimeout(() => {
              // حوّلت لصفحة أخرى: تتحلّ كي توصل (الأثر متاع الرابط تحت)
              if (inflight === 0) window.setTimeout(unlock, redirect ? REDIRECT_WAIT_MS : 0)
            }, 400)
          })
      }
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
    window.addEventListener('submit', onSubmitGuard, true)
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
      window.removeEventListener('submit', onSubmitGuard, true)
      if (window.fetch === watched) window.fetch = realFetch
      window.clearTimeout(hoverTimer)
      stopTouch()
      clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // كلّ صفحة تفتح من الأعلى (تجنّباً لسلوك Next.js مع الرأس المثبّت sticky واسترجاع التمرير القديم)
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    }
  }, [])

  // الصفحة الجديدة وصلت
  useEffect(() => {
    const now = `${pathname}?${search}`
    if (now === where.current) return
    where.current = now
    finish()
    unlock()
    const keep = Date.now() - keepScroll.current < 60_000
    keepScroll.current = 0
    if (!window.location.hash && !keep) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
      window.requestAnimationFrame(() => {
        if (!window.location.hash) {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
        }
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search])

  // تحضير وقت فراغ المتصفّح (على الاتّصال الجيّد فقط، بلا saveData): كلّ صفحة في الرأس وقائمة التليفون («كيف موقع
  // ثابت»، 06/12/2026؛ القائمة #mobile-menu في رأس التصميم، #app-menu في الرأس القديم) — قبل كانو أربعة برك، وقائمة
  // التليفون مخبّية فـNext ما يحضّرهاش. وحدة وحدة باش ما تزاحمش الصور، والمحضّر يقعد خمس دقايق (staleTimes.static في next.config.mjs). روابط الأسفل والصفحة: Next وقت يبانو.
  useEffect(() => {
    const match = /^\/(ar|fr)(?:\/|$)/.exec(pathname)
    if (!match || PRIVATE.test(pathname)) return
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    if (nav.connection?.saveData || nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') return
    const locale = match[1]
    let timer = 0
    const run = () => {
      const list = new Set([`/${locale}`, `/${locale}/commencer`, `/${locale}/modeles`, `/${locale}/partenaires`])
      for (const a of document.querySelectorAll<HTMLAnchorElement>('header a[href], #mobile-menu a[href], #app-menu a[href]')) {
        const href = internalTarget(a)
        if (href && !PRIVATE.test(href) && href.startsWith(`/${locale}`)) list.add(href)
      }
      list.delete(pathname)
      const queue = [...list].slice(0, IDLE_MAX)
      const step = () => {
        const href = queue.shift()
        if (!href) return
        router.prefetch(href, { kind: PrefetchKind.AUTO })
        timer = window.setTimeout(step, IDLE_GAP_MS)
      }
      step()
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 2500 })
      return () => {
        w.cancelIdleCallback?.(id)
        window.clearTimeout(timer)
      }
    }
    timer = window.setTimeout(run, 1200)
    return () => window.clearTimeout(timer)
  }, [pathname, router])

  if (phase === 'idle' || phase === 'wait') return null
  const rtl = document.documentElement.dir === 'rtl'
  const transition =
    phase === 'crawl' ? 'transform 8s cubic-bezier(0.1, 0.7, 0.2, 1)' : phase === 'done' ? 'transform 150ms ease-out, opacity 200ms ease 100ms' : 'none'
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      <div
        className="h-full bg-gold-light"
        style={{
          transformOrigin: rtl ? 'right' : 'left',
          transform: `scaleX(${SCALE[phase]})`,
          opacity: phase === 'done' ? 0 : 1,
          transition,
          boxShadow: '0 0 10px rgba(246, 195, 36, 0.75), 0 0 3px rgba(246, 195, 36, 0.9)',
        }}
      />
    </div>
  )
}
