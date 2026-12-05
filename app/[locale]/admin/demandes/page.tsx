import Link from 'next/link'
import { HousingStatusPill } from '@/components/status'
import { Card, Empty, Flash, PageHeader, btnGhost, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { REQUEST_STATUSES } from '@/lib/citizens'
import { formatDate, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { workLabel } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).requests.title }
}

type Row = {
  id: string
  ref: string
  housing_type: string
  status: string
  created_at: string
  citizens: { id: string; full_name: string; ref: string } | null
  governorates: { name_ar: string; name_fr: string } | null
  assignee: { full_name: string } | null
}

/** مطالب السكن (§9) — دراستها والقرار فيها */
export default async function HousingRequestsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'citizens.read')
  const base = `/${locale}/admin`
  const status = sp.status && (REQUEST_STATUSES as readonly string[]).includes(sp.status) ? sp.status : ''

  let query = sb()
    .from('housing_requests')
    .select('id, ref, housing_type, work_kind, linear_meters, space_kind, status, created_at, citizens(id, full_name, ref), governorates(name_ar, name_fr), assignee:users!housing_requests_assigned_to_fkey(full_name)')
    // السلّة (29/11/2026): المطلب المحذوف ما يبانش هنا
    .is('deleted_at', null)
  if (status) query = query.eq('status', status)

  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as unknown as Row[]

  return (
    <>
      <PageHeader
        title={t.requests.title}
        lede={t.requests.lede}
        action={
          // «احجز استشارة» (05/12/2026): طلبات الاستشارة من نتيجة الحاسبة، لنفس اللي يتبعو المطالب
          session.permissions.has('citizens.requests') ? (
            <Link id="requests-consultations" href={`${base}/consultations`} className={btnGhost}>
              {t.consultAdmin.link}
            </Link>
          ) : undefined
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 @md:grid-cols-[16rem_auto] sm:justify-start">
          <select id="f-status" name="status" defaultValue={status} aria-label={t.common.status} className="ui-input">
            <option value="">{t.requests.anyStatus}</option>
            {REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.requests.status[s]}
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
          <Empty>{t.requests.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.requests.ref}</th>
                  <th className="ui-th">{t.requests.citizen}</th>
                  <th className="ui-th">{t.requests.housingType}</th>
                  <th className="ui-th">{t.requests.governorate}</th>
                  <th className="ui-th">{t.requests.assignedTo}</th>
                  <th className="ui-th">{t.common.status}</th>
                  <th className="ui-th">{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="ui-td">
                      <Link href={`${base}/demandes/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(r.ref)}
                      </Link>
                    </td>
                    <td className="ui-td">
                      {r.citizens ? (
                        <Link href={`${base}/citoyens/${r.citizens.id}`} className="text-brand underline-offset-4 hover:underline">
                          {r.citizens.full_name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={`${tdCls} text-muted`}>{workLabel(r, t)}</td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, r.governorates)}</td>
                    <td className={`${tdCls} text-muted`}>{r.assignee?.full_name ?? '—'}</td>
                    <td className="ui-td">
                      <HousingStatusPill status={r.status} t={t} />
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(r.created_at)}</td>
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
