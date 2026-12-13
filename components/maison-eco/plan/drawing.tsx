'use client'
// «المنزل الاقتصادي السريع» — shared bits of the v2 drawings (agent 2, 14/12): tokens, the px scale, the frame.
// The drawings are in centimetres (viewBox); text and hairlines are sized in real pixels from the measured scale,
// so a label is 12 px whether the plan is 340 px or 1000 px wide.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'

import { NUM, T, type PlanLocale, type PlanVariant } from './tokens'

export { NUM, T, type PlanLocale, type PlanVariant }

/**
 * Pixels per viewBox unit, measured on the element. 'stage' = the svg is letter-boxed in its box (meet),
 * 'inline' = width 100 %, height from the viewBox. Before the first measure (server render) a fair guess is used.
 */
export function useDrawingScale(vbW: number, vbH: number, variant: PlanVariant): [RefObject<SVGSVGElement | null>, number] {
  const ref = useRef<SVGSVGElement | null>(null)
  const [s, setS] = useState(0.5)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const r = el.getBoundingClientRect()
      const k = variant === 'stage' ? Math.min(r.width / vbW, r.height / vbH) : r.width / vbW
      if (k > 0 && Number.isFinite(k)) setS((old) => (Math.abs(old - k) > 0.002 ? k : old))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [vbW, vbH, variant])
  return [ref, s]
}

/** Root box: 'stage' fills its parent (which must have a height) on --bg-2; 'inline' flows at full width. */
export function Frame({ variant, className, children, top = 0 }: { variant: PlanVariant; className?: string; children: ReactNode; top?: number }) {
  // top: px kept free above the drawing (the floor toggle sits there)
  const style: CSSProperties =
    variant === 'stage'
      ? { position: 'relative', width: '100%', height: '100%', minHeight: 0, background: T.bg2, overflow: 'hidden' }
      : { position: 'relative', width: '100%', paddingTop: top || undefined }
  return (
    <div className={className} style={style} data-variant={variant}>
      {children}
    </div>
  )
}

export const svgStyle = (variant: PlanVariant, top = 0): CSSProperties =>
  variant === 'stage'
    ? { display: 'block', position: 'absolute', inset: `${top}px 0 0 0`, width: '100%', height: `calc(100% - ${top}px)`, fontFamily: 'inherit' }
    : { display: 'block', width: '100%', height: 'auto', fontFamily: 'inherit' }
