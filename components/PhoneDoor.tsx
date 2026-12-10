import Link from 'next/link'
import { Field, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { requestPhoneCodeAction } from '@/lib/actions/phone-code'
import type { Dict, Locale } from '@/lib/i18n'
import Turnstile from '@/components/Turnstile'

/**
 * «ادخل برقمك» — الاسم والرقم والإيميل (لازم من 10/12/2026، صاحب المشروع)، ثمّ كود SMS (23/11/2026: «نطلبو منه اسمه ورقم التليفون،
 * والميل اختياري»). نفس النموذج في صفحة الباب وفي المحاكي قبل ما يخرج التقدير. بلا جافاسكريبت.
 * الوجهة تمشي معه في خانة مخفيّة؛ الاسم والرقم لا يمشيان في أيّ عنوان.
 *
 * `full` (صفحة «أنشئ حسابك»، على طريقة مزاد، 03/12/2026): الاسم، التليفون بـ+216، الولاية، كلمة السرّ، والموافقة
 * على سياسة الخصوصية — ثمّ الكود. كلمة السرّ والولاية يتسجّلو على الحساب الجديد بعد الكود (lib/door-signup.ts).
 * المحاكي يقعد بالنموذج القصير.
 */
export default function PhoneDoor({
  locale,
  t,
  next,
  idPrefix = 'door',
  submit,
  full = false,
  governorates = [],
}: {
  locale: Locale
  t: Dict
  next: string
  idPrefix?: string
  submit?: string
  full?: boolean
  governorates?: { code: string; name: string }[]
}) {
  const s = t.sms
  const a = t.authScreen
  return (
    <form id={`${idPrefix}-form`} action={requestPhoneCodeAction} className="grid gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {full && <input type="hidden" name="door" value="full" />}
      {/* خانة لا يراها الناس: من ملأها روبوت */}
      <div aria-hidden="true" className="hidden">
        <label>
          Company URL
          <input name="company_url" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Field label={s.name}>
        <input id={`${idPrefix}-name`} name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="ui-input" />
      </Field>
      {full ? (
        <Field label={a.phone}>
          <span dir="ltr" className="flex">
            <span className="num inline-flex min-h-11 items-center rounded-s-lg border border-e-0 border-line-strong bg-surface-2 px-3 text-sm font-bold text-ink">+216</span>
            <input id={`${idPrefix}-phone`} name="phone" type="tel" inputMode="numeric" dir="ltr" required autoComplete="tel-national" className={`${inputCls} num rounded-s-none`} />
          </span>
        </Field>
      ) : (
        <Field label={s.phone} hint={s.phoneHint}>
          <input id={`${idPrefix}-phone`} name="phone" type="tel" inputMode="numeric" dir="ltr" required autoComplete="tel-national" className={`${inputCls} num`} />
        </Field>
      )}
      {full ? (
        <>
          <Field label={a.governorate}>
            <select id={`${idPrefix}-gov`} name="governorate" required defaultValue="" className="ui-input appearance-none">
              <option value="" disabled>
                {a.governorateChoose}
              </option>
              {governorates.map((g) => (
                <option key={g.code} value={g.code}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={a.password}>
            <input id={`${idPrefix}-password`} name="password" type="password" dir="ltr" required minLength={8} maxLength={72} autoComplete="new-password" className="ui-input" />
          </Field>
          <label className="flex items-start gap-2.5 text-sm leading-6 text-ink-soft">
            <input id={`${idPrefix}-terms`} type="checkbox" name="accepted" required className="mt-1 size-4 shrink-0 accent-[#12313c]" />
            <span>
              {a.termsA}{' '}
              <Link href={`/${locale}/conditions`} target="_blank" rel="opener" className="font-semibold text-ink underline underline-offset-4">
                {t.legal.termsTitle}
              </Link>{' '}
              {t.legal.termsAnd}{' '}
              <Link href={`/${locale}/confidentialite`} target="_blank" rel="opener" className="font-semibold text-ink underline underline-offset-4">
                {a.termsLink}
              </Link>
              .
            </span>
          </label>
          <button id={`${idPrefix}-submit`} type="submit" className={`${btnPrimary} min-h-12 w-full text-base`}>
            {submit ?? a.createAccount}
          </button>
        </>
      ) : (
        <>
          <Field label={s.email} hint={s.emailHint}>
            <input id={`${idPrefix}-email`} name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" className="ui-input" />
          </Field>
          <button id={`${idPrefix}-submit`} type="submit" className={`${btnGold} min-h-12 w-full text-base`}>
            {submit ?? s.sendCode}
          </button>
          <p className="text-xs leading-6 text-muted">
            {s.consent}{' '}
            <Link href={`/${locale}/conditions`} target="_blank" rel="opener" className="font-semibold text-brand underline underline-offset-4">
              {t.legal.termsTitle}
            </Link>{' '}
            {t.legal.termsAnd}{' '}
            <Link href={`/${locale}/confidentialite`} target="_blank" rel="opener" className="font-semibold text-brand underline underline-offset-4">
              {t.legal.privacyTitle}
            </Link>
            .
          </p>
        </>
      )}
      <Turnstile />
    </form>
  )
}
