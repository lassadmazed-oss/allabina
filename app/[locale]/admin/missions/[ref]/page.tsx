import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Notice, PageHead } from '@/components/admin/kit'
import { Card, Empty, Field, Pill, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { decideMissionAction, replyMissionMessageAction, shareMissionDocumentsAction } from '@/lib/actions/missions'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getMissionByRef, getMissionDocuments, getMissionMessages, getMissionPartners, getMissionProjects, getProjectDocuments, type MissionDocument } from '@/lib/mission-queries'
import { MISSION_TONE, isMissionStatus, teamCan } from '@/lib/missions'
import { isTrade, phoneLabel } from '@/lib/partners'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return { title: `${getDict(toLocale(locale)).missions.title} · ${ref}` }
}

/** مهمة معماري، من جهة الفريق: العرض وقرار اللَّبنة، الوثائق اللي يشوفها، وخدمته */
export default async function MissionPage({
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
  // speed (Agent 1, 11/12/2026): the mission needs only its code — it starts with the session, and what needs only the
  // mission starts as soon as it is here. Nothing is used before `requireStaff`. A malformed code reads nothing early and
  // fails after the session, as before
  const decoded = (() => {
    try {
      return decodeURIComponent(ref)
    } catch {
      return null
    }
  })()
  const missionRead = started(decoded !== null ? getMissionByRef(decoded) : Promise.resolve(null))
  const restRead = started(
    missionRead.then((x) =>
      x ? Promise.all([getMissionProjects([x.project_id]), getMissionPartners([x.supplier_id]), getMissionDocuments(x.id), getMissionMessages(x.id)]) : null,
    ),
  )
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.missions')
  const mission = decoded !== null ? await missionRead : await getMissionByRef(decodeURIComponent(ref))
  if (!mission) notFound()

  const [[projects, partners, docs, messages], projectDocs] = await Promise.all([
    restRead.then((r) => r!),
    canManage && teamCan(mission.status, 'share') ? getProjectDocuments(mission.project_id) : Promise.resolve([] as MissionDocument[]),
  ])
  const project = projects.get(mission.project_id)
  const partner = partners.get(mission.supplier_id)
  const status = isMissionStatus(mission.status) ? mission.status : 'sent'
  const sharedIds = new Set(docs.shared.map((d) => d.id))
  const docLink = (d: MissionDocument) => (
    <a href={`/api/files/project/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
      {d.title}
      <span className="num ms-2 text-xs font-normal text-muted">{ltr(`${fileTypeLabel(d.mime)} · ${sizeLabel(d.size_bytes)}`)}</span>
    </a>
  )
  // the messages open when the architect wrote last; the documents when nothing is shared yet and there is something to share
  const waitingReply = messages.length > 0 && messages[messages.length - 1].sender_kind !== 'team'
  const toShare = canManage && teamCan(mission.status, 'share') && docs.shared.length === 0 && projectDocs.some((d) => !d.mission_id)
  // before any offer the team can only cancel: a rare step, kept behind one line (admin compact, 09/12/2026)
  const onlyCancel = (['accept', 'refuse', 'close', 'return'] as const).every((step) => !teamCan(mission.status, step))
  const decide = (step: 'accept' | 'refuse' | 'close' | 'return' | 'cancel', label: string, primary: boolean) => (
    <button type="submit" name="step" value={step} className={primary ? btnPrimary : `${btnGhost} ${btnSmall} min-h-10`}>
      {label}
    </button>
  )

  return (
    <>
      <PageHead
        title={mission.title}
        sub={`${ltr(mission.ref)} · ${m.kinds[mission.kind as keyof typeof m.kinds] ?? mission.kind}`}
        back={{ href: `/${locale}/admin/missions`, label: m.title }}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div id="mission-summary" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={MISSION_TONE[status]}>{m.statuses[status]}</Pill>
        <span className="text-muted">
          {m.sentOn} <span className="num">{formatDate(mission.created_at)}</span>
        </span>
        {mission.wanted_by && (
          <span className="text-muted">
            · {m.wantedBy} <span className="num">{formatDate(mission.wanted_by)}</span>
          </span>
        )}
      </div>

      {/* admin compact (09/12/2026): what is asked and the offer side by side; the messages, the documents and the delivery are
          lines with a count, open when they wait on the team */}
      <div className="grid gap-3 @4xl:grid-cols-2 @4xl:items-start">
        <Card title={m.scope}>
          <p className="text-sm whitespace-pre-wrap text-ink" dir="auto">
            {mission.scope}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 text-sm">
            <div>
              <dt className="text-xs text-muted">{m.project}</dt>
              <dd>
                {project ? (
                  <Link href={`/${locale}/admin/projets/${project.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                    <span className="num">{ltr(project.ref)}</span> <bdi>{project.name}</bdi>
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">{m.architect}</dt>
              <dd>
                {partner ? (
                  <>
                    <Link href={`/${locale}/admin/fournisseurs/${partner.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      <bdi>{partner.company_name}</bdi>
                    </Link>{' '}
                    <span className="num text-xs text-muted">{ltr(partner.ref)}</span>
                    {partner.trade && isTrade(partner.trade) && <span className="block text-xs text-muted">{t.partners.trades[partner.trade]}</span>}
                    {partner.phone && <span className="num block text-xs">{ltr(phoneLabel(partner.phone))}</span>}
                  </>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </Card>

        {/* ── عرض المعماري وقرار اللَّبنة ── */}
        <section id="offer">
          <Card title={m.offer.title}>
            {!mission.offered_at ? (
              <p className="text-sm text-muted">{m.offer.none}</p>
            ) : (
              <dl className="grid gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">{m.offer.fee}</dt>
                  <dd id="offer-fee" className="num display text-xl font-bold text-brand">
                    {mission.offer_fee_ht !== null ? formatMoney(mission.offer_fee_ht, locale) : '—'}
                  </dd>
                  {mission.offer_fee_ht !== null && <AmountWords amount={mission.offer_fee_ht} locale={locale} />}
                </div>
                <div>
                  <dt className="text-xs text-muted">{m.offer.due}</dt>
                  <dd className="num">{mission.offer_due ? formatDate(mission.offer_due) : '—'}</dd>
                </div>
                {mission.offer_scope && (
                  <div>
                    <dt className="text-xs text-muted">{m.offer.scope}</dt>
                    <dd className="whitespace-pre-wrap" dir="auto">
                      {mission.offer_scope}
                    </dd>
                  </div>
                )}
                {mission.offer_note && (
                  <div>
                    <dt className="text-xs text-muted">{m.offer.note}</dt>
                    <dd dir="auto">{mission.offer_note}</dd>
                  </div>
                )}
                <p className="text-xs text-muted">
                  {m.offer.on} <span className="num">{formatDate(mission.offered_at)}</span>
                </p>
              </dl>
            )}
            {mission.decision_note && (
              <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm" dir="auto">
                <span className="text-xs text-muted">{status === 'declined' ? m.delivery.note : m.decide.decision}: </span>
                {mission.decision_note}
              </p>
            )}
            {canManage && ['accept', 'close', 'cancel'].some((s) => teamCan(mission.status, s as 'accept')) && (
              <CancelOnly fold={onlyCancel} label={m.decide.cancel}>
                <form id="mission-decide" action={decideMissionAction} className={onlyCancel ? 'grid gap-3' : 'mt-4 grid gap-3 border-t border-line pt-4'}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  <Field label={m.decide.note} optional={t.common.optional}>
                    <input name="note" maxLength={1000} className="ui-input" />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {teamCan(mission.status, 'accept') && decide('accept', m.decide.accept, true)}
                    {teamCan(mission.status, 'refuse') && decide('refuse', m.decide.refuse, false)}
                    {teamCan(mission.status, 'close') && decide('close', m.decide.close, true)}
                    {teamCan(mission.status, 'return') && decide('return', m.decide.return, false)}
                    {teamCan(mission.status, 'cancel') && decide('cancel', m.decide.cancel, false)}
                  </div>
                </form>
              </CancelOnly>
            )}
          </Card>
        </section>
      </div>

      <div className="ak-folds mt-3 grid-flow-dense items-start @4xl:grid-cols-3">
        {(messages.length > 0 || (canManage && teamCan(mission.status, 'reply'))) && (
          <details id="messages" className="ak-fold scroll-mt-4 open:col-span-full" open={waitingReply}>
            <summary>
              {m.messagesTitle} (<span className="num">{formatNumber(messages.length)}</span>)
            </summary>
            <div>
              {messages.length > 0 && (
                <ul className="mb-3 grid gap-2">
                  {messages.map((msg) => (
                    <li key={msg.id} className={`rounded-xl border px-3 py-2 text-sm ${msg.sender_kind === 'team' ? 'border-[#f2d77e] bg-gold-soft/40' : 'border-line bg-surface-2'}`}>
                      <span className="block text-xs font-bold text-muted">
                        {msg.sender_kind === 'team' ? t.nav.rfqTeamReply : (partner?.company_name ?? m.architect)} · <span className="num font-normal">{formatDate(msg.created_at)}</span>
                      </span>
                      <p className="mt-1 whitespace-pre-wrap text-ink">{msg.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              {canManage && teamCan(mission.status, 'reply') && (
                <form action={replyMissionMessageAction} className="grid gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  <Field label={m.replyLabel}>
                    <textarea name="body" required minLength={2} maxLength={1000} rows={2} className="ui-input" />
                  </Field>
                  <div>
                    <button type="submit" className={btnPrimary}>
                      {m.replySubmit}
                    </button>
                  </div>
                </form>
              )}
  
            </div>
          </details>
        )}

        {/* ── الوثائق اللي يشوفها ── */}
        <details id="documents" className="ak-fold scroll-mt-4 open:col-span-full" open={toShare}>
          <summary>
            {m.documents.title} (<span className="num">{formatNumber(docs.shared.length)}</span>)
          </summary>
          <div>
            <p className="mb-3 text-xs text-muted">{m.documents.teamHint}</p>
            {canManage && teamCan(mission.status, 'share') ? (
              projectDocs.filter((d) => !d.mission_id).length === 0 ? (
                <Empty>{m.documents.noProject}</Empty>
              ) : (
                <form action={shareMissionDocumentsAction} className="grid gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="ref" value={mission.ref} />
                  {projectDocs
                    .filter((d) => !d.mission_id)
                    .map((d) => (
                      <label key={d.id} className="flex items-start gap-2 text-sm">
                        <input type="checkbox" name="documents" value={d.id} defaultChecked={sharedIds.has(d.id)} className="mt-1 size-4" />
                        <span>{d.title}</span>
                      </label>
                    ))}
                  <div>
                    <button type="submit" className={`${btnGhost} ${btnSmall} min-h-10`}>
                      {m.documents.save}
                    </button>
                  </div>
                </form>
              )
            ) : docs.shared.length === 0 ? (
              <Empty>{m.documents.none}</Empty>
            ) : (
              <ul className="grid gap-1.5 text-sm">
                {docs.shared.map((d) => (
                  <li key={d.id}>{docLink(d)}</li>
                ))}
              </ul>
            )}
          </div>
        </details>

        {/* ── خدمة المعماري ── */}
        <details id="delivery" className="ak-fold scroll-mt-4 open:col-span-full" open={docs.delivered.length > 0}>
          <summary>
            {m.delivery.title} (<span className="num">{formatNumber(docs.delivered.length)}</span>)
          </summary>
          <div>
            <p className="mb-3 text-xs text-muted">{m.delivery.hint}</p>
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
            {mission.delivered_at && (
              <p className="mt-3 text-xs text-muted">
                {m.delivery.on} <span className="num">{formatDate(mission.delivered_at)}</span>
              </p>
            )}
            {mission.delivery_note && (
              <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm" dir="auto">
                <span className="text-xs text-muted">{m.delivery.note}: </span>
                {mission.delivery_note}
              </p>
            )}
          </div>
        </details>
      </div>
    </>
  )
}

/** the decision form, or behind one line when cancelling is all it can do */
function CancelOnly({ fold, label, children }: { fold: boolean; label: string; children: React.ReactNode }) {
  if (!fold) return <>{children}</>
  return (
    <details className="ak-fold mt-3 mb-0">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  )
}
