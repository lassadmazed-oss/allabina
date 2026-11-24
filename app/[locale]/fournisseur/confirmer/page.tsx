import Link from 'next/link'
import { BrandLogo } from '@/components/Brand'
import { Banner, Flash, btnGold } from '@/components/ui'
import { confirmPartnerEmailAction } from '@/lib/actions/partner-confirm'
import { getDict, toLocale } from '@/lib/i18n'
import { peekConfirmation, verifyPage } from '@/lib/partner-confirm'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).confirm.confirmTitle, robots: { index: false } }
}

/**
 * الرابط اللي في الإيميل يجي لهنا (تأكيد إيميل الشريك، 24/11/2026). الحلّان ما يأكّدش: برامج الإيميل
 * تحلّ الروابط وحدها. الضغطة على «أكّد إيميلي» هي اللي تأكّد، وتورّي قبلها لأيّ شركة.
 */
export default async function ConfirmPartnerEmailPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ t?: string; ok?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.confirm
  const token = typeof sp.t === 'string' ? sp.t : ''
  const pending = token ? await peekConfirmation(token) : null

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div id="confirm" className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{c.confirmTitle}</h1>
          <div className="mt-4">
            <Flash ok={sp.ok} t={t} />
          </div>
          {pending ? (
            <>
              <p className="text-sm leading-7 text-ink">{c.confirmLede}</p>
              <p id="confirm-company" className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm">
                <span className="text-muted">{c.mailCompany}: </span>
                <bdi className="font-semibold text-ink">{pending.company}</bdi>
              </p>
              <form action={confirmPartnerEmailAction} className="mt-5">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="token" value={token} />
                <button id="confirm-submit" type="submit" className={`${btnGold} min-h-12 w-full px-6`}>
                  {c.confirmSubmit}
                </button>
              </form>
              <p className="mt-4 text-xs leading-5 text-muted">{c.confirmNotYou}</p>
            </>
          ) : (
            <>
              <Banner tone="bad">{c.confirmInvalid}</Banner>
              <Link href={`${verifyPage(locale)}#resend`} className={`${btnGold} mt-5 inline-flex min-h-12 items-center px-6`}>
                {c.resendSubmit}
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
