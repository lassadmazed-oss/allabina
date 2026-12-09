import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import LargeFileInput from '@/components/LargeFileInput'
import { DoorHead, Flash } from '@/components/espaces/kit'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { Pill } from '@/components/ui'
import { clarifyMissionAction, declineMissionAction, deliverMissionAction, offerMissionAction, provisionalMissionAction, uploadMissionDocumentAction } from '@/lib/actions/missions'
import { requireSupplier } from '@/lib/auth'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getMissionDocuments, getMissionMessages, getMissionProjects, getPartnerMission, partnerView, type MissionDocument } from '@/lib/mission-queries'
import { MISSION_TONE, architectCan, isMissionStatus } from '@/lib/missions'
import { getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return { title: `${getDict(toLocale(locale)).missions.partnerTitle} · ${ref}` }
}

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

// each form of the mission in its own sheet (company space batch 2, manager 09/12/2026: the page fits one screen)
const OFFER = 'mission-offer-sheet'
const PROVISIONAL = 'mission-provisional-sheet'
const DECLINE = 'mission-decline-sheet'
const CLARIFY = 'mission-clarify-sheet'
const UPLOAD = 'mission-upload-sheet'
const DELIVER = 'mission-deliver-sheet'

/**
 * مهمة، من جهة المعماري: شنوّة المطلوب، المشروع بلا ما يخصّ الحريف، الوثائق اللي اختارها الفريق، عرضو، وخدمتو.
 * مهمة معماري آخر = «موش موجودة».
 * Compact (09/12/2026): the head row carries the next step; the brief and the documents on one card, the offer and
 * the work on the other; every form opens in a sheet, with the same fields, names and actions.
 */
