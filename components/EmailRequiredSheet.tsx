'use client'

import '@/styles/v4/email-required.css'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useState } from 'react'
import { savePersonEmailAction, type PersonEmailState } from '@/lib/actions/person-email'
import { cleanEmail, emailProblem, emailSuggestion, type EmailProblem } from '@/lib/email-check'
import type { Locale } from '@/lib/i18n'
import { emailRequiredText } from '@/lib/i18n/v4/email-required'

/**
 * «أكمل إيميلك» (owner 10/12/2026: «for the ones that don't have it, a FORCED popup to fill the email, cannot get past
 * it; once filled, never show it again»). The layouts of the client and partner spaces mount it only when the person has
 * no e-mail on any of his files (lib/person-email.ts). A modal dialog: the page behind is inert, Esc does nothing, and if
 * the browser closes it anyway it opens again. Saved → the page reloads from the server, without it.
 */
export default function EmailRequiredSheet({ locale, initial = '' }: { locale: Locale; initial?: string }) {
  const w = emailRequiredText(locale)
  const router = useRouter()
  const ref = useRef<HTMLDialogElement>(null)
  const done = useRef(false)
  const [state, action, pending] = useActionState<PersonEmailState, FormData>(savePersonEmailAction, {})
  const [value, setValue] = useState(initial)
  const [local, setLocal] = useState<EmailProblem | null>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  useEffect(() => {
    if (!state.ok) return
    done.current = true
    ref.current?.close()
    router.refresh()
  }, [state.ok, router])

  const clean = cleanEmail(value)
  const hint = emailSuggestion(clean)
  const problem = local ?? (state.error && state.email === clean ? state.error : null)
  const message = hint ? null : problem === 'email_required' ? w.required : problem === 'email_invalid' ? w.invalid : problem === 'generic' ? w.generic : null

  // checked BEFORE any submit: a refused tap fires none. Every submit of a form with a server action locks it for
  // components/NavProgress.tsx (1.5 s when nothing is sent), so a refused submit made the next good tap vanish
  // (QA 10/12/2026: «Oui, celui-ci» then «Enregistrer» within a second did nothing). Only a good e-mail submits.
  const save = () => {
    const form = ref.current?.querySelector('form')
    if (!form) return
    const p = emailProblem(cleanEmail(new FormData(form).get('email')))
    setLocal(p)
    if (p) return ref.current?.querySelector<HTMLInputElement>('#er-email')?.focus()
    form.requestSubmit()
  }

  return (
    <dialog
      ref={ref}
      id="email-required"
      className="er-sheet"
      aria-labelledby="er-title"
      onCancel={(e) => e.preventDefault()}
      onClose={() => {
        if (!done.current) ref.current?.showModal()
      }}
    >
      <form action={action} className="er-card" noValidate>
        <input type="hidden" name="locale" value={locale} />
        {/* eslint-disable-next-line @next/next/no-img-element -- the design's 3D icon */}
        <img className="er-ic" src="/ds/icons/ai/mail-128.webp" width={56} height={56} alt="" />
        <h2 id="er-title">{w.title}</h2>
        <p className="er-lede">{w.lede}</p>
        <label className="es-field" htmlFor="er-email">
          <span>{w.label}</span>
          <input
            id="er-email"
            name="email"
            type="email"
            dir="ltr"
            required
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            placeholder="nom@exemple.com"
            className="es-input"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setLocal(null)
            }}
            onKeyDown={(e) => {
              // Entrée: the same check as the button, never a refused submit
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              save()
            }}
            aria-invalid={message ? true : undefined}
            aria-describedby="er-msg"
          />
        </label>
        <div id="er-msg" aria-live="polite">
          {hint ? (
            <p className="er-typo">
              {/* the address stays left to right inside an Arabic sentence (LRI … PDI) */}
              <span>{w.typo(`\u2066${hint}\u2069`)}</span>
              <button type="button" id="er-use" onClick={() => (setValue(hint), setLocal(null))}>
                {w.useIt}
              </button>
            </p>
          ) : message ? (
            <p className="er-err" role="alert">
              {message}
            </p>
          ) : null}
        </div>
        <button id="er-save" type="button" onClick={save} className="es-btn es-btn-ink er-go" disabled={pending}>
          {pending ? w.saving : w.submit}
        </button>
        <small className="er-shared">{w.shared}</small>
      </form>
    </dialog>
  )
}
