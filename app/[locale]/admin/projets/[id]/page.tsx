import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ProjectDocuments } from '@/components/gestion'
import MetresCard from '@/components/MetresCard'
import { ContractCard, InstallmentsCard, ProjectFacts } from '@/components/ProjectCard'
import { ProjectPhases, ProjectPurchases, type Phase, type PhaseProgress, type RequestLine } from '@/components/ProjectTracking'
import { EstimateStatusPill, ProjectStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, btnGhost, btnPrimary, inputCls, tdCls } from '@/components/ui'
import { createEstimateAction } from '@/lib/actions/estimates'
import { setProjectStatusAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, toLocale } from '@/lib/i18n'
import { PROJECT_CARD_DOCUMENTS, contractAmounts } from '@/lib/project-card'
import { getActiveStaff, getInstallments, getProjectClient } from '@/lib/project-queries'
import { getSiteAccess } from '@/lib/site-queries'
import { sb } from '@/lib/supabase'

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

/**
 * صفحة المشروع = بطاقته (24/11/2026): ما هو، لمن، أين ومتى؛ ثمّ عقده وأقساطه ووثائقه، ثمّ متابعته
 * وشراءاته وديفياته. التعديل في شاشته («عدّل البطاقة»)، لا في هذه الصفحة.
 */
