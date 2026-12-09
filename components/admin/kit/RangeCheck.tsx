'use client'

import { useEffect, useRef } from 'react'
import { parseDecimal } from '@/lib/format'

/**
 * Low ≤ high, checked before the form leaves the page (manager 09/12, catalogue sweep finding 2): when a «high» box holds
 * less than its «low» box, the high box is marked wrong with `message` (the server's own words), so a range the server
 * would refuse never costs what was typed. <FieldMessages> in the same form writes it under the box.
 *
 * `pairs`: [low, high] name prefixes. Boxes pair up when the rest of their names match: `labor_min` / `labor_max`, or a
 * table row's `min_<id>` / `max_<id>`. Put it anywhere inside the <form>. An empty or unreadable box is not compared
 * (its own `pattern` speaks for it).
 */
export default function RangeCheck({ pairs, message }: { pairs: readonly (readonly [string, string])[]; message: string }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    const box = (name: string) => {
      const el = form.elements.namedItem(name)
      return el instanceof HTMLInputElement ? el : null
    }

    const check = (low: HTMLInputElement, high: HTMLInputElement) => {
      const a = parseDecimal(low.value)
      const b = parseDecimal(high.value)
      const wrong = a !== null && b !== null && b < a
      const was = high.validity.customError
      high.setCustomValidity(wrong ? message : '')
      // put right: tell <FieldMessages> so the line under the box goes
      if (was && !wrong) high.dispatchEvent(new Event('change', { bubbles: true }))
    }

    /** the pair a box belongs to, if any */
    const pairOf = (name: string) => {
      for (const [lo, hi] of pairs) {
        if (name.startsWith(lo)) {
          const low = box(name)
          const high = box(hi + name.slice(lo.length))
          if (low && high) return [low, high] as const
        }
        if (name.startsWith(hi)) {
          const low = box(lo + name.slice(hi.length))
          const high = box(name)
          if (low && high) return [low, high] as const
        }
      }
      return null
    }

    const onInput = (event: Event) => {
      const field = event.target
      if (!(field instanceof HTMLInputElement) || !field.name) return
      const pair = pairOf(field.name)
      if (pair) check(...pair)
    }

    // the ranges already saved: a wrong one is flagged before the first save, not after
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement) || !el.name) continue
      if (!pairs.some(([lo]) => el.name.startsWith(lo))) continue
      const pair = pairOf(el.name)
      if (pair) check(...pair)
    }

    form.addEventListener('input', onInput)
    return () => form.removeEventListener('input', onInput)
  }, [pairs, message])

  return <span ref={ref} hidden />
}
