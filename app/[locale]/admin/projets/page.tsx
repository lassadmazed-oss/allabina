import Link from 'next/link'
import { FileStagePill, NextActionLine } from '@/components/ProjectFile'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, btnPrimary, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { FILE_STAGES } from '@/lib/project-file'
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
      'id, ref, name, client_name, built_area_m2, status, created_at, contract_signed_on, project_types(name_ar, name_fr), governorates(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name)'
    )
  // اللي في السلّة ما يظهرش هنا («المحذوفات»)
  query = query.is('deleted_at', null)
  if (q) query = query.or(`name.ilike.%${q}%,ref.ilike.%${q}%,client_name.ilike.%${q}%`)
  if (status) query = query.eq('status', status)
  else query = query.neq('status', 'archived')

  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  const all = (data ?? []) as unknown as Row[]
  const steps = await getFileSteps(all)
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

      <Card>
        {rows.length === 0 ? (
          <Empty>{t.projects.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.projects.ref}</th>
                  <th className="ui-th">{t.projects.name}</th>
                  <th className="ui-th">{t.projectFile.stage}</th>
                  <th className="ui-th">{t.projectFile.next}</th>
                  <th className="ui-th">{t.projects.type}</th>
                  <th className="ui-th">{t.projects.governorate}</th>
                  <th className="ui-th">{t.projects.area}</th>
                  <th className="ui-th">{t.projects.lead}</th>
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.projects.createdAt}</th>
                  {canDelete && <th className="ui-th" aria-label={t.trash.deleteProject} />}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(p.ref)}</td>
                    <td className="ui-td">
                      <Link href={`${base}/${p.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {p.name}
                      </Link>
                      {/* الحريف تحت اسم المشروع، متى لم يكن الاسمُ اسمَه */}
                      {p.client_name && !p.name.includes(p.client_name) && <span className="block text-xs text-muted">{p.client_name}</span>}
                    </td>
                    <td className="ui-td">{steps.get(p.id) && <FileStagePill stage={steps.get(p.id)!.stage} t={t} />}</td>
                    <td className={`${tdCls} min-w-56`}>{steps.get(p.id) && <NextActionLine step={steps.get(p.id)!} t={t} compact />}</td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, p.project_types)}</td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, p.governorates)}</td>
                    <td className={`${tdCls} num`}>
                      {p.built_area_m2 === null ? <span className="text-faint">—</span> : <>{formatNumber(Number(p.built_area_m2), Number.isInteger(Number(p.built_area_m2)) ? 0 : 2)} {t.projects.squareMeters}</>}
                    </td>
                    <td className={`${tdCls} text-muted`}>{p.lead?.full_name ?? '—'}</td>
                    <td className="ui-td">
                      <ProjectStatusPill status={p.status} t={t} />
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(p.created_at)}</td>
                    {canDelete && (
                      <td className="ui-td">
                        {p.status !== 'active' && (
                          <Link href={`${base}/${p.id}/supprimer`} className="text-xs whitespace-nowrap text-bad underline underline-offset-4 hover:text-ink" aria-label={`${t.trash.deleteProject} ${p.ref}`}>
                            {t.trash.deleteShort}
                          </Link>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
