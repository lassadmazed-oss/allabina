import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { Notice, PageHead } from '@/components/admin/kit'
import { Card, Field, Pill, btnDanger, btnPrimary, inputCls, type Tone } from '@/components/ui'
import { decideSiteAdvanceRequestAction } from '@/lib/actions/site-money'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getAdvanceRequest, getFloats } from '@/lib/site-day-queries'
import { ADVANCE_METHODS, ADVANCE_REQUEST_REASON_MAX, tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import '@/styles/v4/admin-fit.css'
import KeepFold from '@/components/admin/kit/KeepFold'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.float.decideTitle }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'gold', given: 'green', refused: 'red', cancelled: 'gray' }

/**
 * طلب عهدة — شاشة القرار (30/11/2026): رابط الإشعار يجي هنا. فوق: شكون طلب، قدّاش، علاش، وعهدتو توّا على
 * الحضيرة؛ ثمّ «اعطي وسجّل العهدة» (المبلغ ≤ المطلوب) ولّا «ارفض» بسبب. اللي تقرّر يتعرض كما هو.
 */
export default async function AdvanceRequestDecisionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string; rid: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id, rid } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'expenses.advance')
  if (!isUuid(id) || !isUuid(rid)) notFound()

  const [request, floats, { data: project }] = await Promise.all([
    getAdvanceRequest(id, rid),
    getFloats(id),
    sb().from('projects').select('ref, name, status').eq('id', id).maybeSingle(),
  ])
  if (!request || !project) notFound()

  const f = t.chantier.float
  const status = f.requestStatus as Record<string, string>
  const state = floats.get(request.user_id) ?? { given: 0, returned: 0, spent: 0, pending: 0, left: 0 }
  const open = request.status === 'pending' && project.status !== 'archived'
  const decimal = (v: number) => String(v).replace('.', ',')
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="request_id" value={request.id} />
    </>
  )

  return (
    <>
      <PageHead title={f.decideTitle} sub={`${project.ref as string} · ${project.name as string}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <Card>
        <dl id="ahda-request" className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold text-muted">{f.requestedBy}</dt>
            <dd className="mt-1 text-base font-bold text-ink">{request.requester}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">{f.requestedOn}</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink">
              {formatDate(request.created_at)}
              <span className="num text-xs text-muted">{ltr(request.ref)}</span>
              <Pill tone={STATUS_TONE[request.status] ?? 'gray'}>{status[request.status] ?? request.status}</Pill>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">{f.requestedAmount}</dt>
            <dd className="num display mt-1 text-2xl font-extrabold text-brand">
              {formatMoney(request.amount, locale)}
              <AmountWords amount={request.amount} locale={locale} />
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted">{state.left < 0 ? f.over : f.floatNow}</dt>
            <dd className={`num mt-1 text-lg font-bold ${state.left < 0 ? 'text-warn' : 'text-ink'}`}>
              {formatMoney(Math.abs(state.left), locale)}
              <AmountWords amount={Math.abs(state.left)} locale={locale} />
            </dd>
          </div>
          {request.reason && (
            <div className="col-span-2 @4xl:col-span-4">
              <dt className="text-xs font-semibold text-muted">{f.requestReason}</dt>
              <dd className="mt-1 text-sm text-ink">{request.reason}</dd>
            </div>
          )}
          {request.status !== 'pending' && (
            <div className="col-span-2 @4xl:col-span-4">
              <dt className="text-xs font-semibold text-muted">{f.decidedBy}</dt>
              <dd className="mt-1 text-sm text-ink">
                {request.decider ?? '—'} · {formatDate(request.decided_at)}
                {request.advance_ref && (
                  <span className="ms-2 text-ok">
                    {f.givenAmount}: <span className="num font-semibold">{formatMoney(request.given_amount ?? request.amount, locale)}</span> · <span className="num">{ltr(request.advance_ref)}</span>
                    <AmountWords amount={request.given_amount ?? request.amount} locale={locale} />
                  </span>
                )}
                {request.decision_note && <span className="ms-2 text-ink-soft">«{request.decision_note}»</span>}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      {open && (
        // admin compact (09/12/2026): giving is the next step, its four fields two by two on a phone; refusing sits behind one line
        <div className="mt-3 grid items-start gap-3 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card title={f.giveRequest}>
            <form id="ahda-give" action={decideSiteAdvanceRequestAction} className="grid grid-cols-2 gap-3 @4xl:grid-cols-3">
              {hidden}
              <input type="hidden" name="to" value="given" />
              <Field label={f.giveAmount}>
                <input id="ahda-give-amount" name="amount" required inputMode="decimal" dir="ltr" defaultValue={decimal(request.amount)} className={`${inputCls} num min-h-11`} />
              </Field>
              <Field label={f.date}>
                <input id="ahda-give-date" name="given_on" type="date" dir="ltr" required max={tunisToday()} defaultValue={tunisToday()} className="ui-input" />
              </Field>
              <Field label={f.method}>
                <select id="ahda-give-method" name="method" defaultValue="especes" className="ui-input">
                  {ADVANCE_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {(f.methods as Record<string, string>)[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="@4xl:col-span-2">
                <Field label={f.note} optional={t.common.optional}>
                  <input id="ahda-give-note" name="note" maxLength={ADVANCE_REQUEST_REASON_MAX} className="ui-input" />
                </Field>
              </div>
              <div className="col-span-2 @4xl:col-span-1 @4xl:self-end">
                <button type="submit" className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
                  {f.giveRequest}
                </button>
              </div>
            </form>
          </Card>

          <details id="ahda-refuse-fold" className="ak-fold mb-0">
            <summary>{f.refuse}</summary>
            <form id="ahda-refuse" action={decideSiteAdvanceRequestAction} className="grid gap-3">
              {hidden}
              <input type="hidden" name="to" value="refused" />
              <Field label={f.refuseReason}>
                <input id="ahda-refuse-note" name="note" required minLength={3} maxLength={ADVANCE_REQUEST_REASON_MAX} className="ui-input" />
              </Field>
              <div>
                <button type="submit" className={`${btnDanger} min-h-11`}>
                  {f.refuse}
                </button>
              </div>
            </form>
          </details>
        </div>
      )}
    </>
  )
}
