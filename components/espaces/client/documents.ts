import 'server-only'
import { citizenCanUpload } from '@/lib/citizens'
import { getClientRequests } from '@/lib/client-space'
import { sb } from '@/lib/supabase'

/**
 * «وثائقي» (owner, 08/12/2026): what the team asks the client to send, request by request, and every file sent.
 * The asks live in document_asks (supabase/migrations/20270410100000_v4_document_asks.sql); the files stay in
 * application_documents. A request on «missing_documents» from before the asks (a free note only) still counts as
 * one thing missing, with the team's note.
 */

export type AskStatus = 'open' | 'sent' | 'accepted' | 'refused'

export type DocAsk = {
  id: string
  kind: string
  title: string
  note: string | null
  status: AskStatus
  reviewNote: string | null
  sentAt: string | null
  createdAt: string
  documentId: string | null
}

export type DocFile = { id: string; kind: string; title: string; mime: string; size: number; createdAt: string }

export type DocGroup = {
  id: string
  ref: string
  status: string
  housing_type: string
  work_kind: string | null
  linear_meters: number | null
  space_kind: string | null
  /** still open: the client can send files */
  canUpload: boolean
  /** the team's free note when the request is on «missing_documents» */
  teamNote: string | null
  /** on «missing_documents» with no open ask: one line «the team waits for documents» */
  legacy: boolean
  asks: DocAsk[]
  files: DocFile[]
}

/** an ask the client still has to answer */
export const isMissing = (a: Pick<DocAsk, 'status'>): boolean => a.status === 'open' || a.status === 'refused'

/** what is missing in a request: its open or refused asks, or the old free note */
export const missingIn = (g: Pick<DocGroup, 'asks' | 'legacy' | 'canUpload'>): number =>
  g.canUpload ? g.asks.filter(isMissing).length + (g.legacy ? 1 : 0) : 0

type RequestRow = Omit<DocGroup, 'canUpload' | 'teamNote' | 'legacy' | 'asks' | 'files'>

export async function getDocumentBoard(citizenId: string): Promise<DocGroup[]> {
  const { data: requestData } = await sb()
    .from('housing_requests')
    .select('id, ref, status, housing_type, work_kind, linear_meters, space_kind')
    .eq('citizen_id', citizenId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  const requests = (requestData ?? []) as RequestRow[]
  if (requests.length === 0) return []
  const ids = requests.map((r) => r.id)
  const waitingIds = requests.filter((r) => r.status === 'missing_documents').map((r) => r.id)

  const [{ data: askData }, { data: fileData }, { data: noteData }] = await Promise.all([
    sb()
      .from('document_asks')
      .select('id, request_id, kind, title, note, status, review_note, sent_at, created_at, document_id')
      .in('request_id', ids)
      .neq('status', 'cancelled')
      .order('created_at', { ascending: true }),
    sb()
      .from('application_documents')
      .select('id, request_id, kind, title, mime, size_bytes, created_at')
      .in('request_id', ids)
      .order('created_at', { ascending: false }),
    waitingIds.length
      ? sb()
          .from('application_history')
          .select('request_id, note, created_at')
          .in('request_id', waitingIds)
          .eq('to_status', 'missing_documents')
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ])

  type AskRow = { id: string; request_id: string; kind: string; title: string; note: string | null; status: AskStatus; review_note: string | null; sent_at: string | null; created_at: string; document_id: string | null }
  type FileRow = { id: string; request_id: string; kind: string; title: string; mime: string; size_bytes: number; created_at: string }
  const asks = (askData ?? []) as AskRow[]
  const files = (fileData ?? []) as FileRow[]
  const notes = (noteData ?? []) as { request_id: string; note: string | null }[]

  const groups = requests.map((r): DocGroup => {
    const mine = asks
      .filter((a) => a.request_id === r.id)
      .map((a) => ({ id: a.id, kind: a.kind, title: a.title, note: a.note, status: a.status, reviewNote: a.review_note, sentAt: a.sent_at, createdAt: a.created_at, documentId: a.document_id }))
    const waiting = r.status === 'missing_documents'
    return {
      ...r,
      canUpload: citizenCanUpload(r.status),
      teamNote: waiting ? (notes.find((n) => n.request_id === r.id)?.note ?? null) : null,
      legacy: waiting && !mine.some(isMissing),
      asks: mine,
      files: files.filter((f) => f.request_id === r.id).map((f) => ({ id: f.id, kind: f.kind, title: f.title, mime: f.mime, size: Number(f.size_bytes), createdAt: f.created_at })),
    }
  })
  // the open requests first, the closed ones (refused, completed) at the end
  return [...groups.filter((g) => g.canUpload), ...groups.filter((g) => !g.canUpload)]
}

/** the hub's red count, and the badge on «مشروعي»'s cards: per request id */
export async function missingDocuments(citizenId: string): Promise<Map<string, number>> {
  // speed (09/12/2026, report #1 C3): his requests from getClientRequests — the same rows (his own, not deleted), and a
  // React cache the client layout reads on every page; this read them again
  const open = (await getClientRequests(citizenId)).filter((r) => citizenCanUpload(r.status))
  const counts = new Map<string, number>()
  if (open.length === 0) return counts
  const { data: askData } = await sb().from('document_asks').select('request_id').in('request_id', open.map((r) => r.id)).in('status', ['open', 'refused'])
  for (const a of (askData ?? []) as { request_id: string }[]) counts.set(a.request_id, (counts.get(a.request_id) ?? 0) + 1)
  for (const r of open) if (r.status === 'missing_documents' && !counts.has(r.id)) counts.set(r.id, 1)
  return counts
}

export const totalOf = (counts: Map<string, number>): number => [...counts.values()].reduce((s, n) => s + n, 0)
