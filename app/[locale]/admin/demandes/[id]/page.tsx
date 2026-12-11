import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ClientOffersList from '@/components/ClientOffersList'
import PaymentPlanTable from '@/components/PaymentPlanTable'
import HasibaRequestBlock from '@/components/HasibaRequestBlock'
import RequestPathCard from '@/components/RequestPathCard'
import { HousingStatusPill } from '@/components/status'
import { Banner, Card, Empty, Field, Flash, Pill, btnDanger, btnGhost, btnPrimary } from '@/components/ui'
import { MoreItem, Sheet, SheetButton } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import { FileStages } from '@/components/admin/projects/FileParts'
import { FileHero, FileStory, FileWho } from '@/components/admin/projects/FileTop'
import { requestPhoto } from '@/components/admin/projects/files'
import { preferredMove, requestNext, requestStory, storyText } from '@/components/admin/requests/next'
import { RequestNext, RequestStart } from '@/components/admin/requests/RequestTop'
import DocumentAsks, { readDocumentAsks } from '@/components/admin/requests/DocumentAsks'
import { PHOTOS, photoFile } from '@/components/ds/v4/photos'
import Icon from '@/components/Icon'
import { tunisToday } from '@/lib/sites'
import TrashBar from '@/components/TrashBar'
import {
  addHistoryNoteAction,
  decideHousingRequestAction,
  moveHousingRequestAction,
  requestCitizenDetailsAction,
  saveHousingRequestAction,
  uploadApplicationDocumentAction,
} from '@/lib/actions/citizens'
import { requireStaff } from '@/lib/auth'
import { APPLICATION_DOCUMENT_KINDS, FAMILY_FINANCE_FILE, displayPhone, isDecision, isFinancialDocument, isOpenRequest, needsNote, nextStatuses } from '@/lib/citizens'
import LargeFileInput from '@/components/LargeFileInput'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import BoardView from '@/components/BoardView'
import { boardToEstimateAction } from '@/lib/actions/board-admin'
import { getBoardByRequest } from '@/lib/board-queries'
import { getOffersByRequest } from '@/lib/client-offer-queries'
import { getActiveStaff, getFinishingLevels } from '@/lib/project-queries'
import { getSimulatorConfig } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { wilayaPlace, type HasibaSnapshot } from '@/lib/hasiba'
import { getGovernorates } from '@/lib/queries'
import { workLabel } from '@/lib/work-kinds'
import type { RequestPath } from '@/lib/request-project'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).requests.title }
}

type History = {
  id: number
  kind: string
  from_status: string | null
  to_status: string | null
  note: string | null
  created_at: string
  author: { full_name: string } | null
}

type Doc = { id: string; kind: string; title: string; mime: string; size_bytes: number; created_at: string }

/** «…», the status sheet and the decision sheet of a request (order F: every action in a sheet over the page) */
const MORE_SHEET = 'ak-request-more'
const MOVE_SHEET = 'ak-request-move'
const DECIDE_SHEET = 'ak-request-decide'

/**
 * مطلب سكن (§9): دراسته خطوةً خطوة، القرار فيه بيد صاحبه، تاريخه الذي لا
 * يُمحى، ووثائقه. الوثيقة المالية تُذكر ولا تُفتح لمن لا يملك صلاحيتها.
 *
 * V4 (order F, F6.2, step 4b): one request = one file, the same page as a project at stage «المطلب»: the photo of the
 * work with the client's name, who (call · WhatsApp), «يحبّ يبدا», the 7 bars, the next step with one gold button,
 * «شنوّة صار», then «كلّ التفاصيل» folded (everything the page had). Status and decision open in sheets.
 */
