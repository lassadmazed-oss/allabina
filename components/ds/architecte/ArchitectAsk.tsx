'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { telDigits } from '@/lib/typing'
import { useFormStatus } from 'react-dom'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { Ic3d, Ico } from '@/components/ds/light'
import Turnstile from '@/components/Turnstile'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import type { Locale } from '@/lib/i18n'

/**
 * «استشير المعماري» = الفورم متاع architecte.html (07/12/2026) على الفعل الحقيقي sendPartnerLeadAction (كيف النافذة
 * القديمة #contact): الاسم والتليفون (+216، يتقسم «20 123 456» كيف architecte.js)، «شنوّة تحبّ تبني؟» (اختياري)، ورسالة.
 *
 * الفعل ما عندوش خانة «النوع»: النوع يتكتب في أوّل الرسالة («المشروع: فيلا.»)، والرسالة الكلّ ما تفوتش 600 حرف كيف قبل.
 * زدنا (كانت في النافذة القديمة): الخانة المخبّية للروبوتات، Turnstile، «على التصميم: …» كي `?modele=` من تصاميمو هو
 * (ConsultAbout)، الاسم معبّي للحريف (CitizenNameInput)، وجواب الخادم (`?ok=consult_sent` ← «وصل طلبك!»، `?err=…` ←
 * السطر الأحمر). الرجوع بعد البعث يجي على `#contact` (الفورم نفسو).
 *
 * الصفحة مخبّية: `?…` يتقرا في المتصفّح (useSearchParams تحت Suspense، والفورم الفارغ هو اللي يتحضّر).
 */

type Texts = { ok: Record<string, string>; err: Record<string, string>; generic: string }
export type AskProps = {
  locale: Locale
  /** partnerSlug(ref): الفعل يلقى بيه الشريك */
  partner: string
  name: string
  latin: boolean
  /** مكتب «مثال»: الطلبات توصل لفريق اللّبنة */
  example: boolean
  /** واتساب بعد البعث: جوّال المعماري (216…)، وإلّا اللّبنة */
  wa: string
  designs: { slug: string; title: string }[]
  texts: Texts
}

const KINDS: [string, string][] = [
  ['فيلا', 'Villa'],
  ['دار', 'Maison'],
  ['عمارة', 'Immeuble'],
  ['محلّ ولا مكتب', 'Commerce ou bureau'],
  ['ديكور داخلي', 'Décoration intérieure'],
  ['ترميم ولا توسعة', 'Rénovation ou extension'],
]

const telFmt = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(' ')

