import Link from 'next/link'
import { redirect } from 'next/navigation'
import Turnstile from '@/components/Turnstile'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { AxAlert, AxFlash, SignupSteps, flashOk } from '@/components/ds/auth/AuthShell'
import { BadgeArt } from '@/components/ds/auth/AuthArt'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { Ic3d, pick } from '@/components/ds/parts'
import { resendPhoneCodeAction, verifyPhoneCodeAction } from '@/lib/actions/phone-code'
import { getSession } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { devCodeFor, getPendingCode } from '@/lib/phone-codes'
import { CODE_DIGITS, clientDoor, maskPhone } from '@/lib/sms'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.codeTitle, robots: { index: false, follow: false } }
}

/**
 * «اكتب الكود» = شاشة الكود متاع inscription.html كيما هي (07/12/2026): الخانات الستّة (تتعبّى، تتلصق، وتبعث وحدها
 * كي تكمل)، «عاود ابعثو» بالعدّاد، والبطاقة على جنب تستنّى الطابع. الرقم مخبّي (أوّل رقمين وآخر ثلاثة)، والعنوان
 * يحمل معرّف طلب الكود وحدو — لا رقم ولا اسم (البطاقة ما تكتبش الاسم). كود استُعمل أو طلب غير معروف يرجّع للباب.
 *
 * ما فماش في التصميم وتزاد بشكلو: غلطة الخادم، «الكود وفى وقتو»، والكود على الشاشة في جهاز التطوير وحدو.
 */
export default async function CodePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ c?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  const L = pick(locale)

  const session = await getSession()
  if (session?.citizenId) redirect(`/${locale}/citoyen`)
  const pending = typeof sp.c === 'string' && isUuid(sp.c) ? await getPendingCode(sp.c) : null
  if (!pending || pending.used_at) redirect(clientDoor(locale, '', true))
  const expired = new Date(pending.expires_at).getTime() < Date.now()
  // جهاز التطوير وحده: الكود على الشاشة، ولا رسالة خرجت
  const devCode = await devCodeFor(pending)
  const masked = ltr(maskPhone(pending.phone))
  const door = clientDoor(locale, pending.next ?? '', true)

  return (
    <AuthShell
      locale={locale}
      flow="signup"
      steps={<SignupSteps locale={locale} at={2} />}
      art={<BadgeArt locale={locale} state="wait" done={6} name={L('حسابك الجديد', 'Votre nouveau compte')} tel={`+216 ${masked}`} />}
      toast={flashOk(t, sp.ok)}
    >
      {/* 2 · الكود */}
      <section className="ax-view" data-view="code" data-root aria-labelledby="v-code-h">
        <Link className="ax-backv" href={door}>
          <svg className="i" aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
          {L('رجوع', 'Retour')}
        </Link>
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="mail" size={64} eager />
        </span>
        <h1 className="ax-h" id="v-code-h" tabIndex={-1}>
          {L('اكتب الكود', 'Saisissez le code')}
        </h1>
        <p id="code-sent-to" className="ax-sub">
          {L('بعثنا 6 أرقام للنمرة', 'Nous avons envoyé 6 chiffres au')} <b dir="ltr">{masked}</b>
          {L('، باش نتأكّدو إنها متاعك.', ', pour vérifier qu’il est bien à vous.')}{' '}
          <Link id="code-edit" className="ax-link" href={door}>
            {L('بدّل النمرة', 'Changer de numéro')}
          </Link>
        </p>
        <AxFlash err={sp.err} t={t} />
        {expired && <AxAlert tone="warn">{s.codeExpired}</AxAlert>}
        {devCode && (
          <AxAlert tone="warn" id="code-dev">
            {s.devNote} <b dir="ltr">{ltr(devCode)}</b>
          </AxAlert>
        )}
        <form id="code-form" className="ax-form" data-form="code" action={verifyPhoneCodeAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="code_id" value={pending.id} />
          <div className="ax-f">
            <p className="ax-l" id="otp-l">
              {L('الكود اللي وصلك', 'Le code reçu')}
            </p>
            {/* ستّة خانات بنفس الاسم: الخادم يلمّهم (وبلا سكريبت، الكود الكلّ في الأولى يكفي) */}
            <div className="ax-otp" dir="ltr" data-otp role="group" aria-labelledby="otp-l" aria-describedby="otp-err">
              {Array.from({ length: CODE_DIGITS }, (_, i) => (
                <input
                  key={i}
                  id={i === 0 ? 'code-input' : `code-${i + 1}`}
                  name="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={CODE_DIGITS}
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  required={i === 0}
                  aria-label={L(`الرقم ${i + 1} من ${CODE_DIGITS}`, `Chiffre ${i + 1} sur ${CODE_DIGITS}`)}
                  data-autofocus={i === 0 ? 'always' : undefined}
                />
              ))}
            </div>
            <p className="ax-err" id="otp-err">
              <span></span>
            </p>
          </div>
          <p className="ax-resend">
            {L('ما وصلكش؟', 'Pas reçu ?')}{' '}
            {/* «عاود ابعثو»: فورمولار وحدو (تحت)، بنفس الحدود وTurnstile — يستنّى 45 ثانية كي الكود توّا خرج */}
            <button id="code-resend" className="ax-link" type="submit" form="code-resend-form" data-resend data-wait={expired ? 0 : 45}>
              {L('عاود ابعثو', 'Renvoyer')}
            </button>
          </p>
          <AxSubmit id="code-submit" label={L('تأكيد', 'Confirmer')} kind="code" />
        </form>
        <form id="code-resend-form" action={resendPhoneCodeAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="code_id" value={pending.id} />
          <Turnstile />
        </form>
      </section>
      <AuthRuntime key={`${sp.err ?? ''}|${sp.ok ?? ''}|${pending.id}`} fr={locale === 'fr'} />
    </AuthShell>
  )
}
