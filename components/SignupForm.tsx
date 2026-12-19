'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { supplierSignupAction, type SignupState } from '@/lib/actions/auth'
import Turnstile from '@/components/Turnstile'
import BranchFields, { type BranchWords } from '@/components/BranchFields'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { AxErr, AxOk, GovField, PassField } from '@/components/ds/auth/fields'
import { Ic3d, pick } from '@/components/ds/light'
import type { BranchDraft } from '@/lib/branch-drafts'
import { tradeHasBranches } from '@/lib/partners'

/**
 * «سجّل شركتك» للزائر — بالرقم وكلمة السرّ (الحساب الواحد، الدفعة الثانية، 26/11/2026: «jsut egester it with his
 * number»). الرقم هو الحساب: بيه يدخل لفضاء الشركة ولفضاء الحريف. الإيميل اختياري، معلومة على الشركة.
 *
 * في لغة connexion.html وinscription.html (07/12/2026): نفس الخانات والأسماء والفعل (supplierSignupAction) بحدودو،
 * الخانة المخبّية وTurnstile — النوع والصنف والولاية بـ«الاختيار» متاع التصميم، وكلمة السرّ بقوّتها.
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
  branchLater = null,
  trial = null,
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
  /** no pack at this sign-up: the main place only, and this line says which packs take branches (10/12/2026) */
  branchLater?: string | null
  /** «جرّب 3 شهور ببلاش» (19/12/2026): came from the trial button — the sign-up asks for the trial, and this line says so */
  trial?: { code: string; line: string } | null
}) {
  const [state, action] = useActionState<SignupState, FormData>(supplierSignupAction, {})
  const v: Partial<NonNullable<SignupState['values']>> | undefined = state.values ?? prefill
  const [kind, setKind] = useState(v?.trade ?? defaultTrade)
  // القوائم ترجع بما اختارو بعد غلطة: الخانة الكلّ (والزرّ متاع «الاختيار» معاها) تتعاود تتركّب بالقيم اللي رجعت
  const again = JSON.stringify(state.values ?? {})
  const fr = locale === 'fr'
  const L = pick(fr ? 'fr' : 'ar')
  const optional = <small className="ax-opt">({labels.optional})</small>

  return (
    <form id="su-form" className="ax-form" data-form="company" action={action}>
      <input type="hidden" name="locale" value={locale} />
      {invitation && <input type="hidden" name="invitation" value={invitation} />}
      {trial && <input type="hidden" name="pack_code" value={trial.code} />}
      {trial && (
        <p id="su-trial" className="ax-alert ax-alert--ok">
          {trial.line}
        </p>
      )}
      {/* خانة لا يراها الناس: من ملأها روبوت (السبام، 24/11/2026) */}
      <div aria-hidden="true" hidden>
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && (
        <p id="su-error" className="ax-alert ax-alert--bad" role="alert">
          {errors[state.error] ?? errors.generic}
          {state.error === 'phone_known' && (
            <>
              {' '}
              <Link id="su-login" href={loginHref}>
                {labels.phoneKnownLogin}
              </Link>
            </>
          )}
        </p>
      )}
      <div className="ax-f">
        <label className="ax-l" htmlFor="su-company">
          {labels.company}
        </label>
        <div className="ax-box">
          <span className="ax-ic">
            <Ic3d name="shop" size={24} eager />
          </span>
          <input className="ax-in" id="su-company" name="company" required minLength={2} maxLength={120} autoComplete="organization" defaultValue={v?.company ?? ''} data-autofocus aria-describedby="su-company-err" />
          <AxOk />
        </div>
        <AxErr id="su-company-err" />
      </div>
      {/* النوع والصنف: «الاختيار» متاع التصميم — الصنف يتزاد ويتنحّى مع النوع، والقائمة تلقاه وحدها */}
      <div className="ax-two" data-picker>
        <div className="ax-f">
          <label className="ax-l" htmlFor="su-trade">
            {labels.trade}
          </label>
          <div className="ax-box fld">
            <span className="ax-ic">
              <Ic3d name="handshake" size={24} eager />
            </span>
            <select className="ax-in ax-sel" id="su-trade" name="trade" required value={kind} onChange={(e) => setKind(e.target.value)} data-pk-title={labels.trade} aria-describedby="su-trade-err">
              {trades.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>
          <AxErr id="su-trade-err" />
        </div>
        {kind === 'fournisseur' && (
          <div key={again} className="ax-f">
            <label className="ax-l" htmlFor="su-category">
              {labels.category}
            </label>
            <div className="ax-box fld">
              <span className="ax-ic">
                <Ic3d name="toolbox" size={24} eager />
              </span>
              <select className="ax-in ax-sel" id="su-category" name="category" required defaultValue={v?.category ?? defaultCategory} data-pk-title={labels.category} aria-describedby="su-category-err">
                <option value="">{L('اختار…', 'Choisir…')}</option>
                {categories.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
            <AxErr id="su-category-err" />
          </div>
        )}
      </div>
      <div className="ax-f">
        <label className="ax-l" htmlFor="su-contact">
          {labels.contact}
        </label>
        <div className="ax-box">
          <span className="ax-ic">
            <Ic3d name="avatar" size={24} eager />
          </span>
          <input className="ax-in" id="su-contact" name="contact" required minLength={2} maxLength={80} autoComplete="name" defaultValue={v?.contact ?? ''} data-namein aria-describedby="su-contact-err" />
          <AxOk />
        </div>
        <AxErr id="su-contact-err" />
      </div>
      {/* الرقم هو الحساب: بيه يدخل (الحساب الواحد) */}
      <div className="ax-f">
        <label className="ax-l" htmlFor="su-phone">
          {labels.phone}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-cc">
            <svg aria-hidden="true">
              <use href="#i-tn" />
            </svg>
            +216
          </span>
          <input id="su-phone" name="phone" type="tel" dir="ltr" required className="ax-in ax-tel" inputMode="numeric" autoComplete="username" placeholder="20 123 456" defaultValue={v?.phone ?? ''} data-tel aria-describedby="su-phone-err su-phone-hint" />
          <AxOk />
        </div>
        <p className="ax-hint" id="su-phone-hint">
          {labels.phoneHint}
        </p>
        <AxErr id="su-phone-err" />
      </div>
      {/* الولاية اختيارية هنا (كيما قبل): «الاختيار» متاع التصميم، وتتبعث فارغة كي ما يختارش */}
      <div data-picker>
        <GovField
          key={again}
          id="su-gov"
          name="governorate"
          label={
            <>
              {labels.governorate} {optional}
            </>
          }
          title={labels.governorate}
          icon={<Ic3d name="pin" size={24} eager />}
          governorates={governorates}
          defaultValue={v?.governorate ?? ''}
          required={false}
        />
      </div>
      <div className="ax-f">
        <label className="ax-l" htmlFor="su-email">
          {labels.email}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-ic">
            <Ic3d name="mail" size={24} />
          </span>
          <input id="su-email" name="email" type="email" dir="ltr" required maxLength={254} className="ax-in" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nom@exemple.com" defaultValue={v?.email ?? ''} data-mail aria-describedby="su-email-err" />
          <AxOk />
        </div>
        <AxErr id="su-email-err" />
      </div>
      {/* الفروع للشركات والبنوك برك (04/12/2026) */}
      {tradeHasBranches(kind) && <BranchFields key={again} governorates={governorates} initial={v?.branches ?? []} w={branchWords} max={0} closed={branchLater} />}
      <PassField id="su-password" label={labels.password} icon={<Ic3d name="key" size={24} />} fr={fr} strength />
      <PassField id="su-password2" name="password2" label={labels.password2} icon={<Ic3d name="key" size={24} />} fr={fr} />
      <AxSubmit id="su-submit" label={labels.submit} kind="signup" />
      <Turnstile />
    </form>
  )
}
