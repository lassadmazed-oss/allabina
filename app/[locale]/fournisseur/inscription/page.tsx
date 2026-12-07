import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BrandLogo } from '@/components/Brand'
import CompanyWizard, { type WizardPack } from '@/components/CompanyWizard'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { errsOf } from '@/components/ds/auth/AuthShell'
import { SiteArt } from '@/components/ds/auth/AuthArt'
import { Ic3d } from '@/components/ds/parts'
import LaunchOfferCard from '@/components/LaunchOfferCard'
import PackBenefits from '@/components/PackBenefits'
import PackPrice from '@/components/PackPrice'
import SignupForm from '@/components/SignupForm'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
import { SIGNUP_KINDS, SUPPLIER_CATEGORIES, isSupplierCategory, isTrade, packAudience, packFitsAudience, packPeriods, photoAllowance, signupKindOf } from '@/lib/partners'
import { codeFlow } from '@/lib/phone-codes'
import { getProspectBranches, getProspectByInvite } from '@/lib/prospect-queries'
import { SIGNUP_BRANCHES } from '@/lib/branch-drafts'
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
  // فروع الجهة اللي كتبها الفريق في الاستكشاف (04/12/2026): تتعمّر، وهو يبدّلها كي يحبّ
  const invitedBranches = invited
    ? (await getProspectBranches(invited.id)).slice(0, SIGNUP_BRANCHES).map((b) => ({ label: b.label, governorate: b.governorate_code ?? '', address: b.address ?? '' }))
    : []
  const metier = fromInvite.category ?? sp.metier ?? (fromInvite.kind && fromInvite.kind !== 'fournisseur' ? fromInvite.kind : undefined)
  // نفس الاستمارة بعد الدخول (بالدعوة والصنف): وجهة «ادخل برقمك» و«عندك حساب؟»
  const back = companySignupPath(locale, invited ? sp.invitation : undefined, sp.metier)
  if (!session && (await codeFlow())) redirect(clientDoor(locale, back, true))
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(back)}`

  const [governorates, { data: me }, allPacks, offer, settings] = await Promise.all([
    getGovernorates(),
    session ? sb().from('users').select('phone').eq('id', session.userId).maybeSingle() : Promise.resolve({ data: null }),
    session ? getPacks() : Promise.resolve([]),
    getLaunchOffer(),
    getPackSettings(),
  ])
  const trades = SIGNUP_KINDS.map((x) => ({ code: x, name: t.partners.trades[x] }))
  const categories = SUPPLIER_CATEGORIES.map((x) => ({ code: x, name: t.partners.trades[x] }))
  const defaultTrade = metier && isTrade(metier) ? signupKindOf(metier) : undefined
  const defaultCategory = isSupplierCategory(metier) ? metier : undefined
  const govs = governorates.map((g) => ({ code: g.code, name: nameOf(locale, g) }))
  const pb = t.portal
  const branchWords = {
    question: pb.branchQuestion,
    yes: pb.branchYes,
    label: pb.branchLabel,
    labelHint: pb.branchLabelHint,
    governorate: t.suppliers.governorate,
    address: pb.branchAddress,
    optional: t.common.optional,
    hint: pb.branchHint,
  }
  // الخطوة الثانية (على طريقة مزاد، 03/12/2026): بطاقة لكلّ باك يتباع، باللغة متاع كلّ نشاط (المعماري يقرا تصاميمه،
  // البنك طلبات التمويل، المزوّد قطعو). الخادم يعاود يثبّت إنّو الباك يصلح لنشاطو كي يتبعث المطلب.
  const wizardPacks: WizardPack[] = allPacks
    .filter((pack) => !pack.is_free && packPeriods(pack).length > 0)
    .map((pack) => ({
      code: pack.code,
      featured: pack.featured,
      periods: packPeriods(pack),
      cards: Object.fromEntries(
        SIGNUP_KINDS.filter((k) => packFitsAudience(pack, packAudience(k))).map((k) => [
          k,
          <span key={k} className="grid gap-2">
            <span className="display text-lg font-extrabold text-brand">{nameOf(locale, pack)}</span>
            <PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} />
            <PackBenefits pack={pack} audience={packAudience(k)} t={t} dense />
          </span>,
        ]),
      ),
    }))

  if (session) {
    const s = t.proSpace
    return (
      <div className="min-h-dvh bg-canvas px-4 py-8 sm:py-10">
        <main className="mx-auto max-w-2xl">
          <Link href={`/${locale}/pro`} className="mb-6 block w-fit">
            <BrandLogo alt={t.brand} className="h-12 w-auto sm:h-14" />
          </Link>
          <h1 className="display text-2xl font-extrabold text-ink sm:text-3xl">{s.wizardTitle}</h1>
          <p className="mt-1 mb-5 text-sm leading-6 text-muted">{s.wizardLede}</p>
          {invited && (
            <p id="su-invited" className="mb-5 rounded-lg border border-brand/20 bg-brand-soft px-4 py-2.5 text-sm text-brand">
              {t.portal.invitedFor} <bdi className="font-semibold">{invited.company_name}</bdi>
            </p>
          )}
          <CompanyWizard
            locale={locale}
            labels={{
              logo: s.logo,
              cover: s.cover,
              mediaHint: s.mediaHint,
              removePhoto: s.removePhoto,
              preparing: s.preparing,
              stepCompany: s.stepCompany,
              stepPack: s.stepPack,
              company: t.suppliers.company,
              myName: s.myName,
              kind: s.kind,
              category: t.partners.trade,
              contact: t.suppliers.contact,
              phone: t.portal.companyPhone,
              governorate: t.suppliers.governorate,
              email: t.portal.companyEmail,
              optional: t.common.optional,
              next: s.next,
              back: s.back,
              choosePack: s.choosePack,
              later: s.later,
              laterHint: s.laterHint,
              byMonth: s.byMonth,
              byYear: s.byYear,
              payLater: s.payLater,
              send: s.send,
              noPacks: s.noPacks,
            }}
            errors={t.err}
            governorates={govs}
            kinds={trades}
            defaultKind={defaultTrade}
            categories={categories}
            defaultCategory={defaultCategory}
            invitation={invited ? sp.invitation : undefined}
            prefill={{
              company: invited?.company_name ?? '',
              contact: invited?.contact_name ?? session.fullName,
              email: invited?.email ?? '',
              phone: invited?.phone ?? ((me?.phone as string | null | undefined) ?? ''),
              governorate: invited?.governorate_code ?? '',
              branches: invitedBranches,
            }}
            myName={session.fullName}
            packs={wizardPacks}
            launch={<LaunchOfferCard offer={offer} t={t} id="wiz-launch" />}
            coverAllowed={photoAllowance(null, settings.free_photos) > 0}
            branchWords={branchWords}
          />
        </main>
      </div>
    )
  }

  // الزائر، في إطار connexion.html (07/12/2026): الفورمولار في العمود والحضيرة على جنب — نفس الخانات والفعل
  return (
    <AuthShell locale={locale} flow="signup" art={<SiteArt locale={locale} />}>
      <section className="ax-view" data-view="company" data-root aria-labelledby="v-company-h">
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="shop" size={64} eager />
        </span>
        <h1 className="ax-h" id="v-company-h" tabIndex={-1}>
          {t.portal.signupTitle}
        </h1>
        <p className="ax-sub">{t.portal.signupLede}</p>
        {invited && (
          <p id="su-invited" className="ax-alert ax-alert--ok">
            {t.portal.invitedFor} <bdi>{invited.company_name}</bdi>
          </p>
        )}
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
          errors={errsOf(t, ['company_required', 'name_required', 'phone_invalid', 'email_invalid', 'password_short', 'password_mismatch', 'branch_label', 'human_check', 'form_too_many', 'form_busy', 'phone_known'])}
          invitation={invited ? sp.invitation : undefined}
          prefill={
            invited
              ? { company: invited.company_name, contact: invited.contact_name ?? '', email: invited.email ?? '', phone: invited.phone ?? '', governorate: invited.governorate_code ?? '', branches: invitedBranches }
              : undefined
          }
          governorates={govs}
          branchWords={branchWords}
        />
        <p className="ax-swap">
          {t.portal.haveAccount}{' '}
          <Link id="su-have-account" href={loginHref}>
            {t.common.login}
          </Link>
        </p>
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
