import Link from 'next/link'
import { BrandLogo, BrandMark } from '@/components/Brand'
import { AlreadyIn } from '@/components/AccountGate'
import PendingPicks from '@/components/PendingPicks'
import { CitizenSignupForm } from '@/components/CitizenForms'
import ClientLinkForm from '@/components/ClientLinkForm'
import { redirect } from 'next/navigation'
import { getSession, type Session } from '@/lib/auth'
import { phoneOfAlias } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { codeFlow } from '@/lib/phone-codes'
import { getGovernorates } from '@/lib/queries'
import { clientDoor } from '@/lib/sms'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).space.signupTitle }
}

/**
 * «Création d'un compte» (§2.1): رقم هاتف وكلمة سرّ — بلا رمز SMS (قرار
 * 17/11/2026). رقمٌ له ملفّ عند اللَّبنة لا يُنشأ له حساب من هنا: يُفعَّل
 * برمز يمليه عون بعد التثبّت من صاحبه.
 *
 * الحساب الواحد (الدفعة الثانية، 26/11/2026): داخل بحساب ما فيهوش ملفّ حريف (شريك، فريق)؟ ما عادش «اخرج
 * وادخل بحساب آخر» — «افتح فضاء الحريف» في نفس الحساب، ويرجع للشاشة اللي كان يقصدها.
 */
export default async function CitizenSignupPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ next?: string }>
}) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)

  const asked = String((await searchParams).next ?? '')
  const session = await getSession()
  if (session && !session.citizenId) return <OpenClientSpace locale={locale} session={session} next={citizenNext(asked, locale)} />
  if (session) return <AlreadyIn locale={locale} t={t} session={session} back="citoyen/inscription" next={asked || undefined} />

  // الدخول بكود SMS مفتوح (23/11/2026): الباب هو «ادخل برقمك» — الاسم والرقم والكود، بلا كلمة سرّ.
  // مسكّر (الإدارة، المفتاح، أو السقف اليومي): هذه الصفحة كما كانت
  if (await codeFlow()) redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))

  const next = citizenNext(asked, locale)
  const governorates = await getGovernorates()

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.space.signupTitle}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{t.space.signupLede}</p>
          <PendingPicks locale={locale} t={t} />
          <CitizenSignupForm
            locale={locale}
            next={next}
            labels={{
              fullName: t.citizens.fullName,
              phone: t.citizens.phone,
              phoneHint: t.citizens.phoneHint,
              governorate: t.citizens.governorate,
              email: t.citizens.email,
              emailHint: t.notify.emailHint,
              optional: t.common.optional,
              password: t.auth.password,
              passwordHint: t.err.password_short,
              password2: t.space.password2,
              submit: t.space.signupSubmit,
            }}
            errors={t.err}
            governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
          />
        </div>
        <p className="mt-4 text-center text-sm text-muted">
          {t.space.haveAccount}{' '}
          <Link href={`/${locale}/connexion?next=${encodeURIComponent(next)}`} className="font-semibold text-brand underline underline-offset-4">
            {t.common.login}
          </Link>
          {' · '}
          <Link href={`/${locale}/citoyen/mot-de-passe`} className="font-semibold text-brand underline underline-offset-4">
            {t.auth.forgot}
          </Link>
        </p>
      </div>
    </div>
  )
}

/** «افتح فضاء الحريف» لحساب داخل بلا ملفّ: الاسم والرقم والولاية من حسابو وشركتو، يبدّلهم كي يحبّ */
async function OpenClientSpace({ locale, session, next }: { locale: ReturnType<typeof toLocale>; session: Session; next: string }) {
  const t = getDict(locale)
  const [governorates, { data: auth }, { data: me }, { data: company }] = await Promise.all([
    getGovernorates(),
    sb().auth.admin.getUserById(session.userId),
    sb().from('users').select('phone, email').eq('id', session.userId).maybeSingle(),
    sb().from('suppliers').select('phone, email, governorate_code').eq('user_id', session.userId).maybeSingle(),
  ])
  // حساب بالرقم: الرقم اللي يدخل بيه، ثابت
  const loginPhone = phoneOfAlias(auth.user?.email)
  const prefill = {
    fullName: session.fullName,
    phone: loginPhone ?? ((me?.phone as string | null) || (company?.phone as string | null) || ''),
    governorate: (company?.governorate_code as string | null) ?? '',
    email: (company?.email as string | null) || (me?.email as string | null) || '',
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div id="client-link" className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.space.linkTitle}</h1>
          <p className="mt-1 mb-5 text-sm leading-7 text-muted">{t.space.linkLede}</p>
          <p id="kl-account" className="mb-5 rounded-lg bg-canvas px-4 py-2.5 text-sm">
            <span className="block text-xs text-muted">{t.portal.linkAccount}</span>
            <bdi className="block font-semibold text-ink">{session.fullName}</bdi>
          </p>
          <PendingPicks locale={locale} t={t} />
          <ClientLinkForm
            locale={locale}
            next={next}
            labels={{
              fullName: t.citizens.fullName,
              phone: t.citizens.phone,
              phoneHint: t.citizens.phoneHint,
              phoneLockedHint: t.space.linkPhoneLocked,
              governorate: t.citizens.governorate,
              email: t.citizens.email,
              emailHint: t.notify.emailHint,
              optional: t.common.optional,
              submit: t.space.linkSubmit,
            }}
            errors={t.err}
            governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
            prefill={prefill}
            phoneLocked={!!loginPhone}
          />
        </div>
      </div>
    </div>
  )
}
