'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import Turnstile from '@/components/Turnstile'
import { BotField } from '@/components/ds/auth/fields'
import { Ico } from '@/components/ds/light'
import { askCallAction } from '@/lib/actions/consultation'
import { companyWhatsappHref } from '@/lib/company'
import type { Locale } from '@/lib/i18n'
import { CALL_ME_TEXTS, type CallMeTexts } from '@/lib/i18n/call-me'
import { telDigits } from '@/lib/typing'

/** بعث رقمو في الزيارة هذي: من آخر سؤال للنتيجة ما نعاودوش نسألوه. في الذاكرة برك، يموت مع النافذة */
let told = false

/**
 * «كلّموني» تحت السوم (سيف 28/12/2026). الإحصائيات قالت: الناس يشوفو السوم ويخرجو، وحتّى حدّ ما يحلّ حساب. هنا اسم ورقم
 * برك، وفي مكانو: لا صفحة جديدة، لا حساب، لا كود. وبحذاه واتساب.
 * بلايصو زوز: تحت السوم في آخر سؤال متاع المحاكي (في التليفون التقدير يبان كامل غادي)، وفي صفحة التقدير.
 * `query`: الأجوبة؛ الخادم يعاود يحسب منها. `waText`: ميساج واتساب حاضر.
 */
export default function CallMe({ locale, query, waText }: { locale: Locale; query: string; waText?: string }) {
  const x = CALL_ME_TEXTS[locale]
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(told)
  const [error, setError] = useState<keyof CallMeTexts['errors'] | null>(null)
  const [busy, start] = useTransition()
  const form = useRef<HTMLFormElement>(null)

  // على الحاسوب التقدير يتزلق في إطارو: الخانات تتحلّ وزرّ البعث يبان معاهم
  useEffect(() => {
    if (open) form.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  const fail = (code: keyof CallMeTexts['errors']) => {
    setError(code)
    if (code === 'name' || code === 'phone') form.current?.querySelector<HTMLInputElement>(code === 'name' ? '[name="full_name"]' : '[name="phone"]')?.focus()
  }
  const send = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    if (String(data.get('full_name') ?? '').trim().length < 2) return fail('name')
    if (telDigits(String(data.get('phone') ?? '')).length !== 8) return fail('phone')
    setError(null)
    start(async () => {
      try {
        const answer = await askCallAction(data)
        if (!answer.ok) return fail(answer.error)
        told = true
        setDone(true)
      } catch {
        fail('generic')
      }
    })
  }

  if (done)
    return (
      <section className="cm cm--done" id="call-me" role="status">
        <Ico id="check" className="i" />
        <p>
          <b>{x.doneTitle}</b>
          <span>{x.doneText}</span>
        </p>
      </section>
    )

  return (
    <section className={`cm${open ? ' is-open' : ''}`} id="call-me" aria-labelledby="call-me-h">
      <h3 id="call-me-h">{x.title}</h3>
      <p className="cm-lead">{x.lead}</p>
      {!open && (
        <div className="cm-acts">
          <button type="button" className="cm-go" id="call-me-open" onClick={() => setOpen(true)}>
            <Ico id="phone" className="i" />
            {x.call}
          </button>
          <a className="cm-wa" id="call-me-whatsapp" href={companyWhatsappHref(waText || x.waHello)} target="_blank" rel="noopener noreferrer">
            <Ico id="chat" className="i" />
            {x.whatsapp}
          </a>
        </div>
      )}
      {open && (
        <form ref={form} className="cm-form" onSubmit={send} noValidate>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="q" value={query} />
          <label>
            <span>{x.name}</span>
            <input name="full_name" autoComplete="name" placeholder={x.namePh} maxLength={120} autoFocus aria-invalid={error === 'name' || undefined} aria-describedby={error ? 'call-me-err' : undefined} />
          </label>
          <label>
            <span>{x.phone}</span>
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="20 123 456" maxLength={20} aria-invalid={error === 'phone' || undefined} aria-describedby={error ? 'call-me-err' : undefined} />
          </label>
          <BotField />
          <Turnstile />
          <p className="cm-err" id="call-me-err" role="alert">
            {error ? x.errors[error] : ''}
          </p>
          <button type="submit" className="cm-go" id="call-me-send" disabled={busy}>
            <Ico id="phone" className="i" />
            {busy ? x.sending : x.send}
          </button>
          <p className="cm-note">{x.privacy}</p>
        </form>
      )}
    </section>
  )
}
