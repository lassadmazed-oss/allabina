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
 * dims(s) gives the viewBox size for a scale s: margins sized in pixels (room for 14–16 px text) make the viewBox
 * depend on the scale, so the measure solves s = box / dims(s) by a few fixed-point steps (it converges fast).
 * key: re-measure when the drawing changes (e.g. another design). Also returns the box width in px (0 before the
 * first measure), handed to dims too, so a drawing can lay out differently on a narrow box (a phone).
 */
export function useDrawingScale(
  dims: (s: number, boxW: number) => { w: number; h: number },
  variant: PlanVariant,
  key: string,
): [RefObject<SVGSVGElement | null>, number, number] {
  const ref = useRef<SVGSVGElement | null>(null)
  const [s, setS] = useState(0.5)
  const [boxW, setBoxW] = useState(0)
  const dimsRef = useRef(dims)
  dimsRef.current = dims
  const sRef = useRef(s)
  sRef.current = s
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (!(r.width > 0)) return
      // contraction factor = pixel margins / box size (< 1 in practice): 60 steps settle it to well under a pixel
      let k = sRef.current
      for (let i = 0; i < 60; i++) {
        const d = dimsRef.current(k, r.width)
        const nk = variant === 'stage' && r.height > 0 ? Math.min(r.width / d.w, r.height / d.h) : r.width / d.w
        if (!(nk > 0) || !Number.isFinite(nk)) return
        const done = Math.abs(nk - k) < 1e-6
        k = Math.max(nk, 0.02)
        if (done) break
      }
      setS((old) => (Math.abs(old - k) > 0.002 ? k : old))
      setBoxW((old) => (Math.abs(old - r.width) > 1 ? r.width : old))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [variant, key])
  return [ref, s, boxW]
}

/** Root box: 'stage' fills its parent (which must have a height) on the light paper; 'inline' flows at full width. */
export function Frame({ variant, className, children, top = 0 }: { variant: PlanVariant; className?: string; children: ReactNode; top?: number }) {
  // top: px kept free above the drawing (the floor toggle sits there)
  const style: CSSProperties =
    variant === 'stage'
      ? { position: 'relative', width: '100%', height: '100%', minHeight: 0, background: T.paper, overflow: 'hidden' }
      : { position: 'relative', width: '100%', paddingTop: top || undefined, background: T.paper }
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
