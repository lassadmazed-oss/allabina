import { redirect } from 'next/navigation'
import { requirePartnerMoney } from '@/lib/partner-office-guard'
import { isUuid } from '@/lib/form'
import { toLocale } from '@/lib/i18n'

/**
 * العنوان القديم لفاتورة باك (روابط محفوظة، إيميلات قديمة): الفواتير ولّات في شاشتها (21/11/2026).
 * نفس الصلاحية قبل التحويل: من لا يشوف الفواتير لا يعرف حتى أين صارت.
 */
export default async function OldPackInvoicePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  await requirePartnerMoney(locale)
  redirect(isUuid(id) ? `/${locale}/admin/factures/${id}` : `/${locale}/admin/factures`)
}
