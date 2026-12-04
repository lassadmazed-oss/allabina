import Link from 'next/link'
import PartnerStatementDoc from '@/components/PartnerStatement'
import PrintButton from '@/components/PrintButton'
import { Card, Empty, Field, PageHeader, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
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
      <div className="no-print">
        <PageHeader title={k.myTitle} lede={k.myLede} />
        <Card>
          <form id="my-statement-pick" className="grid gap-3 sm:grid-cols-[11rem_auto] sm:items-end">
            <Field label={k.until}>
              <input id="my-statement-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} className="ui-input min-h-11" />
            </Field>
            <button type="submit" className={`${btnPrimary} min-h-11`}>
              {k.show}
            </button>
          </form>
        </Card>
      </div>

      {invoices.length === 0 ? (
        <div className="no-print mt-5">
          <Empty>{t.partners.noInvoices}</Empty>
        </div>
      ) : (
        <>
          <div className="no-print mt-5 flex flex-wrap items-center justify-end gap-2">
            <Link href={`/${locale}/fournisseur/abonnement`} className={`${btnGhost} ${btnSmall}`}>
              {t.partners.subscriptionTitle}
            </Link>
            <PrintButton label={k.print} className={`${btnGhost} ${btnSmall}`} />
          </div>
          <PartnerStatementDoc id="my-statement" st={st} partner={partner} until={until} today={today} note={k.partnerNoteSelf} locale={locale} t={t} />
        </>
      )}
    </>
  )
}
