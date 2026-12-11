import { Card, Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, type Tone } from '@/components/ui'
import { askDocumentAction, reviewDocumentAskAction } from '@/lib/actions/client-documents'
import { APPLICATION_DOCUMENT_KINDS, isFinancialDocument } from '@/lib/citizens'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { cache } from 'react'

type Ask = { id: string; kind: string; title: string; note: string | null; status: string; review_note: string | null; document_id: string | null; sent_at: string | null; created_at: string }

const TONE: Record<string, Tone> = { open: 'amber', sent: 'blue', accepted: 'green', refused: 'red', cancelled: 'gray' }

/**
 * The asks of one request, oldest first. Cached for the request (speed, 11/12/2026): the page starts it with its own
 * reads (`readDocumentAsks(id)` before the session), and the card below gets the same promise instead of a new trip.
 */
export const readDocumentAsks = cache(async (requestId: string): Promise<Ask[]> => {
  const { data } = await sb()
    .from('document_asks')
    .select('id, kind, title, note, status, review_note, document_id, sent_at, created_at')
    .eq('request_id', requestId)
    .order('created_at', { ascending: true })
  return (data ?? []) as Ask[]
})

/**
 * The team's side of the client's «وثائقي» (owner, 08/12/2026), kept minimal: ask the client for one paper (it shows in
 * his «وثائقي» as missing), then accept what he sent or refuse it with why (he sends another), or drop the ask.
 * Rendered in admin › demandes › one request, after the documents card.
 */
export default async function DocumentAsks({ locale, t, requestId, open, canManage, canFinance }: { locale: Locale; t: Dict; requestId: string; open: boolean; canManage: boolean; canFinance: boolean }) {
  const a = t.v4espaces.cx.asks
  const kinds = t.requests.documentKinds as Record<string, string>
  const asks = await readDocumentAsks(requestId)

  return (
    <div id="asks" className="scroll-mt-4">
      <Card title={a.title} hint={a.hint}>
        {asks.length === 0 ? (
          <Empty>{a.none}</Empty>
        ) : (
          <ul className="grid gap-3">
            {asks.map((x) => (
              <li key={x.id} id={`ask-${x.id}`} className={`grid gap-2 border-b border-line pb-3 ${x.status === 'cancelled' ? 'opacity-60' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold" dir="auto">
                    {x.title}
                    <span className="ms-2 text-xs font-normal text-muted">
                      {kinds[x.kind] ?? x.kind} · {formatDate(x.created_at)}
                    </span>
                  </span>
                  <Pill tone={TONE[x.status] ?? 'gray'}>{(a.state as Record<string, string>)[x.status] ?? x.status}</Pill>
                </div>
                {x.note && (
                  <p className="text-xs text-muted" dir="auto">
                    {x.note}
                  </p>
                )}
                {x.review_note && x.status === 'refused' && (
                  <p className="text-xs text-bad" dir="auto">
                    {x.review_note}
                  </p>
                )}
                {x.document_id && (
                  <a href={`/api/files/citizen/${x.document_id}`} target="_blank" rel="noopener" className="w-fit text-sm font-semibold text-brand underline-offset-4 hover:underline">
                    {a.file}
                    {x.sent_at ? <span className="ms-2 text-xs font-normal text-faint">{formatDate(x.sent_at)}</span> : null}
                  </a>
                )}
                {canManage && x.status === 'sent' && (
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={reviewDocumentAskAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="ask_id" value={x.id} />
                      <button type="submit" name="decision" value="accept" className={btnPrimary} id={`ask-accept-${x.id}`}>
                        {a.accept}
                      </button>
                    </form>
                    <form action={reviewDocumentAskAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="ask_id" value={x.id} />
                      <input name="note" required maxLength={500} placeholder={a.why} aria-label={a.why} className="ui-input min-w-56" id={`ask-why-${x.id}`} />
                      <button type="submit" name="decision" value="refuse" className={btnDanger} id={`ask-refuse-${x.id}`}>
                        {a.refuse}
                      </button>
                    </form>
                  </div>
                )}
                {canManage && (x.status === 'open' || x.status === 'refused' || x.status === 'sent') && (
                  <form action={reviewDocumentAskAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="ask_id" value={x.id} />
                    <button type="submit" name="decision" value="cancel" className="text-xs text-muted underline underline-offset-4" id={`ask-cancel-${x.id}`}>
                      {a.cancel}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {canManage && open && (
          <form action={askDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="request_id" value={requestId} />
            <Field label={a.kind}>
              <select id="ask-kind" name="kind" defaultValue="propriete" className="ui-input">
                {APPLICATION_DOCUMENT_KINDS.filter((k) => canFinance || !isFinancialDocument(k)).map((k) => (
                  <option key={k} value={k}>
                    {kinds[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={a.name}>
              <input id="ask-title" name="title" required maxLength={120} placeholder={a.namePh} className="ui-input" dir="auto" />
            </Field>
            <div className="sm:col-span-2">
              <Field label={a.note} optional={t.common.optional}>
                <input id="ask-note" name="note" maxLength={500} className="ui-input" dir="auto" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <button type="submit" className={btnGhost} id="ask-send">
                {a.ask}
              </button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
