'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { BotField } from '@/components/ds/auth/fields'
import { Ic3d } from '@/components/ds/light'
import { ArrowSwap } from '@/components/ds/wizard/fields'
import Turnstile from '@/components/Turnstile'
import { resendEstimateCodeAction, sendEstimateAction, verifyEstimateCodeAction, type SendEstimateState } from '@/lib/actions/send-estimate'
import { SEND_MEMORY } from '@/lib/ds/house-calc'
import { readWizard, writeWizard } from '@/lib/ds/wizard-memory'
import { CODE_DIGITS } from '@/lib/sms'
import { codeDigits, paintAfterTyping, telDigits } from '@/lib/typing'

export type SheetWords = {
  title: string
  lead: string
  name: string
  namePh: string
  phone: string
  gov: string
  govPick: string
  submit: string
  close: string
  as: string
  change: string
  codeTitle: string
  codeLead: string
  code: string
  verify: string
  resend: string
  known: string
  login: string
  expired: string
  open: string
}

type Kept = { fullName: string; phone: string; governorate: string }

/**
 * ورقة «ابعثلنا» فوق التقدير (أمر F، صاحب المشروع: «Yes, no password»): الاسم، الرقم، الولاية ← sendEstimateAction
 * (lib/actions/send-estimate.ts، متاع المدير). المطلب يتفتح في نفس اللحظة بالتقدير اللي حسبو (الخانات المخبّية = نفس
 * المدخلات)، بلا كلمة سرّ وبلا الخطوة 5. الأكواد محلولة: نفس الورقة تطلب الكود (verify / resend). رقم عندو حساب: «ادخل»
 * ويرجع لنفس التقدير. داخل حسابو: سطر باسمو ونمرتو، والولاية كان ما عندوش.
 * `inline` (الإدارة: «الحساب قبل التقدير»): الورقة في بلاصة المبلغ، والمبلغ يبان في فضاءو بعد البعث.
 */
