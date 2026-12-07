import { redirect } from 'next/navigation'
import { forwardHref, type Query } from '@/components/admin/areas/forward'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'

/**
 * V4 (agent 4): the CRM list is now the Partners board (/admin/fournisseurs): same companies, their 5 steps as tabs.
 * Its filters keep their names there (in the Filters sheet), "late only" is the board's "late" tile, the page number
 * the board's. The CRM card (/admin/prospection/[ref]) and the pitch, report, import and opening pages stay.
 */
export default async function ProspectionPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const locale = toLocale((await params).locale)
  await requireStaff(locale, 'suppliers.read')
  const sp = await searchParams
  const late: Record<string, string> = sp.retard === '1' ? { todo: 'late' } : {}
  redirect(
    forwardHref(`/${locale}/admin/fournisseurs`, sp, {
      keep: ['groupe', 'moi', 'categorie', 'wilaya', 'responsable', 'source', 'statut'],
      rename: { p: 'page' },
      set: late,
    })
  )
}
