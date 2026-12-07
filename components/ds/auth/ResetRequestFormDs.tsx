import Turnstile from '@/components/Turnstile'
import AxSubmit from '@/components/ds/auth/AxSubmit'
import { IdSeg, MailField, TelField } from '@/components/ds/auth/fields'
import { Ic3d, pick } from '@/components/ds/parts'
import { requestPasswordResetAction } from '@/lib/actions/citizen-portal'
import type { Locale } from '@/lib/i18n'

/**
 * «نسيت كلمة السرّ؟» (connexion.html، شاشة reset): الرقم، ولّا إيميل الدخول للشريك وفريق اللّبنة — نفس الخانة `phone`
 * للخادم (requestPasswordResetAction: الحدود وTurnstile فيه). في شاشة الدخول (#reset) وفي صفحة الاسترجاع.
 */
export default function ResetRequestFormDs({ locale, idPrefix = 'rs' }: { locale: Locale; idPrefix?: string }) {
  const L = pick(locale)
  const fr = locale === 'fr'
  return (
    <form className="ax-form" data-form="reset" action={requestPasswordResetAction}>
      <input type="hidden" name="locale" value={locale} />
      <IdSeg fr={fr} label={L('بأشنوّة تدخل؟', 'Vous entrez avec…')} />
      <TelField id={`${idPrefix}-phone`} label={L('نمرة التليفون', 'Numéro de téléphone')} autoFocus by="phone" />
      {/* الشريك وفريق اللّبنة يدخلو بالإيميل: الرمز يمشيلهم على إيميل الدخول (نفس الخانة للخادم) */}
      <MailField id={`${idPrefix}-mail`} name="phone" label={L('الإيميل اللي تدخل بيه', 'L’e-mail de connexion')} icon={<Ic3d name="mail" size={24} />} required autoComplete="username" autoFocus by="mail" off />
      <AxSubmit label={L('كمّل', 'Continuer')} kind="reset" />
      <Turnstile />
    </form>
  )
}
