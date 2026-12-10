'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { Ico } from '@/components/ds/packs/bits'
import Turnstile from '@/components/Turnstile'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import type { Locale } from '@/lib/i18n'
import { yearsWord } from '@/lib/format'
import { telDigits } from '@/lib/typing'
import type { LeadKind } from '@/lib/partners'

/**
 * بطاقة «اطلب عرض سعر» / «احكي مع المعماري» / «اطلب تمويل» = الفورم متاع partenaire.html (07/12/2026) على الفعل
 * الحقيقي sendPartnerLeadAction (كيف النافذة القديمة #contact): الاسم، التليفون بـ+216 (يتقسم «98 124 111» كيف
 * partenaire.js) والرسالة الاختيارية؛ والبنك يزيد المبلغ والمدّة (كانو في النافذة القديمة).
 *
 * زدنا (كانو قبل): الخانة المخبّية للروبوتات، Turnstile، «على التصميم: …» كي `?modele=` من تصاميمهم، الاسم معبّي
 * للحريف، وجواب الخادم: `?ok=…` ← «وصل طلبك» بالاسم والنمرة (محفوظين في التبويب حتّى يجي الجواب)، `?err=…` ← السطر
 * الأحمر والخانة اللي فيها المشكل. الصفحة مخبّية: `?…` يتقرا في المتصفّح.
 */

type Texts = { ok: Record<string, string>; err: Record<string, string>; generic: string }
export type PartnerAskProps = {
  locale: Locale
  /** partnerSlug(ref): الفعل يلقى بيه الشريك */
  partner: string
  kind: LeadKind
  /** الاسم القصير (بلا «(مثال)»)، ومكتوب بالحروف اللاتينية؟ */
  name: string
  latin: boolean
  example: boolean
  lead: string
  years: readonly number[]
  designs: { slug: string; title: string }[]
  texts: Texts
}

const KEY = 'pv-ask'
const OK = { contact: 'lead_sent', consultation: 'consult_sent', financing: 'financing_sent' } as const
const telFmt = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(' ')

function Send({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button className={`btn-hero pv-send${pending ? ' is-busy' : ''}`} type="submit" disabled={pending}>
      <span>{label}</span>
      <span className="arrow-swap" aria-hidden="true">
        <Ico id="arrow" />
        <Ico id="arrow" />
      </span>
    </button>
  )
}

