'use client'

import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'
import { saveDisplayAction } from '@/lib/actions/display'
import { DEFAULT_DISPLAY, SCALES, SIDE_DEFAULT, SIDE_MAX, SIDE_MIN, cleanDisplay, shellVars, type Display } from '@/lib/display'

/**
 * «نحبّ التصميم متاع هالفضاء يكون أكثر مرونة … نتحكّم في عرض القائمة، حجم الكتابة … وما نحبّش كلام مقصوص خارج
 * البوات متاعو» (صاحب المشروع، 21/11/2026).
 *
 * الزرّ «العرض» ولوحتو في أسفل القائمة، وحاشية القائمة تتسحب. كلّ تبديل يبان حالاً على الصفحة، ويتسجّل في
 * الحساب (lib/actions/display.ts) بعد لحظة: الصفحة الجاية تجي من الخادم بنفس الاختيارات.
 */

const EVENT = 'labina-display'

/** يطبّق على الصفحة المفتوحة: نفس اللي يحطّو الخادم على .space-shell */
function applyDisplay(d: Display): void {
  const shell = document.querySelector<HTMLElement>('.space-shell')
  if (!shell) return
  shell.dataset.scale = String(d.scale)
  for (const [name, value] of Object.entries(shellVars(d))) shell.style.setProperty(name, value)
}

type Words = {
  button: string
  title: string
  text: string
  smaller: string
  larger: string
  side: string
  sideHint: string
  page: string
  pageNormal: string
  pageWide: string
  pageFull: string
  reset: string
  close: string
}

export default function DisplaySettings({ initial, locale, w, withSide = true }: { initial: Display; locale: string; w: Words; withSide?: boolean }) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState<Display>(initial)
  const current = useRef<Display>(initial)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  /** يطبّق حالاً، ويسجّل بعد لحظة (السحب والسلايدر يبعثو برشا قيم: الأخيرة برك تتسجّل) */
  const commit = (next: Partial<Display>) => {
    const value = cleanDisplay({ ...current.current, ...next })
    current.current = value
    setD(value)
    applyDisplay(value)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void saveDisplayAction(locale, value).catch(() => undefined), 400)
  }

  // حاشية القائمة تبعث العرض الجديد كي يتسحب
  useEffect(() => {
    const onSide = (e: Event) => commit({ side: (e as CustomEvent<number>).detail })
    window.addEventListener(EVENT, onSide)
    return () => window.removeEventListener(EVENT, onSide)
    // commit يقرا من current: ما يلزموش يتبدّل
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: MouseEvent) => panel.current && !panel.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const at = SCALES.indexOf(d.scale as (typeof SCALES)[number])
  const step = (delta: number) => {
    const now = SCALES.indexOf(current.current.scale as (typeof SCALES)[number])
    commit({ scale: SCALES[Math.min(SCALES.length - 1, Math.max(0, (now < 0 ? SCALES.indexOf(1) : now) + delta))] })
  }
  // لغة التصميم (الدفعة 5): حبّات — المختار حبر بكتابة بيضاء
  const chip = (on: boolean) => `min-h-9 flex-1 cursor-pointer rounded-full border-[1.5px] px-2 font-display text-xs font-medium leading-5 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink'}`

  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        id="display-settings"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 px-3 font-display text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white"
      >
        <Icon name="settings" className="size-4" />
        {w.button}
      </button>
      {open && (
        <div role="dialog" aria-label={w.title} className="absolute bottom-full start-0 z-50 mb-2 w-72 max-w-[85vw] rounded-[22px] border border-line bg-surface p-4 text-ink shadow-[0_0_0_1px_rgb(20_23_26/0.06),0_40px_80px_-28px_rgb(0_0_0/0.6)]">
          <div className="mb-3 flex items-start justify-between gap-2">
            <p className="font-display text-sm font-semibold text-ink">{w.title}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label={w.close} className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-surface-2">
              <Icon name="close" className="size-4" />
            </button>
          </div>

          <p className="mb-1.5 text-xs font-semibold text-muted">{w.text}</p>
          <div className="mb-4 flex items-center gap-2">
            <button type="button" id="text-smaller" onClick={() => step(-1)} disabled={at <= 0} aria-label={w.smaller} className="grid size-9 cursor-pointer place-items-center rounded-full border-[1.5px] border-line text-sm font-bold hover:border-ink disabled:cursor-default disabled:opacity-40">
              A−
            </button>
            <span id="text-scale" className="num flex-1 text-center text-sm font-semibold" dir="ltr">
              {Math.round(d.scale * 100)}%
            </span>
            <button type="button" id="text-larger" onClick={() => step(1)} disabled={at >= SCALES.length - 1} aria-label={w.larger} className="grid size-9 cursor-pointer place-items-center rounded-full border-[1.5px] border-line text-base font-bold hover:border-ink disabled:cursor-default disabled:opacity-40">
              A+
            </button>
          </div>

          {withSide && (
            <>
              <label htmlFor="side-width" className="mb-1.5 block text-xs font-semibold text-muted">
                {w.side}
              </label>
              <input id="side-width" type="range" min={SIDE_MIN} max={SIDE_MAX} step={10} value={d.side} onChange={(e) => commit({ side: Number(e.target.value) })} className="mb-1 w-full accent-gold-light" />
              <p className="mb-4 text-xs text-muted">{w.sideHint}</p>
            </>
          )}

          <p className="mb-1.5 text-xs font-semibold text-muted">{w.page}</p>
          <div className="mb-4 flex gap-1.5">
            {(
              [
                ['normal', w.pageNormal],
                ['wide', w.pageWide],
                ['full', w.pageFull],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" id={`page-${value}`} aria-pressed={d.page === value} onClick={() => commit({ page: value })} className={chip(d.page === value)}>
                {label}
              </button>
            ))}
          </div>

          <button type="button" id="display-reset" onClick={() => commit(DEFAULT_DISPLAY)} className="w-full cursor-pointer rounded-full border-[1.5px] border-ink/20 py-2 font-display text-xs font-medium text-ink hover:border-ink">
            {w.reset}
          </button>
        </div>
      )}
    </div>
  )
}

/** حاشية القائمة: تتسحب باش تكبّر ولّا تصغّر القائمة؛ دبل كليك يرجّعها كيف كانت */
export function SideResizer({ label }: { label: string }) {
  const start = (e: React.PointerEvent<HTMLDivElement>) => {
    const aside = e.currentTarget.parentElement
    const shell = aside?.closest<HTMLElement>('.space-shell')
    if (!aside || !shell) return
    e.preventDefault()
    const rtl = getComputedStyle(aside).direction === 'rtl'
    const rect = aside.getBoundingClientRect()
    let width = rect.width
    const move = (ev: PointerEvent) => {
      width = Math.round(Math.min(SIDE_MAX, Math.max(SIDE_MIN, rtl ? rect.right - ev.clientX : ev.clientX - rect.left)))
      shell.style.setProperty('--side-w', `${width}px`)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      document.body.style.removeProperty('cursor')
      document.body.style.removeProperty('user-select')
      window.dispatchEvent(new CustomEvent(EVENT, { detail: width }))
    }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      title={label}
      id="side-resizer"
      onPointerDown={start}
      onDoubleClick={() => window.dispatchEvent(new CustomEvent(EVENT, { detail: SIDE_DEFAULT }))}
      className="absolute inset-y-0 -end-1 z-10 w-2 cursor-col-resize bg-transparent transition-colors hover:bg-gold-light/60"
    />
  )
}
