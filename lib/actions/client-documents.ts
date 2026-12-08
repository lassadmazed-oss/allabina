'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireCitizen, requireStaff } from '@/lib/auth'
import { citizenCanUpload, isApplicationDocumentKind, isFinancialDocument } from '@/lib/citizens'
import { isUuid, str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { storeFormFile } from '@/lib/large-files'
import { revalidatePath } from '@/lib/revalidate'
import { removeStored } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * «وثائقي» (owner, 08/12/2026). The team asks the client for one document at a time (document_asks); the client sends
 * the file from /citoyen/documents. The file goes to application_documents like every other file of the request, so
 * the request's page, the admin list and the team's «new document» notification keep working as they are.
 */

type Stored = Awaited<ReturnType<typeof storeFormFile>>

/** the journal's names (lib/i18n/esp-admin.ts › journal) */
const REVIEWED = { accept: 'request.document_accept', refuse: 'request.document_refuse', cancel: 'request.document_cancel' } as const

/** one file into the request's documents; null when the row could not be written (the stored file is removed) */
async function addFile(requestId: string, kind: string, title: string, stored: Extract<Stored, { ok: true }>, by: string): Promise<string | null> {
  const { data, error } = await sb()
    .from('application_documents')
    .insert({ request_id: requestId, kind, title, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, uploaded_by: by })
    .select('id')
    .single()
  if (error || !data) {
    await removeStored('citizen', stored.file.path)
    return null
  }
  await sb().from('application_history').insert({ request_id: requestId, kind: 'document', note: title, created_by: by })
  return data.id as string
}

// ── the client ───────────────────────────────────────────────

/** the client sends the file the team asked for (an open ask, or a refused one: a new file) */
export async function sendAskedDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/documents`
  const askId = str(form, 'ask_id')
  if (!isUuid(askId)) redirect(withFlash(page, 'err', 'not_found'))

  // the ask of one of his own requests, still waiting for a file
  const { data: ask } = await sb()
    .from('document_asks')
    .select('id, kind, title, status, housing_requests!inner(id, status, citizen_id)')
    .eq('id', askId)
    .eq('housing_requests.citizen_id', session.citizenId)
    .maybeSingle()
  const request = ask?.housing_requests as unknown as { id: string; status: string } | undefined
  if (!ask || !request) redirect(withFlash(page, 'err', 'not_found'))
  if (!citizenCanUpload(request.status)) redirect(withFlash(page, 'err', 'request_closed'))
  if (ask.status !== 'open' && ask.status !== 'refused') redirect(withFlash(page, 'ok', 'document_added'))

  const stored = await storeFormFile('citizen', form, 'file')
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const documentId = await addFile(request.id, ask.kind as string, ask.title as string, stored, session.userId)
  if (!documentId) redirect(withFlash(page, 'err', 'generic'))

  // only from «open» or «refused»: two quick sends keep the first file on the ask, the second stays in the documents
  await sb()
    .from('document_asks')
    .update({ status: 'sent', document_id: documentId, sent_at: new Date().toISOString() })
    .eq('id', ask.id)
    .in('status', ['open', 'refused'])

  revalidatePath(page)
  revalidatePath(`/${locale}/citoyen`)
  redirect(`${withFlash(page, 'ok', 'document_added')}#ask-${ask.id}`)
}

/** a file nobody asked for, added to one of his open requests from «وثائقي» */
export async function addMyFileAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireCitizen(locale)
  const page = `/${locale}/citoyen/documents`
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: request } = await sb().from('housing_requests').select('id, ref, status').eq('id', requestId).eq('citizen_id', session.citizenId).maybeSingle()
  if (!request) redirect(withFlash(page, 'err', 'not_found'))
  if (!citizenCanUpload(request.status as string)) redirect(withFlash(page, 'err', 'request_closed'))

  const kind = str(form, 'kind')
  if (!isApplicationDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))

  const stored = await storeFormFile('citizen', form, 'file')
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))

  const title = str(form, 'title').slice(0, 120) || stored.name || kind
  if (!(await addFile(request.id as string, kind, title, stored, session.userId))) redirect(withFlash(page, 'err', 'generic'))

  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'document_added')}#req-${request.ref}`)
}

// ── the team (admin › demandes › one request) ─────────────────

/** ask the client for one document: it shows in his «وثائقي» as missing */
export async function askDocumentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.requests')
  const requestId = str(form, 'request_id')
  if (!isUuid(requestId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${requestId}`

  const { data: request } = await sb().from('housing_requests').select('id, status').eq('id', requestId).maybeSingle()
  if (!request) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  if (!citizenCanUpload(request.status as string)) redirect(withFlash(page, 'err', 'request_closed'))

  const kind = str(form, 'kind')
  if (!isApplicationDocumentKind(kind)) redirect(withFlash(page, 'err', 'kind_required'))
  if (isFinancialDocument(kind) && !actor.permissions.has('citizens.finance')) redirect(withFlash(page, 'err', 'forbidden'))
  const title = str(form, 'title').trim().slice(0, 120)
  if (!title) redirect(withFlash(page, 'err', 'title_required'))
  const note = str(form, 'note').trim().slice(0, 500) || null

  const { data, error } = await sb().from('document_asks').insert({ request_id: requestId, kind, title, note, created_by: actor.userId }).select('id').single()
  if (error || !data) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'request.document_ask', 'housing_request', requestId, { after: { kind, title } })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#asks`)
}

/** accept the file sent, refuse it (with why: the client sends another), or drop the ask */
export async function reviewDocumentAskAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'citizens.requests')
  const askId = str(form, 'ask_id')
  if (!isUuid(askId)) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))

  const { data: ask } = await sb().from('document_asks').select('id, request_id, status, title').eq('id', askId).maybeSingle()
  if (!ask) redirect(withFlash(`/${locale}/admin/demandes`, 'err', 'not_found'))
  const page = `/${locale}/admin/demandes/${ask.request_id}`

  const decision = str(form, 'decision')
  const note = str(form, 'note').trim().slice(0, 500) || null
  const now = new Date().toISOString()
  let change: Record<string, unknown>
  let from: string[]
  if (decision === 'accept') {
    change = { status: 'accepted', review_note: null, reviewed_by: actor.userId, reviewed_at: now }
    from = ['sent']
  } else if (decision === 'refuse') {
    if (!note) redirect(withFlash(page, 'err', 'note_required'))
    change = { status: 'refused', review_note: note, reviewed_by: actor.userId, reviewed_at: now }
    from = ['sent']
  } else if (decision === 'cancel') {
    change = { status: 'cancelled', reviewed_by: actor.userId, reviewed_at: now }
    from = ['open', 'refused', 'sent']
  } else redirect(withFlash(page, 'err', 'generic'))

  const { data: done } = await sb().from('document_asks').update(change).eq('id', ask.id).in('status', from).select('id')
  if (!done || done.length === 0) redirect(withFlash(page, 'err', 'already_decided'))

  await audit(actor, REVIEWED[decision as keyof typeof REVIEWED], 'housing_request', ask.request_id as string, { note: decision === 'refuse' ? note : (ask.title as string) })
  revalidatePath(page)
  redirect(`${withFlash(page, 'ok', 'saved')}#asks`)
}
