import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { clarifyMissionAction, declineMissionAction, deliverMissionAction, offerMissionAction, provisionalMissionAction, uploadMissionDocumentAction } from '@/lib/actions/missions'
import { requireSupplier } from '@/lib/auth'
import LargeFileInput from '@/components/LargeFileInput'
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

/**
 * مهمة، من جهة المعماري: شنوّة المطلوب، المشروع بلا ما يخصّ الحريف، الوثائق اللي اختارها الفريق، عرضو، وخدمتو.
 * مهمة معماري آخر = «موش موجودة».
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

  return (
    <>
      <PageHeader title={mission.title} lede={`${ltr(mission.ref)} · ${m.kinds[mission.kind as keyof typeof m.kinds] ?? mission.kind}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div id="mission-summary" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={MISSION_TONE[status]}>{m.partnerStatuses[status]}</Pill>
        {mission.wanted_by && (
          <span className="text-muted">
            {m.wantedBy} <span className="num">{formatDate(mission.wanted_by)}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-5">
          <Card title={m.scope}>
            <p className="text-sm whitespace-pre-wrap text-ink" dir="auto">
              {mission.scope}
            </p>
            {project && (
              <dl id="mission-project" className="mt-4 grid gap-2 border-t border-line pt-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">{m.project}</dt>
                  <dd>
                    <span className="num">{ltr(project.ref)}</span>
                    {type && <> · {nameOf(locale, type)}</>}
                    {gov && <> · {nameOf(locale, gov)}</>}
                  </dd>
                </div>
                {(project.built_area_m2 || project.floors) && (
                  <div>
                    <dt className="text-xs text-muted">
                      {m.area} · {m.floors}
                    </dt>
                    <dd className="num">
                      {project.built_area_m2 ? `${formatQuantity(Number(project.built_area_m2))} ${m.m2}` : '—'} · {project.floors ?? '—'}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </Card>

          {/* ── الوثائق اللازمة ── */}
          <section id="documents">
            <Card title={m.documents.title} hint={m.documents.partnerHint}>
              {docs.shared.length === 0 ? (
                <Empty>{m.documents.none}</Empty>
              ) : (
                <ul id="mission-shared" className="grid gap-1.5 text-sm">
                  {docs.shared.map((d) => (
                    <li key={d.id}>{docLink(d)}</li>
                  ))}
                </ul>
              )}
            </Card>
          </section>

          {mission.decision_note && status !== 'declined' && (
            <Card title={m.decide.decision}>
              <p className="text-sm" dir="auto">
                {mission.decision_note}
              </p>
            </Card>
          )}
        </div>

        <div className="grid gap-5">
          {/* ── العرض ── */}
          <section id="offer">
            <Card title={m.partnerOffer.title} hint={architectCan(mission.status, 'offer') ? m.partnerOffer.hint : undefined}>
              {mission.offered_at && (
                <div className="mb-3 text-sm">
                  <p id="offer-fee" className="num display text-xl font-bold text-brand">
                    {mission.offer_fee_ht !== null ? formatMoney(mission.offer_fee_ht, locale) : '—'}
                  </p>
                  {mission.offer_fee_ht !== null && <AmountWords amount={mission.offer_fee_ht} locale={locale} />}
                  <p className="mt-1 text-muted">
                    {m.offer.due} <span className="num">{mission.offer_due ? formatDate(mission.offer_due) : '—'}</span>
                  </p>
                </div>
              )}
              {architectCan(mission.status, 'offer') ? (
                <form id="offer-form" action={offerMissionAction} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  <div className="sm:col-span-2">
                    <Field label={m.offer.scope} optional={t.common.optional}>
                      <textarea name="offer_scope" rows={3} maxLength={2000} dir="auto" defaultValue={mission.offer_scope ?? ''} className="ui-input" />
                    </Field>
                  </div>
                  <Field label={m.offer.due}>
                    <input id="offer-due" name="offer_due" type="date" dir="ltr" required min={today} defaultValue={mission.offer_due ?? ''} className="ui-input" />
                  </Field>
                  <Field label={m.offer.fee} hint={m.partnerOffer.feeHint}>
                    <input id="offer-fee-input" name="offer_fee_ht" inputMode="decimal" dir="ltr" required defaultValue={mission.offer_fee_ht ?? ''} className={`${inputCls} num`} />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label={m.offer.note} optional={t.common.optional}>
                      <input name="offer_note" maxLength={1000} defaultValue={mission.offer_note ?? ''} className="ui-input" />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <button type="submit" className={btnPrimary}>
                      {mission.offered_at ? m.partnerOffer.update : m.partnerOffer.submit}
                    </button>
                  </div>
                </form>
              ) : (
                !mission.offered_at && <Empty>{m.offer.none}</Empty>
              )}
              {architectCan(mission.status, 'provisional') && (
                <form action={provisionalMissionAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  <div className="min-w-48 flex-1">
                    <Field label={`${m.provisional.title} — ${m.provisional.note}`} optional={t.common.optional}>
                      <input name="note" maxLength={1000} className="ui-input" />
                    </Field>
                  </div>
                  <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                    {m.provisional.submit}
                  </button>
                </form>
              )}
              {architectCan(mission.status, 'decline') && (
                <form action={declineMissionAction} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  <div className="min-w-48 flex-1">
                    <Field label={`${m.decline.title} ${m.decline.note}`}>
                      <input name="note" required maxLength={1000} className="ui-input" />
                    </Field>
                  </div>
                  <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                    {m.decline.submit}
                  </button>
                </form>
              )}
            </Card>
          </section>

          {/* ── طلب معطيات والمراسلات ── */}
          {(architectCan(mission.status, 'clarify') || messages.length > 0) && (
            <section id="clarify" className="scroll-mt-4">
              <Card title={m.messagesTitle}>
                {messages.length > 0 && (
                  <ul className="mb-4 grid gap-2">
                    {messages.map((msg) => (
                      <li key={msg.id} className={`rounded-xl border px-3 py-2 text-sm ${msg.sender_kind === 'team' ? 'border-[#f2d77e] bg-gold-soft/40' : 'border-line bg-surface-2'}`}>
                        <span className="block text-xs font-bold text-muted">
                          {msg.sender_kind === 'team' ? t.nav.rfqTeamReply : m.architect} · <span className="num font-normal">{formatDate(msg.created_at)}</span>
                        </span>
                        <p className="mt-1 whitespace-pre-wrap text-ink">{msg.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {architectCan(mission.status, 'clarify') && (
                  <form action={clarifyMissionAction} className="grid gap-3">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="ref" value={mission.ref} />
                    <Field label={m.clarify.label}>
                      <textarea name="body" required minLength={2} maxLength={1000} rows={2} className="ui-input" />
                    </Field>
                    <div>
                      <button type="submit" className={btnGhost}>
                        {m.clarify.submit}
                      </button>
                    </div>
                  </form>
                )}
              </Card>
            </section>
          )}

          {/* ── الخدمة ── */}
          {(architectCan(mission.status, 'upload') || docs.delivered.length > 0) && (
            <section id="delivery">
              <Card title={m.delivery.partnerTitle} hint={m.delivery.hint}>
                {docs.delivered.length === 0 ? (
                  <Empty>{m.delivery.none}</Empty>
                ) : (
                  <ul id="mission-delivered" className="grid gap-1.5 text-sm">
                    {docs.delivered.map((d) => (
                      <li key={d.id}>
                        {docLink(d)} <span className="text-xs text-muted">· {m.delivery.kinds[d.kind === 'plan' ? 'plan' : 'autre']}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {architectCan(mission.status, 'upload') && (
                  <form id="upload-form" action={uploadMissionDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="ref" value={mission.ref} />
                    <div className="sm:col-span-2">
                      <Field label={m.delivery.file}>
                        <LargeFileInput id="mission-file" name="file" kind="project" required accept={acceptOf('project')} className={fileCls} labels={t.notify.bigFile} />
                      </Field>
                    </div>
                    <Field label={m.delivery.fileTitle} optional={t.common.optional}>
                      <input name="title" maxLength={120} className="ui-input" />
                    </Field>
                    <Field label={m.delivery.kind}>
                      <select name="kind" defaultValue="plan" className="ui-input">
                        <option value="plan">{m.delivery.kinds.plan}</option>
                        <option value="autre">{m.delivery.kinds.autre}</option>
                      </select>
                    </Field>
                    <div className="sm:col-span-2">
                      <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                        {m.delivery.upload}
                      </button>
                    </div>
                  </form>
                )}
                {architectCan(mission.status, 'deliver') && docs.delivered.length > 0 && (
                  <form id="deliver-form" action={deliverMissionAction} className="mt-4 grid gap-3 border-t border-line pt-4">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="ref" value={mission.ref} />
                    <Field label={m.delivery.deliverNote} optional={t.common.optional} hint={m.delivery.deliverHint}>
                      <input name="note" maxLength={1000} className="ui-input" />
                    </Field>
                    <div>
                      <button type="submit" className={btnPrimary}>
                        {m.delivery.deliver}
                      </button>
                    </div>
                  </form>
                )}
                {mission.delivered_at && (
                  <p className="mt-3 text-xs text-muted">
                    {m.delivery.on} <span className="num">{formatDate(mission.delivered_at)}</span>
                  </p>
                )}
              </Card>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
