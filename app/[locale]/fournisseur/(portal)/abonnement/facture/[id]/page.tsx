import Link from 'next/link'
import { notFound } from 'next/navigation'
import PackInvoiceDoc from '@/components/PackInvoice'
import PrintButton from '@/components/PrintButton'
import { btnGhost, btnGold } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getInvoice, getPackSettings } from '@/lib/partner-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.invoice }
}

/** الشريك يفتح فاتورته ليطبعها. فاتورة شريكٍ آخر = غير موجودة. */
export default async function MyPackInvoicePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  if (!isUuid(id)) notFound()

  const [invoice, settings] = await Promise.all([getInvoice(id), getPackSettings()])
  // الفاتورة تُقرن بشركة الجلسة: معرّفٌ صحيح لفاتورة غيره لا يفتح شيئاً
  if (!invoice || invoice.supplier_id !== session.supplierId) notFound()

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <PrintButton label={t.partners.print} className={btnGold} />
        <Link href={`/${locale}/fournisseur/abonnement`} className={btnGhost}>
          {t.partners.subscriptionTitle}
        </Link>
      </div>
      <PackInvoiceDoc invoice={invoice} settings={settings} locale={locale} t={t} />
    </>
  )
}
