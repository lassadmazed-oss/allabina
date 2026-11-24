import Link from 'next/link'
import { ProjectStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { PROJECT_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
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
  project_types: Named | null
  governorates: Named | null
  lead: { full_name: string } | null
}

export default async function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.manage')
  const base = `/${locale}/admin/projets`

  const q = safeSearch(sp.q ?? '')
  const status = sp.status && (PROJECT_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('projects')
    .select(
      'id, ref, name, client_name, built_area_m2, status, created_at, project_types(name_ar, name_fr), governorates(name_ar, name_fr), lead:users!projects_technical_lead_id_fkey(full_name)'
    )
  if (q) query = query.or(`name.ilike.%${q}%,ref.ilike.%${q}%,client_name.ilike.%${q}%`)
  if (status) query = query.eq('status', status)
  else query = query.neq('status', 'archived')

  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  const rows = (data ?? []) as unknown as Row[]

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
        <form className="grid gap-3 @lg:grid-cols-[1fr_14rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.projects.searchPlaceholder} className={inputCls} />
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className={inputCls}>
            <option value="">{t.projects.anyStatus}</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.projects.status[s]}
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
                  <th className={thCls}>{t.projects.ref}</th>
                  <th className={thCls}>{t.projects.name}</th>
                  <th className={thCls}>{t.projects.type}</th>
                  <th className={thCls}>{t.projects.governorate}</th>
                  <th className={thCls}>{t.projects.area}</th>
                  <th className={thCls}>{t.projects.lead}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.projects.createdAt}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(p.ref)}</td>
                    <td className={tdCls}>
                      <Link href={`${base}/${p.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {p.name}
                      </Link>
                      {/* الحريف تحت اسم المشروع، متى لم يكن الاسمُ اسمَه */}
                      {p.client_name && !p.name.includes(p.client_name) && <span className="block text-xs text-muted">{p.client_name}</span>}
                    </td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, p.project_types)}</td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, p.governorates)}</td>
                    <td className={`${tdCls} num`}>
                      {p.built_area_m2 === null ? <span className="text-faint">—</span> : <>{formatNumber(Number(p.built_area_m2), Number.isInteger(Number(p.built_area_m2)) ? 0 : 2)} {t.projects.squareMeters}</>}
                    </td>
                    <td className={`${tdCls} text-muted`}>{p.lead?.full_name ?? '—'}</td>
                    <td className={tdCls}>
                      <ProjectStatusPill status={p.status} t={t} />
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(p.created_at)}</td>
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
