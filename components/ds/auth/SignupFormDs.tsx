import Link from 'next/link'
import Turnstile from '@/components/Turnstile'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { Ic3d, pick } from '@/components/ds/parts'
import { requestPhoneCodeAction } from '@/lib/actions/phone-code'
import type { Locale } from '@/lib/i18n'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * فورمولار «أنشئ حسابك» (inscription.html كيما هو، 07/12/2026): الاسم واللقب، النمرة بـ+216، الولاية، كلمة السرّ
 * بقوّتها، «زيد إيميل» (اختياري)، والموافقة على الشروط — ثمّ الكود. الخادم كيما قبل (requestPhoneCodeAction، الباب
 * الكامل `door=full`): الاسم واللقب يتلمّو في اسم واحد، كلمة السرّ 8–72، الولاية (رمزها من القاعدة)، الموافقة واجبة،
 * الخانة المخبّية للروبوت، وTurnstile. يخدم بلا سكريبت (الخانات `required`)؛ بالسكريبت، كلام التصميم تحت كلّ خانة.
 */
export default function SignupFormDs({ locale, next, governorates, company = false }: { locale: Locale; next: string; governorates: { code: string; name: string }[]; company?: boolean }) {
  const L = pick(locale)
  // the client's question; the company's road does not ask it (the company form does, once)
  const govTitle = L('وين باش تبني؟', 'Où allez-vous construire ?')
  const ok = (
    <span className="ax-ok" aria-hidden="true">
      <svg className="i" aria-hidden="true">
        <use href={iconHref('check')} />
      </svg>
    </span>
  )
  const err = (id: string) => (
    <p className="ax-err" id={id}>
      <span></span>
    </p>
  )
  const check = (
    <svg className="i" aria-hidden="true">
      <use href={iconHref('check')} />
    </svg>
  )
  return (
    <form id="door-form" className="ax-form" data-form="signup" action={requestPhoneCodeAction}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="door" value="full" />
      {/* خانة لا يراها الناس: من ملأها روبوت */}
      <div aria-hidden="true" hidden>
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="ax-two">
        <div className="ax-f">
          <label className="ax-l" htmlFor="door-first">
            {L('الاسم', 'Prénom')}
          </label>
          <div className="ax-box">
            <input className="ax-in" id="door-first" name="first" required minLength={2} maxLength={60} autoComplete="given-name" placeholder={L('أمين', 'Amine')} data-namein data-autofocus aria-describedby="door-first-err" />
            {ok}
          </div>
          {err('door-first-err')}
        </div>
        <div className="ax-f">
          <label className="ax-l" htmlFor="door-last">
            {L('اللقب', 'Nom')}
          </label>
          <div className="ax-box">
            <input className="ax-in" id="door-last" name="last" required minLength={2} maxLength={60} autoComplete="family-name" placeholder={L('بن صالح', 'Ben Salah')} data-namein aria-describedby="door-last-err" />
            {ok}
          </div>
          {err('door-last-err')}
        </div>
      </div>
      <div className="ax-f">
        <label className="ax-l" htmlFor="door-phone">
          {L('نمرة التليفون', 'Numéro de téléphone')}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-cc">
            <svg aria-hidden="true">
              <use href={iconHref('tn')} />
            </svg>
            +216
          </span>
          <input className="ax-in ax-tel" id="door-phone" name="phone" type="tel" inputMode="numeric" dir="ltr" required autoComplete="tel-national" placeholder="20 123 456" data-tel aria-describedby="door-phone-err" />
          {ok}
        </div>
        {err('door-phone-err')}
      </div>
      {/* the company's road (Saif 10/12/2026): its governorate is asked once, in the company form — not here too */}
      {!company && (
      <div className="ax-f" data-picker>
        <label className="ax-l" htmlFor="door-gov">
          {L('الولاية', 'Gouvernorat')}
        </label>
        <div className="ax-box fld">
          <span className="ax-ic">
            <Ic3d name="pin" size={24} eager />
          </span>
          <select className="ax-in ax-sel" id="door-gov" name="governorate" required defaultValue="" data-pk-title={govTitle} aria-describedby="door-gov-err">
            <option value="">{govTitle}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        {err('door-gov-err')}
      </div>
      )}
      <div className="ax-f">
        <label className="ax-l" htmlFor="door-password">
          {L('كلمة السرّ', 'Mot de passe')}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-ic">
            <Ic3d name="key" size={24} eager />
          </span>
          <input className="ax-in" id="door-password" name="password" type="password" dir="ltr" required minLength={8} maxLength={72} autoComplete="new-password" placeholder="••••••••" data-strength aria-describedby="door-password-err" />
          <button className="ax-eye" type="button" data-eye aria-pressed="false" aria-label={L('ورّي كلمة السرّ', 'Afficher le mot de passe')}>
            <svg className="i i-a" aria-hidden="true">
              <use href={iconHref('eye')} />
            </svg>
            <svg className="i i-b" aria-hidden="true">
              <use href={iconHref('eye-off')} />
            </svg>
          </button>
        </div>
        <div className="ax-meter">
          <span className="ax-bars" data-s="0" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </span>
          <ul className="ax-rules" aria-label={L('شروط كلمة السرّ', 'Règles du mot de passe')}>
            <li data-rule="len">
              {check}
              {L('8 حروف', '8 caractères')}
            </li>
            <li data-rule="num">
              {check}
              {L('رقم', 'un chiffre')}
            </li>
            <li data-rule="abc">
              {check}
              {L('حرف', 'une lettre')}
            </li>
          </ul>
        </div>
        <p className="ax-hint" data-caps hidden>
          {L('انتبه: الـ Caps Lock مشعول.', 'Attention : la touche Verr. Maj est activée.')}
        </p>
        {err('door-password-err')}
      </div>
      {/* required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase») */}
      <div className="ax-f">
        <label className="ax-l" htmlFor="door-email">
          {L('الإيميل', 'E-mail')}
        </label>
        <div className="ax-box" dir="ltr">
          <span className="ax-ic">
            <Ic3d name="mail" size={24} />
          </span>
          <input className="ax-in" id="door-email" name="email" type="email" inputMode="email" dir="ltr" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="nom@exemple.com" data-mail aria-describedby="door-email-err" />
          {ok}
        </div>
        {err('door-email-err')}
      </div>
      <div className="ax-f">
        <label className="ax-check">
          <input id="door-terms" type="checkbox" name="accepted" required aria-describedby="door-terms-err" />
          <span className="ax-cb" aria-hidden="true">
            {check}
          </span>
          <span>
            {L('قريت ونوافق على', 'J’ai lu et j’accepte les')}{' '}
            <b>
              <Link href={`/${locale}/conditions`} target="_blank" rel="opener">
                {L('شروط الاستعمال', 'conditions d’utilisation')}
              </Link>
            </b>{' '}
            {L('و', 'et la ')}
            <b>
              <Link href={`/${locale}/confidentialite`} target="_blank" rel="opener">
                {L('سياسة الخصوصية', 'politique de confidentialité')}
              </Link>
            </b>
            .
          </span>
        </label>
        {err('door-terms-err')}
      </div>
      <AxSubmit id="door-submit" label={L('أنشئ حسابي', 'Créer mon compte')} kind="signup" />
      <Turnstile />
    </form>
  )
}
