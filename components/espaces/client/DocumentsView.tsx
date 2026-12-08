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
 * something clean»). Request by request: what the team asks for, as a checklist of tiles (two a row on a phone) that
 * say missing / received / accepted / send another, and every file already sent. A missing tile opens its sheet with
 * the team's word and the file field, in the page.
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
      <LargeFileInput id={id} name="file" kind="citizen" required accept={acceptOf('citizen')} className="cx-file" labels={bigFile} />
    </label>
  )

  const tile = (g: DocGroup, a: DocAsk) => {
    const open = g.canUpload && isMissing(a)
    const body = (
      <>
        <Ai name={aiOf(a.kind)} size={40} />
        <b dir="auto">{a.title}</b>
        <small>{kinds[a.kind] ?? a.kind}</small>
        <em className={`cx-state is-${a.status}`}>{d.state[a.status]}</em>
      </>
    )
    return (
      <li key={a.id} id={`ask-${a.id}`}>
        {open ? (
          <SheetOpen target={askSheet(a.id)} className={`cx-check is-${a.status}`} label={`${a.title} · ${d.state[a.status]}`}>
            {body}
          </SheetOpen>
        ) : (
          <div className={`cx-check is-${a.status}`}>{body}</div>
        )}
      </li>
    )
  }

  return (
    <div className="cx-docs" id="cx-docs">
      <header className="cx-head">
        <h1>{d.title}</h1>
        <p>{d.lede}</p>
      </header>
      {top}

      {groups.length === 0 ? (
        <p className="cx-quiet cx-docs-empty" id="cx-docs-empty">
          {d.empty}
        </p>
      ) : (
        <>
          <ul className="cx-sum" id="cx-sum">
            <li className={missing ? 'is-hot' : ''}>
              <b className="num">{formatNumber(missing)}</b>
              <span>{fill(d.missing, { n: '' }).trim()}</span>
            </li>
            <li>
              <b className="num">{formatNumber(waiting)}</b>
              <span>{fill(d.waiting, { n: '' }).trim()}</span>
            </li>
            <li>
              <b className="num">{formatNumber(accepted)}</b>
              <span>{fill(d.accepted, { n: '' }).trim()}</span>
            </li>
          </ul>
          {missing === 0 && <p className="cx-ok" id="cx-all-good">{d.allGood}</p>}

          {groups.map((g) => {
            const shown = g.asks.filter((a) => g.canUpload || a.status !== 'open')
            const n = missingIn(g)
            return (
              <section key={g.id} className={`cx-dgroup${g.canUpload ? '' : ' is-closed'}`} id={`req-${g.ref}`}>
                <header className="cx-dg-head">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a real photo of the kind of house, decorative */}
                  <img src={photoOf(g)} alt="" width={56} height={56} loading="lazy" />
                  <div>
                    <h2>{workLabel(g, t)}</h2>
                    <span className="cx-ref num" dir="ltr">
                      {g.ref}
                    </span>
                  </div>
                  {n > 0 && <em className="cx-state is-open">{fill(d.missing, { n: formatNumber(n) })}</em>}
                </header>

                {g.teamNote && (
                  <p className="cx-dnote">
                    <b>{d.teamNote}</b>
                    <span dir="auto">{g.teamNote}</span>
                  </p>
                )}

                <h3 className="cx-dsub">{d.asked}</h3>
                {shown.length === 0 && !(g.legacy && g.canUpload) ? (
                  <p className="cx-quiet">{d.nothingAsked}</p>
                ) : (
                  <ul className="cx-checks">
                    {g.legacy && g.canUpload && (
                      <li id={`legacy-${g.ref}`}>
                        <SheetOpen target={addSheet(g.id)} className="cx-check is-open" label={d.legacy}>
                          <Ai name="upload" size={40} />
                          <b>{d.legacy}</b>
                          <small>{d.legacyLede}</small>
                          <em className="cx-state is-open">{d.state.open}</em>
                        </SheetOpen>
                      </li>
                    )}
                    {shown.map((a) => tile(g, a))}
                  </ul>
                )}

                <h3 className="cx-dsub">{d.sentFiles}</h3>
                {g.files.length === 0 ? (
                  <p className="cx-quiet">{d.noFiles}</p>
                ) : (
                  <ul className="cx-files">
                    {g.files.map((f) => (
                      <li key={f.id}>
                        <a href={`/api/files/citizen/${f.id}`} target="_blank" rel="noopener" className="cx-file-row">
                          <Ai name={aiOf(f.kind)} size={30} />
                          <span>
                            <b dir="auto">{f.title}</b>
                            <small>
                              {kinds[f.kind] ?? f.kind} · {formatDate(f.createdAt)} ·{' '}
                              <span className="num" dir="ltr">
                                {fileTypeLabel(f.mime)} · {sizeLabel(f.size)}
                              </span>
                            </small>
                          </span>
                          <i>{d.see}</i>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}

                {g.canUpload ? (
                  <SheetOpen target={addSheet(g.id)} className="cx-add" id={`add-${g.ref}`}>
                    <Ai name="upload" size={30} />
                    <span>
                      <b>{d.add}</b>
                      <small>{d.addLede}</small>
                    </span>
                  </SheetOpen>
                ) : (
                  <p className="cx-quiet">{d.closed}</p>
                )}
              </section>
            )
          })}
        </>
      )}

      {/* the sheets: one per missing paper, one «add a file» per open request */}
      {groups.flatMap((g) =>
        g.canUpload
          ? g.asks.filter(isMissing).map((a) => (
              <Sheet key={a.id} id={askSheet(a.id)} title={a.title} kicker={g.ref} closeLabel={close}>
                <div className="cx-ask">
                  <p className="cx-ask-kind">
                    <Ai name={aiOf(a.kind)} size={44} />
                    <span>
                      <b dir="auto">{a.title}</b>
                      <small>{kinds[a.kind] ?? a.kind}</small>
                    </span>
                  </p>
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
              {g.legacy && g.teamNote ? (
                <p className="cx-dnote">
                  <b>{d.teamNote}</b>
                  <span dir="auto">{g.teamNote}</span>
                </p>
              ) : (
                <p className="cx-quiet">{d.addLede}</p>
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
