'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import { emailSuggestion } from '@/lib/email-check'
import { linkCompanyAction, type CompanyLinkState } from '@/lib/actions/company-link'
import { MAX_BATCH_BYTES, shrink } from '@/lib/photo-shrink'
import BranchFields, { type BranchWords } from '@/components/BranchFields'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { AxErr, AxOk } from '@/components/ds/auth/fields'
import { Ic3d, pick } from '@/components/ds/light'
import type { BranchDraft } from '@/lib/branch-drafts'
import { tradeHasBranches } from '@/lib/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { OWN_SIZE_ATTRIBUTE } from '@/components/UploadLimit'

export type WizardPack = {
  code: string
  featured: boolean
  periods: ('month' | 'year')[]
  /** اسم الباك بلغة الصفحة */
  name: string
  /** الثمن (PackPrice) */
  price: ReactNode
  /** شنوّا يعطي، لكلّ نشاط يصلحلو (PackBenefits) — النشاط اللي ما يصلحلوش ما عندوش */
  perks: Record<string, ReactNode>
  /** the same on the yearly plan (10/12/2026): the year paid and the months on top, a branch more for the year */
  perksYear?: Record<string, ReactNode>
  /** its branches here (signupBranchCap), the ones it includes, and one more's monthly price as written («30 د.ت»), null = none billed */
  branchCap: number
  branchesIncluded: number
  branchPrice: string | null
  /** one more branch for the year («360 د.ت»), null = none billed */
  branchPriceYear?: string | null
}

type Step = 1 | 2 | 3
type Photo = { file: File; url: string }

/** غلطة من الخادم ← الخطوة اللي فيها الخانة */
const STEP_OF_ERROR: Record<string, Step> = { company_required: 2, your_name_required: 2, email_invalid: 2, branch_label: 3, file_type: 3, file_too_big: 3 }
const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'
/** الشعار يتبعث كيف ما هو كان صغير (PNG بخلفية شفّافة تقعد شفّافة)؛ وإلّا يتصغّر كيما الغلاف */
const LOGO_AS_IS_BYTES = 1_000_000
const OK_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** أيقونة كلّ نشاط (الاسم من القاموس) */
const KIND_ICON: Record<string, string> = { fournisseur: 'shop', architecte: 'compass', architecteinterieur: 'sofa', banque: 'coins' }

/**
 * «افتح شركتك» للّي داخل بحسابو — من جديد (صاحب المشروع، 07/12/2026: «this workflow is so dumb, look super ugly and
 * dont make any sense, infact its confusing»). قبل: خطوتين («الشركة» بالغلاف والشعار في الراس وعشرة خانات، ثمّ «الباك»
 * بقائمة طويلة لباك سومو ما تثبّتش) في صفحة بيضاء موش متاع التصميم.
 *
 * توّا، في إطار connexion.html (AuthShell) وبثلاث خطوات قصار، كلّ وحدة سؤال واحد:
 *   1. «شنوّة تخدم؟» — أربع بطاقات كبار (النشاط)؛ المزوّد يختار صنفو تحتها. النقرة تعدّي وحدها.
 *   2. «عرّفنا بشركتك» — الاسم، التليفون، الولاية. المسؤول (اسمك) والإيميل مطويين، يتحلّو كي يحبّ يبدّل.
 *   3. «هكّا تبان صفحتك» — معاينة صفحتو (الغلاف والشعار يتزادو عليها، اختياري)، الباك في سطر (شنوّا فيه مطوي)،
 *      «شنوّة يصير من بعد» في ثلاث كلمات، و«افتح شركتك».
 *
 * نفس الخانات ونفس الأسماء ونفس الفعل (linkCompanyAction) كيما قبل: الخطوات الكلّ في نفس النموذج (اللي موش قدّامو
 * يتخبّى برك)، والخادم يعاود يثبّت كلّ شيء. غلطة من الخادم ترجّعو للخطوة اللي فيها الخانة. ما يخلّص شيء هنا.
 */
