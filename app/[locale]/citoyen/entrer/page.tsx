import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlreadyIn } from '@/components/AccountGate'
import PendingPicks from '@/components/PendingPicks'
import { BrandLogo } from '@/components/Brand'
import PhoneDoor from '@/components/PhoneDoor'
import { Flash } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { codeFlow } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sms.title }
}

/**
 * «ادخل برقمك» — باب الحريف بكود SMS (23/11/2026): الاسم والرقم، يجيه كود، يدخلو، وعندو حساب من أوّل
 * لحظة — بلا كلمة سرّ. رقم جديد يُفتح له ملفّ؛ رقم معروف يدخل لحسابه.
 * الكود مسكّر (الإدارة، أو المفتاح ناقص)؟ الباب القديم: التسجيل بكلمة السرّ، بنفس الوجهة.
 */
export default async function EnterPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.sms
  const asked = typeof sp.next === 'string' ? sp.next : ''
  // وجهة حريف من الموقع وحدها؛ غيرها يُرمى
  const next = asked !== '' && citizenNext(asked, locale) === asked ? asked : ''

  const session = await getSession()
  if (session?.kind === 'citizen') redirect(next || `/${locale}/citoyen`)
  if (session) return <AlreadyIn locale={locale} t={t} session={session} back="connexion" next={next || undefined} />
  if (!(await codeFlow())) redirect(clientDoor(locale, next, false))

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{s.title}</h1>
          <p className="mt-1 mb-5 text-sm leading-7 text-muted">{s.lede}</p>
          <Flash ok={sp.ok} err={sp.err} t={t} />
          <PendingPicks locale={locale} t={t} />
          <PhoneDoor locale={locale} t={t} next={next} />
        </div>
        <p className="mt-4 text-center text-sm text-muted">
          {s.havePassword}{' '}
          <Link id="door-password" href={`/${locale}/connexion${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-brand underline underline-offset-4">
            {s.usePassword}
          </Link>
        </p>
      </div>
    </div>
  )
}
