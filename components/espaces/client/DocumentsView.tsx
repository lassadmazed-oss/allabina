import LargeFileInput from '@/components/LargeFileInput'
import { houseImage } from '@/components/espaces/homes'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { addMyFileAction, sendAskedDocumentAction } from '@/lib/actions/client-documents'
import { APPLICATION_DOCUMENT_KINDS } from '@/lib/citizens'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { workLabel } from '@/lib/work-kinds'
import { Ai, type AiName } from '../Ai'
import { isMissing, missingIn, type DocAsk, type DocGroup } from './documents'

/** each kind of paper with its 3D icon */
const KIND_AI: Record<string, AiName> = { identite: 'avatar', revenus: 'wallet', propriete: 'key-gold', plan: 'blueprint', autre: 'upload' }
const aiOf = (kind: string): AiName => KIND_AI[kind] ?? 'upload'

const askSheet = (id: string) => `cx-ask-${id}`
const addSheet = (id: string) => `cx-add-${id}`

const photoOf = (g: DocGroup) => {
  const kind = g.work_kind && g.work_kind !== 'construction' ? g.work_kind : g.housing_type
  return houseImage(kind).replace('-800.webp', '-480.webp')
}

export type DocumentsViewProps = {
  locale: Locale
  t: Dict
  groups: DocGroup[]
  top?: React.ReactNode
}

/**
 * «وثائقي» (owner, 08/12/2026: «Another page for my documents, where he tracks anything required to submit by us,
 * something clean», then «make sure all the designs are compact and show more on the screen without scrolling»).
 * Three small counts by the title; then one compact block per request (two side by side on a computer): its header
 * with «زيد ملفّ», each paper asked on one row (name, kind, state, «ابعثها»), each file sent on one line. A missing
 * paper's button opens its sheet with the team's word and the file field, in the page.
 */
