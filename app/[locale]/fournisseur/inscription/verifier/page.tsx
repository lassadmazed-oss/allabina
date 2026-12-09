import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { Field, Flash, btnGold } from '@/components/ui'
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
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-5 sm:py-8">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-12 w-auto sm:h-16" />
        </Link>

        {/* one card: «check your email», then «the link didn't arrive?» under a line (company space batch 2, manager 09/12/2026: one screen) */}
        <div id="verify" className="mt-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h1 className="display text-xl font-bold text-brand">{c.verifyTitle}</h1>
          <div className="mt-3 empty:hidden">
            <Flash ok={sp.ok} err={sp.err} t={t} />
          </div>
          {/* every message here is about the link (a broken one, one not sent, a resend): it takes the opening line's place */}
          {!sp.ok && !sp.err && <p className="mt-2 text-sm leading-6 text-ink">{c.verifyLede}</p>}
          <ul className="mt-3 grid list-disc gap-1 ps-5 text-sm leading-5 text-muted">
            <li>{c.verifyValid}</li>
            <li>{c.verifySpam}</li>
            <li>{c.verifyAfter}</li>
          </ul>

          <section id="resend" className="mt-4 scroll-mt-4 border-t border-line pt-4">
            <h2 className="display text-lg font-bold text-brand">{c.resendTitle}</h2>
            <p className="mt-1 mb-3 text-sm text-muted">{c.resendLede}</p>
            <form action={resendPartnerConfirmAction} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={c.resendEmail}>
                <input id="cf-email" name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email" className="ui-input" />
              </Field>
              <button type="submit" className={`${btnGold} min-h-12 px-6`}>
                {c.resendSubmit}
              </button>
              <Turnstile />
            </form>
          </section>
        </div>

        <p id="verify-help" className="mt-3 text-center text-sm text-muted">
          {c.verifyHelp}{' '}
          <a href={companyPhoneHref()} className="font-semibold text-ink underline underline-offset-4">
            {ltr(companyPhoneLabel())}
          </a>
        </p>
        <p className="mt-1 text-center text-sm text-muted">
          {t.portal.haveAccount}{' '}
          <Link href={`/${locale}/connexion`} className="font-semibold text-brand underline underline-offset-4">
            {t.common.login}
          </Link>
        </p>
      </div>
    </div>
  )
}
