'use client'

import { Children, Fragment, cloneElement, isValidElement, useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'

/** كي يحرّكو بيدو، يرجع يدور وحدو بعد أربع ثواني (صاحب المشروع، 04/12/2026: «يرجع يدور بعد 4 ثواني») */
export const RESUME_MS = 4000

/** قدّاش قبل ما يوصل الشريط للشاشة تتزاد النسخة الثانية (السرعة 13) */
const NEAR = '300px 0px'

/**
 * سطر البطاقات اللي يدور (واجهة الشركاء، النماذج، الشريط الإشهاري).
 *
 * قبل (حتّى 04/12/2026): حركة CSS تدور وتوقف كي تمرّ عليها الفأرة، أما ما تتحرّكش باليد. صاحب المشروع: «البنير اللي
 * يقعد يدور … ينجم يقعد يدور، ونجم زاد نمشيها انا بيدي … نوقفوا يقف، نجم ننزل على اللي عملت عليها».
 * توّا الإطار (`className`، «.banner-strip») سطر يتسحب كيف أيّ سطر في التليفون، والدوران يعملو المتصفّح شوية بشوية:
 *  - بالصبع يتسحب يمين ويسار؛ بالفأرة يتسحب ولّا بالسهمين ‹ › (الحاسوب برك)؛
 *  - كي تحطّ صبعك ولّا الفأرة عليه يوقف، وتضغط على البطاقة اللي تحبّ؛
 *  - كي تسيّبو، يرجع يدور بعد RESUME_MS. ما يدورش كي يكون خارج الشاشة، ولا لمن طلب في جهازو «حركة أقلّ».
 *
 * الدوران يلزمو القائمة مرّتين (السرعة 7، 03/12/2026): الخادم يبعث القائمة مرّة، والمتصفّح يزيد النسخة الثانية كي
 * تتحلّ الصفحة. النسخة الثانية `aria-hidden` وروابطها ما يوصللهاش Tab، أما **تتضغط** (قبل كانت `inert`: البطاقة
 * اللي تبان من النسخة الثانية ما كانتش تتحلّ). كي يوصل لآخر النسخة الأولى يرجع دورة لتالي: نفس الصورة، ما تبانش.
 *
 * النسخة الثانية تتزاد كي يقرب الشريط من الشاشة برك (السرعة 13، 05/12/2026): قبل كانت تتزاد في كلّ شريط أوّل ما تتحلّ
 * الصفحة — حتّى في الشريط المخبّي (واجهة الحاسوب في التليفون) وفي اللي مازال بعيد لتحت: في الصفحة الأولى في التليفون
 * 892 عنصر من 2827، تتعمل في مهمّة وحدة طويلة بعد التحميل. توّا: المخبّي ما ينسخ شيء، والبعيد ينسخ كي يقرب (NEAR).
 */
export default function LoopTrack({
  id,
  className,
  trackClassName,
  rollClassName = '',
  seconds,
  arrows,
  children,
}: {
  id?: string
  /** الإطار اللي يتسحب: «banner-strip …» */
  className: string
  /** السطر: «banner-track …» */
  trackClassName: string
  /** الغلاف (فيه السهمين) */
  rollClassName?: string
  /** دورة كاملة (القائمة مرّة) بالثواني */
  seconds: number
  /** سهمين على الحاسوب: نصّهم لقارئ الشاشة */
  arrows?: { prev: string; next: string }
  children: React.ReactNode
}) {
  const [copy, setCopy] = useState(false)
  const roll = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLUListElement>(null)
  const go = useRef<(dir: 1 | -1) => void>(() => {})
  useEffect(() => {
    const el = strip.current
    if (!el) return
    // المخبّي (display: none) ما يقرب حتّى مرّة: ما ينسخ شيء، إلّا كي يبان (التليفون يدور، الشاشة تكبر)
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        setCopy(true)
        near.disconnect()
      },
      { rootMargin: NEAR },
    )
    near.observe(el)
    return () => near.disconnect()
  }, [])

  useEffect(() => {
    const box = roll.current
    const el = strip.current
    const ul = track.current
    if (!copy || !box || !el || !ul) return
    // النسخة الثانية تتضغط، أما ما يوصللهاش Tab
    ul.querySelectorAll<HTMLElement>('[data-copy] a, [data-copy] button').forEach((x) => (x.tabIndex = -1))

    // في العربية السطر يبدا من اليمين وscrollLeft يمشي للسالب: نحسبو ديما بالموجب من بداية السطر
    const rtl = getComputedStyle(el).direction === 'rtl'
    const get = () => Math.abs(el.scrollLeft)
    let lastSet = -1
    const set = (v: number) => {
      el.scrollLeft = rtl ? -v : v
      lastSet = get()
    }

    // الدورة = المسافة بين أوّل بطاقة وأوّل بطاقة من النسخة الثانية. «المجال»: كي الشاشة تسمح، نقعدو في وسط
    // السطر (نصف دورة من كلّ جيهة) باش يتسحب للجيهتين؛ وإلّا من البداية
    let period = 0
    let step = 0
    let lo = 0
    const measure = () => {
      const first = ul.querySelector<HTMLElement>(':scope > li')
      const second = ul.querySelector<HTMLElement>(':scope > li[data-copy]')
      if (!first || !second) return
      period = Math.abs(second.offsetLeft - first.offsetLeft)
      const count = ul.querySelectorAll(':scope > li:not([data-copy])').length
      step = count > 0 ? period / count : 0
      lo = el.clientWidth <= period / 2 ? period / 2 : 0
    }
    const wrap = (v: number) => {
      if (period <= 0) return v
      while (v < lo) v += period
      while (v >= lo + period) v -= period
      return v
    }
    measure()
    // البداية: أوّل بطاقة (من النسخة الثانية كي نكونو في الوسط — نفس الصورة)
    let pos = lo > 0 ? period : 0
    if (pos > 0) set(pos)

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let hover = false
    let hold = false
    let focus = false
    let touched = -Infinity
    const now = () => performance.now()

    // ── الدوران ──
    let raf = 0
    let last = 0
    const tick = (time: number) => {
      raf = requestAnimationFrame(tick)
      const dt = last ? Math.min(time - last, 64) : 0
      last = time
      if (reduce.matches || hover || hold || focus || time - touched < RESUME_MS || period <= 0 || seconds <= 0) return
      // حاجة أخرى حرّكتو (المتصفّح كي يوصل Tab لبطاقة): نكمّلو من بلاصتو
      if (Math.abs(get() - lastSet) > 2) pos = get()
      pos = wrap(pos + ((period / seconds) * dt) / 1000)
      set(pos)
    }
    const start = () => {
      if (raf) return
      last = 0
      raf = requestAnimationFrame(tick)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const seen = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()))
    seen.observe(el)

    // ── باليد ──
    let idle = 0
    // كي يوقف: نرجّعوه للمجال (دورة قبل ولّا بعد، نفس الصورة) باش يقعد يتسحب للجيهتين
    const settle = () => {
      if (hold) return
      const v = wrap(get())
      if (Math.abs(v - get()) > 1) set(v)
      pos = v
    }
    const onScroll = () => {
      if (Math.abs(get() - lastSet) <= 2) return
      touched = now()
      pos = get()
      window.clearTimeout(idle)
      idle = window.setTimeout(settle, 180)
    }

    let drag: { x: number; from: number; moved: boolean } | null = null
    let swallow = false
    const move = (e: PointerEvent) => {
      if (!drag) return
      const dx = e.clientX - drag.x
      if (!drag.moved && Math.abs(dx) < 6) return
      drag.moved = true
      el.classList.add('is-dragging')
      let v = drag.from + (rtl ? dx : -dx)
      const w = wrap(v)
      if (w !== v) {
        drag.from += w - v
        v = w
      }
      set(v)
      pos = v
      touched = now()
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (drag?.moved) {
        el.classList.remove('is-dragging')
        // السحب بالفأرة ما يحلّش البطاقة اللي سيّبت عليها
        swallow = true
        window.setTimeout(() => (swallow = false), 0)
      }
      drag = null
      hold = false
      touched = now()
      pos = get()
    }
    const down = (e: PointerEvent) => {
      hold = true
      touched = now()
      if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, from: get(), moved: false }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
    }
    const click = (e: MouseEvent) => {
      if (!swallow) return
      e.preventDefault()
      e.stopPropagation()
      swallow = false
    }
    const noDrag = (e: DragEvent) => e.preventDefault()
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hover = true
    }
    const leave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hover = false
    }
    // لوحة المفاتيح برك (موش ضغطة الفأرة ولّا الصبع): البطاقة اللي عليها الإطار ما تهربش
    const focusIn = (e: FocusEvent) => {
      focus = e.target instanceof Element && e.target.matches(':focus-visible')
    }
    const focusOut = (e: FocusEvent) => {
      if (!(e.relatedTarget instanceof Node && box.contains(e.relatedTarget))) focus = false
    }

    go.current = (dir) => {
      if (step <= 0) return
      touched = now()
      const v = wrap(get())
      set(v)
      // نوقفو على بداية بطاقة
      const k = dir > 0 ? Math.floor(v / step + 0.02) + 1 : Math.ceil(v / step - 0.02) - 1
      const target = k * step
      el.scrollTo({ left: rtl ? -target : target, behavior: reduce.matches ? 'auto' : 'smooth' })
    }

    const resize = new ResizeObserver(() => {
      measure()
      settle()
    })
    resize.observe(el)
    resize.observe(ul)

    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('pointerdown', down)
    el.addEventListener('click', click, true)
    el.addEventListener('dragstart', noDrag)
    box.addEventListener('pointerenter', enter)
    box.addEventListener('pointerleave', leave)
    box.addEventListener('focusin', focusIn)
    box.addEventListener('focusout', focusOut)
    return () => {
      stop()
      seen.disconnect()
      resize.disconnect()
      window.clearTimeout(idle)
      up()
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('click', click, true)
      el.removeEventListener('dragstart', noDrag)
      box.removeEventListener('pointerenter', enter)
      box.removeEventListener('pointerleave', leave)
      box.removeEventListener('focusin', focusIn)
      box.removeEventListener('focusout', focusOut)
      go.current = () => {}
    }
  }, [copy, seconds])

  return (
    <div ref={roll} className={`roll ${rollClassName}`}>
      <div ref={strip} id={id} className={className}>
        <ul ref={track} className={trackClassName}>
          <Fragment key="a">{children}</Fragment>
          {copy && (
            <Fragment key="b">
              {Children.map(children, (child) =>
                isValidElement<Record<string, unknown>>(child) ? cloneElement(child, { 'aria-hidden': true, 'data-copy': '' }) : child,
              )}
            </Fragment>
          )}
        </ul>
      </div>
      {arrows && (
        <>
          <button type="button" aria-label={arrows.prev} onClick={() => go.current(-1)} className="roll-arrow roll-prev">
            <Icon name="back" className="size-5 rtl:-scale-x-100" />
          </button>
          <button type="button" aria-label={arrows.next} onClick={() => go.current(1)} className="roll-arrow roll-next">
            <Icon name="back" className="size-5 -scale-x-100 rtl:scale-x-100" />
          </button>
        </>
      )}
    </div>
  )
}
