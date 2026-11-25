'use client'

import { useActionState, useState } from 'react'
import { supplierSignupAction, type SignupState } from '@/lib/actions/auth'
import { Banner, Field, btnPrimary, inputCls } from '@/components/ui'
import Turnstile from '@/components/Turnstile'

export default function SignupForm({
  locale,
  labels,
  errors,
  governorates,
  trades,
  defaultTrade = 'fournisseur',
  categories,
  defaultCategory = '',
  invitation,
  prefill,
}: {
  locale: string
  labels: {
    company: string
    contact: string
    email: string
    phone: string
    governorate: string
    password: string
    passwordHint: string
    optional: string
    submit: string
    trade: string
    category: string
  }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
  /** نوع الحساب، لا المهنة (24/11/2026، «نحي المهنة، خلي كاين مزود»): مزوّد، معماري، معماري داخلي، بنك */
  trades: { code: string; name: string }[]
  /** النوع المقترح: من جاء من باكات المعماريين يجد «معماري» مختار */
  defaultTrade?: string
  /** أصناف المزوّد (24/11/2026، «يختارو هو»): تبان كان كي يكون النوع «مزوّد» */
  categories: { code: string; name: string }[]
  defaultCategory?: string
  /** رابط الدعوة (الـCRM، 25/11/2026): التسجيل يربط الحساب ببطاقة الجهة */
  invitation?: string
  /** معطيات البطاقة اللي جات منها الدعوة: يبدّلها هو كي يحبّ */
  prefill?: { company: string; contact: string; email: string; phone: string; governorate: string }
}) {
  const [state, action, pending] = useActionState<SignupState, FormData>(supplierSignupAction, {})
  const v: Partial<NonNullable<SignupState['values']>> | undefined = state.values ?? prefill
  const [kind, setKind] = useState(v?.trade ?? defaultTrade)

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {invitation && <input type="hidden" name="invitation" value={invitation} />}
      {/* خانة لا يراها الناس: من ملأها روبوت (السبام، 24/11/2026) */}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <Field label={labels.company}>
        <input id="su-company" name="company" required defaultValue={v?.company ?? ''} className={inputCls} />
      </Field>
      <Field label={labels.trade}>
        <select id="su-trade" name="trade" required value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
          {trades.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </select>
      </Field>
      {kind === 'fournisseur' && (
        <Field label={labels.category}>
          <select id="su-category" name="category" required defaultValue={v?.category ?? defaultCategory} className={inputCls}>
            <option value="">—</option>
            {categories.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={labels.contact}>
        <input id="su-contact" name="contact" required autoComplete="name" defaultValue={v?.contact ?? ''} className={inputCls} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.phone} optional={labels.optional}>
          <input id="su-phone" name="phone" type="tel" dir="ltr" autoComplete="tel" defaultValue={v?.phone ?? ''} className={inputCls} />
        </Field>
        <Field label={labels.governorate} optional={labels.optional}>
          <select id="su-gov" name="governorate" defaultValue={v?.governorate ?? ''} className={inputCls}>
            <option value="">—</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={labels.email}>
        <input id="su-email" name="email" type="email" dir="ltr" required autoComplete="username" defaultValue={v?.email ?? ''} className={inputCls} />
      </Field>
      <Field label={labels.password} hint={labels.passwordHint}>
        <input id="su-password" name="password" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className={inputCls} />
      </Field>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
      <Turnstile />
    </form>
  )
}
