import { redirect } from 'next/navigation'
import { forwardHref, type Query } from '@/components/admin/areas/forward'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'

/**
 * V4 (agent 4): the craftsmen's applications are a "to handle" view of the Partners board
 * (/admin/fournisseurs?todo=applications): the same list, its status as chips (`etat`), each one decided in the sheet.
 */
export default async function ProApplicationsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const locale = toLocale((await params).locale)
  await requireStaff(locale, 'suppliers.read')
  const sp = await searchParams
  redirect(forwardHref(`/${locale}/admin/fournisseurs`, sp, { rename: { statut: 'etat' }, set: { todo: 'applications' } }))
}
