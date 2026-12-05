import Link from 'next/link'
import { FileStagePill, NextActionLine } from '@/components/ProjectFile'
import { ProjectStatusPill } from '@/components/status'
import Icon from '@/components/Icon'
import { Card, Empty, Flash, PageHeader, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { FILE_STAGES, withContractPriced } from '@/lib/project-file'
import { getFileSteps } from '@/lib/project-file-queries'
import { safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.title }
}

type Named = { name_ar: string; name_fr: string }
type Row = {
  id: string
  ref: string
  name: string
  client_name: string | null
  built_area_m2: number | null
  status: string
  created_at: string
  contract_signed_on: string | null
  contract_amount: number | string | null
  project_types: Named | null
  governorates: Named | null
  lead: { full_name: string } | null
}

export default async function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; etape?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.file')
  // «احذف» (السلّة، 30/11/2026): لمن عندو projects.delete، وموش للمشروع «جارٍ»
  const canDelete = session.permissions.has('projects.delete')
  const base = `/${locale}/admin/projets`

  const q = safeSearch(sp.q ?? '')
  const status = sp.status && (PROJECT_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''
  // ملفّ المشروع الواحد (26/11/2026): وين وصل كلّ مشروع وشنوّة الجاي
  const stage = sp.etape && (FILE_STAGES as readonly string[]).includes(sp.etape) ? sp.etape : ''

  let query = sb()
    .from('projects')
    .select(
      'id, ref, name, client_name, built_area_m2, status, created_at, contract_signed_on, contract_amount, project_types(name_ar, name_fr), governorates(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name)'
    )
  // اللي في السلّة ما يظهرش هنا («المحذوفات»)
  query = query.is('deleted_at', null)
  if (q) query = query.or(`name.ilike.%${q}%,ref.ilike.%${q}%,client_name.ilike.%${q}%`)
  if (status) query = query.eq('status', status)
  else query = query.neq('status', 'archived')

  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  const all = (data ?? []) as unknown as Row[]
  const steps = await getFileSteps(all.map(withContractPriced))
  const rows = stage ? all.filter((p) => steps.get(p.id)?.stage === stage) : all

  return (
    <>
      <PageHeader
        title={t.projects.title}
        lede={t.projects.lede}
        action={
          canManage ? (
            <Link href={`${base}/nouveau`} className={btnPrimary}>
              {t.projects.new}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 @lg:grid-cols-[1fr_14rem_14rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.projects.searchPlaceholder} className="ui-input" />
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className="ui-input">
            <option value="">{t.projects.anyStatus}</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.projects.status[s]}
              </option>
            ))}
          </select>
          <select id="f-stage" name="etape" defaultValue={stage} aria-label={t.projectFile.stage} className="ui-input">
            <option value="">{t.projectFile.anyStage}</option>
            {FILE_STAGES.map((s) => (
              <option key={s} value={s}>
                {t.projectFile.stages[s]}
              </option>
            ))}
          </select>
          <button type="submit" className={btnGhost}>
            {t.common.filter}
          </button>
        </form>
      </Card>

      {/* قائمة الملفات كيما النموذج V3 (02/12/2026): المرجع، المرحلة والخطوة الجاية في نفس السطر، وزرّ «افتح الملف» */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <h2 className="text-lg font-extrabold text-ink">{t.admin3.files.list}</h2>
          <span className="num rounded-full bg-brand-soft px-2.5 py-0.5 text-sm font-bold text-brand">{formatNumber(rows.length)}</span>
        </div>
        {rows.length === 0 ? (
          <div className="px-4 pb-5">
            <Empty>{t.projects.empty}</Empty>
          </div>
        ) : (
          <ul id="projects-list">
            {rows.map((p) => {
              const step = steps.get(p.id)
              const facts = [nameOf(locale, p.project_types), nameOf(locale, p.governorates)].filter((x) => x && x !== '—')
              return (
                <li key={p.id} data-project={p.ref} className="grid gap-3 border-t border-line px-4 py-3.5 @3xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] @3xl:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                      <Icon name="file" className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <Link href={`${base}/${p.id}`} className="font-bold text-ink underline-offset-4 hover:text-brand hover:underline">
                        {p.name}
                      </Link>
                      {/* الحريف تحت اسم المشروع، متى لم يكن الاسمُ اسمَه */}
                      {p.client_name && !p.name.includes(p.client_name) && <span className="block text-sm text-muted">{p.client_name}</span>}
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span className="num rounded bg-brand-soft px-1.5 py-0.5 font-bold text-ink-soft">{ltr(p.ref)}</span>
                        {facts.map((x) => (
                          <span key={x}>{x}</span>
                        ))}
                        {p.built_area_m2 !== null && (
                          <span className="num">
                            {formatNumber(Number(p.built_area_m2), Number.isInteger(Number(p.built_area_m2)) ? 0 : 2)} {t.projects.squareMeters}
                          </span>
                        )}
                        <ProjectStatusPill status={p.status} t={t} />
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {t.projects.lead}: {p.lead?.full_name ?? '—'} · {t.projects.createdAt} <span className="num">{formatDate(p.created_at)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-start gap-2.5 @3xl:block">
                    {step && <FileStagePill stage={step.stage} t={t} />}
                    <div className="min-w-0 @3xl:mt-1.5">{step && <NextActionLine step={step} t={t} compact />}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 @3xl:justify-end">
                    <Link href={`${base}/${p.id}`} className={`${btnGhost} ${btnSmall}`}>
                      {t.admin3.files.openFile}
                    </Link>
                    {canDelete && p.status !== 'active' && (
                      <Link href={`${base}/${p.id}/supprimer`} className="text-xs whitespace-nowrap text-bad underline underline-offset-4 hover:text-ink" aria-label={`${t.trash.deleteProject} ${p.ref}`}>
                        {t.trash.deleteShort}
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
