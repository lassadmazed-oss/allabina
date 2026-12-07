import OfferDuration from '@/components/OfferDuration'
import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { ClientOfferPill, HousingStatusPill } from '@/components/status'
import { Banner, Card, Empty, Field, Flash, PageHeader, btnPrimary } from '@/components/ui'
import { uploadMyDocumentAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { APPLICATION_DOCUMENT_KINDS, FAMILY_FINANCE_FILE, citizenCanUpload, citizenVisibleHistory, type HistoryRow } from '@/lib/citizens'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { clientSiteSummary } from '@/lib/client-site'
import { OFFER_HISTORY_KINDS } from '@/lib/client-offers'
import { getConstructionMethods } from '@/lib/construction-queries'
import LargeFileInput from '@/components/LargeFileInput'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatMoney, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { requestArchitectMeetingAction } from '@/lib/actions/board'
import { partnerSlug } from '@/lib/partners'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFinishingLevels } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'
import Icon from '@/components/Icon'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).requests.one }
}

type Doc = { id: string; kind: string; title: string; mime: string; size_bytes: number; created_at: string }

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/** موضع كلّ حالة على مسار المطلب (ستّ محطّات) */
const STEP_OF: Record<string, number> = {
  new: 0,
  under_study: 1,
  missing_documents: 1,
  pending_decision: 2,
  accepted_conditional: 3,
  refused: 3,
  in_progress: 4,
  completed: 5,
}

/**
 * «Suivi du dossier» (§2.1 · §9): أين وصل مطلبي، ماذا يُنتظر منّي، وثائقي.
 *
 * المطلب يُقرأ بمعرّفه **وبمعرّف ملفّ صاحب الجلسة معاً**: مطلب مواطن آخر
 * «غير موجود». والتاريخ يمرّ بـcitizenVisibleHistory — الملاحظات الداخلية
 * وسجلّ الاتّصالات لا تصل هذه الصفحة.
 */
