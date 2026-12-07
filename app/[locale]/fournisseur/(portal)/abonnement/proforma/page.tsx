import Link from 'next/link'
import PackProforma from '@/components/PackProforma'
import PrintButton from '@/components/PrintButton'
import { Banner, btnGhost, btnGold } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { isPaymentPref } from '@/lib/partner-page'
import { getBranchCounts, getLaunchOffer, getPackSettings, getPacks, getRequestedPayments, getSubscriptions } from '@/lib/partner-queries'
import { annualPriceFor, extraBranches, isPeriod, launchOpen, packFits, periodMonths, quoteSubscription, tradeHasBranches } from '@/lib/partners'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).safhati.proforma.title }
}

/**
 * الفاتورة الأولية لطلب الباك الجاري — الشريك يشوفها ويطبعها بعد ما يأكّد باكو في «صفحتي للعموم».
 * تتحسب من طلبو هو (الباك والمدّة المكتوبين في حسابو): لا معرّف في العنوان، فلا يفتح طلب غيرو.
 * بلا طلب: الصفحة تقول، وتبعثو يختار باكو.
 */
export default async function PackProformaPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const k = t.safhati
  const session = await requireSupplier(locale)
  // ما ثمّاش باك مطلوب: اختيار الباك ولّا في «الباك والفواتير» (07/12/2026)
  const back = `/${locale}/fournisseur/abonnement/packs`

  const [{ data: supplier }, packs, settings, offer, subscriptions, branchCounts, payments] = await Promise.all([
    sb().from('suppliers').select('ref, company_name, tax_id, address, trade, requested_pack, requested_period').eq('id', session.supplierId).maybeSingle(),
    getPacks(false),
    getPackSettings(),
    getLaunchOffer(),
    getSubscriptions(session.supplierId),
    getBranchCounts([session.supplierId]),
    getRequestedPayments(session.supplierId),
  ])
  const trade = (supplier?.trade as string | undefined) ?? null
  const pack = packs.find((x) => x.code === supplier?.requested_pack && x.is_active && !x.is_free && packFits(x, trade))

  if (!supplier || !pack) {
    return (
      <>
        <Banner tone="info">{k.proforma.none}</Banner>
        <p className="mt-4">
          <Link href={back} className={btnGhost}>
            {k.proforma.choose}
          </Link>
        </p>
      </>
    )
  }

  // نفس ما يقترحو طابور «طلبات الباكات» على الفريق: شهر ولّا عام حسب اختيارو، عرض الانطلاق لأوّل اشتراك،
  // والفروع الزايدة على الباك
  const months = periodMonths(isPeriod(supplier.requested_period as string | null) ? (supplier.requested_period as 'month' | 'year') : null)
  const launch = subscriptions.length === 0 && launchOpen(offer) ? { rate: offer.rate, months: offer.months } : null
  const extra = tradeHasBranches(trade) ? extraBranches(branchCounts.get(session.supplierId) ?? 0, settings.branches_included, settings.branch_monthly_price) : 0
  const branches = extra > 0 && settings.branch_monthly_price ? { count: extra, monthlyPrice: settings.branch_monthly_price } : null
  const quote = quoteSubscription(pack.monthly_price, months, settings.vat_rate, launch, settings.annual_discount_rate, annualPriceFor(pack), branches)
  const payment = payments.get(session.supplierId)

  return (
    <>
      {/* الرجوع بفلاش راس الشاشة وحدو (lib/back.ts: أمّ هذي الشاشة «الباك والفواتير») */}
      <div className="no-print mb-4">
        <PrintButton label={t.partners.print} className={btnGold} />
      </div>
      <PackProforma
        partner={{ company_name: supplier.company_name as string, ref: supplier.ref as string, tax_id: (supplier.tax_id as string | null) ?? null, address: (supplier.address as string | null) ?? null }}
        packName={nameOf(locale, pack) ?? pack.code}
        monthly={pack.monthly_price}
        months={months}
        quote={quote}
        branches={branches}
        payment={isPaymentPref(payment) ? payment : null}
        settings={settings}
        today={todayIso()}
        locale={locale}
        t={t}
      />
    </>
  )
}
