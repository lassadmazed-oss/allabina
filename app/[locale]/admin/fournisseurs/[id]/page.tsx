import { notFound } from 'next/navigation'
import PartnerFile, { type FileParams } from '@/components/admin/areas/partners/PartnerFile'
import { loadPartnerFile } from '@/components/admin/areas/partners/file-data'
import { requireStaff } from '@/lib/auth'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'

// the section's name, not the company's: the title is worked out before the session check
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).suppliers.title }
}

/**
 * V4 (agent 4), screen 2: a partner's file, opened by its account. The same screen as /admin/prospection/[ref]
 * (its CRM card): components/admin/areas/partners/PartnerFile.tsx.
 */
export default async function SupplierPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<FileParams> }) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  // the file's reads need only the address: they start with the session check (speed, 11/12/2026); a refused session
  // drops them. The session is still checked first, then the address, as before.
  const load = isUuid(id) ? loadPartnerFile({ supplierId: id }) : undefined
  const [session, sp] = await Promise.all([requireStaff(locale, 'suppliers.read'), searchParams])
  if (!isUuid(id)) notFound()
  return <PartnerFile by={{ supplierId: id }} load={load} here={`/${locale}/admin/fournisseurs/${id}`} locale={locale} t={getDict(locale)} session={session} sp={sp} />
}
