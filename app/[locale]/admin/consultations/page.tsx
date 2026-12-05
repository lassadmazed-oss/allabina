import Link from 'next/link'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { CONSULT_STATUSES, CONSULT_TONE, isConsultStage, isConsultStart, isConsultStatus } from '@/lib/consultation'
import { formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).consultAdmin.title }
}

type Row = { id: string; full_name: string; phone: string; project_stage: string; start_when: string; status: string; created_at: string }

/**
 * «احجز استشارة» (05/12/2026): اللي حجزو من نتيجة الحاسبة، الجديد الأوّل. للّي يتبعو المطالب (citizens.requests).
 * كلّ طلب شاشتو (الإشعار يحلّها هي)؛ هنا القائمة والفرز بالحالة برك. حتّى طلب ما يتمحى.
 */
export default async function ConsultationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ status?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.consultAdmin
  await requireStaff(locale, 'citizens.requests')
  const base = `/${locale}/admin/consultations`
  const status = sp.status && isConsultStatus(sp.status) ? sp.status : ''

  let query = sb().from('consultation_requests').select('id, full_name, phone, project_stage, start_when, status, created_at')
  if (status) query = query.eq('status', status)
  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as Row[]

  return (
    <>
      <PageHeader title={c.title} lede={c.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card className="mb-4">
        <form className="grid gap-3 @md:grid-cols-[16rem_auto] sm:justify-start">
          <select id="consult-status-filter" name="status" defaultValue={status} aria-label={c.status} className="ui-input">
            <option value="">{c.filterAll}</option>
            {CONSULT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {c.statuses[s]}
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
          <Empty>{c.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="consult-list">
              <thead>
                <tr>
                  <th className="ui-th">{c.name}</th>
                  <th className="ui-th">{c.phone}</th>
                  <th className="ui-th">{c.stage}</th>
                  <th className="ui-th">{c.start}</th>
                  <th className="ui-th">{c.status}</th>
                  <th className="ui-th">{c.when}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="ui-td">
                      <Link href={`${base}/${r.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {r.full_name}
                      </Link>
                    </td>
                    <td className="ui-td">
                      <span dir="ltr" className="num whitespace-nowrap">
                        {displayPhone(r.phone)}
                      </span>
                    </td>
                    <td className={`${tdCls} text-muted`}>{isConsultStage(r.project_stage) ? t.consult.stages[r.project_stage] : '—'}</td>
                    <td className={`${tdCls} text-muted`}>{isConsultStart(r.start_when) ? t.consult.starts[r.start_when] : '—'}</td>
                    <td className="ui-td">{isConsultStatus(r.status) && <Pill tone={CONSULT_TONE[r.status]}>{c.statuses[r.status]}</Pill>}</td>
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