export default function EstimateSendSheet({
  locale,
  hidden,
  wantedStart,
  governorates,
  initialGov,
  known,
  inline = false,
  loginHref,
  profileHref,
  words,
  errors,
}: {
  locale: string
  /** مدخلات التقدير كيما تحسبت (type، area، floors، stage، method، h_…، opt_…) */
  hidden: [string, string][]
  wantedStart: string
  governorates: { code: string; name: string }[]
  /** الولاية من «المزيد» (موقع الحضيرة) */
  initialGov: string
  /** داخل بحساب حريف */
  known: { name: string; phone: string; governorate: string } | null
  inline?: boolean
  loginHref: string
  profileHref: string
  words: SheetWords
  errors: Record<string, string>
}) {
  const [sent, send, sending] = useActionState<SendEstimateState, FormData>(sendEstimateAction, {})
  const [checked, verify, verifying] = useActionState<SendEstimateState, FormData>(verifyEstimateCodeAction, {})
  const [again, resend, resending] = useActionState<SendEstimateState, FormData>(resendEstimateCodeAction, {})

  const [fields, setFields] = useState<Kept>({ fullName: '', phone: '', governorate: known?.governorate || initialGov })
  const [code, setCode] = useState<{ id: string; phone: string } | null>(null)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const codeBox = useRef<HTMLInputElement>(null)

  // الكود في خانة وحدة (owner 08/12/2026: «when I type multiple numbers in one field it doesn't work»): أيّ سرعة، لصق
  // («Code : 482 915»)، تعبئة من الرسالة، الأرقام العربية — يتنظّف بعد الكتيبة، موش وسطها (lib/typing.ts)
  const asking = !!code
  useEffect(() => {
    const box = codeBox.current
    if (!asking || !box) return
    const stop = new AbortController()
    paintAfterTyping(
      box,
      () => {
        const v = codeDigits(box.value, CODE_DIGITS)
        if (v !== box.value) box.value = v
      },
      { signal: stop.signal },
    )
    return () => stop.abort()
  }, [asking])

  // اللي كتبو قبل (رقم معروف ← «ادخل» ← رجع): ما يعاودش يكتب
  useEffect(() => {
    const kept = readWizard<Kept>(SEND_MEMORY)
    if (kept) setFields((f) => ({ fullName: kept.fullName || f.fullName, phone: kept.phone || f.phone, governorate: f.governorate || kept.governorate || '' }))
  }, [])
  const edit = (patch: Partial<Kept>) =>
    setFields((f) => {
      const next = { ...f, ...patch }
      writeWizard(SEND_MEMORY, next)
      return next
    })

  // الردود الثلاثة: الكود يتحلّ، يتبدّل، ولّا نرجعو للورقة
  useEffect(() => {
    if (sent.values) setFields((f) => ({ ...f, ...sent.values }))
    if (sent.step === 'code' && sent.codeId) {
      setCode({ id: sent.codeId, phone: sent.values?.phone ?? fields.phone })
      setError('')
    } else setError(sent.error ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- الردّ برك
  }, [sent])
  useEffect(() => {
    if (checked.step === 'code' && checked.codeId) {
      setCode((c) => ({ id: checked.codeId as string, phone: c?.phone ?? fields.phone }))
      setError(checked.error ?? '')
    } else if (checked.error) {
      // كوكي فاتت (15 دقيقة) ولّا غلطة: الورقة من الأوّل، والخانات في بلاصتها
      setCode(null)
      setError(checked.error === 'generic' ? 'expired' : checked.error)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- الردّ برك
  }, [checked])
  useEffect(() => {
    if (again.step === 'code' && again.codeId) {
      setCode((c) => ({ id: again.codeId as string, phone: c?.phone ?? fields.phone }))
      setError(again.error ?? '')
    } else if (again.error) {
      setCode(null)
      setError(again.error === 'generic' ? 'expired' : again.error)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- الردّ برك
  }, [again])

  const say = (key: string) => (key === 'expired' ? words.expired : (errors[key] ?? errors.generic))
  const busy = sending || verifying || resending

  const body = (
    <div className="hc-sheet-in">
      {!inline && <span className="hc-grab" aria-hidden="true" />}
      <div className="hc-sheet-head">
        <h2 id="hc-sheet-t">
          <Ic3d name="handshake" size={36} />
          {code ? words.codeTitle : words.title}
        </h2>
        {!inline && (
          <button className="hc-x" type="button" onClick={() => dialog.current?.close()} aria-label={words.close}>
            ×
          </button>
        )}
      </div>

      {error && (
        <p className="hc-err" role="alert">
          {error === 'phone_known' ? (
            <>
              {words.known} <Link href={loginHref}>{words.login}</Link>
            </>
          ) : (
            say(error)
          )}
        </p>
      )}

      {code ? (
        <>
          <p className="hc-lead">{words.codeLead.replace('{phone}', code.phone)}</p>
          <form className="hc-form" action={verify}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code_id" value={code.id} />
            <label className="hc-f">
              <span>{words.code}</span>
              <input ref={codeBox} className="hc-input hc-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoCorrect="off" spellCheck={false} minLength={CODE_DIGITS} placeholder={'•'.repeat(CODE_DIGITS)} required dir="ltr" />
            </label>
            <button className="hc-go" type="submit" disabled={busy}>
              <span>{words.verify}</span>
              <span className="hc-go-ic" aria-hidden="true">
                <ArrowSwap />
              </span>
            </button>
          </form>
          <form className="hc-again" action={resend}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code_id" value={code.id} />
            <Turnstile />
            <button className="hc-link" type="submit" disabled={busy}>
              {words.resend}
            </button>
          </form>
        </>
      ) : (
        <form className="hc-form" action={send}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="from_estimate" value="1" />
          {hidden.map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {wantedStart && <input type="hidden" name="wanted_start" value={wantedStart} />}
          {known ? (
            <p className="hc-known">
              <span>
                {words.as}: <b>{known.name}</b> · <bdi dir="ltr">{known.phone}</bdi>
              </span>
              <Link href={profileHref}>{words.change}</Link>
            </p>
          ) : (
            <>
              <p className="hc-lead">{words.lead}</p>
              <label className="hc-f">
                <span>{words.name}</span>
                <input className="hc-input" name="full_name" autoComplete="name" placeholder={words.namePh} maxLength={120} required value={fields.fullName} onChange={(e) => edit({ fullName: e.target.value })} />
              </label>
              <label className="hc-f">
                <span>{words.phone}</span>
                <input
                  className="hc-input"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="20 123 456"
                  required
                  dir="ltr"
                  value={fields.phone}
                  // «+216 98 123 456»، «٩٨١٢٣٤٥٦»: الأرقام الثمانية — كان موش وسط الكتيبة (lib/typing.ts)
                  onChange={(e) => edit({ phone: (e.nativeEvent as InputEvent).isComposing ? e.target.value : telDigits(e.target.value) })}
                  onBlur={(e) => edit({ phone: telDigits(e.target.value) })}
                />
              </label>
            </>
          )}
          {(!known || !known.governorate) && (
            <label className="hc-f">
              <span>{words.gov}</span>
              <select className="hc-input" name="governorate_code" required value={fields.governorate} onChange={(e) => edit({ governorate: e.target.value })}>
                <option value="">{words.govPick}</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {/* داخل حسابو: الفعل ياخذ اسمو ونمرتو من الجلسة (ما يتبعثوش) */}
          {known?.governorate && <input type="hidden" name="governorate_code" value={known.governorate} />}
          <BotField />
          {!known && <Turnstile />}
          <button className="hc-go" type="submit" disabled={busy}>
            <span>{words.submit}</span>
            <span className="hc-go-ic" aria-hidden="true">
              <ArrowSwap />
            </span>
          </button>
        </form>
      )}
    </div>
  )

  if (inline)
    return (
      <section className="hc-card hc-sheet--inline" aria-labelledby="hc-sheet-t">
        {body}
      </section>
    )

  return (
    <>
      <button className="hc-go" type="button" onClick={() => dialog.current?.showModal()}>
        <span>{words.open}</span>
        <span className="hc-go-ic" aria-hidden="true">
          <ArrowSwap />
        </span>
      </button>
      <dialog ref={dialog} className="hc-sheet" aria-labelledby="hc-sheet-t" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        {body}
      </dialog>
    </>
  )
}