export default async function HousingRequestPage({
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
  // السرعة (25/11/2026): كلّ ما يلزمو المعرّف برك يتقرا مع بعضو — كانت سبعة رحلات متتابعة.
  // (11/12/2026، «الإدارة رزينة»): واللي ما يستحقّش الجلسة يبدا معاها، موش بعدها. الأبواب هي هي وبنفس الترتيب (الجلسة،
  // ثمّ المعرّف، ثمّ المطلب)، والقراية اللي تبدات قبل الباب ما تبان كان بعدو. والمطلب يتقرا مرّة وحدة (Promise.resolve):
  // طلب supabase يتعاود كلّ ما نعملولو .then، وكان يتقرا 3 مرّات.
  const valid = isUuid(id)
  // المطلب جاء من «مشروعي»؟ لوحته كما رآها الحريف يوم بعثها، وآخر نسخة من ديفيها تبدا كيف توصل اللوحة.
  const boardRead = started(valid ? getBoardByRequest(id) : Promise.resolve(null))
  const requestRead = started(
    Promise.resolve(
      valid
        ? sb()
            .from('housing_requests')
            .select(
              '*, citizens(id, ref, full_name, phone, user_id), governorates(name_ar, name_fr), finishing_levels(name_ar, name_fr), decider:users!housing_requests_decided_by_fkey(full_name), projects(id, ref, name, status), housing_simulations(area_m2, floors, result, completion_stage, construction_method), housing_offers(id, ref, title_ar, title_fr), house_models(id, ref, title_ar, title_fr), architect:suppliers!housing_requests_architect_id_fkey(ref, company_name)'
            )
            .eq('id', id)
            .maybeSingle()
        : null,
    ).then((r) => r ?? { data: null }),
  )
  // السرعة (09/12/2026، تقرير السرعة #5): اللي يلزمو المطلب نفسو يبدا كي يوصل المطلب، مع باقي القراءات — كان جولتين
  // بعدهم (الولاية متاع الحاسبة، ثمّ ميتريات المشروع وآخر ديفي). وإعدادات المحاكي (قرابة 8 طلبات) كان المطلب فيه تقدير برك.
  const simulationRead = requestRead.then(({ data }) => (data?.housing_simulations ?? null) as { result?: { hasiba?: HasibaSnapshot } } | null)
  const configRead = started(simulationRead.then((s) => (s ? getSimulatorConfig() : null)))
  const governoratesRead = started(simulationRead.then((s) => (s?.result?.hasiba?.wilaya ? getGovernorates() : null)))
  const otherReads = started(
    Promise.all([
      valid
        ? sb()
            .from('application_history')
            .select('id, kind, from_status, to_status, note, created_at, author:users!application_history_created_by_fkey(full_name)')
            .eq('request_id', id)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
        : Promise.resolve({ data: [] }),
      valid ? sb().from('application_documents').select('id, kind, title, mime, size_bytes, created_at').eq('request_id', id).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
      getActiveStaff(),
      getFinishingLevels(),
      getConstructionMethods(false),
      boardRead.then(async (b) =>
        b?.project.estimate_id
          ? (await sb().from('estimate_versions').select('id, version_no').eq('estimate_id', b.project.estimate_id).order('version_no', { ascending: false }).limit(1).maybeSingle()).data
          : null
      ),
      // عرض الأشغال (21/11/2026): ما بُعث للحريف من ديفي مشروعه، وجوابه
      valid ? getOffersByRequest(id) : Promise.resolve([]),
    ]),
  )
  // «طلبت منو وثائق» (بطاقة تحت): تبدا هنا، والبطاقة تاخذ نفس القراية (cache) — كانت رحلة بعد الصفحة الكلّ
  if (valid) started(readDocumentAsks(id))
  const session = await requireStaff(locale, 'citizens.read')
  const has = (p: string) => session.permissions.has(p)
  if (!valid) notFound()

  const canSeeEstimates = has('estimates.read')
  // «من المطلب للديفي» (26/11/2026): وين وصل المطلب — ميتريات مشروعه وآخر ديفي (لمن يرى الديفيات)
  const pathRead = requestRead.then(({ data }) => {
    const linked = (data?.projects ?? null) as { id: string } | null
    return linked && canSeeEstimates
      ? Promise.all([
          sb().from('metres').select('status').eq('project_id', linked.id),
          sb().from('estimate_version_overview').select('id, ref, status').eq('project_id', linked.id).neq('status', 'archived').order('created_at', { ascending: false }).limit(1).maybeSingle(),
        ])
      : null
  })
  const [{ data: request }, [{ data: historyData }, { data: documentData }, staff, levels, methods, boardEstimate, offers], { data: projectData }, simulatorConfig, board, governorates, pathRes] = await Promise.all([
    requestRead,
    otherReads,
    has('projects.read')
      ? sb().from('projects').select('id, ref, name').neq('status', 'archived').order('created_at', { ascending: false }).limit(200)
      : Promise.resolve({ data: [] }),
    configRead,
    boardRead,
    governoratesRead,
    pathRead,
  ])
  if (!request) notFound()

  const citizen = request.citizens as unknown as { id: string; ref: string; full_name: string; phone: string; user_id: string | null }
  const project = request.projects as unknown as { id: string; ref: string; name: string; status: string } | null
  // محاكاة أرفقها المواطن بمطلبه (§6.3): ما حسبه هو — تقدير، لا ديفي
  const simulation = request.housing_simulations as unknown as { area_m2: number; floors: number; result: { low?: number; high?: number; hasiba?: HasibaSnapshot }; completion_stage: string | null; construction_method: string | null } | null
  // ما طلبه في التقدير (23/11/2026: «يوصللنا، نلقى أنا عامل رسمك وكذا»): المرحلة والطريقة — محاكاة قديمة بلا مرحلة لا تعرضهما
  const stageName = simulation?.completion_stage ? ((t.sim.stages as Record<string, { name: string }>)[simulation.completion_stage]?.name ?? '') : ''
  const simulationMethod = simulation?.completion_stage ? (methods.find((m) => m.code === simulation.construction_method) ?? null) : null
  // «كيفاش نخلّص؟» عند الفريق (24/11/2026): نسبة التسبقة متاع اليوم
  const advancePercent = simulation && simulatorConfig ? simulatorConfig.settings.advance_percent : 0
  // «الحاسبة الذكية» (05/12/2026): الولاية اللي اختارها فيها (موش ولاية المطلب)
  const hasibaSnap = simulation?.result?.hasiba ?? null
  const hasibaWilaya = hasibaSnap?.wilaya && governorates ? wilayaPlace(governorates, hasibaSnap.wilaya) : null
  const offer = request.housing_offers as unknown as { id: string; ref: string; title_ar: string; title_fr: string } | null
  const model = request.house_models as unknown as { id: string; ref: string; title_ar: string; title_fr: string } | null
  const history = (historyData ?? []) as unknown as History[]
  const documents = (documentData ?? []) as Doc[]
  const projects = (projectData ?? []) as { id: string; ref: string; name: string }[]
  const status = request.status as string
  // معالجة المطلب علامة، قراره علامة، وعرض الأشغال علامة (25/11/2026)
  const canManage = has('citizens.requests')
  const canDecide = has('citizens.decide')
  const canFinance = has('citizens.finance')
  const open = isOpenRequest(status)
  const steps = nextStatuses(status).filter((s) => !isDecision(s))
  const statusName = (s: string | null) => (s ? ((t.requests.status as Record<string, string>)[s] ?? s) : '')

  const [metreRes, estimateRes] = pathRes ?? [null, null]
  const metreRows = (metreRes?.data ?? []) as { status: string }[]
  const path: RequestPath = {
    project,
    metres: { total: metreRows.length, validated: metreRows.filter((m) => m.status === 'validated').length },
    estimate: (estimateRes?.data as { id: string; ref: string; status: string } | null | undefined) ?? null,
    offers: offers.length,
  }

  const v = t.v4admin
  const deletedAt = (request as { deleted_at?: string | null }).deleted_at ?? null
  const clientHref = `/${locale}/admin/citoyens/${citizen.id}`
  const what = workLabel(request, t)
  const city = nameOf(locale, request.governorates as { name_ar: string; name_fr: string } | null)
  const lede = [ltr(request.ref), what, city && city !== '—' ? city : ''].filter(Boolean).join(' · ')
  const photo = requestPhoto(request as { housing_type: string; work_kind: string | null; space_kind: string | null })
  const canCreate = has('projects.file') && canManage && status !== 'refused'
  const next = requestNext({ status, deleted: !!deletedAt, hasProject: !!project, canManage, canDecide, canCreate, seesProjects: has('projects.read') })
  const preferred = preferredMove(status)
  // since when: the last status change, else the day it came
  const since = history.find((h) => h.kind === 'status')?.created_at ?? (request.created_at as string)
  const assigned = staff.find((u) => u.id === request.assigned_to)?.full_name ?? null
  const story = requestStory(request.created_at as string, history).map((x) => ({
    key: x.kind,
    at: x.at,
    text: storyText(x, { request: v.file.story.request, status: t.requests.status, kinds: t.requests.historyKinds }),
  }))

  return (
    <>
      <FileHero
        photo={{
          src: photoFile(photo, PHOTOS[photo].widths[0], 'webp'),
          srcSet: PHOTOS[photo].widths.map((w) => `${photoFile(photo, w, 'webp')} ${w}w`).join(', '),
          alt: v.projects.typePhoto.replace('{type}', what),
        }}
        name={citizen.full_name}
        sub={lede}
        more={
          <SheetButton target={MORE_SHEET} label={v.more} className="ak-hero-btn">
            <Icon name="more" />
          </SheetButton>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />
      {/* السلّة (29/11/2026): «في السلّة» و«رجّع» (V4: «احذف المطلب…» is in «…») */}
      {deletedAt ? <TrashBar kind="request" id={request.id} deletedAt={deletedAt} canDelete={has('citizens.delete')} locale={locale} t={t} /> : null}

      <FileWho client={{ name: citizen.full_name, phone: citizen.phone }} href={clientHref} t={t} />
      <RequestStart value={(request.wanted_start as string | null) ?? null} locale={locale} t={t} />
      {project ? null : <FileStages step={{ stage: 'demande', tab: 'resume', next: null, who: null, since: null, versionId: null, metreId: null, count: 0 }} t={t} />}
      <RequestNext
        next={next}
        hasProject={!!project}
        status={statusName(status)}
        since={since}
        who={assigned}
        projectHref={project ? `/${locale}/admin/projets/${project.id}` : null}
        requestId={id}
        moveSheet={MOVE_SHEET}
        decideSheet={DECIDE_SHEET}
        locale={locale}
        t={t}
      />

      {request.decision_note && (
        <div className="mb-4">
          <Banner tone={status === 'refused' ? 'bad' : 'ok'}>
            {t.requests.decision}: {request.decision_note}
            {request.decider ? ` — ${t.requests.decidedBy}: ${(request.decider as { full_name: string }).full_name}` : ''}
          </Banner>
        </div>
      )}

      <FileStory items={story} today={tunisToday()} t={t} />

      {/* everything else, folded: the path to the quote, the details, the offer, the choices, documents, history */}
      <details id="file-all" className="ak-fold ak-file-all">
        <summary>{v.file.all}</summary>
        <div className="ak-stack">
      <RequestPathCard
        path={path}
        requestId={id}
        locale={locale}
        t={t}
        canCreate={canCreate}
        canSeeProjects={has('projects.read')}
        canSeeEstimates={canSeeEstimates}
        canEstimate={has('estimates.prepare') && status !== 'refused'}
      />
          {/* ── معطيات المطلب ── */}
          <Card title={t.requests.details}>
            <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">{t.requests.housingType}</dt>
                <dd className="font-semibold">{workLabel(request, t)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t.requests.governorate}</dt>
                <dd className="font-semibold">{nameOf(locale, request.governorates as { name_ar: string; name_fr: string } | null)}</dd>
              </div>
              {/* مسار الحريف (20/11/2026): المدينة، الطوابق، قدّاش عنده، البلان والمعماري */}
              {request.city && (
                <div>
                  <dt className="text-xs text-muted">{t.works.city}</dt>
                  <dd className="font-semibold">{request.city}</dd>
                </div>
              )}
              {request.floors !== null && request.floors !== undefined && (
                <div>
                  <dt className="text-xs text-muted">{t.works.floors}</dt>
                  <dd className="num font-semibold">{formatQuantity(Number(request.floors))}</dd>
                </div>
              )}
              {request.budget_amount !== null && request.budget_amount !== undefined && (
                <div>
                  <dt className="text-xs text-muted">{t.works.budget}</dt>
                  <dd className="num font-semibold text-brand">{formatMoney(Number(request.budget_amount), locale)}</dd>
                  <dd className="basis-full text-end">
                    <AmountWords amount={Number(request.budget_amount)} locale={locale} />
                  </dd>
                </div>
              )}
              {request.has_plan !== null && request.has_plan !== undefined && (
                <div>
                  <dt className="text-xs text-muted">{t.works.hasPlan}</dt>
                  <dd className="font-semibold">{request.has_plan ? t.works.planYes : t.works.planNo}</dd>
                </div>
              )}
              {request.has_architect !== null && request.has_architect !== undefined && (
                <div>
                  <dt className="text-xs text-muted">{t.journey.hasArchitect}</dt>
                  <dd className="font-semibold">{request.has_architect ? t.journey.architectYes : t.journey.architectNo}</dd>
                </div>
              )}
              {stageName && (
                <div>
                  <dt className="text-xs text-muted">{t.journey.stageWanted}</dt>
                  <dd className="font-semibold text-brand">{stageName}</dd>
                </div>
              )}
              {simulationMethod && (
                <div>
                  <dt className="text-xs text-muted">{t.build.label}</dt>
                  <dd className="font-semibold">{nameOf(locale, simulationMethod)}</dd>
                </div>
              )}
              {request.architect && (
                <div>
                  <dt className="text-xs text-muted">{t.works.chooseArchitect}</dt>
                  <dd className="font-semibold">
                    {(request.architect as { company_name: string }).company_name}{' '}
                    <span className="text-xs text-faint">{ltr((request.architect as { ref: string }).ref)}</span>
                  </dd>
                </div>
              )}
              {model && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-muted">{t.models.attached}</dt>
                  <dd>
                    <Link href={`/${locale}/admin/modeles/${model.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      {locale === 'fr' ? model.title_fr : model.title_ar}
                    </Link>
                    <span className="ms-2 text-xs text-faint">{ltr(model.ref)}</span>
                  </dd>
                </div>
              )}
              {offer && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-muted">{t.offers.attached}</dt>
                  <dd>
                    <Link href={`/${locale}/admin/offres/${offer.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      {locale === 'fr' ? offer.title_fr : offer.title_ar}
                    </Link>
                    <span className="ms-2 text-xs text-faint">{ltr(offer.ref)}</span>
                  </dd>
                </div>
              )}
              {simulation && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-muted">{t.space.attachedSimulation}</dt>
                  <dd>
                    <span className="num">{formatQuantity(Number(simulation.area_m2))}</span> {t.projects.squareMeters} · {t.sim.between}{' '}
                    <span className="num font-semibold text-brand">{formatMoney(Number(simulation.result.low ?? 0), locale)}
                    <AmountWords amount={Number(simulation.result.low ?? 0)} locale={locale} /></span> {t.sim.and}{' '}
                    <span className="num font-semibold text-brand">{formatMoney(Number(simulation.result.high ?? 0), locale)}
                    <AmountWords amount={Number(simulation.result.high ?? 0)} locale={locale} /></span>
                    {/* جدول الخلاص، ومعاه «قدّاش عندك للبداية؟» اللي كتبو في المطلب مقابل التسبقة */}
                    <PaymentPlanTable
                      id="request-pay"
                      result={simulation.result}
                      percent={advancePercent}
                      budget={request.budget_amount !== null && request.budget_amount !== undefined ? Number(request.budget_amount) : null}
                      open
                      locale={locale}
                      t={t}
                    />
                    {hasibaSnap && (
                      <HasibaRequestBlock
                        locale={locale}
                        t={t}
                        snapshot={hasibaSnap}
                        stage={simulation.completion_stage}
                        wilayaName={hasibaWilaya ? nameOf(locale, hasibaWilaya) : null}
                        choices={board ? { total: board.totals.choices, tax: board.tax_mode } : null}
                      />
                    )}
                  </dd>
                </div>
              )}
            </dl>
            <form action={saveHousingRequestAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="request_id" value={id} />
              <fieldset disabled={!canManage || !open} className="grid gap-3 sm:grid-cols-2">
                <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
                  <input
                    id="hr-area"
                    name="desired_area_m2"
                    inputMode="decimal"
                    dir="ltr"
                    defaultValue={request.desired_area_m2 !== null ? String(Number(request.desired_area_m2)).replace('.', ',') : ''}
                    className="ui-input"
                  />
                </Field>
                <Field label={t.requests.level} optional={t.common.optional}>
                  <select id="hr-level" name="finishing_level_code" defaultValue={request.finishing_level_code ?? ''} className="ui-input">
                    <option value="">—</option>
                    {levels.map((l) => (
                      <option key={l.code} value={l.code}>
                        {nameOf(locale, l)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.requests.assignedTo} optional={t.common.optional}>
                  <select id="hr-assigned" name="assigned_to" defaultValue={request.assigned_to ?? ''} className="ui-input">
                    <option value="">—</option>
                    {staff.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                  </select>
                </Field>
                {has('projects.read') && (
                  <Field label={t.requests.project} optional={t.common.optional}>
                    <select id="hr-project" name="project_id" defaultValue={request.project_id ?? ''} className="ui-input">
                      <option value="">{t.requests.noProject}</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {`${p.ref} — ${p.name}`}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <div className="sm:col-span-2">
                  <Field label={t.requests.description} optional={t.common.optional}>
                    <textarea id="hr-description" name="description" rows={2} maxLength={1000} defaultValue={request.description ?? ''} className="ui-input" />
                  </Field>
                </div>
              </fieldset>
              {canManage && open && (
                <div>
                  <button type="submit" className={btnGhost}>
                    {t.common.save}
                  </button>
                </div>
              )}
            </form>
          </Card>

          {/* ── عرض الأشغال: يُبعث من صفحة الديفي المصادَق عليه، والجواب هنا ── */}
          {(offers.length > 0 || project) && (
            <div id="offre" className="scroll-mt-4">
              <Card title={t.clientOffer.title} hint={t.clientOffer.fromEstimate} className="border-gold-light/60">
                {offers.length === 0 ? (
                  <Empty>{t.clientOffer.none}</Empty>
                ) : (
                  <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={has('citizens.offer')} show="estimate" />
                )}
              </Card>
            </div>
          )}

          {/* ── الوثائق ── */}
          {board && (
            <div id="choix" className="scroll-mt-4">
              <Card title={t.choices.adminBoard} hint={t.choices.adminBoardHint}>
                {board.architect && (
                  <p className="mb-3 text-sm text-ink-soft">
                    {t.choices.architect}: <span className="font-semibold text-ink">{board.architect.company_name}</span>
                  </p>
                )}
                <BoardView lines={board.lines} totals={board.totals} categories={board.categories} taxMode={board.tax_mode} locale={locale} t={t} amenagement={board.project.work_kind === 'amenagement'} />
                <div className="mt-4 border-t border-line pt-4">
                  {boardEstimate && (
                    <p className="mb-3 text-sm">
                      {t.choices.estimateMade}:{' '}
                      <Link href={`/${locale}/admin/devis/${boardEstimate.id}`} className="font-bold text-brand underline underline-offset-4">
                        {t.estimates.title}
                      </Link>
                    </p>
                  )}
                  {/* الاختيارات في نفس الديفي (26/11/2026): الزرّ يزيد القطع اللي ناقصة للديفي المفتوح، ولّا يفتح ديفي */}
                  {has('estimates.prepare') && has('projects.file') && (
                    <form action={boardToEstimateAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="request_id" value={id} />
                      <p className="mb-2 text-xs leading-6 text-muted">{boardEstimate ? t.choiceDevis.addHint : t.choices.toEstimateHint}</p>
                      <button type="submit" id="choices-to-devis" className={btnPrimary}>
                        {boardEstimate ? t.choiceDevis.add : t.choices.toEstimate}
                      </button>
                    </form>
                  )}
                </div>
              </Card>
            </div>
          )}

          <Card title={t.requests.documents} hint={t.requests.documentsHint}>
            <div id="documents" className="scroll-mt-4">
              {documents.length === 0 ? (
                <Empty>{t.requests.noDocuments}</Empty>
              ) : (
                <ul className="grid gap-2">
                  {documents.map((d) => {
                    const kind = (t.requests.documentKinds as Record<string, string>)[d.kind] ?? d.kind
                    const restricted = isFinancialDocument(d.kind) && !canFinance
                    return (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                        {restricted ? (
                          <span className="text-sm text-muted">{t.requests.restricted}</span>
                        ) : (
                          <a href={`/api/files/citizen/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
                            {d.title}
                            <span className="num ms-2 text-xs font-normal text-faint">{ltr(`${fileTypeLabel(d.mime)} · ${sizeLabel(d.size_bytes)}`)}</span>
                          </a>
                        )}
                        <span className="text-xs text-muted">
                          {kind} · {formatDate(d.created_at)}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {canManage && open && (
                <form action={uploadApplicationDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 @xl:grid-cols-[12rem_1fr_1fr_auto] lg:items-end">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="request_id" value={id} />
                  <Field label={t.purchases.documentKind}>
                    <select id="adoc-kind" name="kind" defaultValue="identite" className="ui-input">
                      {APPLICATION_DOCUMENT_KINDS.filter((k) => canFinance || !isFinancialDocument(k)).map((k) => (
                        <option key={k} value={k}>
                          {t.requests.documentKinds[k]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t.materials.documentTitle} optional={t.common.optional}>
                    <input id="adoc-title" name="title" maxLength={120} className="ui-input" />
                  </Field>
                  <Field label={t.common.file}>
                    <LargeFileInput id="adoc-file" name="file" kind="citizen" required accept={acceptOf('citizen')} labels={t.notify.bigFile} pick={t.v4espaces.frame.pick} />
                  </Field>
                  <button type="submit" className={btnGhost}>
                    {t.purchases.addDocument}
                  </button>
                </form>
              )}
            </div>
          </Card>
          {/* «وثائقي» (owner, 08/12/2026): the papers the team asks the client to send */}
          <DocumentAsks locale={locale} t={t} requestId={id} open={open} canManage={canManage} canFinance={canFinance} />
          {/* ── تكملة المعطيات: مخبّاة (21/11/2026 — الملفّ العائلي والمالي في طلب التمويل وحده) ── */}
          {FAMILY_FINANCE_FILE && (
          <Card title={t.requests.complement} hint={t.requests.complementHint}>
            <div id="complement" className="scroll-mt-4">
              {!request.details_requested_at ? (
                <p className="text-sm text-muted">{t.requests.complementNone}</p>
              ) : request.details_submitted_at ? (
                <Banner tone="ok">
                  {t.requests.complementReceived} {formatDate(request.details_submitted_at)}
                </Banner>
              ) : (
                <Banner tone="warn">
                  {t.requests.complementWaiting} {formatDate(request.details_requested_at)}
                </Banner>
              )}
              {request.details_requested_at && request.details_note && <p className="mt-2 text-sm text-ink-soft">{request.details_note}</p>}
              {request.details_submitted_at && canFinance && (
                <p className="mt-2 text-sm">
                  <Link href={`/${locale}/admin/citoyens/${citizen.id}#finance`} className="font-semibold text-brand underline underline-offset-4">
                    {t.citizens.finance}
                  </Link>
                </p>
              )}

              {canManage && open && (
                <form action={requestCitizenDetailsAction} className="mt-4 grid gap-3 border-t border-line pt-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="request_id" value={id} />
                  <Field label={t.requests.complementNote} optional={t.common.optional}>
                    <textarea id="cd-note" name="note" rows={2} maxLength={500} defaultValue={request.details_note ?? ''} className="ui-input" />
                  </Field>
                  {!citizen.user_id && <p className="text-xs leading-6 text-warn">{t.requests.noAccountHint}</p>}
                  <div>
                    <button type="submit" className={btnGhost}>
                      {request.details_requested_at ? t.requests.askAgain : t.requests.askComplement}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </Card>
          )}

          {/* ── التاريخ ── */}
          <Card title={t.requests.history}>
            <div id="history" className="scroll-mt-4">
              {canManage && open && (
                <form action={addHistoryNoteAction} className="mb-4 grid gap-2 border-b border-line pb-4">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="request_id" value={id} />
                  <select id="hist-kind" name="kind" defaultValue="note" aria-label={t.common.note} className="ui-input">
                    <option value="note">{t.requests.historyKinds.note}</option>
                    <option value="contact">{t.requests.historyKinds.contact}</option>
                  </select>
                  <textarea id="hist-note" name="note" rows={2} required minLength={3} maxLength={1000} aria-label={t.common.note} className="ui-input" />
                  <div>
                    <button type="submit" className={btnGhost}>
                      {t.requests.addNote}
                    </button>
                  </div>
                </form>
              )}
              {history.length === 0 ? (
                <Empty>{t.requests.historyEmpty}</Empty>
              ) : (
                <ol className="grid gap-3">
                  {history.map((h) => (
                    <li key={h.id} className="border-s-2 border-brand/20 ps-3 text-sm">
                      <span className="flex flex-wrap items-center gap-2">
                        {h.kind === 'status' ? (
                          <>
                            {h.from_status && <span className="text-muted">{statusName(h.from_status)}</span>}
                            {h.from_status && <span className="text-faint">{locale === 'ar' ? '←' : '→'}</span>}
                            <HousingStatusPill status={h.to_status ?? ''} t={t} />
                          </>
                        ) : (
                          <Pill tone={h.kind === 'contact' ? 'blue' : 'gray'}>{(t.requests.historyKinds as Record<string, string>)[h.kind] ?? h.kind}</Pill>
                        )}
                      </span>
                      {h.note && <span className="mt-1 block leading-6">{h.note}</span>}
                      <span className="mt-0.5 block text-xs text-faint">
                        {formatDate(h.created_at)}
                        {h.author ? ` · ${h.author.full_name}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </Card>
        </div>
      </details>

      <Sheet id={MORE_SHEET} title={v.more} kicker={citizen.full_name} closeLabel={v.close}>
        <div className="ak-more">
          <MoreItem href={clientHref} ai="addressbook" label={v.request.client} />
          {canManage && steps.length > 0 && next.act !== 'move' ? (
            <SheetButton target={MOVE_SHEET} className="ak-more-item">
              <span className="ak-more-txt">
                <b>{v.request.move}</b>
                <small>{statusName(status)}</small>
              </span>
            </SheetButton>
          ) : null}
          {!deletedAt && has('citizens.delete') ? (
            <MoreItem href={`/${locale}/admin/demandes/${id}/supprimer`} label={`${t.trash.deleteRequest}…`} hint={t.trash.confirmRequestLede} />
          ) : null}
        </div>
      </Sheet>

      {/* ── الخطوة الجاية: the status, in its sheet ── */}
      {canManage && steps.length > 0 && (
        <Sheet id={MOVE_SHEET} title={v.request.move} kicker={ltr(request.ref)} closeLabel={v.close}>
          <form action={moveHousingRequestAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <Field label={t.common.status}>
                  <select id="mv-to" name="to" defaultValue={preferred ?? steps[0]} className="ui-input">
                    {steps.map((s) => (
                      <option key={s} value={s}>
                        {statusName(s)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.requests.moveNote} optional={steps.some(needsNote) ? undefined : t.common.optional} hint={steps.some(needsNote) ? t.requests.moveNoteHint : undefined}>
                  <input id="mv-note" name="note" maxLength={1000} className="ui-input" />
                </Field>
                <div>
                  <button type="submit" className={btnPrimary}>
                    {t.common.save}
                  </button>
                </div>
              </form>
        </Sheet>
      )}

      {/* ── القرار: بيد إنسان (§9), in its sheet ── */}
      {status === 'pending_decision' && canDecide && (
        <Sheet id={DECIDE_SHEET} title={t.requests.decision} kicker={ltr(request.ref)} closeLabel={v.close}>
          <p className="mb-3 text-sm leading-6 text-muted">{t.requests.decisionHint}</p>
          <form action={decideHousingRequestAction} className="grid gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="request_id" value={id} />
                <textarea id="dec-note" name="note" rows={3} required minLength={3} maxLength={1000} aria-label={t.requests.moveNote} className="ui-input" />
                <div className="flex flex-wrap gap-2">
                  <button type="submit" name="decision" value="accept" className={btnPrimary}>
                    {t.requests.accept}
                  </button>
                  <button type="submit" name="decision" value="refuse" className={btnDanger}>
                    {t.requests.refuse}
                  </button>
                </div>
              </form>
        </Sheet>
      )}
    </>
  )
}
