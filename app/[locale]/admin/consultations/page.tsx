import Link from 'next/link'
import { Pill } from '@/components/ui'
import { Chips, Empty, Notice, PageHead, Table, withParam, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { CONSULT_STATUSES, CONSULT_TONE, consultSource, isConsultStage, isConsultStart, isConsultStatus } from '@/lib/consultation'
import { formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).consultAdmin.title }
}

type Row = {
  id: string
  full_name: string
  phone: string
  project_stage: string | null
  start_when: string | null
  status: string
  created_at: string
  source: string
  house: { design_ar?: string; design_fr?: string; size?: number } | null
}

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

  let query = sb().from('consultation_requests').select('id, full_name, phone, project_stage, start_when, status, created_at, source, house')
  if (status) query = query.eq('status', status)
  const { data } = await query.order('created_at', { ascending: false }).limit(300)
  const rows = (data ?? []) as Row[]

  const cols: Col[] = [
    { key: 'name', label: c.name, phone: 'title' },
    { key: 'phone', label: c.phone, num: true, phone: 'sub' },
    { key: 'source', label: c.source, phone: 'meta' },
    { key: 'stage', label: c.stage, phone: 'meta' },
    { key: 'start', label: c.start, phone: 'hide' },
    { key: 'status', label: c.status, phone: 'meta' },
    { key: 'when', label: c.when, num: true, phone: 'hide' },
  ]

  return (
    <>
      {/* compact (owner 08/12/2026): no lede; the statuses as one row of chips (same ?status=); the list scrolls in its own box */}
      <PageHead title={c.title}>
        <Chips
          label={c.status}
          items={[
            { href: withParam(base, sp, 'status', ''), label: c.filterAll, on: !status },
            ...CONSULT_STATUSES.map((s) => ({ href: withParam(base, sp, 'status', s), label: c.statuses[s], on: status === s })),
          ]}
        />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {rows.length === 0 ? (
        <Empty ai="headset" title={c.empty} />
      ) : (
        <Fit className="ak-fit--card ak-fit--duo" label={c.title}>
          <div id="consult-list">
            <Table
              dense
              caption={c.title}
              cols={cols}
              rows={rows.map((r) => ({
                key: r.id,
                href: `${base}/${r.id}`,
                cells: {
                  name: r.full_name,
                  phone: (
                    <span dir="ltr" className="whitespace-nowrap">
                      {displayPhone(r.phone)}
                    </span>
                  ),
                  // «المنزل الاقتصادي السريع» (15/12/2026): الدار في بلاصة «وين وصل»
                  source: r.source === 'simulator' ? c.sources.simulator : <Pill tone={r.source === 'call_me' ? 'green' : 'gold'}>{c.sources[consultSource(r.source)]}</Pill>,
                  stage:
                    r.source === 'maison_eco' && r.house
                      ? `${(locale === 'fr' ? r.house.design_fr : r.house.design_ar) ?? '—'}${r.house.size ? ` · ${r.house.size} ${t.projects.squareMeters}` : ''}`
                      : r.project_stage && isConsultStage(r.project_stage)
                        ? t.consult.stages[r.project_stage]
                        : '—',
                  start: r.start_when && isConsultStart(r.start_when) ? t.consult.starts[r.start_when] : '—',
                  status: isConsultStatus(r.status) ? <Pill tone={CONSULT_TONE[r.status]}>{c.statuses[r.status]}</Pill> : null,
                  when: <span className="text-xs">{formatDate(r.created_at)}</span>,
                },
              }))}
            />
          </div>
        </Fit>
      )}
    </>
  )
}
