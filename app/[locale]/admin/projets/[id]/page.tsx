import AmountWords from '@/components/AmountWords'
import ClientOffersList from '@/components/ClientOffersList'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BudgetAlert, BudgetBar, ProjectDocuments } from '@/components/gestion'
import MetresCard from '@/components/MetresCard'
import { ContractCard, InstallmentsCard, ProjectFacts } from '@/components/ProjectCard'
import ClientPaymentsCard from '@/components/client/ClientPaymentsCard'
import type { PaymentIn } from '@/lib/client-space-calc'
import { FileStagePill, ProjectFileHead, ProjectFileTabs, ProjectStagePanel } from '@/components/ProjectFile'
import { ProjectPhases, ProjectPurchases, type Phase, type PhaseProgress, type RequestLine } from '@/components/ProjectTracking'
import { EstimateStatusPill, HousingStatusPill, ProjectStatusPill } from '@/components/status'
import TrashBar from '@/components/TrashBar'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, inputCls, tdCls, type Tone } from '@/components/ui'
import { createEstimateAction } from '@/lib/actions/estimates'
import { setProjectStatusAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { getOffersByVersions } from '@/lib/client-offer-queries'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { budgetTotals } from '@/lib/budget'
import { getBudgetRows, getProjectDocuments } from '@/lib/gestion'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { PROJECT_CARD_DOCUMENTS, contractAmounts } from '@/lib/project-card'
import { currentVersion, fileStep, fileTabsFor, nextHrefOf, projectsOfClient, tabOf, type FileStep, type FileTab } from '@/lib/project-file'
import { getFileFacts } from '@/lib/project-file-queries'
import { getActiveStaff, getInstallments, getProjectClient } from '@/lib/project-queries'
import { getMissions } from '@/lib/mission-queries'
import { MISSION_TONE, isMissionStatus } from '@/lib/missions'
import { partnerSlug } from '@/lib/partners'
import { getSiteAccess } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'
import { StepBar } from '@/components/EspAdminParts'
import { barStates, fileBarIndex } from '@/lib/esp-admin'
import { fileSummary } from '@/lib/esp-admin-queries'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'

// عنوان القسم، لا اسم المشروع: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.title }
}

type Named = { name_ar: string; name_fr: string }

type VersionLine = {
  id: string
  estimate_id: string
  ref: string
  title: string
  version_no: number
  status: string
  total: number | null
  tax_mode: string
  created_at: string
}

type LinkedRequest = { id: string; ref: string; status: string; created_at: string; citizen_id: string; citizens: { full_name: string } | null }
type OtherProject = { id: string; ref: string; name: string; status: string; created_at: string }
type ReportLine = { ref: string; report_date: string; status: string }

const REPORT_TONE: Record<string, Tone> = { draft: 'gray', submitted: 'amber', validated: 'green' }

/**
 * ملفّ المشروع الواحد (26/11/2026) — «تفتح رقم مشروع واحد وتلقى الديفي والعقد والتقرير من نفس الصفحة».
 * كيما الماكيتة V3 (05/12/2026، «الملفّ كيما V3»): فوق الخطوة الجاية بزرّ يقول شنوّة يعمل؛ تحت أربع خانات —
 * نظرة عامّة (المرحلة، الحالة، البطاقة، المطالب مطويّة) · الدراسة والديفي (الميتريات، الديفيات، العروض) ·
 * الحضيرة · المالية (الميزانية، العقد، الأقساط، الوثائق). كلّ خانة شاشة (?tab=) وكلّ جزء بصلاحيتو: الصلاحيات
 * ما تتدمجش («القوائم تشبه لبعضها» موش سبب).
 */
