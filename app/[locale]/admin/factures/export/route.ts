import { requirePartnerMoney } from '@/lib/partner-office-guard'
import { getDict, toLocale } from '@/lib/i18n'
import { invoicesCsv } from '@/lib/invoices'
import { getInvoices, getPackSettings, isMonth } from '@/lib/partner-queries'
import { INVOICE_STATUSES } from '@/lib/partners'

/**
 * الفواتير للمحاسب: نفس ترشيح الشاشة (الحالة، الشهر، البحث)، في ملفّ يتحلّ في Excel.
 * لمن يشوف الفواتير وحدو (`suppliers.read`): بلا جلسة يرجع للدخول، وبلا صلاحية «ممنوع».
 */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const locale = toLocale((await params).locale)
  await requirePartnerMoney(locale)
  const t = getDict(locale)
  const sp = new URL(request.url).searchParams

  const statut = sp.get('statut') ?? ''
  const status = (INVOICE_STATUSES as readonly string[]).includes(statut) ? statut : undefined
  const mois = sp.get('mois')
  const month = isMonth(mois) ? mois : undefined
  const q = (sp.get('q') ?? '').trim().slice(0, 80)

  const [invoices, settings] = await Promise.all([getInvoices({ status, month, q, limit: 5000 }), getPackSettings()])
  const csv = invoicesCsv(invoices, t.subs.csv, { statuses: t.partners.statuses, methods: t.purchases.methods as Record<string, string> }, locale, {
    rate: settings.withholding_rate,
    threshold: settings.withholding_threshold,
  })
  const name = `factures-al-labina-${month ?? 'toutes'}${status ? `-${status}` : ''}.csv`
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
