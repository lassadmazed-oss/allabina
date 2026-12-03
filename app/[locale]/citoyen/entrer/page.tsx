import Link from 'next/link'
import { redirect } from 'next/navigation'
import PendingPicks from '@/components/PendingPicks'
import AuthScreen from '@/components/AuthScreen'
import PhoneDoor from '@/components/PhoneDoor'
import { Flash } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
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
  if (session?.citizenId) redirect(next || `/${locale}/citoyen`)
  // الحساب الواحد (الدفعة الثانية، 26/11/2026): داخل بلا ملفّ حريف؟ «افتح فضاء الحريف» في نفس الحساب
  if (session) redirect(clientDoor(locale, next, false))
  if (!(await codeFlow())) redirect(clientDoor(locale, next, false))

  // «أنشئ حسابك» على طريقة مزاد (03/12/2026): الاسم، التليفون بـ+216، الولاية، كلمة السرّ، الموافقة — ثمّ الكود
  const a = t.authScreen
  const govs = (await getGovernorates()).map((g) => ({ code: g.code, name: nameOf(locale, g) }))
  return (
    <AuthScreen
      locale={locale}
      t={t}
      title={a.signupTitle}
      below={
        <p>
          {a.haveAccount}{' '}
          <Link id="door-password" href={`/${locale}/connexion${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-semibold text-ink underline underline-offset-4">
            {a.login}
          </Link>
        </p>
      }
    >
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PendingPicks locale={locale} t={t} />
      <PhoneDoor locale={locale} t={t} next={next} full governorates={govs} />
    </AuthScreen>
  )
}
