import Link from 'next/link'
import { BrandLogo, BrandMark } from '@/components/Brand'
import { AlreadyIn } from '@/components/AccountGate'
import SignupForm from '@/components/SignupForm'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { SIGNUP_KINDS, SUPPLIER_CATEGORIES, isSupplierCategory, isTrade, signupKindOf } from '@/lib/partners'
import { getProspectByInvite } from '@/lib/prospect-queries'
import { signupDefaultsOf } from '@/lib/prospects'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).portal.signupTitle }
}

/** تسجيل مزوّد (§2.3): الحساب يُنشأ «ينتظر التفعيل»، والإدارة تفعّله بعد التثبّت */
export default async function SupplierSignupPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ metier?: string; invitation?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  // رابط الدعوة (الـCRM، 25/11/2026): معطيات البطاقة تتعمّر، والتسجيل يربط الحساب بيها
  const invited = sp.invitation ? await getProspectByInvite(sp.invitation) : null
  const fromInvite = signupDefaultsOf(invited?.trade ?? null)
  const metier = fromInvite.category ?? sp.metier ?? (fromInvite.kind && fromInvite.kind !== 'fournisseur' ? fromInvite.kind : undefined)
  const t = getDict(locale)

  const session = await getSession()
  if (session) return <AlreadyIn locale={locale} t={t} session={session} back="fournisseur/inscription" />

  const governorates = await getGovernorates()

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-lg">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.portal.signupTitle}</h1>
          <p className="mt-1 mb-5 text-sm text-muted">{t.portal.signupLede}</p>
          {invited && (
            <p id="su-invited" className="mb-5 rounded-lg border border-brand/20 bg-brand-soft px-4 py-2.5 text-sm text-brand">
              {t.portal.invitedFor} <bdi className="font-semibold">{invited.company_name}</bdi>
            </p>
          )}
          <SignupForm
            locale={locale}
            labels={{
              company: t.suppliers.company,
              contact: t.suppliers.contact,
              email: t.suppliers.email,
              phone: t.suppliers.phone,
              governorate: t.suppliers.governorate,
              password: t.auth.password,
              passwordHint: t.err.password_short,
              optional: t.common.optional,
              submit: t.portal.signupSubmit,
              trade: t.partners.kind,
              category: t.partners.trade,
            }}
            trades={SIGNUP_KINDS.map((x) => ({ code: x, name: t.partners.trades[x] }))}
            defaultTrade={metier && isTrade(metier) ? signupKindOf(metier) : undefined}
            categories={SUPPLIER_CATEGORIES.map((x) => ({ code: x, name: t.partners.trades[x] }))}
            defaultCategory={isSupplierCategory(metier) ? metier : undefined}
            errors={t.err}
            invitation={invited ? sp.invitation : undefined}
            prefill={
              invited
                ? { company: invited.company_name, contact: invited.contact_name ?? '', email: invited.email ?? '', phone: invited.phone ?? '', governorate: invited.governorate_code ?? '' }
                : undefined
            }
            governorates={governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
          />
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
