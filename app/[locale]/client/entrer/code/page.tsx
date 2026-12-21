import Link from 'next/link'
import { redirect } from 'next/navigation'
import Turnstile from '@/components/Turnstile'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { AxAlert, AxFlash, SignupSteps, flashOk } from '@/components/ds/auth/AuthShell'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import CodeField from '@/components/ds/auth/CodeField'
import CodeHelp from '@/components/ds/auth/CodeHelp'
import { Ic3d, pick } from '@/components/ds/parts'
import { resendPhoneCodeAction, verifyPhoneCodeAction } from '@/lib/actions/phone-code'
import { getSession } from '@/lib/auth'
import { readDoorSignup } from '@/lib/door-signup'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { forCompany } from '@/lib/i18n/v4/company-door'
import { maskEmail } from '@/lib/password-reset'
import { devCodeFor, getPendingCode } from '@/lib/phone-codes'
import { phoneKnown } from '@/lib/phone-login'
import { CODE_DIGITS, canMailCode, clientDoor, maskPhone } from '@/lib/sms'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.codeTitle, robots: { index: false, follow: false } }
}

/**
 * «اكتب الكود» = شاشة الكود متاع inscription.html (07/12/2026): الكود في خانة وحدة (صاحب المشروع 08/12/2026: الستّة
 * خانات ما كانتش تقبل الكتيبة السريعة) تتعبّى، تتلصق، وتبعث وحدها كي تكمل، «عاود ابعثو» بالعدّاد، والبطاقة على جنب تستنّى الطابع. الرقم مخبّي (أوّل رقمين وآخر ثلاثة)، والعنوان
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

  // السرعة 18 (21/12/2026): الجلسة والكود المستنّي مع بعضهم، ومن بعد «الكود على الشاشة؟» و«الرقم معروف؟» مع بعضهم
  // (كانو أربع رحلات وحدة ورا وحدة) — قراية برك، والتحويلات في نفس بلايصها
  const [session, pending] = await Promise.all([getSession(), typeof sp.c === 'string' && isUuid(sp.c) ? getPendingCode(sp.c) : Promise.resolve(null)])
  if (session?.citizenId) redirect(`/${locale}/client`)
  if (!pending || pending.used_at) redirect(clientDoor(locale, '', true))
  const expired = new Date(pending.expires_at).getTime() < Date.now()
  // جهاز التطوير وحده: الكود على الشاشة، ولا رسالة خرجت
  const [devCode, known] = await Promise.all([devCodeFor(pending), pending.email ? phoneKnown(pending.phone) : Promise.resolve(false)])
  const masked = ltr(maskPhone(pending.phone))
  const door = clientDoor(locale, pending.next ?? '', true)
  // «ما وصلكش الكود؟» (10/12/2026): the password door, unless a NEW account waits for this code (its password comes after)
  const signup = await readDoorSignup(pending.id)
  const password = signup ? null : `/${locale}/connexion${pending.next ? `?next=${encodeURIComponent(pending.next)}` : ''}`
  // «ابعثلي الكود بالإيميل» (Saif 14/12/2026: «الميساج راهو ما يوصلش»): a NEW number only, on the e-mail typed with it
  const byMail = pending.channel === 'email' && pending.email ? maskEmail(pending.email) : null
  const mail = pending.email && canMailCode({ email: pending.email, phoneKnown: known }) ? maskEmail(pending.email) : null

  return (
    <AuthShell
      locale={locale}
      flow="signup"
      steps={<SignupSteps locale={locale} at={2} />}
      toast={flashOk(t, sp.ok)}
      pro={!forCompany(pending.next ?? '', locale)}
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
          {byMail ? (
            <>
              {L('بعثنا 6 أرقام للإيميل', 'Nous avons envoyé 6 chiffres à')} <b dir="ltr">{byMail}</b>
              {L('. ما لقيتوش؟ شوف في Spam ولّا «Promotions».', '. Introuvable ? Regardez dans les spams ou « Promotions ».')}{' '}
            </>
          ) : (
            <>
              {L('بعثنا كود من 6 أرقام للرقم', 'Nous avons envoyé 6 chiffres au')} <b dir="ltr">{masked}</b>
              {L('، باش نتأكّدو إنها متاعك.', ', pour vérifier qu’il est bien à vous.')}{' '}
            </>
          )}
          <Link id="code-edit" className="ax-link" href={door}>
            {L('بدّل الرقم', 'Changer de numéro')}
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
            <label className="ax-l" htmlFor="code-input">
              {L('الكود اللي وصلك', 'Le code reçu')}
            </label>
            {/* خانة وحدة (صاحب المشروع 08/12/2026): تقبل الكتيبة السريعة، اللصق وتعبئة التليفون من الرسالة، وتبعث وحدها كي تكمل */}
            <CodeField id="code-input" n={CODE_DIGITS} describedBy="otp-err" autoFocus />
            <p className="ax-err" id="otp-err">
              <span></span>
            </p>
          </div>
          <AxSubmit id="code-submit" label={L('تأكيد', 'Confirmer')} kind="code" />
        </form>
        {/* «ما وصلكش الكود؟»: «عاود ابعثو» بعدّادو (45 ثانية كي الكود توّا خرج)، وبعد 30 ثانية الواتساب وكلمة السرّ */}
        <CodeHelp locale={locale} wait={expired ? 0 : 45} now={expired} password={password} mail={mail} />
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
