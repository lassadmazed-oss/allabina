import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { addSiteWorkerAction, payWorkerAction } from '@/lib/actions/site-workers'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getFloats, getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { getLaborChoices, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { addDays, isSaturday, payableOf, recentSaturdays, tunisToday, weekEndOf, weekStartOf, workerWeek } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).chantier.pay.title }
}

/**
 * «خلاص الخدّامة» — شاشة وحدها (30/11/2026، صاحب المشروع: «كلّ السبت … يخلّص الخدّام آخر الجمعة: الشيف من العهدة»).
 * تختار السبت؛ لكلّ خدّام: أيّام الأسبوع، قدّاش استحقّ، التسبقات، الباقي من قبل، وقدّاش يتسال — و«خلّص» بضغطة،
 * من العهدة. تحت: «زيد خدّام» (الشيف هو اللي يزيدهم).
 */
export default async function SitePayPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string; samedi?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'sites.work')
  if (!isUuid(id)) notFound()
  const access = await getSiteAccess(session, id)
  if (!access || !(access.pay || access.validator || access.all)) notFound()

  const [project, workers, ledger, labor, floats] = await Promise.all([getSiteProject(id), getWorkerList(id), getWorkerLedgers(id), getLaborChoices(), getFloats(id)])
  if (!project) notFound()

  const p = t.chantier.pay
  const today = tunisToday()
  const current = weekEndOf(today)
  const canPay = access.pay && access.member && project.status !== 'archived'
  const linesOf = (workerId: string) => ledger.attendance.filter((l) => l.worker_id === workerId)
  const paysOf = (workerId: string) => ledger.payments.filter((x) => x.worker_id === workerId)
  const weekOf = (workerId: string, saturday: string) => workerWeek(linesOf(workerId), paysOf(workerId), saturday)

  // السبت المختار: من العنوان؛ وإلّا اليوم كان سبت؛ وإلّا السبت اللي فات كان فيه خدّام ما تخلّصش؛ وإلّا السبت الجاي
  const last = addDays(current, -7)
  const lastOpen = workers.some((w) => {
    const week = weekOf(w.id, last)
    return week.paid === 0 && payableOf(week) > 0
  })
  const saturday = sp.samedi && isSaturday(sp.samedi) && sp.samedi <= current ? sp.samedi : today === current ? current : lastOpen ? last : current
  const choices = recentSaturdays(today, 6)

  const rows = workers
    .map((w) => ({
      w,
      week: weekOf(w.id, saturday),
      paid: paysOf(w.id).find((x) => x.kind === 'pay' && x.week_end === saturday && !x.cancelled) ?? null,
    }))
    .filter((r) => r.w.active || r.week.quantity > 0 || r.week.due !== 0 || r.paid)
  const totalDue = rows.reduce((s, r) => s + Math.round((r.paid ? 0 : payableOf(r.week)) * 1000), 0) / 1000
  const myFloat = floats.get(session.userId) ?? null
  const units = t.chantier.units as Record<string, string>
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )
  const decimal = (v: number) => String(v).replace('.', ',')
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={id} />
    </>
  )

  return (
    <>
      <PageHeader title={p.title} lede={`${project.ref} · ${project.name}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      {canPay && myFloat && (
        <Link href={`/${locale}/admin/chantiers/${id}#ma-caisse`} className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/20 bg-surface px-4 py-3">
          <span className="text-sm font-semibold text-muted">{myFloat.left < 0 ? t.chantier.float.inHandOver : t.chantier.float.inHand}</span>
          <span className={`num display text-xl font-extrabold ${myFloat.left < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(myFloat.left))}</span>
        </Link>
      )}

      <nav aria-label={p.pickWeek} className="mb-4 flex gap-2 overflow-x-auto pb-1 text-sm">
        {choices.map((s) => (
          <Link
            key={s}
            href={`/${locale}/admin/chantiers/${id}/khlas?samedi=${s}`}
            aria-current={s === saturday ? 'page' : undefined}
            className={`shrink-0 rounded-full border px-3 py-1.5 font-medium ${s === saturday ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-brand hover:border-brand'}`}
          >
            {p.saturday} {formatDate(s)}
          </Link>
        ))}
      </nav>

      <section id="pay-week" className="mb-4 rounded-xl border border-line bg-surface p-4">
        <p className="v2-eyebrow text-xs font-semibold text-muted">
          {p.week}: {formatDate(weekStartOf(saturday))} ← {formatDate(saturday)}
        </p>
        <p className="mt-1 text-sm text-ink">{p.totalDue}</p>
        <p className="num display mt-1 text-2xl font-extrabold text-brand">{money(totalDue)}</p>
      </section>

      <Card title={p.workers} hint={canPay ? p.workersHint : p.workersHintOffice}>
        {rows.length === 0 ? (
          <Empty>{p.noWorkers}</Empty>
        ) : (
          <ul id="pay-list" className="grid gap-3">
            {rows.map(({ w, week, paid }) => {
              const payable = payableOf(week)
              return (
                <li key={w.id} id={`w-${w.id}`} className={`scroll-mt-4 rounded-lg border p-3 ${w.active ? 'border-line' : 'border-line opacity-70'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/${locale}/admin/chantiers/${id}/khlas/${w.id}`} className="text-base font-bold text-brand underline-offset-4 hover:underline">
                        {w.name}
                      </Link>
                      <p className="text-xs text-muted">
                        {nameOf(
                          locale,
                          labor.find((x) => x.id === w.labor_category_id)
                        )}{' '}
                        · <span className="num">{formatMoney(w.day_rate, locale)}</span> / {units[w.unit] ?? w.unit}
                        {w.phone && (
                          <>
                            {' · '}
                            <span className="num">{ltr(w.phone)}</span>
                          </>
                        )}
                      </p>
                      <AmountWords amount={w.day_rate} locale={locale} />
                    </div>
                    <span className="flex flex-wrap gap-1">
                      {w.day_rate === 0 && <Pill tone="red">{p.rateMissing}</Pill>}
                      {!w.active && <Pill tone="gray">{p.inactive}</Pill>}
                      {paid && <Pill tone="green">{p.paidPill}</Pill>}
                    </span>
                  </div>

                  {/* ما خدمش الأسبوع هذا وما يتسال شيء: سطر وحيد، بلا أرقام فارغة */}
                  {week.quantity === 0 && week.due === 0 && week.advances === 0 && !paid ? (
                    <p className="mt-2 text-xs text-muted">{p.idle}</p>
                  ) : (
                    <>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                        <div>
                          <dt className="text-xs text-muted">{w.unit === 'm2' ? p.weekMeters : p.weekDays}</dt>
                          <dd className="num font-semibold text-ink">{formatQuantity(week.quantity)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">{p.earned}</dt>
                          <dd className="num font-semibold text-ink">{money(week.earned)}</dd>
                        </div>
                        {week.advances > 0 && (
                          <div>
                            <dt className="text-xs text-muted">{p.advances}</dt>
                            <dd className="num font-semibold text-ink">{money(week.advances)}</dd>
                          </div>
                        )}
                        {week.settled > 0 && (
                          <div>
                            <dt className="text-xs text-muted">{p.settled}</dt>
                            <dd className="num font-semibold text-ink">{money(week.settled)}</dd>
                          </div>
                        )}
                        {week.before !== 0 && (
                          <div>
                            <dt className="text-xs text-muted">{week.before > 0 ? p.before : p.beforeOver}</dt>
                            <dd className="num font-semibold text-ink">{money(Math.abs(week.before))}</dd>
                          </div>
                        )}
                      </dl>

                      {paid ? (
                        <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">
                          {p.paidOn} {formatDate(paid.paid_on)} · <span className="num font-bold">{money(paid.amount)}</span> · <span className="num">{ltr(paid.ref)}</span> · {paid.payer}
                        </p>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-end justify-between gap-3 rounded-lg bg-canvas px-3 py-2">
                          <div>
                            <p className="text-xs font-semibold text-muted">{week.due < 0 ? p.dueOver : p.due}</p>
                            <p className={`num display text-lg font-extrabold ${week.due < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(week.due))}</p>
                          </div>
                          {canPay && payable > 0 && (
                            <form action={payWorkerAction} className="flex flex-wrap items-end gap-2">
                              {hidden}
                              <input type="hidden" name="worker_id" value={w.id} />
                              <input type="hidden" name="week_end" value={saturday} />
                              <Field label={p.amount}>
                                <input
                                  name="amount"
                                  required
                                  inputMode="decimal"
                                  dir="ltr"
                                  defaultValue={decimal(payable)}
                                  aria-label={`${p.amount} — ${w.name}`}
                                  className={`${inputCls} num min-h-11 w-32`}
                                />
                              </Field>
                              <button type="submit" className={`${btnPrimary} min-h-11`}>
                                {p.pay}
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {access.pay && project.status !== 'archived' && (
        <Card title={p.addTitle} hint={p.addHint} className="mt-5">
          <form id="worker-new" action={addSiteWorkerAction} className="grid gap-3 sm:grid-cols-2">
            {hidden}
            <Field label={t.chantier.workerName}>
              <input id="wn-name" name="worker_name" required minLength={2} maxLength={80} autoComplete="off" className={`${inputCls} min-h-11`} />
            </Field>
            <Field label={t.chantier.workerTrade}>
              <select id="wn-trade" name="labor_category_id" required defaultValue={labor[0]?.id ?? ''} className="ui-input min-h-11">
                {labor.map((x) => (
                  <option key={x.id} value={x.id}>
                    {nameOf(locale, x)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.chantier.dayRate} hint={p.rateHint}>
              <input id="wn-rate" name="rate" inputMode="decimal" dir="ltr" className={`${inputCls} num min-h-11`} />
            </Field>
            <Field label={p.phone} optional={t.common.optional}>
              <input id="wn-phone" name="phone" inputMode="tel" dir="ltr" maxLength={20} className={`${inputCls} num min-h-11`} />
            </Field>
            <div className="sm:col-span-2">
              <button type="submit" className={`${btnGhost} ${btnSmall} min-h-11`}>
                {p.add}
              </button>
            </div>
          </form>
        </Card>
      )}
    </>
  )
}