export default function DocumentsView({ locale, t, groups, top }: DocumentsViewProps) {
  const d = t.v4espaces.cx.docs
  const close = t.v4espaces.frame.close
  const kinds = t.requests.documentKinds as Record<string, string>
  const all = groups.flatMap((g) => (g.canUpload ? g.asks : []))
  const missing = groups.reduce((s, g) => s + missingIn(g), 0)
  const waiting = all.filter((a) => a.status === 'sent').length
  const accepted = all.filter((a) => a.status === 'accepted').length
  const bigFile = t.notify.bigFile

  const fileField = (id: string) => (
    <label className="es-field">
      <span>{d.file}</span>
      <LargeFileInput id={id} name="file" kind="citizen" required accept={acceptOf('citizen')} labels={bigFile} pick={t.v4espaces.frame.pick} />
    </label>
  )

  /** one paper asked, on one row: its icon, its name and kind, its state, and «ابعثها» while it is missing */
  const row = (g: DocGroup, a: DocAsk) => {
    const open = g.canUpload && isMissing(a)
    return (
      <li key={a.id} id={`ask-${a.id}`} className={`cx-drow is-${a.status}`}>
        <Ai name={aiOf(a.kind)} size={28} />
        <span className="cx-drow-txt">
          <b dir="auto">{a.title}</b>
          <small>
            <em className={`cx-state is-${a.status}`}>{d.state[a.status]}</em>
            {kinds[a.kind] ?? a.kind}
          </small>
          {/* refused: the team's reason in one line, on the row itself (journey 09/12/2026), not only in its sheet */}
          {a.status === 'refused' && a.reviewNote && (
            <small className="cx-drow-why" dir="auto">
              {d.why}: {a.reviewNote}
            </small>
          )}
        </span>
        {open && (
          <SheetOpen target={askSheet(a.id)} className="cx-send" label={`${a.status === 'refused' ? d.sendAgain : d.send} · ${a.title}`}>
            {a.status === 'refused' ? d.sendAgain : d.send}
          </SheetOpen>
        )}
      </li>
    )
  }

  return (
    <div className="cx-docs" id="cx-docs">
      <header className="cx-head cx-head--row">
        <h1>{d.title}</h1>
        {groups.length > 0 && (
          <ul className="cx-chips" id="cx-sum">
            <li className={missing ? 'is-hot' : ''}>{fill(d.missing, { n: formatNumber(missing) })}</li>
            <li className={waiting ? 'is-wait' : ''}>{fill(d.waiting, { n: formatNumber(waiting) })}</li>
            <li className={accepted ? 'is-ok' : ''}>{fill(d.accepted, { n: formatNumber(accepted) })}</li>
          </ul>
        )}
      </header>
      {top}

      {groups.length === 0 ? (
        <p className="cx-quiet cx-docs-empty" id="cx-docs-empty">
          {d.empty}
        </p>
      ) : (
        <div className={`cx-dgrid${groups.length > 1 ? ' is-many' : ''}`}>
          {groups.map((g) => {
            const shown = g.asks.filter((a) => g.canUpload || a.status !== 'open')
            const n = missingIn(g)
            return (
              <section key={g.id} className={`cx-dgroup${g.canUpload ? '' : ' is-closed'}`} id={`req-${g.ref}`}>
                <header className="cx-dg-head">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a real photo of the kind of house, decorative */}
                  <img src={photoOf(g)} alt="" width={40} height={40} loading="lazy" />
                  <h2>
                    <b>{workLabel(g, t)}</b>
                    <span className="cx-ref num" dir="ltr">
                      {g.ref}
                    </span>
                  </h2>
                  {n > 0 && <em className="cx-state is-open">{fill(d.missing, { n: formatNumber(n) })}</em>}
                  {g.canUpload && (
                    <SheetOpen target={addSheet(g.id)} className="cx-add" id={`add-${g.ref}`} label={`${d.add} · ${g.ref}`}>
                      <span aria-hidden="true">+</span>
                      {d.add}
                    </SheetOpen>
                  )}
                </header>

                {g.teamNote && (
                  <p className="cx-dnote">
                    <b>{d.teamNote}</b>
                    <span dir="auto">{g.teamNote}</span>
                  </p>
                )}

                <h3 className="cx-dsub">{d.asked}</h3>
                {shown.length === 0 && !(g.legacy && g.canUpload) ? (
                  <p className="cx-dquiet">{d.nothingAsked}</p>
                ) : (
                  <ul className="cx-drows">
                    {g.legacy && g.canUpload && (
                      <li id={`legacy-${g.ref}`} className="cx-drow is-open">
                        <Ai name="upload" size={28} />
                        <span className="cx-drow-txt">
                          <b>{d.legacy}</b>
                          <small>
                            <em className="cx-state is-open">{d.state.open}</em>
                          </small>
                        </span>
                        <SheetOpen target={addSheet(g.id)} className="cx-send" label={`${d.send} · ${d.legacy}`}>
                          {d.send}
                        </SheetOpen>
                      </li>
                    )}
                    {shown.map((a) => row(g, a))}
                  </ul>
                )}

                {g.files.length === 0 ? (
                  <>
                    <h3 className="cx-dsub">{d.sentFiles}</h3>
                    <p className="cx-dquiet">{d.noFiles}</p>
                  </>
                ) : (
                  // client compact (09/12/2026): the files he sent, folded under their count — one screen
                  <details className="cx-dfold" id={`files-${g.ref}`}>
                    <summary className="cx-dsub">
                      {d.sentFiles} <span className="cx-fold-n num">{g.files.length}</span>
                    </summary>
                    <ul className="cx-files">
                      {g.files.map((f) => (
                        <li key={f.id}>
                          <a href={`/api/files/citizen/${f.id}`} target="_blank" rel="noopener" className="cx-file-row">
                            <Ai name={aiOf(f.kind)} size={22} />
                            <b dir="auto">{f.title}</b>
                            <small>
                              {formatDate(f.createdAt)}
                              <span className="cx-file-size" aria-hidden="true">
                                ·
                              </span>
                              <span className="num cx-file-size" dir="ltr">
                                {fileTypeLabel(f.mime)} {sizeLabel(f.size)}
                              </span>
                            </small>
                            <i>{d.see}</i>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {!g.canUpload && <p className="cx-dquiet">{d.closed}</p>}
              </section>
            )
          })}
        </div>
      )}

      {/* the sheets: one per missing paper, one «add a file» per open request */}
      {groups.flatMap((g) =>
        g.canUpload
          ? g.asks.filter(isMissing).map((a) => (
              <Sheet key={a.id} id={askSheet(a.id)} title={a.title} kicker={`${g.ref} · ${kinds[a.kind] ?? a.kind}`} closeLabel={close}>
                <div className="cx-ask">
                  {a.note && (
                    <p className="cx-dnote">
                      <b>{d.teamNote}</b>
                      <span dir="auto">{a.note}</span>
                    </p>
                  )}
                  {a.status === 'refused' && a.reviewNote && (
                    <p className="cx-dnote is-bad">
                      <b>{d.why}</b>
                      <span dir="auto">{a.reviewNote}</span>
                    </p>
                  )}
                  <form action={sendAskedDocumentAction} className="es-form">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="ask_id" value={a.id} />
                    {fileField(`ask-file-${a.id}`)}
                    <button type="submit" className="es-btn es-btn-yellow" id={`ask-send-${a.id}`}>
                      {a.status === 'refused' ? d.sendAgain : d.send}
                    </button>
                  </form>
                </div>
              </Sheet>
            ))
          : []
      )}
      {groups
        .filter((g) => g.canUpload)
        .map((g) => (
          <Sheet key={g.id} id={addSheet(g.id)} title={g.legacy ? d.legacy : d.add} kicker={g.ref} closeLabel={close}>
            <div className="cx-ask">
              {g.legacy && g.teamNote && (
                <p className="cx-dnote">
                  <b>{d.teamNote}</b>
                  <span dir="auto">{g.teamNote}</span>
                </p>
              )}
              <form action={addMyFileAction} className="es-form">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={g.id} />
                <label className="es-field">
                  <span>{d.kind}</span>
                  <select name="kind" required defaultValue="identite" className="es-input" id={`add-kind-${g.ref}`}>
                    {APPLICATION_DOCUMENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {kinds[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="es-field">
                  <span>{d.name}</span>
                  <small>{t.common.optional}</small>
                  <input name="title" maxLength={120} className="es-input" id={`add-title-${g.ref}`} dir="auto" />
                </label>
                {fileField(`add-file-${g.ref}`)}
                <button type="submit" className="es-btn es-btn-yellow" id={`add-send-${g.ref}`}>
                  {d.submit}
                </button>
              </form>
            </div>
          </Sheet>
        ))}
    </div>
  )
}