export default function CompanyWizard({
  locale,
  labels,
  errors,
  governorates,
  kinds,
  defaultKind = '',
  categories,
  defaultCategory = '',
  invitation,
  prefill,
  myName,
  packs,
  defaultPack,
  defaultPeriod = 'month',
  launch,
  coverAllowed = true,
  branchWords,
  title,
  titleOffice,
  invitedFor,
}: {
  locale: string
  labels: {
    logo: string
    cover: string
    removePhoto: string
    preparing: string
    company: string
    myName: string
    category: string
    contact: string
    phone: string
    governorate: string
    email: string
    optional: string
    next: string
    back: string
    byMonth: string
    byYear: string
    noPacks: string
  }
  errors: Record<string, string>
  governorates: { code: string; name: string }[]
  kinds: { code: string; name: string }[]
  defaultKind?: string
  categories: { code: string; name: string }[]
  defaultCategory?: string
  invitation?: string
  prefill: { company: string; contact: string; email: string; phone: string; governorate: string; branches?: BranchDraft[] }
  myName: string
  packs: WizardPack[]
  /** the pack and the period chosen on /packs (10/12/2026): picked when they fit his activity */
  defaultPack?: string
  defaultPeriod?: 'month' | 'year'
  /** عرض الانطلاق (LaunchOfferCard)، ولا شيء كي يكون مسكّر */
  launch: ReactNode
  /** الغلاف صورة من أعمالو: يتخبّى كان صور «بلا باك» صفر */
  coverAllowed?: boolean
  /** «عندك شي مقرّ آخر؟» (04/12/2026) */
  branchWords: BranchWords
  /** the page title, here so it follows the activity: an architect opens his office (Saif 10/12/2026: «مكتبك») */
  title?: string
  titleOffice?: string
  invitedFor?: ReactNode
}) {
  const fr = locale === 'fr'
  const L = pick(fr ? 'fr' : 'ar')
  const [state, action] = useActionState<CompanyLinkState, FormData>(linkCompanyAction, {})
  const v = state.values ?? prefill
  const [step, setStep] = useState<Step>(1)
  const [kind, setKind] = useState(state.values?.trade ?? defaultKind)
  const [category, setCategory] = useState(state.values?.category ?? defaultCategory)
  const [company, setCompany] = useState(v.company ?? '')
  const [contact, setContact] = useState(v.contact ?? myName)
  const [gov, setGov] = useState(v.governorate ?? '')
  const [editContact, setEditContact] = useState(false)
  const [kindErr, setKindErr] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const steps = useRef<(HTMLFieldSetElement | null)[]>([])

  const fitting = packs.filter((p) => p.perks[kind] !== undefined)
  const preferred = fitting.find((p) => p.code === defaultPack) ?? fitting.find((p) => p.featured) ?? fitting[0]
  const [pack, setPack] = useState<string>(preferred?.code ?? '')
  // «من بعد» اختارها هو؟ تقعد؛ وإلّا الباك المقترح لنشاطو
  const laterPicked = useRef(false)
  const chosen = fitting.find((p) => p.code === pack)
  const [period, setPeriod] = useState<'month' | 'year'>(defaultPeriod)
  const periods = chosen?.periods ?? []
  const shownPeriod = periods.includes(period) ? period : (periods[0] ?? 'month')
  // the branches follow the pack chosen (owner via manager 10/12/2026: «sign-up follows the same rule as add an agency»):
  // asked under the pack, its price said before any is written; no pack, or one that takes none = the main place only
  const po = packOfferText(fr ? 'fr' : 'ar')
  const branchPacks = fitting.filter((p) => p.branchCap > 0).map((p) => p.name).join(' / ')
  const branchClosed = !branchPacks ? null : chosen ? po.signupClosed(chosen.name, branchPacks) : po.signupLater(branchPacks)
  const branchCost = (n: number): string | null => {
    const extra = chosen?.branchPrice ? Math.max(0, n - chosen.branchesIncluded) : 0
    return extra > 0 && chosen?.branchPrice ? po.branchesBilled(extra, chosen.branchPrice) : null
  }

  // نشاط آخر (ولّا أوّل نشاط): الباك المختار ما يصلحلوش؟ يرجع للمقترح
  useEffect(() => {
    if (pack === '' ? !laterPicked.current : !fitting.some((p) => p.code === pack)) setPack(preferred?.code ?? '')
  }, [kind]) // eslint-disable-line react-hooks/exhaustive-deps

  // غلطة من الخادم: يرجع للخطوة اللي فيها الخانة باش يصلّحها
  useEffect(() => {
    const to = state.error ? STEP_OF_ERROR[state.error] : undefined
    if (to) move(to)
    else if (state.error) box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  /** الغلطة تحت الخانة، بنفس شكل خانات الدخول (AuthRuntime يمسحها كي يكتب) */
  const bad = (el: HTMLElement, msg: string) => {
    const f = el.closest<HTMLElement>('.ax-f')
    const out = f?.querySelector<HTMLElement>('.ax-err > span')
    // a field without the login frame (the branches): the browser's own words
    if (!f || !out) return void (el as HTMLInputElement).reportValidity?.()
    out.textContent = msg
    el.setAttribute('aria-invalid', 'true')
    f.classList.remove('is-shake')
    void f.offsetWidth
    f.classList.add('is-bad', 'is-shake')
  }

  /** الخطوة اللي قدّامو صحيحة؟ الغلطة الأولى تتكتب تحت خانتها */
  const checkStep = (n: Step): boolean => {
    const set = steps.current[n - 1]
    if (!set) return true
    if (n === 1 && !kind) {
      setKindErr(true)
      requestAnimationFrame(() => set.querySelector<HTMLElement>('.cw-kind')?.focus())
      return false
    }
    const fields = [...set.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type=file]):not([type=hidden]), select')].filter((f) => !f.disabled && !f.closest('[hidden]'))
    for (const f of fields) {
      const value = f.value.trim()
      let msg = ''
      if (f.name === 'company' && value.length < 2) msg = office ? L('اكتب اسم المكتب.', 'Écrivez le nom du cabinet.') : L('اكتب اسم الشركة.', 'Écrivez le nom de l’entreprise.')
      else if (f.name === 'category' && !value) msg = L('اختار الصنف متاعك.', 'Choisissez votre catégorie.')
      else if (f.name === 'contact' && value.length < 2) msg = L('اكتب اسم المسؤول.', 'Écrivez le nom du responsable.')
      // required (owner 10/12/2026); «ali@gmial.com» → «ali@gmail.com ?»
      else if (f.name === 'email' && !value) msg = L('اكتب الإيميل متاعك.', 'Écrivez votre e-mail.')
      else if (f.name === 'email' && !OK_MAIL.test(value)) msg = L('الإيميل هذا موش صحيح، ثبّت فيه.', 'Cet e-mail n’est pas valide.')
      else if (f.name === 'email' && emailSuggestion(value.toLowerCase())) {
        const fix = emailSuggestion(value.toLowerCase())
        msg = L(`تقصد \u2066${fix}\u2069؟ ثبّت فيه.`, `Vouliez-vous dire ${fix} ?`)
      }
      else if (!f.checkValidity()) msg = f.validationMessage
      if (msg) {
        if (f.name === 'contact') setEditContact(true)
        bad(f, msg)
        requestAnimationFrame(() => f.focus())
        return false
      }
    }
    return true
  }

  function move(to: Step) {
    setStep(to)
    requestAnimationFrame(() => {
      const top = box.current?.getBoundingClientRect().top ?? 0
      if (top < 0) window.scrollTo({ top: Math.max(0, scrollY + top - 80), behavior: 'smooth' })
      steps.current[to - 1]?.querySelector<HTMLElement>('.cw-q')?.focus({ preventScroll: true })
    })
  }
  const go = (to: Step) => {
    if (to > step) for (let n = step; n < to; n++) if (!checkStep(n as Step)) return move(n as Step)
    move(to)
  }

  const pickKind = (code: string) => {
    setKind(code)
    setKindErr(false)
    // المزوّد يختار صنفو قبل؛ الباقين يعدّيو وحدهم
    if (code !== 'fournisseur') window.setTimeout(() => move(2), 220)
  }

  // الغلاف والشعار: يتصغّرو هنا، ويقعدو في الذاكرة حتّى البعث
  const [logo, setLogo] = useState<Photo | null>(null)
  const [cover, setCover] = useState<Photo | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const pickPhoto = async (which: 'logo' | 'cover', input: HTMLInputElement) => {
    const raw = input.files?.[0]
    input.value = ''
    if (!raw) return
    setPhotoError('')
    setPreparing(true)
    const file = which === 'logo' && raw.size <= LOGO_AS_IS_BYTES ? raw : await shrink(raw, which === 'logo' ? 800 : 1600, 0.8)
    setPreparing(false)
    const other = which === 'logo' ? cover : logo
    // الزوز في نفس الطلب، تحت سقف الاستضافة
    if (file.size + (other?.file.size ?? 0) > MAX_BATCH_BYTES) {
      setPhotoError(errors.file_too_big ?? errors.generic)
      return
    }
    const url = URL.createObjectURL(file)
    urls.current.push(url)
    ;(which === 'logo' ? setLogo : setCover)({ file, url })
  }

  // البعث: الخطوات الكلّ تتثبّت، والصور تتزاد للنموذج (الخانات نفسها بلا اسم، باش ما يتبعثش الأصل الكبير)
  const submit = (form: FormData) => {
    // الصورة مازالت تتصغّر: نستنّاوها، وإلّا تتبعث الشركة بلاش بيها
    if (preparing) return
    for (const n of [1, 2, 3] as Step[]) if (!checkStep(n)) return move(n)
    if (logo) form.set('logo', logo.file)
    if (cover && coverAllowed) form.set('cover', cover.file)
    action(form)
  }

  const ownSize = { [OWN_SIZE_ATTRIBUTE]: '' }
  const kindName = kinds.find((k) => k.code === kind)?.name ?? ''
  const categoryName = categories.find((c) => c.code === category)?.name
  const govName = governorates.find((g) => g.code === gov)?.name
  // an architect (or interior architect) often works alone: his «مكتب», not a «شركة» (Saif 10/12/2026)
  const office = kind === 'architecte' || kind === 'architecteinterieur'
  const names = [L('نشاطك', 'Activité'), office ? L('مكتبك', 'Cabinet') : L('شركتك', 'Entreprise'), L('صفحتك', 'Votre page')]
  const optional = <small className="ax-opt">({labels.optional})</small>

  return (
    <div ref={box} className="cw" data-step={step}>
      {title && (
        <h1 className="ax-h" id="cw-title" tabIndex={-1}>
          {office && titleOffice ? titleOffice : title}
        </h1>
      )}
      {invitedFor && (
        <p id="su-invited" className="ax-alert ax-alert--ok">
          {invitedFor}
        </p>
      )}
      <ol className="ax-steps cw-steps" aria-label={office ? L('مراحل فتح المكتب', 'Étapes de l’ouverture') : L('مراحل فتح الشركة', 'Étapes de l’ouverture')}>
        {names.map((name, i) => {
          const n = (i + 1) as Step
          const cls = n < step ? 'is-done' : n === step ? 'is-on' : undefined
          return (
            <li key={name} className={cls} aria-current={n === step ? 'step' : undefined}>
              <button type="button" id={`cw-step-${n}`} className="cw-stepbtn" onClick={() => go(n)} disabled={n === step}>
                <b>
                  <span>{n}</span>
                  <svg className="i" aria-hidden="true">
                    <use href="#i-check" />
                  </svg>
                </b>
                <span>{name}</span>
              </button>
            </li>
          )
        })}
      </ol>

      <form id="company-wizard" action={submit} className="ax-form cw-form" data-form="company-wizard" noValidate>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="trade" value={kind} />
        {invitation && <input type="hidden" name="invitation" value={invitation} />}
        <div aria-hidden="true" hidden>
          <label>
            Company URL
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {state.error && (
          <p id="cw-error" className="ax-alert ax-alert--bad" role="alert">
            {errors[state.error] ?? errors.generic}
          </p>
        )}

        {/* ── 1. شنوّة تخدم؟ ── */}
        <fieldset ref={(el) => void (steps.current[0] = el)} className="cw-step" hidden={step !== 1} aria-labelledby="cw-q1">
          <h2 className="cw-q" id="cw-q1" tabIndex={-1}>
            {L('شنوّة تخدم؟', 'Que faites-vous ?')}
          </h2>
          <div className={`cw-kinds${kindErr ? ' is-bad' : ''}`} role="radiogroup" aria-label={L('النشاط', 'Activité')} aria-describedby="cw-kind-err">
            {kinds.map((k) => {
              return (
                <button key={k.code} type="button" role="radio" aria-checked={kind === k.code} id={`cw-kind-${k.code}`} className="cw-kind" onClick={() => pickKind(k.code)}>
                  <span className="cw-kind-ic" aria-hidden="true">
                    <Ic3d name={KIND_ICON[k.code] ?? 'shop'} size={52} eager />
                  </span>
                  <b>{k.name}</b>
                  <span className="cw-kind-tick" aria-hidden="true">
                    <svg className="i">
                      <use href="#i-check" />
                    </svg>
                  </span>
                </button>
              )
            })}
          </div>
          <p id="cw-kind-err" className="cw-kind-err" role="alert" hidden={!kindErr}>
            {L('اختار نشاطك.', 'Choisissez votre activité.')}
          </p>
          {/* المزوّد: صنفو («الاختيار» متاع التصميم) — يتبعث كان هو مزوّد برك */}
          <div className="ax-f cw-cat" data-picker hidden={kind !== 'fournisseur'}>
            <label className="ax-l" htmlFor="cw-category">
              {labels.category}
            </label>
            <div className="ax-box fld">
              <span className="ax-ic">
                <Ic3d name="toolbox" size={24} eager />
              </span>
              <select
                className="ax-in ax-sel"
                id="cw-category"
                name="category"
                required={kind === 'fournisseur'}
                disabled={kind !== 'fournisseur'}
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value)
                  if (e.target.value) window.setTimeout(() => move(2), 220)
                }}
                data-pk-title={labels.category}
                aria-describedby="cw-category-err"
              >
                <option value="">{L('اختار صنفك…', 'Choisir…')}</option>
                {categories.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
            <AxErr id="cw-category-err" />
          </div>
          <div className="cw-nav">
            <button type="button" id="cw-next-1" className="ax-btn" onClick={() => go(2)}>
              <span className="ax-btn-t">{labels.next}</span>
              <span className="arrow-swap" aria-hidden="true">
                <svg className="i">
                  <use href="#i-arrow" />
                </svg>
                <svg className="i">
                  <use href="#i-arrow" />
                </svg>
              </span>
            </button>
          </div>
        </fieldset>

        {/* ── 2. عرّفنا بشركتك ── */}
        <fieldset ref={(el) => void (steps.current[1] = el)} className="cw-step" hidden={step !== 2} aria-labelledby="cw-q2">
          <h2 className="cw-q" id="cw-q2" tabIndex={-1}>
            {office ? L('عرّفنا بمكتبك', 'Votre cabinet') : L('عرّفنا بشركتك', 'Votre entreprise')}
          </h2>
          <div className="ax-f">
            <label className="ax-l" htmlFor="cw-company">
              {office ? L('اسم المكتب', 'Nom du cabinet') : labels.company}
            </label>
            <div className="ax-box">
              <span className="ax-ic">
                <Ic3d name="shop" size={24} eager />
              </span>
              <input className="ax-in" id="cw-company" name="company" required minLength={2} maxLength={120} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} aria-describedby="cw-company-err" />
              <AxOk />
            </div>
            {myName && company.trim() === '' && (
              <button type="button" id="cw-myname" className="cw-chip" onClick={() => setCompany(myName)}>
                {labels.myName}: <bdi>{myName}</bdi>
              </button>
            )}
            <AxErr id="cw-company-err" />
          </div>
          <div className="ax-two">
            <div className="ax-f">
              <label className="ax-l" htmlFor="cw-phone">
                <span>{office ? L('تليفون المكتب', 'Téléphone du cabinet') : labels.phone}</span> {optional}
              </label>
              <div className="ax-box" dir="ltr">
                <span className="ax-ic">
                  <Ic3d name="phone" size={24} eager />
                </span>
                <input className="ax-in" id="cw-phone" name="phone" type="tel" dir="ltr" inputMode="tel" maxLength={30} autoComplete="tel" defaultValue={v.phone ?? ''} aria-describedby="cw-phone-err" />
              </div>
              <AxErr id="cw-phone-err" />
            </div>
            <div className="ax-f" data-picker>
              <label className="ax-l" htmlFor="cw-gov">
                <span>{labels.governorate}</span> {optional}
              </label>
              <div className="ax-box fld">
                <span className="ax-ic">
                  <Ic3d name="pin" size={24} eager />
                </span>
                <select className="ax-in ax-sel" id="cw-gov" name="governorate" value={gov} onChange={(e) => setGov(e.target.value)} data-pk-title={labels.governorate} aria-describedby="cw-gov-err">
                  <option value="">{labels.governorate}</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <AxErr id="cw-gov-err" />
            </div>
          </div>
          {/* المسؤول: اسمو من حسابو؛ يتحلّ كي يحبّ يبدّلو */}
          <div className="ax-f cw-fold" hidden={!editContact}>
            <label className="ax-l" htmlFor="cw-contact">
              {labels.contact}
            </label>
            <div className="ax-box">
              <span className="ax-ic">
                <Ic3d name="avatar" size={24} eager />
              </span>
              <input className="ax-in" id="cw-contact" name="contact" required minLength={2} maxLength={80} autoComplete="name" value={contact} onChange={(e) => setContact(e.target.value)} aria-describedby="cw-contact-err" />
              <AxOk />
            </div>
            <AxErr id="cw-contact-err" />
          </div>
          <div className="ax-f">
            <label className="ax-l" htmlFor="cw-email">
              <span>{office ? L('إيميل المكتب', 'E-mail du cabinet') : labels.email}</span>
            </label>
            <div className="ax-box" dir="ltr">
              <span className="ax-ic">
                <Ic3d name="mail" size={24} />
              </span>
              <input className="ax-in" id="cw-email" name="email" type="email" dir="ltr" required maxLength={254} inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nom@exemple.com" defaultValue={v.email ?? ''} aria-describedby="cw-email-err" />
              <AxOk />
            </div>
            <AxErr id="cw-email-err" />
          </div>
          {!editContact && (
            <div className="cw-more">
              {!editContact && (
                <button type="button" id="cw-contact-edit" className="cw-line" onClick={() => setEditContact(true)}>
                  <Ic3d name="avatar" size={28} />
                  <span>
                    {labels.contact}: <bdi>{contact || '—'}</bdi>
                  </span>
                  <em>{L('بدّل', 'Modifier')}</em>
                </button>
              )}
            </div>
          )}
          <div className="cw-nav">
            <button type="button" id="cw-back-2" className="ax-ghost" onClick={() => move(1)}>
              {labels.back}
            </button>
            <button type="button" id="cw-next-2" className="ax-btn" onClick={() => go(3)}>
              <span className="ax-btn-t">{labels.next}</span>
              <span className="arrow-swap" aria-hidden="true">
                <svg className="i">
                  <use href="#i-arrow" />
                </svg>
                <svg className="i">
                  <use href="#i-arrow" />
                </svg>
              </span>
            </button>
          </div>
        </fieldset>

        {/* ── 3. هكّا تبان صفحتك ── */}
        <fieldset ref={(el) => void (steps.current[2] = el)} className="cw-step" hidden={step !== 3} aria-labelledby="cw-q3">
          <h2 className="cw-q" id="cw-q3" tabIndex={-1}>
            {L('هكّا تبان صفحتك', 'Voici votre page')}
          </h2>

          {/* المعاينة: الغلاف والشعار يتزادو عليها (اختياري) */}
          <div id="cw-media" className="cw-page">
            {coverAllowed ? (
              <label className={`cw-cover${cover ? ' has-photo' : ''}`}>
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- معاينة محلّية (blob:) قبل البعث
                  <img id="cw-cover-preview" src={cover.url} alt={labels.cover} />
                ) : (
                  <span className="cw-add">+ {labels.cover}</span>
                )}
                <input id="cw-cover" type="file" accept={PHOTO_ACCEPT} aria-label={labels.cover} onChange={(e) => pickPhoto('cover', e.currentTarget)} className="sr-only" {...ownSize} />
              </label>
            ) : (
              <span className="cw-cover cw-cover--plain" aria-hidden="true"></span>
            )}
            {cover && (
              <button type="button" id="cw-cover-remove" className="cw-x cw-x--cover" onClick={() => setCover(null)}>
                {labels.removePhoto}
              </button>
            )}
            <div className="cw-id">
              <span className="cw-logo-wrap">
                <label className={`cw-logo${logo ? ' has-photo' : ''}`}>
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- معاينة محلّية (blob:) قبل البعث
                    <img id="cw-logo-preview" src={logo.url} alt={labels.logo} />
                  ) : (
                    <span className="cw-add">+ {labels.logo}</span>
                  )}
                  <input id="cw-logo" type="file" accept={PHOTO_ACCEPT} aria-label={labels.logo} onChange={(e) => pickPhoto('logo', e.currentTarget)} className="sr-only" {...ownSize} />
                </label>
                {logo && (
                  <button type="button" id="cw-logo-remove" className="cw-x" onClick={() => setLogo(null)}>
                    {labels.removePhoto}
                  </button>
                )}
              </span>
              <span className="cw-id-t">
                <b>
                  <bdi>{company.trim() || (office ? L('اسم مكتبك', 'Votre cabinet') : L('اسم شركتك', 'Votre entreprise'))}</bdi>
                </b>
                <small>{[kind === 'fournisseur' ? categoryName || kindName : kindName, govName].filter(Boolean).join(' · ')}</small>
              </span>
            </div>
            <p id="cw-media-hint" className="cw-hint" aria-live="polite" hidden={!preparing}>
              {labels.preparing}
            </p>
            {photoError && (
              <p role="alert" className="cw-photo-err">
                {photoError}
              </p>
            )}
          </div>

          {/* الباك: سطر واحد، وشنوّا فيه مطوي */}
          <div className="cw-pack">
            <p className="cw-h">{L('الباك', 'Le pack')}</p>
            {launch}
            <div className="cw-packs" role="radiogroup" aria-label={L('الباك', 'Le pack')}>
              {fitting.map((p) => (
                <label key={p.code} className={`cw-pk${pack === p.code ? ' is-on' : ''}`}>
                  <input type="radio" name="pack_code" value={p.code} checked={pack === p.code} onChange={() => ((laterPicked.current = false), setPack(p.code))} className="sr-only" />
                  <b>{p.name}</b>
                  <div className="cw-pk-price">{p.price}</div>
                </label>
              ))}
              <label className={`cw-pk cw-pk--later${pack === '' ? ' is-on' : ''}`}>
                <input type="radio" name="pack_code" value="" checked={pack === ''} onChange={() => ((laterPicked.current = true), setPack(''))} className="sr-only" />
                <b>{L('من بعد', 'Plus tard')}</b>
                <div className="cw-pk-price">{L('تختارو من فضاءك', 'Depuis votre espace')}</div>
              </label>
            </div>
            {fitting.length === 0 && <p className="cw-hint">{labels.noPacks}</p>}
            {chosen && periods.length > 1 && (
              <div className="cw-period" role="radiogroup">
                {periods.map((x) => (
                  <button key={x} type="button" role="radio" aria-checked={shownPeriod === x} onClick={() => setPeriod(x)} className="cw-chip">
                    {x === 'month' ? labels.byMonth : labels.byYear}
                  </button>
                ))}
              </div>
            )}
            {chosen && <input type="hidden" name="period" value={shownPeriod} />}
            {chosen && (
              <details className="cw-perks">
                <summary>{L(`شنوّا فيه ${chosen.name}؟`, `Ce que comprend ${chosen.name}`)}</summary>
                <div className="cw-perks-in">{(shownPeriod === 'year' && chosen.perksYear?.[kind]) || chosen.perks[kind]}</div>
              </details>
            )}
          </div>

          {/* الفروع للشركات والبنوك برك (04/12/2026)، تحت الباك: كم وبقدّاش حسب الباك المختار (10/12/2026) */}
          {tradeHasBranches(kind) && (
            <BranchFields
              key={JSON.stringify(v.branches ?? [])}
              governorates={governorates}
              initial={v.branches ?? []}
              w={branchWords}
              max={chosen?.branchCap ?? 0}
              rule={chosen ? (shownPeriod === 'year' ? po.branchesYear(chosen.branchesIncluded, chosen.branchPriceYear ?? null) : po.branches(chosen.branchesIncluded, chosen.branchPrice)) : null}
              closed={branchClosed}
              cost={branchCost}
            />
          )}

          <p className="cw-free">
            <svg className="i" aria-hidden="true">
              <use href="#i-check" />
            </svg>
            {L('ما تخلّص شيء توّا', 'Rien à payer maintenant')}
          </p>

          <div className="cw-nav">
            <button type="button" id="cw-back-3" className="ax-ghost" onClick={() => move(2)}>
              {labels.back}
            </button>
            <AxSubmit id="cw-send" label={office ? L('افتح مكتبك', 'Ouvrir mon cabinet') : L('افتح شركتك', 'Ouvrir mon entreprise')} kind="signup" />
          </div>
        </fieldset>
      </form>
    </div>
  )
}
