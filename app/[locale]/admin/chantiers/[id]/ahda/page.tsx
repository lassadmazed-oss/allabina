import AmountWords from '@/components/AmountWords'
import { notFound } from 'next/navigation'
import { ChefTabs } from '@/components/EspAdminParts'
import { Banner, Card, Field, Pill, btnDanger, btnPrimary, btnSmall, inputCls, type Tone } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import { cancelSiteAdvanceRequestAction, requestSiteAdvanceAction } from '@/lib/actions/site-money'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, ltr, parseDecimal } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getAdvanceRequests, getFloats } from '@/lib/site-day-queries'
import { getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { ADVANCE_REQUEST_REASON_MAX } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.float.requestTitle }
}

const STATUS_TONE: Record<string, Tone> = { pending: 'gold', given: 'green', refused: 'red', cancelled: 'gray' }

/**
 * «اطلب عهدة» — شاشة وحدها (قاعدتو: كلّ زرّ شاشة)، 30/11/2026 («أي عهدة عند الشيف»). فوق: قدّاش في عهدتو توّا؛
 * ثمّ الطلب (ولّا طلبو اللي يستنّى، يلغيه)؛ وتحت: طلباتو القدم وشنوّة صار فيهم.
 */
export default async function SiteAdvanceRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string; montant?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getFloats(id)]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access || !access.costs) notFound()

  const [[project, floats], requests] = await Promise.all([dataRead.then((d) => d!), access.member ? getAdvanceRequests(id, session.userId, 20) : Promise.resolve([])])
  if (!project) notFound()

  const f = t.chantier.float
  const siteBase = `/${locale}/admin/chantiers/${id}`
  const parsedHint = sp.montant ? parseDecimal(sp.montant) : null
  const prefillAmount = parsedHint !== null && parsedHint > 0 && parsedHint <= 10000000 ? String(parsedHint).replace('.', ',') : ''
  const state = floats.get(session.userId) ?? { given: 0, returned: 0, spent: 0, pending: 0, left: 0 }
  const pending = requests.find((r) => r.status === 'pending') ?? null
  const status = f.requestStatus as Record<string, string>
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )

  return (
    <>
      <PageHead title={f.requestTitle} sub={`${project.ref} · ${project.name}`} />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {/* A5: نفس المبدّل فوق الشاشات الثلاث (خلاص الفرقة · كشف الشاف · العهدة) */}
      {(access.pay || access.validator || access.all) && <ChefTabs locale={locale} siteId={id} on="ahda" ahdaHref={`${siteBase}/ahda`} />}

      <section id="ahda-now" className={`mb-4 rounded-xl border p-4 ${state.left < 0 ? 'border-warn/40 bg-warn-soft' : 'border-brand/20 bg-surface'}`}>
        <p className="text-xs font-semibold text-muted">{state.left < 0 ? f.inHandOver : f.inHand}</p>
        <p className={`num display mt-1 text-2xl font-extrabold ${state.left < 0 ? 'text-warn' : 'text-brand'}`}>
          {formatMoney(Math.abs(state.left), locale)}
          <AmountWords amount={Math.abs(state.left)} locale={locale} />
        </p>
      </section>

      {!access.member ? (
        <Banner tone="warn">{f.requestNotMember}</Banner>
      ) : pending ? (
        <Card title={f.requestPending}>
          <div id="ahda-pending" className="grid gap-3">
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
              <span className="num text-xs text-muted">{ltr(pending.ref)}</span>
              <span className="num text-lg font-bold">{formatMoney(pending.amount, locale)}</span>
              <Pill tone="gold">{status.pending}</Pill>
            </p>
            <AmountWords amount={pending.amount} locale={locale} />
            {pending.reason && <p className="text-sm text-ink-soft">{pending.reason}</p>}
            <form action={cancelSiteAdvanceRequestAction}>
              {hidden}
              <input type="hidden" name="request_id" value={pending.id} />
              <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                {f.requestCancel}
              </button>
            </form>
          </div>
        </Card>
      ) : (
        <Card hint={f.requestLede}>
          <form id="ahda-form" action={requestSiteAdvanceAction} className="grid gap-4">
            {hidden}
            <Field label={f.requestAmount}>
              <input id="ahda-amount" name="amount" required inputMode="decimal" dir="ltr" autoComplete="off" defaultValue={prefillAmount} className={`${inputCls} num min-h-12 text-lg sm:w-56`} />
            </Field>
            <Field label={f.requestReason} optional={t.common.optional} hint={f.requestReasonHint}>
              <input id="ahda-reason" name="reason" maxLength={ADVANCE_REQUEST_REASON_MAX} className={`${inputCls} min-h-11`} />
            </Field>
            <div>
              <button type="submit" className={`${btnPrimary} min-h-12 w-full text-base sm:w-auto sm:px-8`}>
                {f.requestSend}
              </button>
            </div>
          </form>
        </Card>
      )}

      {requests.some((r) => r.status !== 'pending') && (
        <Card title={f.requestMine} className="mt-5">
          <ul id="ahda-history" className="grid gap-2">
            {requests
              .filter((r) => r.status !== 'pending')
              .map((r) => (
                <li key={r.id} className="rounded-lg border border-line p-3">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                      <span className="num text-xs text-muted">{ltr(r.ref)}</span>
                      <span className="text-xs text-muted">{formatDate(r.created_at)}</span>
                      <Pill tone={STATUS_TONE[r.status] ?? 'gray'}>{status[r.status] ?? r.status}</Pill>
                    </span>
                    <span className="num text-base font-bold text-ink">{formatMoney(r.amount, locale)}</span>
                  </p>
                  <AmountWords amount={r.amount} locale={locale} />
                  {r.reason && <p className="mt-1 text-xs text-ink-soft">{r.reason}</p>}
                  {r.status === 'given' && r.advance_ref && (
                    <p className="mt-1 text-xs text-ok">
                      {f.givenAmount}: <span className="num font-semibold">{formatMoney(r.given_amount ?? r.amount, locale)}</span> · <span className="num">{ltr(r.advance_ref)}</span>
                      <AmountWords amount={r.given_amount ?? r.amount} locale={locale} />
                    </p>
                  )}
                  {r.status === 'refused' && r.decision_note && <p className="mt-1 text-xs text-bad">{r.decision_note}</p>}
                </li>
              ))}
          </ul>
        </Card>
      )}
    </>
  )
}
