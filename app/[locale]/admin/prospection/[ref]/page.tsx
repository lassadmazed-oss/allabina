import PartnerFile, { type FileParams } from '@/components/admin/areas/partners/PartnerFile'
import { loadPartnerFile, type PartnerFileLoad } from '@/components/admin/areas/partners/file-data'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return { title: `${getDict(toLocale(locale)).prospects.card.title} · ${decodeURIComponent(ref)}` }
}

/**
 * V4 (agent 4), screen 2: a partner's file, opened by its CRM card (the CRM's actions come back here). The same
 * screen as /admin/fournisseurs/[id]: components/admin/areas/partners/PartnerFile.tsx.
 */
export default async function ProspectCardPage({ params, searchParams }: { params: Promise<{ locale: string; ref: string }>; searchParams: Promise<FileParams> }) {
  const { locale: raw, ref } = await params
  const locale = toLocale(raw)
  // the file's reads need only the address: they start with the session check (speed, 11/12/2026); a refused session
  // drops them. A broken address (bad %-escape) starts nothing and fails after the session check, as before.
  let load: PartnerFileLoad | undefined
  try {
    load = loadPartnerFile({ prospectRef: decodeURIComponent(ref) })
  } catch {
    load = undefined
  }
  const [session, sp] = await Promise.all([requireStaff(locale, 'suppliers.read'), searchParams])
  const card = decodeURIComponent(ref)
  return <PartnerFile by={{ prospectRef: card }} load={load} here={`/${locale}/admin/prospection/${encodeURIComponent(card)}`} locale={locale} t={getDict(locale)} session={session} sp={sp} />
}
