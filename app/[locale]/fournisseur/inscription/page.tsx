import Link from 'next/link'
import { redirect } from 'next/navigation'
import { type WizardPack } from '@/components/CompanyWizard'
import CompanySignupView from '@/components/ds/auth/CompanySignupView'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell, { errsOf } from '@/components/ds/auth/AuthShell'
import { Ic3d } from '@/components/ds/parts'
import LaunchOfferCard from '@/components/LaunchOfferCard'
import PackBenefits from '@/components/PackBenefits'
import PackPrice from '@/components/PackPrice'
import SignupForm from '@/components/SignupForm'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
import { SIGNUP_KINDS, SUPPLIER_CATEGORIES, TRIAL_PACK, isSupplierCategory, isTrade, isTrialCode, packAudience, packFitsAudience, packPeriods, photoAllowance, signupKindOf, trialEligible, trialPackFor } from '@/lib/partners'
import { codeFlow } from '@/lib/phone-codes'
import { getProspectBranches, getProspectByInvite } from '@/lib/prospect-queries'
import { SIGNUP_BRANCHES, signupBranchCap } from '@/lib/branch-drafts'
import { packMoney, packOfferText } from '@/lib/i18n/v4/pack-offer'
import { signupDefaultsOf } from '@/lib/prospects'
import { personEmail } from '@/lib/person-email'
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
export default async function SupplierSignupPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ metier?: string; invitation?: string; pack?: string; bill?: string }> }) {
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
  const back = companySignupPath(locale, invited ? sp.invitation : undefined, sp.metier, { pack: sp.pack, bill: sp.bill })
  if (!session && (await codeFlow())) redirect(clientDoor(locale, back, true))
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(back)}`

  const [governorates, { data: me }, allPacks, offer, settings, everyPack] = await Promise.all([
    getGovernorates(),
    session ? sb().from('users').select('phone').eq('id', session.userId).maybeSingle() : Promise.resolve({ data: null }),
    // the visitor too: his form names the packs that take branches (10/12/2026)
    getPacks(),
    getLaunchOffer(),
    getPackSettings(),
    // the trial packs are never on sale (is_active false): read apart
    getPacks(false),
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
  // الباك في الخطوة الأخيرة (على طريقة مزاد، 03/12/2026؛ مطوي من 07/12/2026): الاسم والثمن في سطر، وشنوّا يعطي باللغة
  // متاع كلّ نشاط (المعماري يقرا تصاميمه، البنك طلبات التمويل، المزوّد قطعو). الخادم يعاود يثبّت إنّو الباك يصلح لنشاطو.
  // «جرّب 3 شهور ببلاش» (Saif 19/12/2026): the trial card comes first and is chosen, unless a paid pack was picked on
  // /packs. Each kind reads its own trial (an architect's is essai-archi); a bank has none. The server writes the request.
  const po = packOfferText(locale)
  const trialPacks = settings.trial_months > 0 ? everyPack.filter((x) => x.is_trial) : []
  const trialKinds = SIGNUP_KINDS.flatMap((k) => {
    const tp = trialEligible(k, [], settings.trial_months) ? trialPacks.find((x) => x.code === trialPackFor(k)) : undefined
    return tp ? [[k, tp] as const] : []
  })
  const trialCard: WizardPack | null =
    trialKinds.length > 0
      ? {
          code: TRIAL_PACK,
          featured: false,
          periods: ['month'],
          name: po.trialCardName(settings.trial_months),
          price: <span className="cw-pk-tag">{po.trialCardTag}</span>,
          perks: Object.fromEntries(trialKinds.map(([k, tp]) => [k, <PackBenefits key={k} pack={tp} audience={packAudience(k)} t={t} dense locale={locale} />])),
          branchCap: 0,
          branchesIncluded: 0,
          branchPrice: null,
        }
      : null
  const paidPacks: WizardPack[] = allPacks
    .filter((pack) => !pack.is_free && packPeriods(pack).length > 0)
    .map((pack) => ({
      code: pack.code,
      featured: pack.featured,
      // سعر ما تثبّتش: «بالشهر / بالعام» ما يعنيو شيء — الطريقة الأولى برك
      periods: pack.price_on_request ? packPeriods(pack).slice(0, 1) : packPeriods(pack),
      name: nameOf(locale, pack),
      // «سعر يُثبّت بعد التجربة»: الكلمة برك في السطر (الشرح الطويل يقعد في صفحة الباكات)
      price: pack.price_on_request ? <span className="cw-pk-tag">{t.partners.priceOnRequestTag}</span> : <PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} />,
      perks: Object.fromEntries(
        SIGNUP_KINDS.filter((k) => packFitsAudience(pack, packAudience(k))).map((k) => [k, <PackBenefits key={k} pack={pack} audience={packAudience(k)} t={t} dense locale={locale} />]),
      ),
      perksYear: Object.fromEntries(
        SIGNUP_KINDS.filter((k) => packFitsAudience(pack, packAudience(k))).map((k) => [k, <PackBenefits key={k} pack={pack} audience={packAudience(k)} t={t} dense locale={locale} year />]),
      ),
      // the branches at sign-up follow the pack (owner via manager 10/12/2026), as «add a branch»
      branchCap: signupBranchCap(pack),
      branchesIncluded: pack.branches_included ?? 0,
      branchPrice: (pack.branch_monthly_price ?? 0) > 0 ? packMoney(locale)(pack.branch_monthly_price as number) : null,
      branchPriceYear: (pack.branch_monthly_price ?? 0) > 0 ? packMoney(locale)(Math.round((pack.branch_monthly_price as number) * 12 * 1000) / 1000) : null,
    }))
  const wizardPacks: WizardPack[] = trialCard ? [trialCard, ...paidPacks] : paidPacks
  // no pack at the visitor's sign-up: the main place only, and the packs that take branches
  const branchPackNames = allPacks
    .filter((pack) => !pack.is_free && pack.audience !== 'architect' && signupBranchCap(pack) > 0)
    .map((pack) => nameOf(locale, pack))
    .join(' / ')
  const branchLater = branchPackNames ? packOfferText(locale).signupLater(branchPackNames) : null
  if (session) {
    const s = t.proSpace
    return (
      <CompanySignupView
        locale={locale}
        title={s.wizardTitle}
        titleOffice={s.wizardTitleOffice}
        invitedFor={
          invited ? (
            <>
              {t.portal.invitedFor} <bdi>{invited.company_name}</bdi>
            </>
          ) : undefined
        }
        wizard={{
          locale,
          labels: {
            logo: s.logo,
            cover: s.cover,
            removePhoto: s.removePhoto,
            preparing: s.preparing,
            company: t.suppliers.company,
            myName: s.myName,
            category: t.partners.trade,
            contact: t.suppliers.contact,
            phone: t.portal.companyPhone,
            governorate: t.suppliers.governorate,
            email: t.portal.companyEmail,
            optional: t.common.optional,
            next: s.next,
            back: s.back,
            byMonth: s.byMonth,
            byYear: s.byYear,
            noPacks: s.noPacks,
          },
          errors: t.err,
          governorates: govs,
          kinds: trades,
          defaultKind: defaultTrade,
          categories,
          defaultCategory,
          invitation: invited ? sp.invitation : undefined,
          prefill: {
            company: invited?.company_name ?? '',
            contact: invited?.contact_name ?? session.fullName,
            // required (owner 10/12/2026): the invitation's, else the one he already gave (one e-mail for all his spaces)
            email: invited?.email || (await personEmail(session.userId)) || '',
            phone: invited?.phone ?? ((me?.phone as string | null | undefined) ?? ''),
            governorate: invited?.governorate_code ?? '',
            branches: invitedBranches,
          },
          myName: session.fullName,
          packs: wizardPacks,
          // chosen on /packs (10/12/2026): the wizard opens on them when they fit
          // chosen on /packs (10/12/2026), else the trial card (19/12/2026)
          defaultPack: wizardPacks.some((x) => x.code === sp.pack) ? sp.pack : trialCard ? TRIAL_PACK : undefined,
          defaultPeriod: sp.bill === 'year' ? 'year' : 'month',
          launch: <LaunchOfferCard offer={offer} t={t} id="wiz-launch" />,
          coverAllowed: photoAllowance(null, settings.free_photos) > 0,
          branchWords,
        }}
      />
    )
  }
  // الزائر، في إطار الدخول (AuthShell، كارت واحد في الوسط) — نفس الخانات والفعل
  return (
    <AuthShell locale={locale} flow="signup">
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
          errors={errsOf(t, ['company_required', 'your_name_required', 'phone_invalid', 'email_required', 'email_invalid', 'password_short', 'password_mismatch', 'branch_label', 'human_check', 'form_too_many', 'form_busy', 'phone_known'])}
          invitation={invited ? sp.invitation : undefined}
          prefill={
            invited
              ? { company: invited.company_name, contact: invited.contact_name ?? '', email: invited.email ?? '', phone: invited.phone ?? '', governorate: invited.governorate_code ?? '', branches: invitedBranches }
              : undefined
          }
          governorates={govs}
          branchWords={branchWords}
          branchLater={branchLater}
          trial={trialCard && isTrialCode(sp.pack) ? { code: TRIAL_PACK, line: po.trialSignupLine(settings.trial_months) } : null}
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
