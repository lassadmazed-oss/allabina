import Link from 'next/link'
import { Field, btnGold, inputCls } from '@/components/ui'
import { requestPhoneCodeAction } from '@/lib/actions/phone-code'
import type { Dict, Locale } from '@/lib/i18n'
import Turnstile from '@/components/Turnstile'

/**
 * «ادخل برقمك» — الاسم والرقم (والإيميل اختياري)، ثمّ كود SMS (23/11/2026: «نطلبو منه اسمه ورقم التليفون،
 * والميل اختياري»). نفس النموذج في صفحة الباب وفي المحاكي قبل ما يخرج التقدير. بلا جافاسكريبت.
 * الوجهة تمشي معه في خانة مخفيّة؛ الاسم والرقم لا يمشيان في أيّ عنوان.
 */
export default function PhoneDoor({ locale, t, next, idPrefix = 'door', submit }: { locale: Locale; t: Dict; next: string; idPrefix?: string; submit?: string }) {
  const s = t.sms
  return (
    <form id={`${idPrefix}-form`} action={requestPhoneCodeAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {/* خانة لا يراها الناس: من ملأها روبوت */}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Field label={s.name}>
        <input id={`${idPrefix}-name`} name="full_name" required minLength={2} maxLength={120} autoComplete="name" className={inputCls} />
      </Field>
      <Field label={s.phone} hint={s.phoneHint}>
        <input id={`${idPrefix}-phone`} name="phone" type="tel" inputMode="numeric" dir="ltr" required autoComplete="tel-national" className={`${inputCls} num`} />
      </Field>
      <Field label={s.email} hint={s.emailHint} optional={t.common.optional}>
        <input id={`${idPrefix}-email`} name="email" type="email" dir="ltr" maxLength={254} autoComplete="email" className={inputCls} />
      </Field>
      <button id={`${idPrefix}-submit`} type="submit" className={`${btnGold} min-h-12 w-full text-base`}>
        {submit ?? s.sendCode}
      </button>
      <p className="text-xs leading-6 text-muted">
        {s.consent}{' '}
        <Link href={`/${locale}/confidentialite`} target="_blank" className="font-semibold text-brand underline underline-offset-4">
          {t.legal.privacyTitle}
        </Link>
        .
      </p>
      <Turnstile />
    </form>
  )
}
