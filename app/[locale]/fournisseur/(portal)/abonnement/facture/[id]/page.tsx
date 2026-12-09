import Link from 'next/link'
import { notFound } from 'next/navigation'
import PackInvoiceDoc from '@/components/PackInvoice'
import PrintButton from '@/components/PrintButton'
import { DoorHead } from '@/components/espaces/kit'
import { requireSupplier } from '@/lib/auth'
import { ltr } from '@/lib/format'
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
      {/* compact (manager 09/12/2026): the one-row head off paper; on screen the A4 sheet scrolls in its own box under
          it, on paper it prints whole (styles/v4/company-space.css, .cs-doc) */}
      <div className="no-print">
        <DoorHead title={t.partners.invoice} lead={ltr(invoice.ref)}>
          <PrintButton label={t.partners.print} className="es-btn es-btn-yellow es-btn-sm" />
          <Link href={`/${locale}/fournisseur/abonnement`} className="es-btn es-btn-line es-btn-sm">
            {t.partners.subscriptionTitle}
          </Link>
        </DoorHead>
      </div>
      <div className="cs-doc">
        <PackInvoiceDoc invoice={invoice} settings={settings} locale={locale} t={t} />
      </div>
    </>
  )
}
