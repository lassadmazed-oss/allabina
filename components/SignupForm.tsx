'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { supplierSignupAction, type SignupState } from '@/lib/actions/auth'
import { Banner, Field, btnPrimary } from '@/components/ui'
import Turnstile from '@/components/Turnstile'
import BranchFields, { type BranchWords } from '@/components/BranchFields'
import type { BranchDraft } from '@/lib/branch-drafts'
import { tradeHasBranches } from '@/lib/partners'

/**
 * «سجّل شركتك» للزائر — بالرقم وكلمة السرّ (الحساب الواحد، الدفعة الثانية، 26/11/2026: «jsut egester it with his
 * number»). الرقم هو الحساب: بيه يدخل لفضاء الشركة ولفضاء الحريف. الإيميل اختياري، معلومة على الشركة.
 */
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
  loginHref,
  branchWords,
}: {
  locale: string
  labels: {
    company: string
    contact: string
    email: string
    phone: string
    phoneHint: string
    governorate: string
    password: string
    passwordHint: string
    password2: string
    optional: string
    submit: string
    trade: string
    category: string
    phoneKnownLogin: string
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
  prefill?: { company: string; contact: string; email: string; phone: string; governorate: string; branches?: BranchDraft[] }
  /** رقم عندو حساب: يدخل بيه ويرجع لهذه الاستمارة وهو داخل */
  loginHref: string
  /** «عندك شي مقرّ آخر؟» (04/12/2026) */
  branchWords: BranchWords
}) {
  const [state, action, pending] = useActionState<SignupState, FormData>(supplierSignupAction, {})
  const v: Partial<NonNullable<SignupState['values']>> | undefined = state.values ?? prefill
  const [kind, setKind] = useState(v?.trade ?? defaultTrade)
  // القوائم ترجع بما اختارو بعد غلطة: تتعاود تتركّب بالقيم اللي رجعت (الفورم يتفرّغ وحدو بعد كلّ بعثة)
  const again = JSON.stringify(state.values ?? {})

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
      {state.error === 'phone_known' && (
        <Link id="su-login" href={loginHref} className="-mt-2 text-sm font-semibold text-brand underline underline-offset-4">
          {labels.phoneKnownLogin}
        </Link>
      )}
      <Field label={labels.company}>
        <input id="su-company" name="company" required defaultValue={v?.company ?? ''} className="ui-input" />
      </Field>
      <Field label={labels.trade}>
        <select id="su-trade" name="trade" required value={kind} onChange={(e) => setKind(e.target.value)} className="ui-input">
          {trades.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </select>
      </Field>
      {kind === 'fournisseur' && (
        <Field label={labels.category}>
          <select key={again} id="su-category" name="category" required defaultValue={v?.category ?? defaultCategory} className="ui-input">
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
        <input id="su-contact" name="contact" required autoComplete="name" defaultValue={v?.contact ?? ''} className="ui-input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {/* الرقم هو الحساب: بيه يدخل (الحساب الواحد) */}
        <Field label={labels.phone} hint={labels.phoneHint}>
          <input id="su-phone" name="phone" type="tel" dir="ltr" required autoComplete="username" inputMode="tel" defaultValue={v?.phone ?? ''} className="ui-input" />
        </Field>
        <Field label={labels.governorate} optional={labels.optional}>
          <select key={again} id="su-gov" name="governorate" defaultValue={v?.governorate ?? ''} className="ui-input">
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
        <input id="su-email" name="email" type="email" dir="ltr" maxLength={254} autoComplete="email" defaultValue={v?.email ?? ''} className="ui-input" />
      </Field>
      {/* الفروع للشركات والبنوك برك (04/12/2026) */}
      {tradeHasBranches(kind) && <BranchFields key={again} governorates={governorates} initial={v?.branches ?? []} w={branchWords} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={labels.password} hint={labels.passwordHint}>
          <input id="su-password" name="password" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
        <Field label={labels.password2}>
          <input id="su-password2" name="password2" type="password" dir="ltr" required minLength={8} autoComplete="new-password" className="ui-input" />
        </Field>
      </div>
      <button type="submit" disabled={pending} className={btnPrimary}>
        {labels.submit}
      </button>
      <Turnstile />
    </form>
  )
}
