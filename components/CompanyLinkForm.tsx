'use client'

import { useActionState, useState } from 'react'
import { linkCompanyAction, type CompanyLinkState } from '@/lib/actions/company-link'
import { Banner, Field, btnPrimary } from '@/components/ui'

/**
 * «سجّل شركتك» وهو داخل بحسابو (الحساب الواحد، 26/11/2026): معطيات الشركة برك — لا إيميل دخول ولا كلمة سرّ.
 * الشركة تتربط بالحساب اللي هو داخل بيه. الاسم والتليفون يجيو من حسابو، ويبدّلهم كي يحبّ.
 */
export default function CompanyLinkForm({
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
    optional: string
    submit: string
    trade: string
    category: string
  }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
  trades: { code: string; name: string }[]
  defaultTrade?: string
  categories: { code: string; name: string }[]
  defaultCategory?: string
  invitation?: string
  prefill: { company: string; contact: string; email: string; phone: string; governorate: string }
}) {
  const [state, action, pending] = useActionState<CompanyLinkState, FormData>(linkCompanyAction, {})
  const v: Partial<NonNullable<CompanyLinkState['values']>> = state.values ?? prefill
  const [kind, setKind] = useState(v.trade ?? defaultTrade)

  return (
    <form id="company-link" action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {invitation && <input type="hidden" name="invitation" value={invitation} />}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <Field label={labels.company}>
        <input id="cl-company" name="company" required autoComplete="organization" defaultValue={v.company ?? ''} className="ui-input" />
      </Field>
      <Field label={labels.trade}>
        <select id="cl-trade" name="trade" required value={kind} onChange={(e) => setKind(e.target.value)} className="ui-input">
          {trades.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </select>
      </Field>
      {kind === 'fournisseur' && (
        <Field label={labels.category}>
          <select id="cl-category" name="category" required defaultValue={v.category ?? defaultCategory} className="ui-input">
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
        <input id="cl-contact" name="contact" required autoComplete="name" defaultValue={v.contact ?? ''} className="ui-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.phone} optional={labels.optional}>
          <input id="cl-phone" name="phone" type="tel" dir="ltr" autoComplete="tel" defaultValue={v.phone ?? ''} className="ui-input" />
        </Field>
        <Field label={labels.governorate} optional={labels.optional}>
          <select id="cl-gov" name="governorate" defaultValue={v.governorate ?? ''} className="ui-input">
            <option value="">—</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={labels.email} optional={labels.optional}>
        <input id="cl-email" name="email" type="email" dir="ltr" autoComplete="email" defaultValue={v.email ?? ''} className="ui-input" />
      </Field>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
    </form>
  )
}
