import Link from 'next/link'
import { redirect } from 'next/navigation'
import AuthScreen from '@/components/AuthScreen'
import Icon from '@/components/Icon'
import { Banner, Flash, btnGhost, btnPrimary, inputCls } from '@/components/ui'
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
  if (session?.citizenId) redirect(`/${locale}/citoyen`)
  const pending = typeof sp.c === 'string' && isUuid(sp.c) ? await getPendingCode(sp.c) : null
  if (!pending || pending.used_at) redirect(clientDoor(locale, '', true))
  const expired = new Date(pending.expires_at).getTime() < Date.now()
  // جهاز التطوير وحده: الكود على الشاشة، ولا رسالة خرجت
  const devCode = await devCodeFor(pending)

  // على طريقة مزاد (03/12/2026): «ثبّت رقمك» في كارت وحدو — أيقونة، الرقم مخبّي، الكود، «عاود ابعث» و«بدّل معلوماتي»
  const a = t.authScreen
  return (
    <AuthScreen
      locale={locale}
      t={t}
      title={a.verifyTitle}
      below={
        <p>
          <Link id="code-edit" href={clientDoor(locale, pending.next ?? '', true)} className="font-semibold text-ink underline underline-offset-4">
            {a.editInfo}
          </Link>
        </p>
      }
    >
      <div className="rounded-2xl border border-line bg-surface-2 p-5 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand text-white">
          <Icon name="phone" className="size-6" />
        </span>
        <p id="code-sent-to" className="mt-3 text-sm leading-7 text-ink-soft">
          {a.verifyLede} <span className="num font-bold text-ink">{ltr(maskPhone(pending.phone))}</span>
        </p>
      </div>
      <div className="mt-4">
        <Flash ok={sp.ok} err={sp.err} t={t} />
      </div>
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
          <span className="sr-only">{s.code}</span>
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
            placeholder={'•'.repeat(CODE_DIGITS)}
            className={`${inputCls} num min-h-14 text-center text-2xl font-bold tracking-[0.5em]`}
          />
        </label>
        <button id="code-submit" type="submit" className={`${btnPrimary} min-h-12 w-full text-base`}>
          {a.verifySubmit}
        </button>
      </form>

      <form action={resendPhoneCodeAction} className="mt-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="code_id" value={pending.id} />
        <button id="code-resend" type="submit" className={`${btnGhost} w-full`}>
          {s.resend}
        </button>
        <p className="mt-2 text-center text-xs leading-6 text-muted">{s.resendHint}</p>
        <Turnstile />
      </form>
    </AuthScreen>
  )
}
