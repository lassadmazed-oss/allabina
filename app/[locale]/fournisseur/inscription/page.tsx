import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandLogo } from '@/components/Brand'
import CompanyLinkForm from '@/components/CompanyLinkForm'
import SignupForm from '@/components/SignupForm'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { SIGNUP_KINDS, SUPPLIER_CATEGORIES, isSupplierCategory, isTrade, signupKindOf } from '@/lib/partners'
import { codeFlow } from '@/lib/phone-codes'
import { getProspectByInvite } from '@/lib/prospect-queries'
import { signupDefaultsOf } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'
import { clientDoor } from '@/lib/sms'
import { companySignupPath } from '@/lib/spaces'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.signupTitle }
}

/**
 * تسجيل مزوّد (§2.3): الحساب يُنشأ «ينتظر التفعيل»، والإدارة تفعّله بعد التثبّت.
 *
 * الحساب الواحد (26/11/2026، «ask to chnge acout … jsut egester it with his number»): اللي داخل بحسابو (حريف،
 * فريق) ما يتقالوش «اخرج وادخل بحساب آخر» — يلقى استمارة الشركة برك، والشركة تتربط بنفس الحساب. اللي عندو
 * شركة من قبل يمشي لفضاءها.
 *
 * الزائر (الدفعة الثانية): يسجّل برقمو وكلمة السرّ — الرقم هو الحساب، بلا رابط إيميل. كود SMS محلول؟ يثبّت
 * رقمو الأوّل («ادخل برقمك»)، ويرجع لهنا داخل.
 */
export default async function SupplierSignupPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ metier?: string; invitation?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)

  const session = await getSession()
  // حساب واحد = شركة وحدة (suppliers.user_id unique)
  const owned = session ? (await sb().from('suppliers').select('id').eq('user_id', session.userId).maybeSingle()).data : null
  if (session && owned) redirect(`/${locale}/fournisseur`)

  // رابط الدعوة (الـCRM، 25/11/2026): معطيات البطاقة تتعمّر، والتسجيل يربط الحساب بيها
  const invited = sp.invitation ? await getProspectByInvite(sp.invitation) : null
  const fromInvite = signupDefaultsOf(invited?.trade ?? null)
  const metier = fromInvite.category ?? sp.metier ?? (fromInvite.kind && fromInvite.kind !== 'fournisseur' ? fromInvite.kind : undefined)
  // نفس الاستمارة بعد الدخول (بالدعوة والصنف): وجهة «ادخل برقمك» و«عندك حساب؟»
  const back = companySignupPath(locale, invited ? sp.invitation : undefined, sp.metier)
  if (!session && (await codeFlow())) redirect(clientDoor(locale, back, true))
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(back)}`

  const [governorates, { data: me }] = await Promise.all([
    getGovernorates(),
    session ? sb().from('users').select('phone').eq('id', session.userId).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const trades = SIGNUP_KINDS.map((x) => ({ code: x, name: t.partners.trades[x] }))
  const categories = SUPPLIER_CATEGORIES.map((x) => ({ code: x, name: t.partners.trades[x] }))
  const defaultTrade = metier && isTrade(metier) ? signupKindOf(metier) : undefined
  const defaultCategory = isSupplierCategory(metier) ? metier : undefined
  const govs = governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.portal.signupTitle}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{session ? t.portal.linkLede : t.portal.signupLede}</p>
          {session && (
            <p id="cl-account" className="mb-5 rounded-lg bg-canvas px-4 py-2.5 text-sm">
              <span className="block text-xs text-muted">{t.portal.linkAccount}</span>
              <bdi className="block font-semibold text-ink">{session.fullName}</bdi>
            </p>
          )}
          {invited && (
            <p id="su-invited" className="mb-5 rounded-lg border border-brand/20 bg-brand-soft px-4 py-2.5 text-sm text-brand">
              {t.portal.invitedFor} <bdi className="font-semibold">{invited.company_name}</bdi>
            </p>
          )}
          {session ? (
            <CompanyLinkForm
              locale={locale}
              labels={{
                company: t.suppliers.company,
                contact: t.suppliers.contact,
                email: t.portal.companyEmail,
                phone: t.portal.companyPhone,
                governorate: t.suppliers.governorate,
                optional: t.common.optional,
                submit: t.portal.linkSubmit,
                trade: t.partners.kind,
                category: t.partners.trade,
              }}
              trades={trades}
              defaultTrade={defaultTrade}
              categories={categories}
              defaultCategory={defaultCategory}
              errors={t.err}
              invitation={invited ? sp.invitation : undefined}
              prefill={{
                company: invited?.company_name ?? '',
                contact: invited?.contact_name ?? session.fullName,
                email: invited?.email ?? '',
                phone: invited?.phone ?? ((me?.phone as string | null | undefined) ?? ''),
                governorate: invited?.governorate_code ?? '',
              }}
              governorates={govs}
            />
          ) : (
            <SignupForm
              locale={locale}
              labels={{
                company: t.suppliers.company,
                contact: t.suppliers.contact,
                email: t.portal.companyEmail,
                phone: t.suppliers.phone,
                phoneHint: t.portal.phoneLoginHint,
                governorate: t.suppliers.governorate,
                password: t.auth.password,
                passwordHint: t.err.password_short,
                password2: t.space.password2,
                optional: t.common.optional,
                submit: t.portal.signupSubmit,
                trade: t.partners.kind,
                category: t.partners.trade,
                phoneKnownLogin: t.portal.phoneKnownLogin,
              }}
              loginHref={loginHref}
              trades={trades}
              defaultTrade={defaultTrade}
              categories={categories}
              defaultCategory={defaultCategory}
              errors={t.err}
              invitation={invited ? sp.invitation : undefined}
              prefill={
                invited
                  ? { company: invited.company_name, contact: invited.contact_name ?? '', email: invited.email ?? '', phone: invited.phone ?? '', governorate: invited.governorate_code ?? '' }
                  : undefined
              }
              governorates={govs}
            />
          )}
        </div>
        {!session && (
          <p className="mt-4 text-center text-sm text-muted">
            {t.portal.haveAccount}{' '}
            <Link href={loginHref} className="font-semibold text-brand underline underline-offset-4">
              {t.common.login}
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}
