import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { Banner, Field, Flash, btnGold, inputCls } from '@/components/ui'
import { resendPartnerConfirmAction } from '@/lib/actions/partner-confirm'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import Turnstile from '@/components/Turnstile'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).confirm.verifyTitle, robots: { index: false } }
}

/**
 * «تثبّت من إيميلك» (تأكيد إيميل الشريك، 24/11/2026): بعد «سجّل شركتك»، والرابط مشى للإيميل اللي
 * كتبو. منها يطلب رابط جديد. لا إيميل في العنوان: يكتبو هو في الخانة.
 */
export default async function VerifyPartnerEmailPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.confirm
  const card = 'mt-6 rounded-2xl border border-line bg-surface p-6'

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>

        <div id="verify" className={card}>
          <h1 className="display text-xl font-bold text-brand">{c.verifyTitle}</h1>
          <div className="mt-4">
            <Flash ok={sp.ok} err={sp.err} t={t} />
          </div>
          {sp.err !== 'confirm_not_sent' && <p className="text-sm leading-7 text-ink">{c.verifyLede}</p>}
          <ul className="mt-4 grid gap-2 text-sm leading-6 text-muted">
            <li>{c.verifyValid}</li>
            <li>{c.verifySpam}</li>
            <li>{c.verifyAfter}</li>
          </ul>
        </div>

        <div id="resend" className={card}>
          <h2 className="display text-lg font-bold text-brand">{c.resendTitle}</h2>
          <p className="mt-1 mb-5 text-sm text-muted">{c.resendLede}</p>
          <form action={resendPartnerConfirmAction} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <Field label={c.resendEmail}>
              <input id="cf-email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" className={inputCls} />
            </Field>
            <button type="submit" className={`${btnGold} min-h-12 px-6`}>
              {c.resendSubmit}
            </button>
            <Turnstile />
          </form>
        </div>

        <div className="mt-4">
          <Banner tone="info">
            {c.verifyHelp}{' '}
            <a href={companyPhoneHref()} className="font-semibold underline underline-offset-4">
              {ltr(companyPhoneLabel())}
            </a>
          </Banner>
        </div>

        <p className="mt-4 text-center text-sm text-muted">
          {t.portal.haveAccount}{' '}
          <Link href={`/${locale}/connexion`} className="font-semibold text-brand underline underline-offset-4">
            {t.common.login}
          </Link>
        </p>
      </div>
    </div>
  )
}