export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; tab?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const f = t.projectFile
  const session = await requireStaff(locale, 'projects.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const base = `/${locale}/admin/projets`
  const here = `${base}/${id}`
  // بطاقة المشروع مفصّلة (25/11/2026): البطاقة، العقد، الحالة، والمراحل — كلٌّ بعلامته
  const canManage = has('projects.file')
  // الديفيات ومبالغها — ومعها مبلغ العقد وأقساطه — لمن يحقّ له الاطّلاع عليها وحده
  const canSeeEstimates = has('estimates.read')
  // وثائق المشروع تُفتح بصلاحية الشراءات أو الميزانية (app/api/files)
  const canSeeDocuments = has('purchases.read') || has('budgets.read')
  // المطالب والعروض والحرفاء: نفس صلاحية صفحة المطلب
  const seesClients = has('citizens.read')

  // الخانات اللي يشوفها: المطلب والحظيرة للكلّ (projects.read)، والباقي بصلاحيتو
  const tabs = fileTabsFor(has)
  const e = espAdmin(locale)

  const { data: project } = await sb()
    .from('projects')
    .select('*, project_types(name_ar, name_fr), governorates(name_ar, name_fr), finishing_levels(name_ar, name_fr), construction_methods(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name), contract_offer:client_offers!projects_contract_offer_id_fkey(ref, amount_ht)')
    .eq('id', id)
    .maybeSingle()
  if (!project) notFound()
  const status = project.status as string

  const [facts, siteAccess] = await Promise.all([
    getFileFacts([{ id, status, created_at: project.created_at as string, contract_signed_on: project.contract_signed_on as string | null, contract_priced: project.contract_amount !== null }]),
    getSiteAccess(session, id),
  ])
  const projectFacts = facts.get(id)!
  const step = fileStep(projectFacts)
  // بلا ?tab= تتحلّ «نظرة عامّة» (كيما الماكيتة)؛ الروابط القديمة (?tab=devis…) تحلّ الخانة اللي ولّى فيها محتواها
  const wanted = tabOf(sp.tab)
  const tab: FileTab = wanted && tabs.includes(wanted) ? wanted : tabs[0]
  const leadName = (project.lead as unknown as { full_name: string } | null)?.full_name ?? '—'
  // تحت العنوان كيما الماكيتة V3: المرجع · الولاية · المساحة، ثمّ تاريخ الإنشاء
  const area = project.built_area_m2 === null ? null : Number(project.built_area_m2)
  const lede = [
    ltr(project.ref as string),
    nameOf(locale, project.governorates as unknown as Named | null),
    area === null ? '' : `${formatNumber(area, Number.isInteger(area) ? 0 : 2)} ${t.projects.squareMeters}`,
    `${t.projects.createdAt}: ${formatDate(project.created_at)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <PageHeader title={project.name} lede={lede} action={<FileStagePill stage={step.stage} t={t} />} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* السلّة (30/11/2026): في السلّة ← «رجّع» و«امسح نهائيًا…»؛ وإلّا «احذف…» (موش للمشروع «جارٍ») */}
      {(project.deleted_at || status !== 'active') && (
        <TrashBar kind="project" id={id} deletedAt={(project.deleted_at as string | null) ?? null} canDelete={has('projects.delete')} locale={locale} t={t} />
      )}

      {/* «استوديو التصميم» (A3، 07/12/2026): وين وصل الملفّ — طلب جديد ← دراسة ومتري ← ديفي جاهز ← عرض مرسَل ← ورشة */}
      <StepBar
        id="file-progress"
        label={e.file.barLabel}
        stateLabel={e.pitch.stepState}
        steps={barStates(fileBarIndex(step.stage)).map((state, i) => ({ key: String(i), label: e.file.bar[i], state }))}
      />

      <ProjectFileHead step={step} lead={leadName} href={nextHref(step)} t={t} goLabels={e.file.go} />

      <ProjectFileTabs tabs={tabs} active={tab} base={here} t={t} />

      {tab === 'resume' && <ResumeTab />}
      {tab === 'etude' && <EtudeTab />}
      {tab === 'chantier' && <ChantierTab />}
      {tab === 'finance' && <FinanceTab />}
    </>
  )

  /** زرّ الخطوة الجاية يحلّ الشاشة اللي فيها الخطوة — كان يحقّلو يشوفها (lib/project-file.ts) */
  function nextHref(s: FileStep): string | null {
    return nextHrefOf(s, { locale, projectId: id, tabs, has, siteAccess: !!siteAccess })
  }

  // ── نظرة عامّة: مرحلة المشروع وحالتو، البطاقة (ما هو، لمن، أين)، ومطالبو ومشاريع الحريف الأخرى مطويّة ──
  async function ResumeTab() {
    const [client, { data: requestData }, summary] = await Promise.all([
      getProjectClient({ id, client_name: project!.client_name as string | null, client_phone: project!.client_phone as string | null }, seesClients),
      seesClients
        ? sb().from('housing_requests').select('id, ref, status, created_at, citizen_id, citizens(full_name)').eq('project_id', id).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      // A3: ملخّص الحريف — اختياراتو من الكاتالوج، ومجاميع آخر ديفي (نفس الحساب، بلا تبديل)
      fileSummary(id, { clients: seesClients, estimates: canSeeEstimates }),
    ])
    const linked = (requestData ?? []) as unknown as LinkedRequest[]
    const citizenIds = [...new Set(linked.map((r) => r.citizen_id))]
    const { data: otherData } = citizenIds.length
      ? await sb().from('housing_requests').select('project:projects(id, ref, name, status, created_at)').in('citizen_id', citizenIds).not('project_id', 'is', null).neq('project_id', id)
      : { data: [] }
    const others = projectsOfClient((otherData ?? []) as unknown as { project: OtherProject | null }[])

    const d = summary.devis
    const ef = e.file
    const money = (v: number, big = false) => (
      <>
        <span className={`num ${big ? 'display block text-3xl leading-tight font-bold text-gold-light' : 'font-semibold text-white'}`}>{formatMoney(v, locale)}</span>
        <AmountWords amount={v} locale={locale} className={big ? 'text-xs text-white/75' : 'text-[11px] text-white/65'} />
      </>
    )

    return (
      <>
        {/* ── A3 · ملخّص الحريف: شكون، اختياراتو من الكاتالوج، وإجمالي العرض بالهامش والأداء ── */}
        <div id="file-summary" className="mb-4 grid gap-3 @3xl:grid-cols-2">
          <section className="rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="display text-[1.05rem] font-semibold text-ink">
              {ef.summary} · <span className="num">{ltr(project!.ref as string)}</span> · {project!.name as string}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-ink-soft">
              {ef.client}: <strong className="text-ink">{client?.name ?? ef.noClient}</strong>
              {summary.choices !== null && <> · {summary.choices > 0 ? fill(ef.choices, { n: summary.choices }) : ef.noChoices}</>}
            </p>
            {d && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Link id="file-summary-devis" href={`/${locale}/admin/devis/${d.id}`} className={`${btnGhost} min-h-9 px-3.5 text-xs`}>
                  {ef.openDevis} <span className="num">{ltr(`${d.ref} v${d.version_no}`)}</span>
                </Link>
                <Link id="file-summary-print" href={`/${locale}/admin/devis/${d.id}/imprimer`} className={`${btnGhost} min-h-9 px-3.5 text-xs`}>
                  {ef.print}
                </Link>
              </div>
            )}
          </section>
          {canSeeEstimates && (
            <section id="file-total" className="rounded-[22px] bg-[linear-gradient(155deg,#14171a_0%,#23282d_100%)] p-4 text-white shadow-[0_30px_60px_-40px_rgb(20_23_26/0.7)] sm:p-5">
              <small className="font-display text-xs text-white/70">{ef.totalTitle}</small>
              {d ? (
                <>
                  <div className="mt-1">{money(d.ttc, true)}</div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <dt className="text-white/60">{ef.ht}</dt>
                      <dd>{money(d.ht)}</dd>
                    </div>
                    <div>
                      <dt className="text-white/60">{ef.vat}</dt>
                      <dd>{money(d.vat)}</dd>
                    </div>
                    <div>
                      <dt className="text-white/60">{ef.margin}</dt>
                      <dd>{money(d.margin)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2.5 text-xs text-white/75">
                    {d.partial ? ef.partial : ef.marginOk} · {fill(ef.fromVersion, { ref: `${d.ref} v${d.version_no}` })}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-white/80">{ef.noDevis}</p>
              )}
            </section>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <ProjectStagePanel step={step} t={t} />
          <section id="project-status" className="rounded-2xl border border-line bg-surface px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ink">{f.statusTitle}</h2>
              <ProjectStatusPill status={status} t={t} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {has('projects.status') && (
                <form action={setProjectStatusAction} className="flex items-center gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={id} />
                  <select id="prj-status" name="to" defaultValue={status} aria-label={t.common.status} className={`${inputCls} w-44 scroll-mt-4`}>
                    {PROJECT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t.projects.status[s]}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={`${btnGhost} whitespace-nowrap`}>
                    {t.projects.setStatus}
                  </button>
                </form>
              )}
              {canManage && (
                <Link id="project-edit" href={`${here}/modifier`} className={`${btnGhost} ms-auto`}>
                  {t.projects.editCard}
                </Link>
              )}
            </div>
          </section>
        </div>

        <div className="mt-5">
        <ProjectFacts
          project={{
            address: project!.address as string | null,
            built_area_m2: project!.built_area_m2 === null ? null : Number(project!.built_area_m2),
            floors: project!.floors as number | null,
            dwellings: project!.dwellings as number | null,
            land_reference: project!.land_reference as string | null,
            planned_start: project!.planned_start as string | null,
            planned_end: project!.planned_end as string | null,
            notes: project!.notes as string | null,
            work_scope: project!.work_scope as string[] | null,
            budget_amount: project!.budget_amount === null ? null : Number(project!.budget_amount),
            linear_meters: project!.linear_meters === null ? null : Number(project!.linear_meters),
            space_kind: project!.space_kind as string | null,
            rooms: project!.rooms as number | null,
            bathrooms: project!.bathrooms as number | null,
          }}
          type={project!.project_types as unknown as Named | null}
          governorate={project!.governorates as unknown as Named | null}
          level={project!.finishing_levels as unknown as Named | null}
          method={project!.construction_methods as unknown as Named | null}
          lead={leadName}
          client={client}
          locale={locale}
          t={t}
        />
        </div>

        <FileDecisions />

        {(seesClients || others.length > 0) && (
          <details id="file-requests-fold" className="mt-5 rounded-2xl border border-line bg-surface">
            <summary className="cursor-pointer px-4 py-3 text-base font-extrabold text-ink">{f.requestsFold}</summary>
            <div className="px-4 pb-4">
        {seesClients && (
          <Card title={f.requests}>
            {linked.length === 0 ? (
              <Empty>{f.noRequests}</Empty>
            ) : (
              <ul id="file-requests" className="grid gap-2">
                {linked.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                    <span>
                      <Link href={`/${locale}/admin/demandes/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(r.ref)}
                      </Link>
                      {r.citizens && (
                        <Link href={`/${locale}/admin/citoyens/${r.citizen_id}`} className="ms-2 text-sm text-ink-soft underline-offset-4 hover:underline">
                          {r.citizens.full_name}
                        </Link>
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <HousingStatusPill status={r.status} t={t} />
                      <span className="num text-xs text-faint">{formatDate(r.created_at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {others.length > 0 && (
          <Card title={f.otherProjects} className="mt-5">
            <ul id="file-other-projects" className="grid gap-2">
              {others.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                  <Link href={`${base}/${p.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                    {p.name} <span className="num text-xs text-faint">{ltr(p.ref)}</span>
                  </Link>
                  <ProjectStatusPill status={p.status} t={t} />
                </li>
              ))}
            </ul>
          </Card>
        )}
            </div>
          </details>
        )}
      </>
    )
  }

  /**
   * «الوثائق والقرارات» كيما الماكيتة V3 (05/12/2026، «كمّل وانشر»): آخر ديفي مصادق عليه (estimates.read)، آخر رابور
   * (للي عندو الحضيرة)، والميزانية الأصلية (budgets.read) — كلّ سطر بصلاحيتو، ومطويّة كيما الماكيتة.
   */
  async function FileDecisions() {
    const seesBudget = has('budgets.read')
    if (!canSeeEstimates && !siteAccess && !seesBudget) return null
    // آخر رابور مهما كانت حالتو (الوقائع ما فيهاش كان المبعوثة)
    const [{ data: validatedData }, { data: reportData }, budgetRows] = await Promise.all([
      canSeeEstimates
        ? sb().from('estimate_version_overview').select('id, ref, version_no').eq('project_id', id).eq('status', 'validated').order('created_at', { ascending: false }).limit(1).maybeSingle()
        : Promise.resolve({ data: null }),
      siteAccess ? sb().from('site_reports').select('report_date, status').eq('project_id', id).order('report_date', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
      seesBudget ? getBudgetRows(id) : Promise.resolve([]),
    ])
    const validated = validatedData as { id: string; ref: string; version_no: number } | null
    const lastReport = reportData as { report_date: string; status: string } | null
    const hasBudget = budgetRows.some((r) => r.budget_id !== null)
    const money = budgetTotals(budgetRows)
    return (
      <details id="file-decisions" className="mt-5 rounded-2xl border border-line bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-base font-extrabold text-ink">{f.decisionsTitle}</summary>
        <dl className="grid gap-3 px-4 pb-4 text-sm sm:grid-cols-3">
          {canSeeEstimates && (
            <div>
              <dt className="text-xs text-muted">{f.validatedVersion}</dt>
              <dd className="mt-0.5 font-semibold">
                {validated ? (
                  <Link href={`/${locale}/admin/devis/${validated.id}`} className="num text-brand underline-offset-4 hover:underline">
                    {ltr(`${validated.ref} v${validated.version_no}`)}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          )}
          {siteAccess && (
            <div>
              <dt className="text-xs text-muted">{f.lastReport}</dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold">
                {lastReport ? (
                  <>
                    <Link href={`/${locale}/admin/chantiers/${id}/rapport/${lastReport.report_date}${lastReport.status === 'draft' ? '' : '?step=envoi'}`} className="num text-brand underline-offset-4 hover:underline">
                      {formatDate(lastReport.report_date)}
                    </Link>
                    <Pill tone={REPORT_TONE[lastReport.status] ?? 'gray'}>{(t.chantier.reportStatus as Record<string, string>)[lastReport.status] ?? lastReport.status}</Pill>
                  </>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          )}
          {seesBudget && (
            <div>
              <dt className="text-xs text-muted">{f.initialBudget}</dt>
              <dd className="num mt-0.5 font-semibold">
                {hasBudget ? (
                  <>
                    {formatMoney(money.initial, locale)}
                    <AmountWords amount={money.initial} locale={locale} />
                  </>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          )}
        </dl>
      </details>
    )
  }

  // ── الدراسة والديفي: البلانات والميتريات (من البلان إلى الديفي)، ثمّ الديفيات والعروض للحريف، والمعماري ومهامه ──
  function EtudeTab() {
    return (
      <>
        {canSeeEstimates && <StudySummary />}
        {canSeeEstimates && (
          <MetresCard
            projectId={id}
            locale={locale}
            t={t}
            canManage={has('estimates.metre') && status !== 'archived'}
            canUpload={has('estimates.metre') && has('purchases.read') && status !== 'archived'}
          />
        )}
        <div className="mt-5">
          <ArchitectPart />
        </div>
        <div className="mt-5">
          <DevisPart />
        </div>
      </>
    )
  }

  /** المعماري المختار، مهام التصميم على هذا المشروع، وزرّ سريع لطلب تسعيرة من مزوّد */
  async function ArchitectPart() {
    const architectId = (project!.architect_id as string | null) ?? null
    const [{ data: architect }, missions] = await Promise.all([
      architectId ? sb().from('suppliers').select('id, ref, company_name').eq('id', architectId).maybeSingle() : Promise.resolve({ data: null }),
      getMissions({ projectId: id }),
    ])
    const arch = architect as { id: string; ref: string; company_name: string } | null
    return (
      <section id="file-architect" className="scroll-mt-4">
        <Card title={t.nav.projectArchitectTitle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {arch ? (
              <p className="text-sm text-ink">
                <Link href={`/${locale}/admin/fournisseurs/${arch.id}`} className="font-bold text-brand underline-offset-4 hover:underline">
                  {arch.company_name}
                </Link>{' '}
                <span className="num text-xs text-muted">{ltr(arch.ref)}</span>{' '}
                ·{' '}
                <Link href={`/${locale}/partenaires/${partnerSlug(arch.ref)}#architect-portfolio`} target="_blank" rel="opener" className="text-xs font-semibold text-gold underline-offset-4 hover:underline">
                  {t.nav.portfolioTitle}
                </Link>
              </p>
            ) : (
              <p className="text-sm text-muted">{t.nav.projectArchitectNone}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {has('projects.missions') && (
                <Link href={`/${locale}/admin/missions`} className={btnGhost}>
                  {t.nav.assignMissionCta}
                </Link>
              )}
              {has('purchases.request') && (
                <Link href={`${here}?tab=chantier#achats`} className={btnGhost}>
                  {t.nav.requestSupplierQuoteCta}
                </Link>
              )}
            </div>
          </div>
          {missions.length > 0 && (
            <ul className="mt-3 grid gap-2 border-t border-line pt-3">
              {missions.map((ms) => {
                const st = isMissionStatus(ms.status) ? ms.status : 'sent'
                return (
                  <li key={ms.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Link href={`/${locale}/admin/missions/${ms.ref}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                      <span className="num">{ltr(ms.ref)}</span> · {ms.title}
                    </Link>
                    <span className="flex items-center gap-2">
                      {ms.offer_fee_ht !== null && (
                        <span className="text-end">
                          <span className="num text-xs font-bold text-ink">{formatMoney(ms.offer_fee_ht, locale)}</span>
                          <AmountWords amount={ms.offer_fee_ht} locale={locale} />
                        </span>
                      )}
                      <Pill tone={MISSION_TONE[st]}>{t.missions.statuses[st]}</Pill>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </section>
    )
  }

  /**
   * ملخّص الدراسة كيما الماكيتة V3 (05/12/2026، «كمّل وانشر»): الإصدار الحالي وحالتو، الأسوام المؤقّتة ولّا الناقصة
   * (نفس estimate_unconfirmed_lines اللي يمنع البعث)، و«افتح الديفي» + «العروض».
   */
  async function StudySummary() {
    const current = currentVersion(projectFacts)
    const [{ data: lineData }, { data: unconfirmedData }] = await Promise.all([
      current ? sb().from('estimate_version_overview').select('id, ref, version_no, status').eq('id', current.id).maybeSingle() : Promise.resolve({ data: null }),
      current && current.status !== 'refused' ? sb().rpc('estimate_unconfirmed_lines', { p_version: current.id }) : Promise.resolve({ data: 0 }),
    ])
    const line = lineData as { id: string; ref: string; version_no: number; status: string } | null
    const unconfirmed = Number(unconfirmedData ?? 0) || 0
    return (
      <section id="file-study" className="rounded-2xl border border-line bg-surface px-4 py-3.5">
        <h2 className="text-base font-extrabold text-ink">{f.studyTitle}</h2>
        <p className="mt-1 text-sm text-muted">{f.studyHint}</p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">{f.currentVersion}</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold">
              {line ? (
                <>
                  <span className="num">{ltr(`${line.ref} v${line.version_no}`)}</span>
                  <EstimateStatusPill status={line.status} t={t} />
                </>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{f.unconfirmedLabel}</dt>
            <dd id="file-unconfirmed" className={`num mt-0.5 font-bold ${unconfirmed > 0 ? 'text-bad' : 'text-ink'}`}>
              {line ? unconfirmed : '—'}
            </dd>
          </div>
        </dl>
        {(line || seesClients) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {line && (
              <Link id="file-open-devis" href={`/${locale}/admin/devis/${line.id}`} className={btnPrimary}>
                {f.openDevis}
              </Link>
            )}
            {seesClients && (
              <Link href="#offres" className={btnGhost}>
                {f.offers}
              </Link>
            )}
          </div>
        )}
      </section>
    )
  }

  // ── الديفيات وإصداراتها والعروض للحريف ──
  async function DevisPart() {
    const { data: estimateData } = canSeeEstimates
      ? await sb()
          .from('estimate_version_overview')
          .select('id, estimate_id, ref, title, version_no, status, total, tax_mode, created_at')
          .eq('project_id', id)
          .order('ref', { ascending: false })
          .order('version_no', { ascending: false })
      : { data: [] }
    const versions = (estimateData ?? []) as VersionLine[]
    const offers = seesClients ? await getOffersByVersions(projectFacts.versions.map((v) => v.id)) : []

    return (
      <>
        {canSeeEstimates && (
          <Card title={t.projects.estimates}>
            {versions.length === 0 ? (
              <Empty>{t.projects.noEstimates}</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="ui-th">{t.estimates.ref}</th>
                      <th className="ui-th">{t.projects.estimateTitle}</th>
                      <th className="ui-th">{t.estimates.version}</th>
                      <th className="ui-th">{t.common.status}</th>
                      <th className="ui-th">{t.estimates.grandTotal}</th>
                      <th className="ui-th">{t.common.date}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {versions.map((v, i) => {
                      // مرجع الديفي وعنوانه مرّة واحدة، فوق إصداراته
                      const first = i === 0 || versions[i - 1].estimate_id !== v.estimate_id
                      return (
                        <tr key={v.id} className={v.status === 'archived' ? 'text-muted' : ''}>
                          <td className={`${tdCls} text-xs text-muted`}>{first ? ltr(v.ref) : ''}</td>
                          <td className="ui-td">{first ? v.title : ''}</td>
                          <td className="ui-td">
                            <Link href={`/${locale}/admin/devis/${v.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                              {ltr(`v${v.version_no}`)}
                            </Link>
                          </td>
                          <td className="ui-td">
                            <EstimateStatusPill status={v.status} t={t} />
                          </td>
                          <td className={`${tdCls} num`}>
                            {v.total !== null ? (
                              <>
                                {formatMoney(Number(v.total), locale)} <span dir="ltr" className="text-xs text-muted">{v.tax_mode}</span>
                                <AmountWords amount={Number(v.total)} locale={locale} />
                              </>
                            ) : (
                              <span className="text-faint">—</span>
                            )}
                          </td>
                          <td className={`${tdCls} text-xs text-muted`}>{formatDate(v.created_at)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {has('estimates.prepare') && status !== 'archived' && (
              <form action={createEstimateAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="project_id" value={id} />
                <Field label={t.projects.estimateTitle} hint={t.projects.estimateTitleHint}>
                  <input id="est-title" name="title" required minLength={2} maxLength={160} className="ui-input" />
                </Field>
                <button type="submit" className={`${btnPrimary} sm:mb-6`}>
                  {t.projects.newEstimate}
                </button>
              </form>
            )}
          </Card>
        )}

        {seesClients && (
          <Card title={f.offers} className="mt-5">
            <div id="offres" className="scroll-mt-4">
              {offers.length === 0 ? <Empty>{f.noOffers}</Empty> : <ClientOffersList offers={offers} locale={locale} t={t} canWithdraw={has('citizens.offer')} show="request" />}
            </div>
          </Card>
        )}
      </>
    )
  }

  // ── المالية: الميزانية والمصاريف (صفحتها)، مبلغ العقد، الأقساط، والوثائق ──
  async function FinanceTab() {
    const [installments, documents, { data: phaseData }, budgetRows, { data: paymentData }] = await Promise.all([
      canSeeEstimates ? getInstallments(id) : Promise.resolve([]),
      canSeeDocuments ? getProjectDocuments({ project_id: id }) : Promise.resolve([]),
      sb().from('project_phases').select('code, name_ar, name_fr').order('sort'),
      has('budgets.read') ? getBudgetRows(id) : Promise.resolve([]),
      // المقبوض من الحريف (07/12/2026): يعمّر «المدفوع» و«كشف الدفعات» في فضاءه
      canSeeEstimates
        ? sb().from('client_payments').select('id, installment_id, amount, paid_on, method, reference, cancelled_at').eq('project_id', id).order('paid_on', { ascending: false }).order('created_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ])
    const payments = ((paymentData ?? []) as PaymentIn[]).map((r) => ({ ...r, amount: Number(r.amount) }))
    // «الميزانية والدفعات» كيما الماكيتة V3: المحيَّنة، الملتزَم به، والمدفوع — نفس أرقام صفحة الميزانية
    const hasBudget = budgetRows.some((r) => r.budget_id !== null)
    const money = budgetTotals(budgetRows)
    const phases = (phaseData ?? []) as Phase[]
    const contract = canSeeEstimates
      ? contractAmounts({ amount: project!.contract_amount === null ? null : Number(project!.contract_amount), mode: project!.contract_tax_mode as string, vatRate: Number(project!.contract_vat_rate) })
      : null
    // المبلغ تعمّر وحدو من العرض المقبول (30/11/2026): نقولو من وين جا، ما دام ما تبدّلش باليد
    const offerOfContract = project!.contract_offer as { ref: string; amount_ht: number | string } | null
    const fromOffer =
      offerOfContract && project!.contract_tax_mode === 'HT' && Math.round(Number(project!.contract_amount ?? 0) * 1000) === Math.round(Number(offerOfContract.amount_ht) * 1000)
        ? offerOfContract.ref
        : null
    // وثائق البطاقة: ما عُلّق على المشروع نفسه (العقد، ديفي الحريف…)، لا على مطلب شراء أو طلبية أو مصروف.
    // البلانات في خانة «الدراسة والكمّيات».
    const cardDocuments = documents.filter((d) => !d.request_id && !d.order_id && !d.expense_id && d.kind !== 'plan')
    const canPlanPayments = (has('projects.contract') || has('budgets.instalments')) && status !== 'archived'

    return (
      <>
        {has('budgets.read') && (
          <section id="file-budget" className="mb-5 rounded-2xl border border-line bg-surface px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-ink">{f.moneyTitle}</h2>
              {hasBudget && <BudgetAlert status={money} t={t} />}
            </div>
            {hasBudget ? (
              <>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted">{t.budget.initial}</dt>
                    <dd className="num mt-0.5 font-bold text-ink">
                      {formatMoney(money.initial, locale)}
                      <AmountWords amount={money.initial} locale={locale} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t.budget.current}</dt>
                    <dd className="num mt-0.5 font-bold text-ink">
                      {formatMoney(money.current, locale)}
                      <AmountWords amount={money.current} locale={locale} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t.budget.committed}</dt>
                    <dd className="num mt-0.5 font-bold text-ink">
                      {formatMoney(money.committed, locale)}
                      <AmountWords amount={money.committed} locale={locale} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t.budget.paid}</dt>
                    <dd className="num mt-0.5 font-bold text-ink">
                      {formatMoney(money.paid, locale)}
                      <AmountWords amount={money.paid} locale={locale} />
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <BudgetBar status={money} />
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">{t.budget.notAdopted}</p>
            )}
            <p className="mt-3 text-xs text-muted">{f.budgetHint}</p>
            <Link href={`${here}/budget`} className={`${btnPrimary} mt-2`}>
              {t.projects.budgetLink}
            </Link>
          </section>
        )}

        {canSeeEstimates && (
          <>
            <ContractCard
              contract={contract}
              vatRate={Number(project!.contract_vat_rate)}
              signedOn={project!.contract_signed_on as string | null}
              contractRef={project!.contract_ref as string | null}
              fromOffer={fromOffer}
              editHref={canManage ? `${here}/modifier` : null}
              locale={locale}
              t={t}
            />
            <InstallmentsCard projectId={id} rows={installments} contractTtc={contract?.ttc ?? null} phases={phases} canManage={canPlanPayments} locale={locale} t={t} />
            <ClientPaymentsCard
              projectId={id}
              installments={installments.map((r, i) => ({ id: r.id, label: r.label, amount: r.amount, due_date: r.due_date, phase_code: r.phase_code, sort: i }))}
              payments={payments}
              contractTtc={contract?.ttc ?? null}
              canManage={canPlanPayments}
              locale={locale}
              t={t}
            />
          </>
        )}

        {canSeeDocuments && (
          <Card title={t.projects.documents} hint={t.projects.documentsHint} className="mt-5">
            <div id="documents" className="scroll-mt-4">
              <ProjectDocuments docs={cardDocuments} locale={locale} t={t} canAdd={has('purchases.read') && status !== 'archived'} projectId={id} back={`${here}?tab=finance#documents`} kinds={PROJECT_CARD_DOCUMENTS} idPrefix="cdoc" />
            </div>
          </Card>
        )}

      </>
    )
  }

  // ── الحظيرة والتسليم: المراحل، التقارير اليومية، الشراءات، والاستلام ──
  async function ChantierTab() {
    const [{ data: phaseData }, { data: progressData }, { data: requestData }, lots, staff, { data: reportData }] = await Promise.all([
      sb().from('project_phases').select('code, name_ar, name_fr').order('sort'),
      sb().from('project_phase_progress').select('phase_code, planned_date, actual_date, responsible_id, progress, note').eq('project_id', id),
      has('purchases.read')
        ? sb().from('purchase_requests').select('id, ref, reason, status, estimated_amount, created_at').eq('project_id', id).order('created_at', { ascending: false }).limit(50)
        : Promise.resolve({ data: [] }),
      has('purchases.read') ? getLots() : Promise.resolve([]),
      getActiveStaff(),
      siteAccess ? sb().from('site_reports').select('ref, report_date, status').eq('project_id', id).order('report_date', { ascending: false }).limit(7) : Promise.resolve({ data: [] }),
    ])
    const phases = (phaseData ?? []) as Phase[]
    const progress = (progressData ?? []) as PhaseProgress[]
    const requests = (requestData ?? []) as RequestLine[]
    const reports = (reportData ?? []) as ReportLine[]
    const reception = progress.find((p) => p.phase_code === 'reception')
    // المسؤول التقني الحالي يبقى في القائمة ولو أُوقف حسابه
    const lead = staff.some((u) => u.id === project!.technical_lead_id) ? staff : [...staff, { id: project!.technical_lead_id as string, full_name: '—' }]
    const site = `/${locale}/admin/chantiers/${id}`

    return (
      <>
        {siteAccess && (
          <Card title={f.reports}>
            <div id="file-reports">
              {reports.length === 0 ? (
                <Empty>{status === 'active' || step.stage === 'livre' ? f.noReports : f.reportsLater}</Empty>
              ) : (
                <ul className="grid gap-2">
                  {reports.map((r) => (
                    <li key={r.report_date}>
                      <Link href={`${site}/rapport/${r.report_date}${r.status === 'draft' ? '' : '?step=envoi'}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 transition hover:border-brand">
                        <span className="num text-sm font-semibold">{formatDate(r.report_date)}</span>
                        <Pill tone={REPORT_TONE[r.status] ?? 'gray'}>{(t.chantier.reportStatus as Record<string, string>)[r.status] ?? r.status}</Pill>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {status !== 'archived' && (
                <Link href={site} className={`${btnGhost} mt-3`}>
                  {f.allReports}
                </Link>
              )}
            </div>
          </Card>
        )}

        <ProjectPhases locale={locale} t={t} projectId={id} phases={phases} rows={progress} staff={lead} canManage={has('projects.phases')} />

        <Card title={f.delivery} className="mt-5">
          <div id="file-delivery">
            {step.stage === 'livre' ? (
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
                <FileStagePill stage="livre" t={t} /> {f.delivered}
              </p>
            ) : (
              <p className="mb-3 text-sm text-muted">{f.deliveryHow}</p>
            )}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">{f.deliveryPlanned}</dt>
                <dd className="num font-semibold">{reception?.planned_date ? formatDate(reception.planned_date) : '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{f.deliveryActual}</dt>
                <dd className="num font-semibold">{reception?.actual_date ? formatDate(reception.actual_date) : '—'}</dd>
              </div>
            </dl>
          </div>
        </Card>

        {has('purchases.read') && (
          <div id="achats" className="scroll-mt-4">
            <ProjectPurchases locale={locale} t={t} projectId={id} requests={requests} lots={lots} canCreate={has('purchases.request') && status !== 'archived'} />
          </div>
        )}
      </>
    )
  }
}
