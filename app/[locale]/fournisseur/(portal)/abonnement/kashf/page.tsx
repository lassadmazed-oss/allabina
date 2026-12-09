import Link from 'next/link'
import PartnerStatementDoc from '@/components/PartnerStatement'
import PrintButton from '@/components/PrintButton'
import { DoorHead } from '@/components/espaces/kit'
import { Empty } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerStatement } from '@/lib/invoices'
import { getInvoices, getPackSettings } from '@/lib/partner-queries'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).kashf.myTitle }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * «كشف حسابي» للشريك (04/12/2026، «زيد الخصم والصافي في فضاء الشريك في الكشف زادة»): نفس ورقة «كشف حساب الشريك»
 * متاع الإدارة (components/PartnerStatement.tsx)، لشركة الجلسة برك — لا معرّف في الرابط. «إلى غاية» يتبدّل، ويتطبع.
 */
export default async function MyStatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ jusqua?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireSupplier(locale)
  const k = t.kashf
  const today = tunisToday()
  const until = sp.jusqua && DATE.test(sp.jusqua) && sp.jusqua <= today ? sp.jusqua : today

  const [invoices, settings, { data: supplier }] = await Promise.all([
    getInvoices({ supplierId: session.supplierId, limit: 2000 }),
    getPackSettings(),
    sb().from('suppliers').select('ref, company_name').eq('id', session.supplierId).maybeSingle(),
  ])
  const st = partnerStatement(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold }, until)
  const partner = { ref: (supplier?.ref as string | undefined) ?? '', company_name: (supplier?.company_name as string | undefined) ?? '—' }

  return (
    <>
      {/* compact (manager 09/12/2026): the one-row head with «print»; the date on one line with «show» and the way back;
          on screen the statement scrolls in its own box, on paper it prints whole (styles/v4/company-space.css, .cs-doc) */}
      <div className="no-print">
        <DoorHead title={k.myTitle} lead={k.myLede}>
          {invoices.length > 0 && <PrintButton label={k.print} className="es-btn es-btn-yellow es-btn-sm" />}
        </DoorHead>
        <form id="my-statement-pick" className="mb-3 flex flex-wrap items-center gap-2">
          <label htmlFor="my-statement-until" className="text-sm font-semibold text-ink">
            {k.until}
          </label>
          <input id="my-statement-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} className="es-input" />
          <button type="submit" className="es-btn es-btn-ink es-btn-sm">
            {k.show}
          </button>
          <Link href={`/${locale}/fournisseur/abonnement`} className="ms-auto text-sm font-semibold text-ink underline underline-offset-4">
            {t.partners.subscriptionTitle}
          </Link>
        </form>
      </div>

      {invoices.length === 0 ? (
        <div className="no-print">
          <Empty>{t.partners.noInvoices}</Empty>
        </div>
      ) : (
        <div className="cs-doc">
          <PartnerStatementDoc id="my-statement" st={st} partner={partner} until={until} today={today} note={k.partnerNoteSelf} locale={locale} t={t} />
        </div>
      )}
    </>
  )
}
