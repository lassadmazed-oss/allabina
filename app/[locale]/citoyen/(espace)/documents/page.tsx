import DocumentsView from '@/components/espaces/client/DocumentsView'
import { getDocumentBoard } from '@/components/espaces/client/documents'
import { Flash } from '@/components/espaces/kit'
import { requireCitizen } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.cx.docs.title }
}

/**
 * «وثائقي» (owner, 08/12/2026: «Another page for my documents, where he tracks anything required to submit by us,
 * something clean»): request by request, what the team asks for (document_asks) and the files sent
 * (application_documents). Every read goes by the session's own file id — nothing is read by an id from the address.
 */
export default async function MyDocumentsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  const groups = await getDocumentBoard(session.citizenId)

  return <DocumentsView locale={locale} t={t} groups={groups} top={<Flash ok={sp.ok} err={sp.err} t={t} />} />
}
