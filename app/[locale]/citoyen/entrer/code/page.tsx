import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandLogo } from '@/components/Brand'
import { Banner, Flash, btnGhost, btnGold, inputCls } from '@/components/ui'
import { resendPhoneCodeAction, verifyPhoneCodeAction } from '@/lib/actions/phone-code'
import { getSession } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { devCodeFor, getPendingCode } from '@/lib/phone-codes'
import { CODE_DIGITS, clientDoor, maskPhone } from '@/lib/sms'
import Turnstile from '@/components/Turnstile'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.codeTitle, robots: { index: false, follow: false } }
}

/**
 * شاشة الكود: الرقم مخبّي (أوّل رقمين وآخر ثلاثة)، خانة واحدة، و«عاود ابعث». العنوان يحمل معرّف طلب
 * الكود وحدو — لا رقم ولا اسم. كود استُعمل أو طلب غير معروف يرجّع للباب.
 */
export default async function CodePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ c?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms

  const session = await getSession()
  if (session?.kind === 'citizen') redirect(`/${locale}/citoyen`)
  const pending = typeof sp.c === 'string' && isUuid(sp.c) ? await getPendingCode(sp.c) : null
  if (!pending || pending.used_at) redirect(clientDoor(locale, '', true))
  const expired = new Date(pending.expires_at).getTime() < Date.now()
  // جهاز التطوير وحده: الكود على الشاشة، ولا رسالة خرجت
  const devCode = await devCodeFor(pending)

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{s.codeTitle}</h1>
          <p id="code-sent-to" className="mt-1 mb-5 text-sm leading-7 text-muted">
            {s.codeLede} <span className="num font-semibold text-ink">{ltr(maskPhone(pending.phone))}</span>
          </p>
          <Flash ok={sp.ok} err={sp.err} t={t} />
          {expired && (
            <div className="mb-4">
              <Banner tone="warn">{s.codeExpired}</Banner>
            </div>
          )}
          {devCode && (
            <p id="code-dev" className="mb-4 rounded-xl border border-dashed border-gold bg-gold-soft px-3 py-2 text-sm text-brand-deep">
              {s.devNote} <span className="num font-bold">{ltr(devCode)}</span>
            </p>
          )}

          <form id="code-form" action={verifyPhoneCodeAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code_id" value={pending.id} />
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-ink-soft">{s.code}</span>
              <input
                id="code-input"
                name="code"
                required
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                minLength={CODE_DIGITS}
                maxLength={CODE_DIGITS}
                dir="ltr"
                className={`${inputCls} num text-center text-2xl font-bold tracking-[0.4em]`}
              />
            </label>
            <button id="code-submit" type="submit" className={`${btnGold} min-h-12 w-full text-base`}>
              {s.enter}
            </button>
          </form>

          <form action={resendPhoneCodeAction} className="mt-4 border-t border-line pt-4">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code_id" value={pending.id} />
            <p className="mb-2 text-xs leading-6 text-muted">{s.resendHint}</p>
            <button id="code-resend" type="submit" className={`${btnGhost} w-full`}>
              {s.resend}
            </button>
            <Turnstile />
          </form>
        </div>
        <p className="mt-4 text-center text-sm">
          <Link href={clientDoor(locale, pending.next ?? '', true)} className="font-semibold text-brand underline underline-offset-4">
            {s.changeNumber}
          </Link>
        </p>
      </div>
    </div>
  )
}
