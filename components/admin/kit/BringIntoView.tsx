'use client'

import { useEffect } from 'react'

/**
 * Brings a place into view when the page opens: render it only on the return that needs it (a refusal sent back to a
 * fold far down the page). A server action's redirect loses its `#anchor` (see KeepFold), so neither the browser nor
 * <Fit> would scroll there (manager 09/12, settings sweep B: the refused new account sat 4400 px down).
 *
 * It waits for <Fit> to give its box a height (its effect runs after this one), then scrolls the box and the page.
 */
export default function BringIntoView({ id }: { id: string }) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
    }, 150)
    return () => window.clearTimeout(timer)
  }, [id])
  return null
}