export default async function PartnerMissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, ref } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.missions
  const close = t.v4espaces.frame.close
  const session = await requireSupplier(locale)
  const mission = await getPartnerMission(session.supplierId, decodeURIComponent(ref))
  if (!mission) notFound()

  const [projects, docs, messages, governorates, types] = await Promise.all([
    getMissionProjects([mission.project_id]),
    getMissionDocuments(mission.id),
    getMissionMessages(mission.id),
    getGovernorates(),
    getProjectTypes(),
  ])
  const full = projects.get(mission.project_id)
  const project = full ? partnerView(full) : null
  const status = isMissionStatus(mission.status) ? mission.status : 'sent'
  const today = tunisToday()
  const gov = governorates.find((g) => g.code === project?.governorate_code)
  const type = types.find((x) => x.code === project?.project_type_code)
  const docLink = (d: MissionDocument) => (
    <a href={`/api/files/project/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
      {d.title}
      <span className="num ms-2 text-xs font-normal text-muted">{ltr(`${fileTypeLabel(d.mime)} · ${sizeLabel(d.size_bytes)}`)}</span>
    </a>
  )

  const can = {
    offer: architectCan(mission.status, 'offer'),
    provisional: architectCan(mission.status, 'provisional'),
    decline: architectCan(mission.status, 'decline'),
    clarify: architectCan(mission.status, 'clarify'),
    upload: architectCan(mission.status, 'upload'),
    deliver: architectCan(mission.status, 'deliver') && docs.delivered.length > 0,
  }
  // the next step goes in the head row; the others stay on their card
  const next: 'offer' | 'deliver' | 'upload' | null = can.offer ? 'offer' : can.deliver ? 'deliver' : can.upload ? 'upload' : null
  const offerLabel = mission.offered_at ? m.partnerOffer.update : m.partnerOffer.submit
  // the last two messages show; the older ones fold under one line
  const older = messages.slice(0, Math.max(0, messages.length - 2))
  const recent = messages.slice(-2)
  const message = (msg: (typeof messages)[number]) => (
    <li key={msg.id} className={msg.sender_kind === 'team' ? 'is-team' : undefined}>
      <span>
        {msg.sender_kind === 'team' ? t.nav.rfqTeamReply : m.architect} · <span className="num">{formatDate(msg.created_at)}</span>
      </span>
      <p dir="auto">{msg.body}</p>
    </li>
  )

  return (
    <>
      <DoorHead
        id="mission-head"
        title={mission.title}
        lead={
          <span id="mission-summary" className="cs-mission-lead">
            <span className="num">{ltr(mission.ref)}</span> · {m.kinds[mission.kind as keyof typeof m.kinds] ?? mission.kind}
            <Pill tone={MISSION_TONE[status]}>{m.partnerStatuses[status]}</Pill>
            {mission.wanted_by && (
              <span>
                {m.wantedBy} <span className="num">{formatDate(mission.wanted_by)}</span>
              </span>
            )}
          </span>
        }
      >
        {next === 'offer' && (
          <SheetOpen target={OFFER} id="offer-open" className="es-btn es-btn-yellow es-btn-sm">
            {offerLabel}
          </SheetOpen>
        )}
        {next === 'deliver' && (
          <SheetOpen target={DELIVER} id="deliver-open" className="es-btn es-btn-yellow es-btn-sm">
            {m.delivery.deliver}
          </SheetOpen>
        )}
        {next === 'upload' && (
          <SheetOpen target={UPLOAD} id="upload-open" className="es-btn es-btn-yellow es-btn-sm">
            {m.delivery.upload}
          </SheetOpen>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="es-split">
        {/* ── the brief: what is asked, the project (nothing of the client's), the documents the team chose ── */}
        <section className="es-card cs-mission" aria-labelledby="mission-scope-title">
          <div className="es-card-h">
            <h2 id="mission-scope-title">{m.scope}</h2>
          </div>
          <p className="es-lead-msg" dir="auto">
            {mission.scope}
          </p>
          {project && (
            <dl id="mission-project" className="cs-mission-facts">
              <div>
                <dt>{m.project}</dt>
                <dd>
                  <span className="num">{ltr(project.ref)}</span>
                  {type && <> · {nameOf(locale, type)}</>}
                  {gov && <> · {nameOf(locale, gov)}</>}
                </dd>
              </div>
              {(project.built_area_m2 || project.floors) && (
                <div>
                  <dt>
                    {m.area} · {m.floors}
                  </dt>
                  <dd className="num">
                    {project.built_area_m2 ? `${formatQuantity(Number(project.built_area_m2))} ${m.m2}` : '—'} · {project.floors ?? '—'}
                  </dd>
                </div>
              )}
            </dl>
          )}

          {/* ── الوثائق اللازمة ── */}
          <section id="documents" className="cs-mission-part">
            <h3>{m.documents.title}</h3>
            {docs.shared.length === 0 ? (
              <p className="es-words">
                {m.documents.none} {m.documents.partnerHint}
              </p>
            ) : (
              <>
                <p className="es-words">{m.documents.partnerHint}</p>
                <ul id="mission-shared" className="grid gap-1.5 text-sm">
                  {docs.shared.map((d) => (
                    <li key={d.id}>{docLink(d)}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {mission.decision_note && status !== 'declined' && (
            <section className="cs-mission-part">
              <h3>{m.decide.decision}</h3>
              <p className="es-lead-msg" dir="auto">
                {mission.decision_note}
              </p>
            </section>
          )}
        </section>

        <div className="es-stack">
          {/* ── العرض ── */}
          <section id="offer" className="es-card cs-mission" aria-labelledby="mission-offer-title">
            <div className="es-card-h">
              <h2 id="mission-offer-title">{m.partnerOffer.title}</h2>
            </div>
            {mission.offered_at ? (
              <div className="text-sm">
                <p id="offer-fee" className="num display text-xl font-bold text-brand">
                  {mission.offer_fee_ht !== null ? formatMoney(mission.offer_fee_ht, locale) : '—'}
                </p>
                {mission.offer_fee_ht !== null && <AmountWords amount={mission.offer_fee_ht} locale={locale} />}
                <p className="mt-1 text-muted">
                  {m.offer.due} <span className="num">{mission.offer_due ? formatDate(mission.offer_due) : '—'}</span>
                </p>
              </div>
            ) : (
              <p className="es-words">{m.offer.none}</p>
            )}
            {(can.provisional || can.clarify || can.decline) && (
              <div id="mission-acts" className="cs-mission-acts">
                {can.provisional && (
                  <SheetOpen target={PROVISIONAL} id="provisional-open" className="es-btn es-btn-line es-btn-sm">
                    {m.provisional.submit}
                  </SheetOpen>
                )}
                {can.clarify && (
                  <SheetOpen target={CLARIFY} id="clarify-open" className="es-btn es-btn-line es-btn-sm">
                    {m.clarify.submit}
                  </SheetOpen>
                )}
                {can.decline && (
                  <SheetOpen target={DECLINE} id="decline-open" className="es-btn es-btn-line es-btn-sm">
                    {m.decline.submit}
                  </SheetOpen>
                )}
              </div>
            )}
          </section>

          {/* ── طلب معطيات والمراسلات: one line with the count on a phone, a card from 1024px; open right after a question ── */}
          {messages.length > 0 && (
            <details id="clarify" className="cs-fold is-wide-open scroll-mt-4" open={sp.ok === 'mission_clarification_sent'}>
              <summary>
                <span>
                  {m.messagesTitle} <small className="num">({formatQuantity(messages.length)})</small>
                </span>
              </summary>
              <div className="cs-fold-body">
                {older.length > 0 && (
                  <details className="cs-mission-older">
                    <summary>
                      {m.olderMessages} <span className="num">({formatQuantity(older.length)})</span>
                    </summary>
                    <ul className="cs-mission-msgs">{older.map(message)}</ul>
                  </details>
                )}
                <ul id="messages" className="cs-mission-msgs">
                  {recent.map(message)}
                </ul>
              </div>
            </details>
          )}

          {/* ── الخدمة ── */}
          {(can.upload || docs.delivered.length > 0) && (
            <section id="delivery" className="es-card cs-mission" aria-labelledby="mission-delivery-title">
              <div className="es-card-h">
                <h2 id="mission-delivery-title">{m.delivery.partnerTitle}</h2>
              </div>
              {docs.delivered.length === 0 ? (
                <p className="es-words">{m.delivery.none}</p>
              ) : (
                <ul id="mission-delivered" className="grid gap-1.5 text-sm">
                  {docs.delivered.map((d) => (
                    <li key={d.id}>
                      {docLink(d)} <span className="text-xs text-muted">· {m.delivery.kinds[d.kind === 'plan' ? 'plan' : 'autre']}</span>
                    </li>
                  ))}
                </ul>
              )}
              {mission.delivered_at && (
                <p className="es-words mt-2">
                  {m.delivery.on} <span className="num">{formatDate(mission.delivered_at)}</span>
                </p>
              )}
              {can.upload && next !== 'upload' && (
                <div className="cs-mission-acts">
                  <SheetOpen target={UPLOAD} id="upload-open" className="es-btn es-btn-line es-btn-sm">
                    {m.delivery.upload}
                  </SheetOpen>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* ── the forms, each in its sheet: the same fields, names and actions as before ── */}
      {can.offer && (
        <Sheet id={OFFER} title={m.partnerOffer.title} kicker={m.partnerOffer.hint} closeLabel={close}>
          <form id="offer-form" action={offerMissionAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>
                {m.offer.scope} <small className="text-muted">({t.common.optional})</small>
              </span>
              <textarea name="offer_scope" rows={3} maxLength={2000} dir="auto" defaultValue={mission.offer_scope ?? ''} className="es-input" />
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{m.offer.due}</span>
                <input id="offer-due" name="offer_due" type="date" dir="ltr" required min={today} defaultValue={mission.offer_due ?? ''} className="es-input" />
              </label>
              <label className="es-field">
                <span>{m.offer.fee}</span>
                <input id="offer-fee-input" name="offer_fee_ht" inputMode="decimal" dir="ltr" required defaultValue={mission.offer_fee_ht ?? ''} className="es-input num" />
                <small>{m.partnerOffer.feeHint}</small>
              </label>
            </div>
            <label className="es-field">
              <span>
                {m.offer.note} <small className="text-muted">({t.common.optional})</small>
              </span>
              <input name="offer_note" maxLength={1000} defaultValue={mission.offer_note ?? ''} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {offerLabel}
            </button>
          </form>
        </Sheet>
      )}
      {can.provisional && (
        <Sheet id={PROVISIONAL} title={m.provisional.title} closeLabel={close}>
          <form id="provisional-form" action={provisionalMissionAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>{m.provisional.note}</span>
              <input name="note" maxLength={1000} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {m.provisional.submit}
            </button>
          </form>
        </Sheet>
      )}
      {can.clarify && (
        <Sheet id={CLARIFY} title={m.clarify.title} closeLabel={close}>
          <form id="clarify-form" action={clarifyMissionAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>{m.clarify.label}</span>
              <textarea name="body" required minLength={2} maxLength={1000} rows={3} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {m.clarify.submit}
            </button>
          </form>
        </Sheet>
      )}
      {can.decline && (
        <Sheet id={DECLINE} title={m.decline.title} closeLabel={close}>
          <form id="decline-form" action={declineMissionAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>{m.decline.note}</span>
              <input name="note" required maxLength={1000} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {m.decline.submit}
            </button>
          </form>
        </Sheet>
      )}
      {can.upload && (
        <Sheet id={UPLOAD} title={m.delivery.partnerTitle} kicker={m.delivery.hint} closeLabel={close}>
          <form id="upload-form" action={uploadMissionDocumentAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>{m.delivery.file}</span>
              <LargeFileInput id="mission-file" name="file" kind="project" required accept={acceptOf('project')} className={fileCls} labels={t.notify.bigFile} />
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>
                  {m.delivery.fileTitle} <small className="text-muted">({t.common.optional})</small>
                </span>
                <input name="title" maxLength={120} className="es-input" />
              </label>
              <label className="es-field">
                <span>{m.delivery.kind}</span>
                <select name="kind" defaultValue="plan" className="es-input">
                  <option value="plan">{m.delivery.kinds.plan}</option>
                  <option value="autre">{m.delivery.kinds.autre}</option>
                </select>
              </label>
            </div>
            <button type="submit" className="es-btn es-btn-ink es-btn-block">
              {m.delivery.upload}
            </button>
          </form>
        </Sheet>
      )}
      {can.deliver && (
        <Sheet id={DELIVER} title={m.delivery.deliver} kicker={m.delivery.deliverHint} closeLabel={close}>
          <form id="deliver-form" action={deliverMissionAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="ref" value={mission.ref} />
            <label className="es-field">
              <span>
                {m.delivery.deliverNote} <small className="text-muted">({t.common.optional})</small>
              </span>
              <input name="note" maxLength={1000} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {m.delivery.deliver}
            </button>
          </form>
        </Sheet>
      )}
    </>
  )
}