function AskForm({ p, params }: { p: PartnerAskProps; params: URLSearchParams | null }) {
  const fr = p.locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const router = useRouter()
  const pathname = usePathname()
  const user = useHeaderAccount()?.user
  const [name, setName] = useState('')
  const [tel, setTel] = useState('')
  const [bad, setBad] = useState<string[]>([])
  const [again, setAgain] = useState('')
  const [sent, setSent] = useState<{ n: string; t: string } | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const telRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  const ok = params?.get('ok') ?? ''
  const serverErr = params?.get('err') ?? ''
  const done = ok === OK[p.kind] && again !== ok
  const about = p.designs.find((d) => d.slug === params?.get('modele'))
  const errText = serverErr && !['choice_client_only', 'not_found', 'article_gone', 'basket_full'].includes(serverErr) ? (p.texts.err[serverErr] ?? p.texts.generic) : ''

  // الحريف يلقى إسمو معبّي (كيف CitizenNameInput)، ما لم يكتب
  useEffect(() => {
    if (user?.citizen && user.fullName) setName((n) => n || user.fullName)
  }, [user])
  // الجواب: الاسم والنمرة اللي تبعثو (التبويب برك)، والفوكيس على «وصل طلبك»
  useEffect(() => {
    if (!done) return
    try {
      const raw = sessionStorage.getItem(KEY)
      if (raw) setSent(JSON.parse(raw) as { n: string; t: string })
      sessionStorage.removeItem(KEY)
    } catch {
      // التصفّح الخاصّ
    }
    doneRef.current?.focus({ preventScroll: true })
  }, [done])
  // جواب بغلطة: الخانة اللي فيها المشكل تتعلّم
  useEffect(() => {
    if (serverErr === 'citizen_name') setBad(['name'])
    else if (serverErr === 'phone_invalid') setBad(['tel'])
    else if (serverErr === 'loan_amount') setBad(['amount'])
  }, [serverErr])

  const submit = (e: FormEvent<HTMLFormElement>) => {
    const nm = name.trim()
    const digits = telDigits(tel)
    const wrong = [nm.length < 2 ? 'name' : '', /^[2-9]\d{7}$/.test(digits) ? '' : 'tel'].filter(Boolean)
    setBad(wrong)
    setAgain('')
    if (wrong.length) {
      e.preventDefault()
      ;(wrong[0] === 'name' ? nameRef : telRef).current?.focus()
      return
    }
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ n: nm.split(/\s+/)[0], t: digits }))
    } catch {
      // التصفّح الخاصّ: «وصل طلبك» بلا الاسم
    }
  }

  const reset = () => {
    setAgain(ok)
    setTel('')
    setBad([])
    setSent(null)
    const q = new URLSearchParams(params?.toString() ?? '')
    q.delete('ok')
    q.delete('err')
    router.replace(`${pathname}${q.size ? `?${q}` : ''}#contact`, { scroll: false })
    window.setTimeout(() => nameRef.current?.focus(), 30)
  }

  const who: ReactNode = p.latin ? (
    <bdi lang="en" dir="ltr">
      {p.name}
    </bdi>
  ) : (
    p.name
  )
  const q = (k: string) => `pv-q${bad.includes(k) ? ' has-err' : ''}`
  const clear = (k: string) => bad.includes(k) && setBad(bad.filter((x) => x !== k))
  const doneText: ReactNode = sent ? (
    <>
      {L(`شكراً ${sent.n}. `, `Merci ${sent.n}. `)}
      {p.example ? L('فريق اللّبنة', 'L’équipe Al Labina') : who}
      {L(' يكلّمك على ', ' vous appelle au ')}
      <bdi dir="ltr">{telFmt(sent.t)}</bdi>.
    </>
  ) : (
    p.texts.ok[ok] ?? L('وصل طلبك، ويكلّموك قريب.', 'Votre demande est arrivée, on vous appelle bientôt.')
  )

  return (
    <>
      <form className="pv-form" data-form noValidate action={sendPartnerLeadAction} onSubmit={submit} hidden={done}>
        <p className="pv-form-lead" data-ask-lead>
          {p.lead}
        </p>
        {about && (
          <p className="ds-pv-about-model">
            <Ico id="check" />
            <span>
              {L('على التصميم', 'À propos de la conception')}: <b>{about.title}</b>
            </span>
            <input type="hidden" name="model" value={about.slug} />
          </p>
        )}
        <input type="hidden" name="locale" value={p.locale} />
        <input type="hidden" name="partner" value={p.partner} />
        {/* خانة ما يشوفهاش الإنسان: اللي يعبّيها روبوت */}
        <div aria-hidden="true" hidden>
          <label>
            Company URL
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <div className={q('name')} data-q="name">
          <label htmlFor="pv-f-name">{L('الاسم واللقب', 'Nom et prénom')}</label>
          <input
            ref={nameRef}
            className="pv-inp"
            id="pv-f-name"
            name="full_name"
            autoComplete="name"
            maxLength={120}
            aria-describedby="pv-e-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              clear('name')
            }}
          />
          <p className="pv-err" id="pv-e-name">
            {serverErr === 'citizen_name' ? errText : L('اكتب اسمك.', 'Écrivez votre nom.')}
          </p>
        </div>
        <div className={q('tel')} data-q="tel">
          <label htmlFor="pv-f-tel">{L('رقم الهاتف', 'Numéro de téléphone')}</label>
          <span className="pv-pre">
            <span>+216</span>
            <input
              ref={telRef}
              className="pv-inp"
              id="pv-f-tel"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98 124 111"
              aria-describedby="pv-e-tel"
              value={tel}
              /* صاحب المشروع 08/12/2026: «+216 98 123 456» ولّا «٩٨١٢٣٤٥٦» يتلصقو صحاح، والخانة ما تتبدّلش وسط كتيبة كلافيي التليفون (lib/typing.ts) */
              onChange={(e) => {
                setTel((e.nativeEvent as InputEvent).isComposing ? e.target.value : telFmt(telDigits(e.target.value)))
                clear('tel')
              }}
              onCompositionEnd={(e) => setTel(telFmt(telDigits(e.currentTarget.value)))}
            />
          </span>
          <p className="pv-err" id="pv-e-tel">
            {L('الرقم فيه 8 أرقام.', 'Le numéro a 8 chiffres.')}
          </p>
        </div>
        {p.kind === 'financing' && (
          <div className="ds-pv-two">
            <div className={q('amount')}>
              <label htmlFor="pv-f-amount">{L('المبلغ (د.ت)', 'Montant (DT)')}</label>
              <input className="pv-inp" id="pv-f-amount" name="amount" inputMode="decimal" dir="ltr" required aria-describedby="pv-e-amount" onChange={() => clear('amount')} />
              <p className="pv-err" id="pv-e-amount">
                {errText}
              </p>
            </div>
            <div className="pv-q">
              <label htmlFor="pv-f-years">{L('المدّة', 'Durée')}</label>
              <select className="pv-inp" id="pv-f-years" name="duration_years" defaultValue="15">
                {p.years.map((y) => (
                  <option key={y} value={y}>
                    {`${y} ${yearsWord(fr ? 'fr' : 'ar', y)}`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <div className="pv-q">
          <label htmlFor="pv-f-msg">
            {p.kind === 'financing' ? L('مشروعك', 'Votre projet') : L('شنوّة تحتاج؟', 'De quoi avez-vous besoin ?')} <i>{L('اختياري', 'facultatif')}</i>
          </label>
          <textarea className="pv-inp" id="pv-f-msg" name="message" rows={3} maxLength={600} />
        </div>
        {errText && !['citizen_name', 'loan_amount'].includes(serverErr) && (
          <p className="ds-pv-flash is-err" role="alert">
            {errText}
          </p>
        )}
        <Send label={L('ابعث الطلب', 'Envoyer la demande')} />
        <Turnstile />
      </form>
      <div className="pv-done" data-done hidden={!done} tabIndex={-1} ref={doneRef}>
        <span className="pv-done-ring" aria-hidden="true">
          <Ico id="check" />
        </span>
        <h3>{L('وصل طلبك', 'Votre demande est arrivée')}</h3>
        <p data-done-t>{doneText}</p>
        <button className="pv-again" type="button" data-again onClick={reset}>
          {L('طلب آخر', 'Une autre demande')}
        </button>
      </div>
    </>
  )
}

function AskWithParams({ p }: { p: PartnerAskProps }) {
  return <AskForm p={p} params={useSearchParams()} />
}

export default function PartnerAsk(p: PartnerAskProps) {
  return (
    <Suspense fallback={<AskForm p={p} params={null} />}>
      <AskWithParams p={p} />
    </Suspense>
  )
}
