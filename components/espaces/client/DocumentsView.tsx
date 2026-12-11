import Link from 'next/link'
import LargeFileInput from '@/components/LargeFileInput'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { addMyFileAction, sendAskedDocumentAction } from '@/lib/actions/client-documents'
import { APPLICATION_DOCUMENT_KINDS } from '@/lib/citizens'
import { SERVE_DIRECT_ABOVE, acceptOf, fileTypeLabel, opensInBrowser, sizeLabel } from '@/lib/files'
import { formatDate, formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { fill } from '@/lib/lbina-text'
import { workLabel } from '@/lib/work-kinds'
import { Ai, type AiName } from '../Ai'
import { isMissing, missingIn, type DocAsk, type DocFile, type DocGroup } from './documents'

/** each kind of paper with its 3D icon */
const KIND_AI: Record<string, AiName> = { identite: 'avatar', revenus: 'wallet', propriete: 'key-gold', plan: 'blueprint', autre: 'upload' }
const aiOf = (kind: string): AiName => KIND_AI[kind] ?? 'upload'

const askSheet = (id: string) => `cx-ask-${id}`
const addSheet = (id: string) => `cx-add-${id}`
/** the window that shows one file in the page (Saif 11/12/2026: «شوف» without leaving the space) */
const fileSheet = (id: string) => `cx-file-${id}`
const fileHref = (id: string) => `/api/files/citizen/${id}`

/** the request's 3D icon by its kind (no photo: Saif 11/12/2026, «cleaner») */
const GROUP_AI: Record<string, AiName> = { cloture: 'wall', usine: 'factory', amenagement: 'sofa', extension: 'extension', existant: 'paint', renovation: 'paint', immeuble: 'crane', lotissement: 'crane' }
const groupAi = (g: Pick<DocGroup, 'work_kind' | 'housing_type'>): AiName => {
  const kind = g.work_kind && g.work_kind !== 'construction' ? g.work_kind : g.housing_type
  return GROUP_AI[kind] ?? 'house'
}

/** how a file shows in its window: a picture, a PDF frame (computer), or only «open in a full page» */
export type Preview = 'image' | 'pdf' | 'none'
export const previewOf = (f: Pick<DocFile, 'mime' | 'size'>): Preview => {
  // a big file is a short signed link to the storage (another origin): no frame and no picture inside the page
  if (!opensInBrowser(f.mime) || f.size > SERVE_DIRECT_ABOVE) return 'none'
  return f.mime === 'application/pdf' ? 'pdf' : 'image'
}

/** the four tiles on top: they filter the rows (radio + CSS :has, no script) */
const FILTERS = ['all', 'missing', 'waiting', 'accepted'] as const
const TILE_AI: Record<(typeof FILTERS)[number], AiName> = { all: 'upload', missing: 'flag', waiting: 'stopwatch', accepted: 'medal' }

export type DocumentsViewProps = {
  locale: Locale
  t: Dict
  groups: DocGroup[]
  top?: React.ReactNode
}

/**
 * «وثائقي» (owner, 08/12/2026: «Another page for my documents, where he tracks anything required to submit by us,
 * something clean», then «make sure all the designs are compact and show more on the screen without scrolling»).
 *
 * Saif 11/12/2026 («I don't like the design, make it cleaner and better», plan points 1 and 2):
 * - no request: one clean card — a 3D icon, what will show here in three lines, «ابدا مشروعك»;
 * - with requests: four tiles on top (all · missing · at the team · accepted) that filter the rows; «لازمك تبعث», the
 *   missing papers of every request in one strip, each opening its sheet; per request its 3D icon, a bar «n of N
 *   accepted», the papers asked (one row each, «ابعثها» while missing) and the files sent — «شوف» opens the file in a
 *   window in the page (a picture; a PDF on a computer; a big or other file: «open in a full page»); the closed
 *   requests folded at the end.
 */
export default function DocumentsView({ locale, t, groups, top }: DocumentsViewProps) {
  const d = t.v4espaces.cx.docs
  const close = t.v4espaces.frame.close
  const kinds = t.requests.documentKinds as Record<string, string>
  const all = groups.flatMap((g) => (g.canUpload ? g.asks : []))
  const missing = groups.reduce((s, g) => s + missingIn(g), 0)
  const waiting = all.filter((a) => a.status === 'sent').length
  const accepted = all.filter((a) => a.status === 'accepted').length
  const counts = { all: all.length, missing, waiting, accepted }
  const bigFile = t.notify.bigFile
  // the requests with a missing paper first (stable: the rest keep the board's order)
  const open = groups.filter((g) => g.canUpload).sort((a, b) => Number(missingIn(b) > 0) - Number(missingIn(a) > 0))
  const closed = groups.filter((g) => !g.canUpload)
  // an open request with nothing asked, nothing sent and no word from the team: one short row each, together
  const isQuiet = (g: DocGroup) => g.asks.length === 0 && g.files.length === 0 && !g.legacy && !g.teamNote
  const full = open.filter((g) => !isQuiet(g))
  const quiet = open.filter(isQuiet)
  // «لازمك تبعث»: every missing paper of every open request, in one strip
  const todo = open.flatMap((g) => g.asks.filter(isMissing).map((a) => ({ g, a })))

  const fileField = (id: string) => (
    <label className="es-field">
      <span>{d.file}</span>
      <LargeFileInput id={id} name="file" kind="citizen" required accept={acceptOf('citizen')} labels={bigFile} pick={t.v4espaces.frame.pick} />
    </label>
  )

  /** one paper asked, on one row: its icon, its name and kind, its state, and «ابعثها» while it is missing */
  const row = (g: DocGroup, a: DocAsk) => {
    const canSend = g.canUpload && isMissing(a)
    return (
      <li key={a.id} id={`ask-${a.id}`} className={`cx-drow is-${a.status}`}>
        <Ai name={aiOf(a.kind)} size={32} />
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
        {canSend && (
          <SheetOpen target={askSheet(a.id)} className="cx-send" label={`${a.status === 'refused' ? d.sendAgain : d.send} · ${a.title}`}>
            {a.status === 'refused' ? d.sendAgain : d.send}
          </SheetOpen>
        )}
      </li>
    )
  }

  /** one file sent: its type, name, date and size; «شوف» opens it in its window */
  const fileRow = (f: DocFile) => (
    <li key={f.id}>
      <SheetOpen target={fileSheet(f.id)} className="cx-file-row" label={`${d.preview} · ${f.title}`}>
        <span className={`cxd-type is-${previewOf(f)}`} dir="ltr" aria-hidden="true">
          {fileTypeLabel(f.mime)}
        </span>
        <b dir="auto">{f.title}</b>
        <small>
          {formatDate(f.createdAt)}
          <span className="cx-file-size" aria-hidden="true">
            ·
          </span>
          <span className="num cx-file-size" dir="ltr">
            {sizeLabel(f.size)}
          </span>
        </small>
        <i>{d.preview}</i>
      </SheetOpen>
    </li>
  )

  /** one request: its icon, name, ref, the bar, the papers and the files */
  const group = (g: DocGroup) => {
    const shown = g.asks.filter((a) => g.canUpload || a.status !== 'open')
    const n = missingIn(g)
    const done = g.asks.filter((a) => a.status === 'accepted').length
    const total = g.asks.length
    return (
      <section key={g.id} className={`cx-dgroup${g.canUpload ? '' : ' is-closed'}`} id={`req-${g.ref}`}>
        <header className="cx-dg-head">
          <span className="cxd-ic">
            <Ai name={groupAi(g)} size={36} />
          </span>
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
        {total > 0 && (
          <div className="cxd-bar" id={`bar-${g.ref}`}>
            <span className="cxd-bar-track" aria-hidden="true">
              <span className="cxd-bar-fill" style={{ width: `${Math.round((done / total) * 100)}%` }} />
            </span>
            <small>{fill(d.progress, { n: formatNumber(done), total: formatNumber(total) })}</small>
          </div>
        )}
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
                <Ai name="upload" size={32} />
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
          // client compact (09/12/2026): the files he sent, folded under their count — open while they are few
          <details className="cx-dfold" id={`files-${g.ref}`} open={g.files.length <= 3}>
            <summary className="cx-dsub">
              {d.sentFiles} <span className="cx-fold-n num">{g.files.length}</span>
            </summary>
            <ul className="cx-files">{g.files.map(fileRow)}</ul>
          </details>
        )}
        {!g.canUpload && <p className="cx-dquiet">{d.closed}</p>}
      </section>
    )
  }

  return (
    <div className="cx-docs" id="cx-docs">
      <header className="cx-head cx-head--row">
        <h1>{d.title}</h1>
      </header>
      {top}

      {groups.length === 0 ? (
        <section className="cxd-empty" id="cx-docs-empty" aria-labelledby="cxd-empty-t">
          <span className="cxd-empty-art" aria-hidden="true">
            <Ai name="upload" size={84} className="cxd-art-main" />
            <Ai name="avatar" size={40} className="cxd-art-a" />
            <Ai name="key-gold" size={40} className="cxd-art-b" />
            <Ai name="blueprint" size={40} className="cxd-art-c" />
          </span>
          <h2 id="cxd-empty-t">{d.emptyTitle}</h2>
          <p className="cxd-empty-lead">{d.emptyLead}</p>
          <ul className="cxd-points">
            {d.emptyPoints.map((p, k) => (
              <li key={p.t}>
                <Ai name={(['flag', 'upload', 'stopwatch'] as const)[k] ?? 'upload'} size={32} />
                <span>
                  <b>{p.t}</b>
                  <small>{p.d}</small>
                </span>
              </li>
            ))}
          </ul>
          <Link href={`/${locale}/commencer`} className="es-btn es-btn-yellow cxd-start" id="cx-docs-start">
            {d.start}
          </Link>
        </section>
      ) : (
        <>
          {/* the tiles: radio buttons, so a tap filters the rows with no script (styles/v4/client-space.css) */}
          <fieldset className="cxd-tiles" id="cx-sum">
            <legend className="sr-only">{d.filter}</legend>
            {FILTERS.map((f) => (
              <label key={f} className={`cxd-tile is-${f}${counts[f] > 0 ? ' has' : ''}`}>
                <input type="radio" name="cxd-f" value={f} id={`cxd-f-${f}`} defaultChecked={f === 'all'} className="sr-only" />
                <Ai name={TILE_AI[f]} size={28} />
                <b className="num">{formatNumber(counts[f])}</b>
                <small>{d.tile[f]}</small>
              </label>
            ))}
          </fieldset>

          {todo.length > 0 && (
            <section className="cxd-todo" id="cx-todo" aria-labelledby="cxd-todo-t">
              <h2 id="cxd-todo-t">{d.todo}</h2>
              <ul>
                {todo.map(({ g, a }) => (
                  <li key={a.id}>
                    <SheetOpen target={askSheet(a.id)} className="cxd-chip" label={`${a.status === 'refused' ? d.sendAgain : d.send} · ${a.title}`}>
                      <Ai name={aiOf(a.kind)} size={24} />
                      <span>
                        <b dir="auto">{a.title}</b>
                        <small className="num" dir="ltr">
                          {g.ref}
                        </small>
                      </span>
                    </SheetOpen>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {full.length > 0 && <div className={`cx-dgrid${full.length > 1 ? ' is-many' : ''}`}>{full.map(group)}</div>}
          {quiet.length > 0 && (
            <section className="cxd-quiet" id="cx-docs-quiet" aria-labelledby="cxd-quiet-t">
              <h2 id="cxd-quiet-t">{d.quietTitle}</h2>
              <ul>
                {quiet.map((g) => (
                  <li key={g.id} id={`req-${g.ref}`}>
                    <Ai name={groupAi(g)} size={28} />
                    <span className="cxd-q-txt">
                      <b>{workLabel(g, t)}</b>
                      <small className="num" dir="ltr">
                        {g.ref}
                      </small>
                    </span>
                    <SheetOpen target={addSheet(g.id)} className="cx-add" id={`add-${g.ref}`} label={`${d.add} · ${g.ref}`}>
                      <span aria-hidden="true">+</span>
                      {d.add}
                    </SheetOpen>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="cxd-none" id="cxd-none">
            {d.none}
          </p>

          {closed.length > 0 && (
            <details className="cxd-closed" id="cx-docs-closed" open={open.length === 0}>
              <summary>
                {d.closedTitle} <span className="cx-fold-n num">{closed.length}</span>
              </summary>
              <div className={`cx-dgrid${closed.length > 1 ? ' is-many' : ''}`}>{closed.map(group)}</div>
            </details>
          )}
        </>
      )}

      {/* the sheets: one per missing paper, one «add a file» per open request, one per file sent */}
      {open.flatMap((g) =>
        g.asks.filter(isMissing).map((a) => (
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
      )}
      {open.map((g) => (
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
      {groups.flatMap((g) =>
        g.files.map((f) => {
          const how = previewOf(f)
          return (
            <Sheet key={f.id} id={fileSheet(f.id)} title={f.title} kicker={`${g.ref} · ${fileTypeLabel(f.mime)} ${sizeLabel(f.size)}`} closeLabel={close} wide={how !== 'none'}>
              <div className={`cxd-prev is-${how}`}>
                {how === 'image' && (
                  // eslint-disable-next-line @next/next/no-img-element -- his own file, served by /api/files after the session check
                  <img src={fileHref(f.id)} alt={f.title} loading="lazy" decoding="async" />
                )}
                {how === 'pdf' && (
                  <>
                    <iframe src={fileHref(f.id)} title={f.title} loading="lazy" className="cxd-pdf" />
                    <p className="cxd-prev-note cxd-pdf-phone">
                      <Ai name={aiOf(f.kind)} size={56} />
                      {d.pdfPhone}
                    </p>
                  </>
                )}
                {how === 'none' && (
                  <p className="cxd-prev-note">
                    <Ai name={aiOf(f.kind)} size={56} />
                    {f.size > SERVE_DIRECT_ABOVE ? d.bigPreview : d.noPreview}
                  </p>
                )}
                <a href={fileHref(f.id)} target="_blank" rel="noopener" className="es-btn es-btn-line cxd-full" id={`file-full-${f.id}`}>
                  {d.openFull}
                </a>
              </div>
            </Sheet>
          )
        })
      )}
    </div>
  )
}
