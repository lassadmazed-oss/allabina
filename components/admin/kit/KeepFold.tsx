'use client'

import { useEffect } from 'react'

/**
 * The fold a form was saved from opens again (sweep of 09/12/2026, admin compact): the settings forms sit in folds
 * (`details.ak-fold`), and their actions come back to `?ok=saved#h-rates`… but a server action's redirect loses its
 * `#anchor`, and the page with the new `?ok=` / `?err=` is drawn afresh: every fold came back closed, the message on top
 * and the form the person just saved (or got wrong) hidden behind its line.
 *
 * On submit: the place of the fold the button sits in (and of a fold inside it with an id, «#l-stage-3») is kept in the
 * tab (`sessionStorage`, this address only). The page that comes back with `ok` or `err` opens them again, once.
 * Nothing else: no data, no scroll (the message stays in view at the top).
 */
const KEY = 'ak-fold:'

type Kept = { i: number; inner: string | null }

export default function KeepFold() {
  useEffect(() => {
    const key = KEY + window.location.pathname
    const folds = () => [...document.querySelectorAll<HTMLDetailsElement>('main details.ak-fold')]
    try {
      const raw = window.sessionStorage.getItem(key)
      window.sessionStorage.removeItem(key)
      const q = new URLSearchParams(window.location.search)
      if (raw && (q.has('ok') || q.has('err'))) {
        const kept = JSON.parse(raw) as Kept
        const fold = folds()[kept.i]
        if (fold) fold.open = true
        const inner = kept.inner ? document.getElementById(kept.inner) : null
        if (inner instanceof HTMLDetailsElement) inner.open = true
      }
    } catch {}

    const onSubmit = (e: SubmitEvent) => {
      const from = (e.submitter ?? e.target) as Element | null
      const fold = from?.closest('details.ak-fold')
      if (!fold) return
      const inner = from?.closest('details[id]')
      const kept: Kept = { i: folds().indexOf(fold as HTMLDetailsElement), inner: inner && inner !== fold && fold.contains(inner) ? inner.id : null }
      try {
        window.sessionStorage.setItem(key, JSON.stringify(kept))
      } catch {}
    }
    document.addEventListener('submit', onSubmit, true)
    return () => document.removeEventListener('submit', onSubmit, true)
  }, [])
  return null
}