function Send({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return (
    <button className={`aq-btn aq-btn--y aq-send${pending ? ' is-busy' : ''}`} type="submit" disabled={pending}>
      <span>{label}</span>
      <span className="arrow-swap" aria-hidden="true">
        <Ico id="arrow" className="i" />
        <Ico id="arrow" className="i" />
      </span>
      <i className="aq-spin" aria-hidden="true" />
    </button>
  )
}

function AskForm({ p, params }: { p: AskProps; params: URLSearchParams | null }) {
  const fr = p.locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const router = useRouter()
  const pathname = usePathname()
  const user = useHeaderAccount()?.user
  const [name, setName] = useState('')
  const [tel, setTel] = useState('')
  const [kind, setKind] = useState('')
  const [msg, setMsg] = useState('')
  const [bad, setBad] = useState<'' | 'name' | 'tel'>('')
  const [err, setErr] = useState('')
  const [again, setAgain] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const telRef = useRef<HTMLInputElement>(null)
  const msgRef = useRef<HTMLTextAreaElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  const ok = params?.get('ok') ?? ''
  const serverErr = params?.get('err') ?? ''
  const done = ok === 'consult_sent' && again !== ok
  const about = p.designs.find((d) => d.slug === params?.get('modele'))
  const kindLabel = KINDS.find((k) => k[0] === kind)?.[fr ? 1 : 0] ?? ''
  const prefix = kindLabel ? (fr ? `Projet : ${kindLabel}. ` : `المشروع: ${kindLabel}. `) : ''
  const message = `${prefix}${msg.trim()}`.slice(0, 600)
  const shown = err || (serverErr ? (p.texts.err[serverErr] ?? p.texts.generic) : '')

  // الحريف يلقى إسمو معبّي (كيف CitizenNameInput)، ما لم يكتب
  useEffect(() => {
    if (user?.citizen && user.fullName) setName((n) => n || user.fullName)
  }, [user])
  // جواب الخادم: «وصل طلبك!» ياخذ الفوكيس
  useEffect(() => {
    if (done) doneRef.current?.focus({ preventScroll: true })
  }, [done])
  // جواب بغلطة: الخانة اللي فيها المشكل تتعلّم
  useEffect(() => {
    if (serverErr === 'citizen_name') setBad('name')
    else if (serverErr === 'phone_invalid') setBad('tel')
  }, [serverErr])

  // «استشيرو» / «اطلب منو مخطّط» / «احجز موعد»: يهزّ للفورم، و«مخطّط» يبدا الرسالة
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ac = new AbortController()
    let t = 0
    document.addEventListener(
      'click',
      (e) => {
        const a = (e.target as Element).closest<HTMLElement>('[data-ask]')
        if (!a || e.defaultPrevented) return
        e.preventDefault()
        if (a.dataset.ask === 'plan') setMsg((m) => m || L('نحبّ مخطّط لدار على قدّ أرضي: ', 'Je voudrais un plan de maison à la mesure de mon terrain : '))
        document.getElementById('ask')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
        t = window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), reduce ? 0 : 650)
      },
      { signal: ac.signal },
    )
    return () => {
      ac.abort()
      window.clearTimeout(t)
    }
    // L ثابتة للغة الصفحة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fr])

  const submit = (e: FormEvent<HTMLFormElement>) => {
    setErr('')
    setAgain('')
    if (name.trim().length < 2) {
      e.preventDefault()
      setErr(L('اكتب إسمك باش يعرف شكون يكلّم.', 'Écrivez votre nom, pour qu’il sache qui appeler.'))
      setBad('name')
      nameRef.current?.focus()
      return
    }
    if (!/^[2-9]\d{7}$/.test(telDigits(tel))) {
      e.preventDefault()
      setErr(L('النمرة فيها 8 أرقام، كيما 20 123 456.', 'Le numéro a 8 chiffres, comme 20 123 456.'))
      setBad('tel')
      telRef.current?.focus()
      return
    }
    setBad('')
  }

  const reset = () => {
    setAgain(ok)
    setKind('')
    setMsg('')
    setTel('')
    setErr('')
    // العنوان يرجع بلا «?ok=»، والفورم يرجع فارغ
    const q = new URLSearchParams(params?.toString() ?? '')
    q.delete('ok')
    q.delete('err')
    router.replace(`${pathname}${q.size ? `?${q}` : ''}#contact`, { scroll: false })
    window.setTimeout(() => nameRef.current?.focus(), 30)
  }

  const nameNode = p.latin ? (
    <bdi lang="en" dir="ltr">
      {p.name}
    </bdi>
  ) : (
    p.name
  )
  const digits = telDigits(tel)
  const waText = fr
    ? `Bonjour, je suis ${name.trim()}. Je vous ai trouvé sur Al Labina.${kindLabel ? ` Projet : ${kindLabel}.` : ''}${msg.trim() ? ` ${msg.trim()}` : ''}`
    : `السلام، أنا ${name.trim()}. لقيتك في اللّبنة.${kindLabel ? ` المشروع: ${kindLabel}.` : ''}${msg.trim() ? ` ${msg.trim()}` : ''}`

  return (
    <form className="aq-form" id="contact" data-form noValidate action={sendPartnerLeadAction} onSubmit={submit}>
      <div className="aq-form-in" data-form-in hidden={done}>
        <p className="aq-k">{L('استشارة', 'Consultation')}</p>
        <h2 id="aq-ask-t">
          {L('استشير ', 'Consulter ')}
          <span data-name>{nameNode}</span>
        </h2>
        <p className="aq-lead" data-ask-lead>
          {p.example ? (
            L('اكتب إسمك ونمرتك وشنوّة تحبّ تبني. المكتب هذا مثال، فهمّا فريق اللّبنة اللي يكلّمك.', 'Écrivez votre nom, votre numéro et ce que vous voulez bâtir. Ce bureau est un exemple : c’est l’équipe Al Labina qui vous appellera.')
          ) : fr ? (
            <>Écrivez votre nom, votre numéro et ce que vous voulez bâtir, et {nameNode} vous appelle.</>
          ) : (
            <>اكتب إسمك ونمرتك وشنوّة تحبّ تبني، و{nameNode} يكلّمك.</>
          )}
        </p>
        {about && (
          <p className="ds-aq-about-model">
            <Ic3d name="blueprint" size={22} />
            <span>
              {L('على التصميم', 'À propos de la conception')}: <b>{about.title}</b>
            </span>
            <input type="hidden" name="model" value={about.slug} />
          </p>
        )}
        <input type="hidden" name="locale" value={p.locale} />
        <input type="hidden" name="partner" value={p.partner} />
        <input type="hidden" name="message" value={message} />
        {/* خانة ما يشوفهاش الإنسان: اللي يعبّيها روبوت */}
        <div aria-hidden="true" hidden>
          <label>
            Company URL
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <fieldset className="aq-kind">
          <legend>
            {L('شنوّة تحبّ تبني؟', 'Que voulez-vous bâtir ?')} <small>{L('(اختياري)', '(facultatif)')}</small>
          </legend>
          <div>
            {KINDS.map(([ar, f]) => (
              <label key={ar}>
                <input type="radio" name="kind_choice" value={ar} checked={kind === ar} onChange={() => setKind(ar)} onClick={() => kind === ar && setKind('')} />
                <span>{fr ? f : ar}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="aq-row">
          <label className={`aq-f${bad === 'name' ? ' is-bad' : ''}`}>
            <span>{L('الاسم واللقب', 'Nom et prénom')}</span>
            <input
              ref={nameRef}
              id="lead-name"
              name="full_name"
              autoComplete="name"
              maxLength={120}
              placeholder={L('مثلاً: أمين بن صالح', 'Ex. : Amine Ben Salah')}
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (bad === 'name') setBad('')
              }}
            />
          </label>
          <label className={`aq-f${bad === 'tel' ? ' is-bad' : ''}`}>
            <span>{L('التليفون', 'Téléphone')}</span>
            <span className="aq-tel">
              <i dir="ltr">+216</i>
              <input
                ref={telRef}
                id="lead-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                dir="ltr"
                autoComplete="tel-national"
                placeholder="20 123 456"
                value={tel}
                /* صاحب المشروع 08/12/2026: «+216 98 123 456» ولّا «٩٨١٢٣٤٥٦» يتلصقو صحاح، والخانة ما تتبدّلش وسط كتيبة كلافيي التليفون (lib/typing.ts) */
                onChange={(e) => {
                  setTel((e.nativeEvent as InputEvent).isComposing ? e.target.value : telFmt(telDigits(e.target.value)))
                  if (bad === 'tel') setBad('')
                }}
                onCompositionEnd={(e) => setTel(telFmt(telDigits(e.currentTarget.value)))}
              />
            </span>
          </label>
        </div>
        <label className="aq-f">
          <span>
            {L('رسالتك', 'Votre message')} <small>{L('(اختياري)', '(facultatif)')}</small>
          </span>
          <textarea ref={msgRef} id="lead-message" rows={3} maxLength={560} placeholder={L('مثلاً: أرض 300 م²، نحبّ دار بطابق وجنينة', 'Ex. : terrain de 300 m², je voudrais une maison à étage avec jardin')} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </label>
        <p className="aq-err" data-err role="alert">
          {shown}
        </p>
        <div className="aq-send-row">
          <Send label={L('ابعث الطلب', 'Envoyer la demande')} />
          <p className="aq-fine">
            <Ic3d name="shield" size={22} />
            {p.example ? L('نمرتك تمشي لفريق اللّبنة برك.', 'Votre numéro ne va qu’à l’équipe Al Labina.') : L('نمرتك تمشي للمعماري هذا برك.', 'Votre numéro ne va qu’à cet architecte.')}
          </p>
        </div>
        <Turnstile />
      </div>
      <div className="aq-done" data-done hidden={!done} tabIndex={-1} ref={doneRef}>
        <span className="aq-done-mark">
          <svg className="aq-tick" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 12.5 4 4 8-9" />
          </svg>
        </span>
        <h2>{L('وصل طلبك!', 'Votre demande est arrivée !')}</h2>
        <p data-done-t>
          {p.example ? (
            digits.length === 8 ? (
              fr ? (
                <>
                  L’équipe Al Labina vous appellera au <bdi dir="ltr">{telFmt(digits)}</bdi> pour parler de votre projet.
                </>
              ) : (
                <>
                  فريق اللّبنة باش يكلّمك على <bdi dir="ltr">{telFmt(digits)}</bdi> ويحكي معاك على مشروعك.
                </>
              )
            ) : (
              L('فريق اللّبنة باش يكلّمك ويحكي معاك على مشروعك.', 'L’équipe Al Labina vous appellera pour parler de votre projet.')
            )
          ) : digits.length === 8 ? (
            fr ? (
              <>
                {nameNode} vous appellera au <bdi dir="ltr">{telFmt(digits)}</bdi>. Vous voulez lui parler tout de suite ?
              </>
            ) : (
              <>
                {nameNode} باش يكلّمك على <bdi dir="ltr">{telFmt(digits)}</bdi>. تحبّ تحكي معاه توّا؟
              </>
            )
          ) : fr ? (
            <>{nameNode} vous appellera. Vous voulez lui parler tout de suite ?</>
          ) : (
            <>{nameNode} باش يكلّمك. تحبّ تحكي معاه توّا؟</>
          )}
        </p>
        <div className="aq-done-acts">
          <a className="aq-btn aq-btn--wa" data-done-wa href={`https://wa.me/${p.wa}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer">
            <span>{L('كمّل في واتساب', 'Continuer sur WhatsApp')}</span>
            <span className="arrow-swap" aria-hidden="true">
              <Ico id="arrow" className="i" />
              <Ico id="arrow" className="i" />
            </span>
          </a>
          <button className="aq-btn aq-btn--line" type="button" data-again onClick={reset}>
            {L('طلب آخر', 'Une autre demande')}
          </button>
        </div>
      </div>
    </form>
  )
}

function AskWithParams({ p }: { p: AskProps }) {
  const params = useSearchParams()
  return <AskForm p={p} params={params} />
}

export default function ArchitectAsk(p: AskProps) {
  return (
    <Suspense fallback={<AskForm p={p} params={null} />}>
      <AskWithParams p={p} />
    </Suspense>
  )
}
