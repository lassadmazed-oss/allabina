import Link from 'next/link'
import { redirect } from 'next/navigation'
import PendingPicks from '@/components/PendingPicks'
import AlreadyInDs from '@/components/ds/auth/AlreadyInDs'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { errsOf } from '@/components/ds/auth/AuthShell'
import ClientLinkFormDs from '@/components/ds/auth/ClientLinkFormDs'
import SignupPassFormDs from '@/components/ds/auth/SignupPassFormDs'
import { Ic3d, pick } from '@/components/ds/parts'
import { getSession, type Session } from '@/lib/auth'
import { phoneOfAlias } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import { getDict, nameOf, toLocale, type Locale } from '@/lib/i18n'
import { companyDoorText, forCompany } from '@/lib/i18n/v4/company-door'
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
 *
 * في إطار inscription.html (07/12/2026)، كارت واحد في الوسط من 08/12/2026 (AuthShell): «التأكيد» (كلمة السرّ مرّتين)
 * في بلاصة الشروط، على خاطر الباب هذا ما فيهوش موافقة. الكود محلول؟ الباب بالكود (entrer).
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
  const L = pick(locale)

  const asked = String((await searchParams).next ?? '')
  const session = await getSession()
  if (session && !session.citizenId) return <OpenClientSpace locale={locale} session={session} next={citizenNext(asked, locale)} />
  if (session) return <AlreadyInDs locale={locale} t={t} session={session} back="citoyen/inscription" next={asked || undefined} />

  // الدخول بكود SMS مفتوح (23/11/2026): الباب هو «ادخل برقمك» — الاسم والرقم والكود، بلا كلمة سرّ.
  // مسكّر (الإدارة، المفتاح، أو السقف اليومي): هذه الصفحة كما كانت
  if (await codeFlow()) redirect(clientDoor(locale, asked !== '' && citizenNext(asked, locale) === asked ? asked : '', true))

  const next = citizenNext(asked, locale)
  // جاء من «سجّل شركتك» (10/12/2026): الكلام على الشركة، موش على البني
  const company = forCompany(next, locale)
  const c = companyDoorText(locale)
  const governorates = (await getGovernorates()).map((g) => ({ code: g.code, name: nameOf(locale, g) }))

  return (
    <AuthShell locale={locale} flow="signup" pro={!company}>
      <section className="ax-view" data-view="info" data-root aria-labelledby="v-info-h">
        <h1 className="ax-h" id="v-info-h" tabIndex={-1}>
          {t.space.signupTitle}
        </h1>
        <p className="ax-sub">{company ? c.passLede : t.space.signupLede}</p>
        <PendingPicks locale={locale} t={t} />
        <SignupPassFormDs
          locale={locale}
          next={next}
          governorates={governorates}
          errors={errsOf(t, ['citizen_name', 'phone_invalid', 'zone_required', 'email_required', 'email_invalid', 'password_short', 'password_mismatch', 'phone_known', 'form_too_many', 'form_busy', 'human_check'])}
          icons={{ key: <Ic3d name="key" size={24} eager />, mail: <Ic3d name="mail" size={24} />, pin: <Ic3d name="pin" size={24} eager /> }}
          x={{
            first: L('الاسم', 'Prénom'),
            firstPh: L('أمين', 'Amine'),
            last: L('اللقب', 'Nom'),
            lastPh: L('بن صالح', 'Ben Salah'),
            phone: L('نمرة التليفون', 'Numéro de téléphone'),
            phoneHint: L('بيها تدخل لحسابك.', 'C’est avec lui que vous entrerez.'),
            governorate: t.citizens.governorate,
            govTitle: company ? c.govTitle : L('وين باش تبني؟', 'Où allez-vous construire ?'),
            password: L('كلمة السرّ', 'Mot de passe'),
            password2: t.space.password2,
            email: L('الإيميل', 'E-mail'),
            // required (owner 10/12/2026): the hint without «you can add it later»
            emailHint: company ? c.emailHint : t.sms.emailHint,
            submit: L('أنشئ حسابي', 'Créer mon compte'),
            knownLink: L('ادخل', 'Entrer'),
          }}
        />
        <p className="ax-swap">
          {t.space.haveAccount}{' '}
          <Link id="cs-login" href={`/${locale}/connexion?next=${encodeURIComponent(next)}`}>
            {t.common.login}
          </Link>
          {' · '}
          <Link id="cs-forgot" href={`/${locale}/citoyen/mot-de-passe`}>
            {t.auth.forgot}
          </Link>
        </p>
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}

/** «افتح فضاء الحريف» لحساب داخل بلا ملفّ: الاسم والرقم والولاية من حسابو وشركتو، يبدّلهم كي يحبّ */
async function OpenClientSpace({ locale, session, next }: { locale: Locale; session: Session; next: string }) {
  const t = getDict(locale)
  const L = pick(locale)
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
    // his own e-mail, never the phone alias of the login (…@….invalid)
    email: [company?.email, me?.email].map((e) => String(e ?? '').trim()).find((e) => e && !e.endsWith('.invalid')) ?? '',
  }

  return (
    <AuthShell locale={locale} flow="signup">
      <section className="ax-view" id="client-link" data-view="link" data-root aria-labelledby="v-link-h">
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="key" size={64} eager />
        </span>
        <h1 className="ax-h" id="v-link-h" tabIndex={-1}>
          {t.space.linkTitle}
        </h1>
        <p className="ax-sub">{t.space.linkLede}</p>
        <p id="kl-account" className="ax-who">
          <small>{t.portal.linkAccount}</small> <bdi>{session.fullName}</bdi>
        </p>
        <PendingPicks locale={locale} t={t} />
        <ClientLinkFormDs
          locale={locale}
          next={next}
          governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
          prefill={prefill}
          phoneLocked={!!loginPhone}
          errors={errsOf(t, ['citizen_name', 'phone_invalid', 'phone_known', 'zone_required', 'email_required', 'email_invalid', 'form_too_many', 'form_busy'])}
          icons={{ mail: <Ic3d name="mail" size={24} />, pin: <Ic3d name="pin" size={24} eager />, avatar: <Ic3d name="avatar" size={24} eager /> }}
          x={{
            fullName: t.citizens.fullName,
            phone: t.citizens.phone,
            phoneHint: t.citizens.phoneHint,
            phoneLockedHint: t.space.linkPhoneLocked,
            governorate: t.citizens.governorate,
            govTitle: L('وين باش تبني؟', 'Où allez-vous construire ?'),
            email: t.citizens.email,
            emailHint: t.sms.emailHint,
            submit: t.space.linkSubmit,
          }}
        />
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
