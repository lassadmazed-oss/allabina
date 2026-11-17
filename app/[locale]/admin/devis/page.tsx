import Link from 'next/link'
import { EstimateStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, inputCls, tdCls, thCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { ESTIMATE_STATUSES } from '@/lib/estimate-rules'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { safeSearch } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).estimates.title }
}

type Row = {
  id: string
  ref: string
  title: string
  version_no: number
  status: string
  tax_mode: string
  total: number | null
  created_at: string
  project_id: string
  project_ref: string
  project_name: string
}

/** كلّ إصدارات الديفيات — ومنها ما ينتظر المصادقة */
export default async function EstimatesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'estimates.read')
  const base = `/${locale}/admin`

  const q = safeSearch(sp.q ?? '')
  const status = sp.status && (ESTIMATE_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('estimate_version_overview')
    .select('id, ref, title, version_no, status, tax_mode, total, created_at, project_id, project_ref, project_name')
  if (q) query = query.or(`ref.ilike.%${q}%,title.ilike.%${q}%,project_name.ilike.%${q}%,project_ref.ilike.%${q}%`)
  if (status) query = query.eq('status', status)
  else query = query.neq('status', 'archived')

  const { data } = await query.order('created_at', { ascending: false }).limit(200)
  const rows = (data ?? []) as Row[]

  return (
    <>
      <PageHeader title={t.estimates.title} lede={t.estimates.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-[1fr_14rem_auto]">
          <input id="f-q" name="q" defaultValue={q} placeholder={t.common.search} className={inputCls} />
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className={inputCls}>
            <option value="">{t.estimates.anyStatus}</option>
            {ESTIMATE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.estimates.status[s]}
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
          <Empty>{t.estimates.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.estimates.ref}</th>
                  <th className={thCls}>{t.projects.estimateTitle}</th>
                  <th className={thCls}>{t.estimates.project}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{t.estimates.grandTotal}</th>
                  <th className={thCls}>{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.id}>
                    <td className={tdCls}>
                      <Link href={`${base}/devis/${v.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(`${v.ref} · v${v.version_no}`)}
                      </Link>
                    </td>
                    <td className={tdCls}>{v.title}</td>
                    <td className={tdCls}>
                      <Link href={`${base}/projets/${v.project_id}`} className="text-brand underline-offset-4 hover:underline">
                        {v.project_name}
                      </Link>
                      <span className="block text-xs text-faint">{ltr(v.project_ref)}</span>
                    </td>
                    <td className={tdCls}>
                      <EstimateStatusPill status={v.status} t={t} />
                    </td>
                    <td className={`${tdCls} num`}>
                      {formatMoney(Number(v.total ?? 0), locale)}{' '}
                      <span dir="ltr" className="text-xs text-muted">
                        {v.tax_mode}
                      </span>
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(v.created_at)}</td>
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
