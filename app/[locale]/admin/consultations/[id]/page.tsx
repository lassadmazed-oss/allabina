import Link from 'next/link'
import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Card, Pill, btnGhost, btnPrimary } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { setConsultationStatusAction } from '@/lib/actions/consultation'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { CONSULT_STATUSES, CONSULT_TONE, isConsultStage, isConsultStart, isConsultStatus, readEstimate } from '@/lib/consultation'
import { formatDate, formatMoney, formatQuantity } from '@/lib/format'
import { wilayaPlace } from '@/lib/hasiba'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).consultAdmin.title }
}

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/**
 * طلب استشارة واحد (05/12/2026): شكون، رقمو، وين وصل ووقتاش يبدا، والتقدير اللي حسبتو الحاسبة (من… إلى…، بحروفو)،
 * ورابط يحلّ نفس التقدير في الحاسبة. الحالة: «كلّمناه» · «سكّر الطلب» · «رجّعو جديد» — الجواب فوق. ما يتمحى.
 */
export default async function ConsultationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: raw, id } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.consultAdmin
  await requireStaff(locale, 'citizens.requests')
  if (!isUuid(id)) notFound()

  const [{ data: row }, governorates] = await Promise.all([
    sb()
      .from('consultation_requests')
      .select('id, full_name, phone, project_stage, start_when, estimate, citizen_id, status, handled_at, created_at, handler:users!consultation_requests_handled_by_fkey(full_name)')
      .eq('id', id)
      .maybeSingle(),
    getGovernorates(),
  ])
  if (!row) notFound()
  const r = row as unknown as {
    id: string
    full_name: string
    phone: string
    project_stage: string
    start_when: string
    estimate: unknown
    citizen_id: string | null
    status: string
    handled_at: string | null
    created_at: string
    handler: { full_name: string } | null
  }
  const estimate = readEstimate(r.estimate)
  const status = isConsultStatus(r.status) ? r.status : 'new'
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const typeName = estimate && estimate.type in t.requests.types ? t.requests.types[estimate.type as keyof typeof t.requests.types] : null
  const stageName = estimate && estimate.stage in t.sim.stages ? t.sim.stages[estimate.stage as keyof typeof t.sim.stages].name : null
  const wilaya = estimate?.wilaya ? wilayaPlace(governorates, estimate.wilaya) : null
  const next = CONSULT_STATUSES.filter((s) => s !== status)
  const label = { new: c.reopen, called: c.markCalled, closed: c.markClosed } as const

  return (
    <>
      {/* compact (owner 08/12/2026): no lede (the frame's arrow goes back) */}
      <PageHead kicker={c.title} title={r.full_name} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <dl id="consult-detail" className="grid gap-2 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.status}</dt>
              <dd>
                <Pill tone={CONSULT_TONE[status]}>{c.statuses[status]}</Pill>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.phone}</dt>
              <dd>
                <a href={`tel:${r.phone}`} dir="ltr" className="num font-semibold text-brand underline-offset-4 hover:underline">
                  {displayPhone(r.phone)}
                </a>
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.stage}</dt>
              <dd className="font-semibold">{isConsultStage(r.project_stage) ? t.consult.stages[r.project_stage] : '—'}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.start}</dt>
              <dd className="font-semibold">{isConsultStart(r.start_when) ? t.consult.starts[r.start_when] : '—'}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{c.when}</dt>
              <dd className="text-muted">{formatDate(r.created_at)}</dd>
            </div>
            {r.handled_at && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.handled}</dt>
                <dd className="text-muted">
                  {formatDate(r.handled_at)}
                  {r.handler ? ` · ${r.handler.full_name}` : ''}
                </dd>
              </div>
            )}
            {r.citizen_id && (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{c.account}</dt>
                <dd>
                  <Link href={`/${locale}/admin/citoyens/${r.citizen_id}`} className="text-brand underline-offset-4 hover:underline">
                    {r.full_name}
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          <div id="consult-actions" className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {next.map((s) => (
              <form key={s} action={setConsultationStatusAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="status" value={s} />
                <button type="submit" className={s === 'called' ? btnPrimary : btnGhost}>
                  {label[s]}
                </button>
              </form>
            ))}
          </div>
        </Card>

        <Card title={c.estimate}>
          {estimate ? (
            <div id="consult-estimate" className="grid gap-2 text-sm">
              <p className="font-semibold">
                {typeName ?? '—'} · <span className="num">{formatQuantity(estimate.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(estimate.floors)}</span>
                {stageName ? ` · ${stageName}` : ''}
                {wilaya ? ` · ${nameOf(locale, wilaya)}` : ''}
              </p>
              <p className="text-xs text-muted">{estimate.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}</p>
              <p className="display text-lg font-extrabold text-brand-deep">
                {t.sim.between} <span className="num">{formatMoney(estimate.low, locale)}</span>
                <AmountWords amount={estimate.low} locale={locale} className="mb-1 text-xs font-normal" />
                {t.sim.and} <span className="num">{formatMoney(estimate.high, locale)}</span>
                <AmountWords amount={estimate.high} locale={locale} className="text-xs font-normal" />
              </p>
              {estimate.query && (
                <Link href={`/${locale}/simulateur?${estimate.query}#sim-steps`} className={`${btnGhost} mt-2 w-full sm:w-auto`}>
                  {c.openSim}
                </Link>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">{c.noEstimate}</p>
          )}
        </Card>
      </div>
    </>
  )
}
