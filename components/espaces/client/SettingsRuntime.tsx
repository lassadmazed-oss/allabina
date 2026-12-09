'use client'

import { useEffect } from 'react'
import { codeDigits, paintAfterTyping } from '@/lib/typing'

/**
 * The few moves of «الإعدادات» (page.tsx next door), on top of plain forms that work without it:
 *  - one row open at a time, and the row an address names (#phone…) opens;
 *  - the eye shows a password; the meter and the rules are the sign-up's (components/ds/auth/AuthRuntime.tsx: 8 characters,
 *    a digit, a letter; 4 bars);
 *  - «عاود اكتبها» must match, said by the browser before the form goes;
 *  - the code box keeps digits only and sends itself at 6;
 *  - «احذف حسابي» waits for «فهمت».
 */
const strength = (p: string): number => {
  if (!p) return 0
  let s = 0
  if (p.length >= 8) s++
  if (/\d/.test(p) && /[^\d\s]/.test(p)) s++
  if ((/[A-Z]/.test(p) && /[a-z]/.test(p)) || /[^\w\s؀-ۿ]/.test(p)) s++
  if (p.length >= 12) s++
  return Math.max(1, s)
}
const RULES: Record<string, (p: string) => boolean> = { len: (p) => p.length >= 8, num: (p) => /\d/.test(p), abc: (p) => /[^\d\s]/.test(p) }

export default function SettingsRuntime({ mismatch }: { mismatch: string }) {
  useEffect(() => {
    const root = document.getElementById('cst')
    if (!root) return
    const ac = new AbortController()
    const on = { signal: ac.signal }
    const rows = [...root.querySelectorAll<HTMLDetailsElement>('details.cst-row')]

    rows.forEach((d) =>
      d.addEventListener(
        'toggle',
        () => {
          if (d.open) rows.forEach((o) => o !== d && (o.open = false))
        },
        on
      )
    )
    // on desktop the four cards stay open (client-settings.css): a click on a card's title must not fold it
    const wide = matchMedia('(min-width: 1024px)')
    rows.forEach((d) =>
      d.querySelector('summary')?.addEventListener(
        'click',
        (e) => {
          if (wide.matches) e.preventDefault()
        },
        on
      )
    )
    const openFromHash = () => {
      const d = rows.find((r) => `#${r.id}` === location.hash)
      if (d && !d.open) d.open = true
    }
    openFromHash()
    window.addEventListener('hashchange', openFromHash, on)

    root.querySelectorAll<HTMLButtonElement>('[data-eye]').forEach((b) =>
      b.addEventListener(
        'click',
        () => {
          const inp = b.parentElement?.querySelector('input')
          if (!inp) return
          const show = inp.type === 'password'
          inp.type = show ? 'text' : 'password'
          b.setAttribute('aria-pressed', String(show))
        },
        on
      )
    )

    root.querySelectorAll<HTMLInputElement>('[data-strength]').forEach((inp) => {
      const f = inp.closest('.cst-f')
      const bars = f?.querySelector<HTMLElement>('.cst-bars')
      const paint = () => {
        if (bars) bars.dataset.s = String(strength(inp.value))
        f?.querySelectorAll<HTMLElement>('[data-rule]').forEach((li) => li.classList.toggle('is-ok', RULES[li.dataset.rule ?? '']?.(inp.value) ?? false))
      }
      inp.addEventListener('input', paint, on)
      paint()
    })

    root.querySelectorAll<HTMLInputElement>('[data-same]').forEach((inp) => {
      const first = document.getElementById(inp.dataset.same ?? '') as HTMLInputElement | null
      const check = () => inp.setCustomValidity(first && inp.value && inp.value !== first.value ? mismatch : '')
      inp.addEventListener('input', check, on)
      first?.addEventListener('input', check, on)
    })

    // the code (owner 08/12/2026): Arabic digits («٤٨٢٩١٥») count, any speed, and never rewritten mid-composition (lib/typing.ts)
    root.querySelectorAll<HTMLInputElement>('[data-code]').forEach((inp) => {
      // the length comes from data-code, not maxLength: a pasted «482 915» (7 characters) must reach codeDigits whole
      const n = Number(inp.dataset.code) || 6
      let sent = ''
      paintAfterTyping(
        inp,
        () => {
          const digits = codeDigits(inp.value, n)
          if (digits !== inp.value) inp.value = digits
          // once per full code: leaving the field after it went must not send it twice
          if (digits.length === n && digits !== sent) {
            sent = digits
            inp.form?.requestSubmit()
          }
        },
        on
      )
    })

    root.querySelectorAll<HTMLInputElement>('[data-arm]').forEach((box) => {
      const go = document.getElementById(box.dataset.arm ?? '') as HTMLButtonElement | null
      const arm = () => go && (go.disabled = !box.checked)
      box.addEventListener('change', arm, on)
      arm()
    })

    return () => ac.abort()
  }, [mismatch])
  return null
}