export default async function MyRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireCitizen(locale)
  if (!isUuid(id)) notFound()

  const { data: request } = await sb()
    .from('housing_requests')
    .select('id, ref, housing_type, work_kind, linear_meters, space_kind, governorate_code, desired_area_m2, finishing_level_code, description, status, decision_note, decided_at, simulation_id, created_at, details_requested_at, details_note, details_submitted_at, budget_amount, city, floors, has_plan, has_architect, architect_id, project_id')
    .eq('id', id)
    .eq('citizen_id', session.citizenId)
    .maybeSingle()
  if (!request) notFound()

  // المطلب مطلبُه (فُحص أعلاه): الباقي، وعروض الأشغال معاه، في رحلة وحدة (السرعة، 25/11/2026)
  const [{ data: historyData }, { data: documentData }, governorates, levels, { data: simulation }, methods, { data: architect }, { data: sentBoard }, offers, siteSummary] = await Promise.all([
    sb().from('application_history').select('id, kind, from_status, to_status, note, created_at').eq('request_id', id).order('created_at', { ascending: false }),
    sb().from('application_documents').select('id, kind, title, mime, size_bytes, created_at').eq('request_id', id).order('created_at', { ascending: false }),
    getGovernorates(),
    getFinishingLevels(),
    request.simulation_id
      ? sb().from('housing_simulations').select('result, completion_stage, construction_method').eq('id', request.simulation_id).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    // «وصلنا مطلبك» (23/11/2026): ملخّصه الكامل — الطريقة، المعماري اللي اختارو، واختياراته إن بعث من «مشروعي»
    getConstructionMethods(false),
    request.architect_id ? sb().from('suppliers').select('ref, company_name').eq('id', request.architect_id).maybeSingle() : Promise.resolve({ data: null }),
    sb().from('client_projects').select('sent_snapshot').eq('request_id', id).eq('citizen_id', session.citizenId).maybeSingle(),
    // عرض الأشغال (21/11/2026): المطلب مطلبُه، فعروضه عروضُه — الأحدث أوّلاً
    getOffersByRequest(id),
    // «حضيرتك» (29/11/2026): المطلب مربوط بمشروع → كم تقرير صادقت عليه الإدارة
    request.project_id ? clientSiteSummary(request.project_id as string) : Promise.resolve(null),
  ])
  const history = citizenVisibleHistory((historyData ?? []) as HistoryRow[])
  const documents = (documentData ?? []) as Doc[]
  const status = request.status as string
  const statusLabels = t.requests.status as Record<string, string>
  const current = STEP_OF[status] ?? 0
  const result = (simulation?.result ?? null) as { low?: number; high?: number } | null
  // ما حسبه في التقدير: المرحلة اللي طلبها والطريقة (محاكاة قديمة بلا مرحلة لا تعرض شيئاً)
  const stageName = simulation?.completion_stage ? ((t.sim.stages as Record<string, { name: string }>)[simulation.completion_stage as string]?.name ?? '') : ''
  const method = simulation?.completion_stage ? (methods.find((m) => m.code === simulation.construction_method) ?? null) : null
  const architectName = (architect as { ref?: string; company_name: string } | null)?.company_name ?? ''
  const architectRef = (architect as { ref?: string; company_name: string } | null)?.ref ?? ''
  const choicesCount = ((sentBoard?.sent_snapshot as { lines?: unknown[] } | null)?.lines ?? []).length
  // أوّل ما يوصل: «وصلنا مطلبك» برقمه وملخّصه في أعلى الشاشة — والرسالة العابرة لا تتكرّر فوقها
  const fresh = status === 'new'
  const flashOk = fresh && (sp.ok === 'request_deposited' || sp.ok === 'project_sent') ? undefined : sp.ok
  const latest = offers[0] ?? null
  const offerPage = (offerId: string) => `/${locale}/citoyen/demandes/${id}/offre/${offerId}`
  const offerKinds = OFFER_HISTORY_KINDS as readonly string[]

  // ما كُتب ليُبلَّغ إليه: القرار، أو الوثائق الناقصة
  const teamNote = request.decision_note ?? (status === 'missing_documents' ? (history.find((h) => h.to_status === 'missing_documents')?.note ?? null) : null)

  const steps = [
    statusLabels.new,
    statusLabels.under_study,
    statusLabels.pending_decision,
    status === 'refused' ? statusLabels.refused : current >= 3 ? statusLabels.accepted_conditional : t.requests.decision,
    statusLabels.in_progress,
    statusLabels.completed,
  ]

  // تفاصيل المطلب: ما قاله وما حسبه — نفس القائمة فوق («وصلنا مطلبك») وفي بطاقتها
  const details = (
    <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-xs text-muted">{t.requests.housingType}</dt>
        <dd className="font-semibold">{workLabel(request, t)}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted">{t.requests.governorate}</dt>
        <dd className="font-semibold">{nameOf(locale, governorates.find((g) => g.code === request.governorate_code))}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted">{t.requests.area}</dt>
        <dd className="font-semibold">
          {request.desired_area_m2 ? (
            <>
              <span className="num">{formatQuantity(Number(request.desired_area_m2))}</span> {t.projects.squareMeters}
            </>
          ) : (
            '—'
          )}
        </dd>
      </div>
      {/* مسار الحريف (20/11/2026): ما قاله في «ابدأ مشروعك» */}
      {request.city && (
        <div>
          <dt className="text-xs text-muted">{t.works.city}</dt>
          <dd className="font-semibold">{request.city}</dd>
        </div>
      )}
      {request.floors !== null && (
        <div>
          <dt className="text-xs text-muted">{t.works.floors}</dt>
          <dd className="num font-semibold">{formatQuantity(Number(request.floors))}</dd>
        </div>
      )}
      {request.budget_amount !== null && (
        <div>
          <dt className="text-xs text-muted">{t.works.budget}</dt>
          <dd className="num font-semibold">{formatMoney(Number(request.budget_amount), locale)}</dd>
          <dd>
            <AmountWords amount={Number(request.budget_amount)} locale={locale} />
          </dd>
        </div>
      )}
      {request.has_plan !== null && (
        <div>
          <dt className="text-xs text-muted">{t.works.hasPlan}</dt>
          <dd className="font-semibold">{request.has_plan ? t.works.planYes : t.works.planNo}</dd>
        </div>
      )}
      {request.has_architect !== null && (
        <div>
          <dt className="text-xs text-muted">{t.journey.hasArchitect}</dt>
          <dd className="font-semibold">{request.has_architect ? t.journey.architectYes : t.journey.architectNo}</dd>
        </div>
      )}
      {architectName && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted">{t.journey.pickArchitect}</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-2 font-semibold">
            {architectRef ? (
              <Link href={`/${locale}/partenaires/${partnerSlug(architectRef)}#architect-portfolio`} className="text-brand underline-offset-4 hover:underline">
                {architectName}
              </Link>
            ) : (
              architectName
            )}
          </dd>
          <details className="mt-2 rounded-xl border border-line bg-surface-2 p-3">
            <summary className="cursor-pointer text-xs font-bold text-brand">{t.nav.meetingRequestTitle}</summary>
            <form action={requestArchitectMeetingAction} className="mt-3 grid gap-2 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={request.id} />
              <label className="grid gap-1 text-xs text-muted">
                {t.nav.meetingDate}
                <input name="preferred_date" type="date" dir="ltr" min={todayIso()} className="ui-input text-sm" />
              </label>
              <label className="grid gap-1 text-xs text-muted">
                {t.nav.meetingMode}
                <select name="meeting_mode" defaultValue="call" className="ui-input text-sm">
                  <option value="call">{t.nav.meetingModes.call}</option>
                  <option value="visit">{t.nav.meetingModes.visit}</option>
                  <option value="video">{t.nav.meetingModes.video}</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted sm:col-span-2">
                {t.nav.meetingNote}
                <input name="message" maxLength={1000} className="ui-input text-sm" />
              </label>
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  {t.nav.meetingSubmit}
                </button>
              </div>
            </form>
          </details>
        </div>
      )}
      {stageName && (
        <div>
          <dt className="text-xs text-muted">{t.journey.stageWanted}</dt>
          <dd className="font-semibold">{stageName}</dd>
        </div>
      )}
      {method && (
        <div>
          <dt className="text-xs text-muted">{t.build.label}</dt>
          <dd className="font-semibold">{nameOf(locale, method)}</dd>
        </div>
      )}
      {choicesCount > 0 && (
        <div>
          <dt className="text-xs text-muted">{t.journey.withChoices}</dt>
          <dd className="font-semibold">
            <span className="num">{formatNumber(choicesCount)}</span> {t.journey.pieces}
          </dd>
        </div>
      )}
      {/* مستوى التشطيب لم يعد يُسأل عنه المواطن (18/11/2026): يُعرض إن كتبه الفريق */}
      {request.finishing_level_code && (
        <div>
          <dt className="text-xs text-muted">{t.requests.level}</dt>
          <dd className="font-semibold">{nameOf(locale, levels.find((l) => l.code === request.finishing_level_code))}</dd>
        </div>
      )}
      {request.description && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted">{t.requests.description}</dt>
          <dd className="whitespace-pre-line">{request.description}</dd>
        </div>
      )}
      {result && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted">{t.space.attachedSimulation}</dt>
          <dd>
            {t.sim.between} <span className="num font-semibold text-brand">{formatMoney(Number(result.low ?? 0), locale)}</span>
            <AmountWords amount={Number(result.low ?? 0)} locale={locale} className="mb-1" />
            {t.sim.and} <span className="num font-semibold text-brand">{formatMoney(Number(result.high ?? 0), locale)}</span>
            <AmountWords amount={Number(result.high ?? 0)} locale={locale} />
          </dd>
        </div>
      )}
    </dl>
  )

  return (
    <>
      <PageHeader
        title={`${t.requests.one} ${ltr(request.ref)}`}
        lede={`${workLabel(request, t)} · ${nameOf(locale, governorates.find((g) => g.code === request.governorate_code))} · ${formatDate(request.created_at)}`}
      />
      <Flash ok={flashOk} err={sp.err} t={t} />

      {fresh && (
        <div id="request-received" className="mb-5">
          <Card title={t.journey.receivedTitle} className="border-gold-light">
            <p className="text-sm leading-7 text-ink">{t.journey.receivedBody}</p>
            <p className="mt-2 text-sm text-ink-soft">
              {t.journey.requestNumber}: <span className="num display text-lg font-extrabold text-brand">{ltr(request.ref)}</span>
            </p>
            <div id="request-recap" className="mt-4 border-t border-line pt-4">
              {details}
            </div>
          </Card>
        </div>
      )}

      <Card title={t.space.steps}>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <HousingStatusPill status={status} t={t} />
          <p className="text-sm text-ink-soft">
            {/* قبل العرض (30/11/2026): المطلب «مقبول» وحدو، والجملة تقول العقد — موش «نحضّرلك عرض الأشغال» */}
            {status === 'accepted_conditional' && latest?.status === 'accepted' ? t.clientOffer.acceptedNote : ((t.space.statusHelp as Record<string, string>)[status] ?? '')}
          </p>
        </div>

        <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {steps.map((label, i) => {
            const done = i < current || status === 'completed'
            const here = i === current && status !== 'completed'
            const bad = here && status === 'refused'
            const warn = here && status === 'missing_documents'
            return (
              <li
                key={i}
                aria-current={here ? 'step' : undefined}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                  bad
                    ? 'border-bad/30 bg-bad-soft font-bold text-bad'
                    : warn
                      ? 'border-warn/30 bg-warn-soft font-bold text-warn'
                      : here
                        ? 'border-gold-light bg-gold-soft font-bold text-brand-deep'
                        : done
                          ? 'border-brand/20 bg-brand-soft font-semibold text-brand'
                          : 'border-line text-faint'
                }`}
              >
                <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-surface text-xs font-bold">{done ? <Icon name="check" className="size-4" /> : i + 1}</span>
                <span className="min-w-0">{warn ? statusLabels.missing_documents : label}</span>
              </li>
            )
          })}
        </ol>

        {/* ── الفريق يطلب تكملة المعطيات: النموذج التكميلي ── */}
        {FAMILY_FINANCE_FILE && request.details_requested_at && citizenCanUpload(status) && (
          <div id="complement" className="mt-4 scroll-mt-4 rounded-lg border border-gold-light bg-gold-soft px-4 py-3">
            {request.details_submitted_at ? (
              <p className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink">
                <span>
                  {t.space.complementDone} {formatDate(request.details_submitted_at)}
                </span>
                <Link href={`/${locale}/citoyen/demandes/${id}/complement`} className="font-semibold text-brand underline underline-offset-4">
                  {t.common.edit}
                </Link>
              </p>
            ) : (
              <>
                <p className="text-sm font-bold text-brand-deep">{t.space.complementAsked}</p>
                {request.details_note && <p className="mt-1 text-sm text-ink">{request.details_note}</p>}
                <Link href={`/${locale}/citoyen/demandes/${id}/complement`} className={`${btnPrimary} mt-3`}>
                  {t.space.complementCta}
                </Link>
              </>
            )}
          </div>
        )}

        {teamNote && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-semibold text-muted">{t.space.teamNote}</p>
            <Banner tone={status === 'refused' ? 'bad' : status === 'missing_documents' ? 'warn' : 'info'}>{teamNote}</Banner>
          </div>
        )}
      </Card>

      {siteSummary && (
        <div id="client-site" className="mt-5 scroll-mt-4">
          <Card title={t.clientSite.title}>
            {siteSummary.count > 0 && siteSummary.last ? (
              <p className="text-sm text-ink-soft">
                {t.clientSite.cardCount}: <span className="num font-bold text-ink">{formatNumber(siteSummary.count)}</span> · {t.clientSite.cardLast}:{' '}
                <span className="num font-semibold text-ink">{formatDate(siteSummary.last)}</span>
              </p>
            ) : (
              <p className="text-sm leading-7 text-ink-soft">{t.clientSite.cardEmpty}</p>
            )}
            <Link id="client-site-link" href={`/${locale}/citoyen/demandes/${id}/chantier`} className={`${btnPrimary} mt-3`}>
              {t.clientSite.cardCta}
            </Link>
          </Card>
        </div>
      )}

      {latest && (
        <div id="offre" className="mt-5 scroll-mt-4">
          <Card title={t.clientOffer.title} className="border-gold-light/60">
            {latest.status === 'sent' && <p className="mb-2 text-sm font-bold text-brand-deep">{t.clientOffer.newOffer}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-muted">{t.clientOffer.amount}</p>
                <p id="offer-amount" className="num display text-2xl font-extrabold text-gold">
                  {formatMoney(latest.amount_ht, locale)}
                </p>
                <AmountWords amount={latest.amount_ht} locale={locale} className="text-sm text-ink-soft" />
              </div>
              <ClientOfferPill status={latest.status} t={t} client />
            </div>
            <p className="mt-2 text-xs text-muted">
              <span className="num">{ltr(latest.ref)}</span> · {t.clientOffer.sentOn} {formatDate(latest.sent_at)}
              {latest.valid_until && (
                <>
                  {' · '}
                  {t.clientOffer.validUntil} {formatDate(latest.valid_until)}
                </>
              )}
              {latest.duration_days !== null && (
                <>
                  {' · '}
                  <OfferDuration days={latest.duration_days} advance={latest.advance_percent} t={t} inline />
                </>
              )}
            </p>
            {latest.message && (
              <div className="mt-3">
                <p className="mb-1 text-xs font-semibold text-muted">{t.clientOffer.teamMessage}</p>
                <Banner tone="info">{latest.message}</Banner>
              </div>
            )}
            <Link id="offer-see" href={offerPage(latest.id)} className={`${btnPrimary} mt-4`}>
              {t.clientOffer.see}
            </Link>
            {offers.length > 1 && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-xs font-semibold text-muted">{t.clientOffer.previous}</p>
                <ul className="grid gap-1.5">
                  {offers.slice(1).map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 text-sm">
                      <Link href={offerPage(x.id)} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(x.ref)}
                      </Link>
                      <ClientOfferPill status={x.status} t={t} client />
                      <span className="num text-xs text-muted">{formatMoney(x.amount_ht, locale)}</span>
                      <AmountWords amount={x.amount_ht} locale={locale} block={false} />
                      <span className="text-xs text-faint">{formatDate(x.sent_at)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-5">
          {!fresh && <Card title={t.requests.details}>{details}</Card>}

          <Card title={t.requests.history}>
            {history.length === 0 ? (
              <Empty>{t.requests.historyEmpty}</Empty>
            ) : (
              <ol className="grid gap-2">
                {history.map((h) => (
                  <li key={h.id} className="border-b border-line pb-2 text-sm">
                    <span className="text-xs text-faint">{formatDate(h.created_at)}</span>
                    <span className="ms-2 font-semibold">
                      {h.kind === 'status'
                        ? (statusLabels[h.to_status ?? ''] ?? h.to_status)
                        : h.kind === 'document'
                          ? `${t.requests.historyKinds.document}: ${h.note ?? ''}`
                          : h.kind === 'details_request'
                            ? t.space.historyDetailsRequest
                            : offerKinds.includes(h.kind)
                              ? (t.clientOffer.history as Record<string, string>)[h.kind]
                              : t.space.historyDetailsSubmitted}
                    </span>
                    {(h.kind === 'status' || h.kind === 'details_request') && h.note && <span className="mt-0.5 block text-ink-soft">{h.note}</span>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <Card title={t.space.myDocuments} hint={t.space.myDocumentsHint}>
          <div id="documents" className="scroll-mt-4">
            {documents.length === 0 ? (
              <Empty>{t.requests.noDocuments}</Empty>
            ) : (
              <ul className="grid gap-2">
                {documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2 text-sm">
                    <a href={`/api/files/citizen/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
                      {d.title}
                      <span className="num ms-2 text-xs font-normal text-faint">{ltr(`${fileTypeLabel(d.mime)} · ${sizeLabel(d.size_bytes)}`)}</span>
                    </a>
                    <span className="text-xs text-muted">
                      {(t.requests.documentKinds as Record<string, string>)[d.kind] ?? d.kind} · {formatDate(d.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {citizenCanUpload(status) ? (
              <form action={uploadMyDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <Field label={t.purchases.documentKind}>
                  <select id="md-kind" name="kind" required defaultValue="identite" className="ui-input">
                    {APPLICATION_DOCUMENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t.requests.documentKinds[k]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.space.docTitle} optional={t.common.optional}>
                  <input id="md-title" name="title" maxLength={120} className="ui-input" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={t.common.file}>
                    <LargeFileInput id="md-file" name="file" kind="citizen" required accept={acceptOf('citizen')} className={fileCls} labels={t.notify.bigFile} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <button type="submit" className={btnPrimary}>
                    {t.space.uploadDoc}
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-4 text-xs text-muted">{t.space.closedForDocs}</p>
            )}
          </div>
        </Card>
      </div>
    </>
  )
}
