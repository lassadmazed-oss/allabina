import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import MetresCard from '@/components/MetresCard'
import ProjectForm from '@/components/ProjectForm'
import { ProjectPhases, ProjectPurchases, type Phase, type PhaseProgress, type RequestLine } from '@/components/ProjectTracking'
import { EstimateStatusPill, ProjectStatusPill } from '@/components/status'
import { Card, Empty, Field, Flash, PageHeader, btnGhost, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { createEstimateAction } from '@/lib/actions/estimates'
import { setProjectStatusAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { getLots } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getActiveStaff, getFinishingLevels, getProjectTypes } from '@/lib/project-queries'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

// عنوان القسم، لا اسم المشروع: العنوان يُحسب قبل فحص الصلاحية
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.title }
}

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
  const canManage = has('projects.manage')
  // الديفيات ومبالغها لمن يحقّ له الاطّلاع عليها وحده
  const canSeeEstimates = has('estimates.read')

  const [{ data: project }, types, levels, governorates, staff, { data: estimateData }, { data: phaseData }, { data: progressData }, { data: requestData }, lots] = await Promise.all([
    sb().from('projects').select('*').eq('id', id).maybeSingle(),
    getProjectTypes(),
    getFinishingLevels(),
    getGovernorates(),
    getActiveStaff(),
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
  ])
  if (!project) notFound()
  const phases = (phaseData ?? []) as Phase[]
  const progress = (progressData ?? []) as PhaseProgress[]
  const requests = (requestData ?? []) as RequestLine[]

  const versions = (estimateData ?? []) as VersionLine[]
  const status = project.status as string
  // المسؤول التقني الحالي يبقى في القائمة ولو أُوقف حسابه
  const lead = staff.some((u) => u.id === project.technical_lead_id)
    ? staff
    : [...staff, { id: project.technical_lead_id as string, full_name: '—' }]

  return (
    <>
      <PageHeader
        title={project.name}
        lede={`${project.ref} · ${t.projects.createdAt}: ${formatDate(project.created_at)}`}
        action={
          <Link href={base} className={btnGhost}>
            {t.common.back}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ProjectStatusPill status={status} t={t} />
        <span className="num text-sm text-muted">
          {formatNumber(Number(project.built_area_m2), Number.isInteger(Number(project.built_area_m2)) ? 0 : 2)} {t.projects.squareMeters}
        </span>
        {has('budgets.read') && (
          <Link href={`${base}/${id}/budget`} className={`${btnPrimary} ms-auto`}>
            {t.projects.budgetLink}
          </Link>
        )}
        {canManage && (
          <form action={setProjectStatusAction} className="flex flex-wrap items-center gap-2">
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
      </div>

      <Card title={t.projects.identity}>
        <ProjectForm
          locale={locale}
          t={t}
          types={types}
          levels={levels}
          methods={await getConstructionMethods(false)}
          governorates={governorates}
          staff={lead}
          values={{ ...project, built_area_m2: Number(project.built_area_m2) }}
          readOnly={!canManage}
        />
      </Card>

      <ProjectPhases locale={locale} t={t} projectId={id} phases={phases} rows={progress} staff={lead} canManage={canManage} />

      {has('purchases.read') && (
        <ProjectPurchases locale={locale} t={t} projectId={id} requests={requests} lots={lots} canCreate={has('purchases.manage') && status !== 'archived'} />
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
                    <th className={thCls}>{t.estimates.ref}</th>
                    <th className={thCls}>{t.projects.estimateTitle}</th>
                    <th className={thCls}>{t.estimates.version}</th>
                    <th className={thCls}>{t.common.status}</th>
                    <th className={thCls}>{t.estimates.grandTotal}</th>
                    <th className={thCls}>{t.common.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((v, i) => {
                    // مرجع الديفي وعنوانه مرّة واحدة، فوق إصداراته
                    const first = i === 0 || versions[i - 1].estimate_id !== v.estimate_id
                    return (
                      <tr key={v.id} className={v.status === 'archived' ? 'text-muted' : ''}>
                        <td className={`${tdCls} text-xs text-muted`}>{first ? ltr(v.ref) : ''}</td>
                        <td className={tdCls}>{first ? v.title : ''}</td>
                        <td className={tdCls}>
                          <Link href={`/${locale}/admin/devis/${v.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                            {ltr(`v${v.version_no}`)}
                          </Link>
                        </td>
                        <td className={tdCls}>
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

          {has('estimates.manage') && status !== 'archived' && (
            <form action={createEstimateAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={id} />
              <Field label={t.projects.estimateTitle} hint={t.projects.estimateTitleHint}>
                <input id="est-title" name="title" required minLength={2} maxLength={160} className={inputCls} />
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
          canManage={has('estimates.manage') && status !== 'archived'}
          canUpload={has('estimates.manage') && has('purchases.read') && status !== 'archived'}
        />
      )}
    </>
  )
}