export default async function ProjectPage({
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
  const session = await requireStaff(locale, 'projects.read')
  const has = (p: string) => session.permissions.has(p)
  if (!isUuid(id)) notFound()

  const base = `/${locale}/admin/projets`
  // بطاقة المشروع مفصّلة (25/11/2026): البطاقة، العقد، الحالة، والمراحل — كلٌّ بعلامته
  const canManage = has('projects.file')
  // الديفيات ومبالغها — ومعها مبلغ العقد وأقساطه — لمن يحقّ له الاطّلاع عليها وحده
  const canSeeEstimates = has('estimates.read')
  // وثائق المشروع تُفتح بصلاحية الشراءات أو الميزانية (app/api/files)
  const canSeeDocuments = has('purchases.read') || has('budgets.read')

  // السرعة (25/11/2026): كلّ ما يلزمو المعرّف برك مع بعضو، والحريف (يلزمو اسم المشروع ورقمو) كيف يوصل المشروع
  const projectRead = Promise.resolve(
    sb()
      .from('projects')
      .select('*, project_types(name_ar, name_fr), governorates(name_ar, name_fr), finishing_levels(name_ar, name_fr), construction_methods(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name)')
      .eq('id', id)
      .maybeSingle()
  )
  const [{ data: project }, { data: estimateData }, { data: phaseData }, { data: progressData }, { data: requestData }, lots, staff, client, installments, documents, siteAccess] = await Promise.all([
    projectRead,
    canSeeEstimates
      ? sb()
          .from('estimate_version_overview')
          .select('id, estimate_id, ref, title, version_no, status, total, tax_mode, created_at')
          .eq('project_id', id)
          .order('ref', { ascending: false })
          .order('version_no', { ascending: false })
      : Promise.resolve({ data: [] }),
    sb().from('project_phases').select('code, name_ar, name_fr').order('sort'),
    sb().from('project_phase_progress').select('phase_code, planned_date, actual_date, responsible_id, progress, note').eq('project_id', id),
    has('purchases.read')
      ? sb().from('purchase_requests').select('id, ref, reason, status, estimated_amount, created_at').eq('project_id', id).order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
    getLots(),
    getActiveStaff(),
    projectRead.then(({ data: p }) =>
      p ? getProjectClient({ id, client_name: p.client_name as string | null, client_phone: p.client_phone as string | null }, has('citizens.read')) : null
    ),
    canSeeEstimates ? getInstallments(id) : Promise.resolve([]),
    canSeeDocuments ? getProjectDocuments({ project_id: id }) : Promise.resolve([]),
    getSiteAccess(session, id),
  ])
  if (!project) notFound()
  const phases = (phaseData ?? []) as Phase[]
  const progress = (progressData ?? []) as PhaseProgress[]
  const requests = (requestData ?? []) as RequestLine[]

  const versions = (estimateData ?? []) as VersionLine[]
  const status = project.status as string
  // المسؤول التقني الحالي يبقى في القائمة ولو أُوقف حسابه
  const lead = staff.some((u) => u.id === project.technical_lead_id) ? staff : [...staff, { id: project.technical_lead_id as string, full_name: '—' }]

  const contract = canSeeEstimates
    ? contractAmounts({ amount: project.contract_amount === null ? null : Number(project.contract_amount), mode: project.contract_tax_mode as string, vatRate: Number(project.contract_vat_rate) })
    : null
  // وثائق البطاقة: ما عُلّق على المشروع نفسه (العقد، ديفي الحريف…)، لا على مطلب شراء أو طلبية أو مصروف.
  // البلانات في بطاقتها أسفل الصفحة («من البلان إلى الديفي»).
  const cardDocuments = documents.filter((d) => !d.request_id && !d.order_id && !d.expense_id && d.kind !== 'plan')
  const canPlanPayments = (has('projects.contract') || has('budgets.instalments')) && status !== 'archived'
  const area = project.built_area_m2 === null ? null : Number(project.built_area_m2)

  return (
    <>
      <PageHeader title={project.name} lede={`${project.ref} · ${t.projects.createdAt}: ${formatDate(project.created_at)}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ProjectStatusPill status={status} t={t} />
        {has('projects.status') && (
          <form action={setProjectStatusAction} className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:flex-nowrap">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <select id="prj-status" name="to" defaultValue={status} aria-label={t.common.status} className={`${inputCls} w-44`}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t.projects.status[s]}
                </option>
              ))}
            </select>
            <button type="submit" className={btnGhost}>
              {t.projects.setStatus}
            </button>
          </form>
        )}
        <div id="project-links" className="ms-auto flex flex-wrap items-center gap-2">
          {canManage && (
            <Link href={`${base}/${id}/modifier`} className={btnGhost}>
              {t.projects.editCard}
            </Link>
          )}
          {siteAccess && status !== 'archived' && (
            <Link href={`/${locale}/admin/chantiers/${id}`} className={btnGhost}>
              {t.projects.siteLink}
            </Link>
          )}
          {has('budgets.read') && (
            <Link href={`${base}/${id}/budget`} className={btnPrimary}>
              {t.projects.budgetLink}
            </Link>
          )}
        </div>
      </div>

      <ProjectFacts
        project={{
          address: project.address as string | null,
          built_area_m2: area,
          floors: project.floors as number | null,
          dwellings: project.dwellings as number | null,
          land_reference: project.land_reference as string | null,
          planned_start: project.planned_start as string | null,
          planned_end: project.planned_end as string | null,
          notes: project.notes as string | null,
          work_scope: project.work_scope as string[] | null,
          budget_amount: project.budget_amount === null ? null : Number(project.budget_amount),
          linear_meters: project.linear_meters === null ? null : Number(project.linear_meters),
          space_kind: project.space_kind as string | null,
          rooms: project.rooms as number | null,
          bathrooms: project.bathrooms as number | null,
        }}
        type={project.project_types as unknown as Named | null}
        governorate={project.governorates as unknown as Named | null}
        level={project.finishing_levels as unknown as Named | null}
        method={project.construction_methods as unknown as Named | null}
        lead={(project.lead as unknown as { full_name: string } | null)?.full_name ?? '—'}
        client={client}
        locale={locale}
        t={t}
      />

      {canSeeEstimates && (
        <>
          <ContractCard
            contract={contract}
            vatRate={Number(project.contract_vat_rate)}
            signedOn={project.contract_signed_on as string | null}
            contractRef={project.contract_ref as string | null}
            editHref={canManage ? `${base}/${id}/modifier` : null}
            locale={locale}
            t={t}
          />
          <InstallmentsCard projectId={id} rows={installments} contractTtc={contract?.ttc ?? null} phases={phases} canManage={canPlanPayments} locale={locale} t={t} />
        </>
      )}

      {canSeeDocuments && (
        <Card title={t.projects.documents} hint={t.projects.documentsHint} className="mt-5">
          <div id="documents" className="scroll-mt-4">
            <ProjectDocuments docs={cardDocuments} locale={locale} t={t} canAdd={has('purchases.read') && status !== 'archived'} projectId={id} back={`${base}/${id}#documents`} kinds={PROJECT_CARD_DOCUMENTS} idPrefix="cdoc" />
          </div>
        </Card>
      )}

      <ProjectPhases locale={locale} t={t} projectId={id} phases={phases} rows={progress} staff={lead} canManage={has('projects.phases')} />

      {has('purchases.read') && (
        <ProjectPurchases locale={locale} t={t} projectId={id} requests={requests} lots={lots} canCreate={has('purchases.request') && status !== 'archived'} />
      )}

      {canSeeEstimates && (
        <Card title={t.projects.estimates} className="mt-5">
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

      {/* من البلان إلى الديفي (20/11/2026): بلانات المشروع وميترياته */}
      {canSeeEstimates && (
        <MetresCard
          projectId={id}
          locale={locale}
          t={t}
          canManage={has('estimates.metre') && status !== 'archived'}
          canUpload={has('estimates.metre') && has('purchases.read') && status !== 'archived'}
        />
      )}
    </>
  )
}
