import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ReportStatusPill } from '@/components/site'
import { Card, Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import '@/styles/v4/admin-fit.css'
import { advanceWorkerAction, cancelWorkerPaymentAction, editSiteWorkerAction, setWorkerRateAction } from '@/lib/actions/site-workers'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getWorker, getWorkerLedgers } from '@/lib/site-day-queries'
import { getLaborChoices, getSiteAccess, getSiteProject } from '@/lib/site-queries'
import { tunisToday, weekEndOf, workerWeek } from '@/lib/sites'
import { started } from '@/lib/early-read'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return {
    title: getDict(toLocale((await params).locale)).chantier.pay.workerTitle,
  }
}

/**
 * خدّام في الحضيرة (30/11/2026): قدّاش يتسال للسبت الجاي، «اعطي تسبقة» من العهدة، التليفون، والإدارة تصلّح الأجرة.
 * تحت: أيّامو (من التقارير) وكلّ فلوس خذاها (تسبقة ولّا خلاص)، بالعهدة اللي خرجت منها.
 */
export default async function SiteWorkerPage({ params, searchParams }: { params: Promise<{ locale: string; id: string; wid: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { locale: rawLocale, id, wid } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // السرعة (11/12/2026، «الإدارة رزينة»): قرايات الحضيرة تبدا مع الجلسة، موش بعد «يشوفها؟». الأبواب هي هي وبنفس
  // الترتيب (الجلسة، المعرّف، الباب)؛ القراية اللي تبدات قبل الباب ما تبان كان بعدو (lib/early-read.ts).
  const valid = isUuid(id) && isUuid(wid)
  const dataRead = started(valid ? Promise.all([getSiteProject(id), getWorker(id, wid), getWorkerLedgers(id, wid), getLaborChoices()]) : Promise.resolve(null))
  const session = await requireStaff(locale, 'sites.work')
  if (!valid) notFound()
  const access = await getSiteAccess(session, id)
  if (!access || !(access.pay || access.validator || access.all)) notFound()

  const [project, worker, ledger, labor] = (await dataRead)!
  if (!project || !worker) notFound()

  const p = t.chantier.pay
  const open = project.status !== 'archived'
  const canPay = access.pay && access.member && open
  const canEdit = access.pay && open
  const canRate = access.validator && open
  const canCancel = session.permissions.has('expenses.cancel')
  const saturday = weekEndOf(tunisToday())
  const week = workerWeek(ledger.attendance, ledger.payments, saturday)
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
      <input type="hidden" name="worker_id" value={wid} />
    </>
  )

  return (
    <>
      <PageHead
        title={worker.name}
        sub={`${project.ref} · ${project.name} · ${nameOf(locale, labor.find((x) => x.id === worker.labor_category_id))}`}
        action={
          // «كشف الحساب» للمالية (30/11/2026)
          session.permissions.has('budgets.read') ? (
            <Link href={`/${locale}/admin/kashf?chantier=${id}&personne=w:${wid}`} className={`${btnGhost} ${btnSmall}`}>
              {t.kashf.title}
            </Link>
          ) : undefined
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <section id="worker-now" className={`mb-3 rounded-xl border p-3 sm:p-4 ${week.due < 0 ? 'border-warn/40 bg-warn-soft' : 'border-brand/20 bg-surface'}`}>
        <p className="text-xs font-semibold text-muted">
          {week.due < 0 ? p.dueOver : p.due} · {p.saturday} {formatDate(saturday)}
        </p>
        <p className={`num display mt-1 text-2xl font-extrabold ${week.due < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(week.due))}</p>
        {/* «بالمصادقة» (04/12/2026): الأيّام المكتوبة اللي مازالت ما تصادقش تبان، وما تدخلش في الحساب */}
        {week.pendingQuantity > 0 && (
          <p id="worker-pending" className="mt-1 text-xs font-semibold text-warn">
            + <span className="num">{formatQuantity(week.pendingQuantity)}</span> {units[worker.unit] ?? worker.unit} {p.pending}
          </p>
        )}
        {/* الحضيرة في معلومات كلّ خدّام (04/12/2026) */}
        <p id="worker-site" className="mt-2 text-sm text-ink">
          <span className="text-xs text-muted">{p.site}: </span>
          <Link href={`/${locale}/admin/chantiers/${id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
            <span className="num">{ltr(project.ref)}</span> · {project.name}
          </Link>
        </p>
        <p className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
          <span>
            {p.rate}: <span className="num font-semibold text-ink">{formatMoney(worker.day_rate, locale)}</span> / {units[worker.unit] ?? worker.unit}
          </span>
          {worker.day_rate === 0 && <Pill tone="red">{p.rateMissing}</Pill>}
          {!worker.active && <Pill tone="gray">{p.inactive}</Pill>}
          {worker.phone && <span className="num">{ltr(worker.phone)}</span>}
        </p>
        <AmountWords amount={worker.day_rate} locale={locale} />
        {worker.rate_setter && worker.rate_set_at && (
          <p className="mt-1 text-xs text-muted">
            {p.rateBy} {worker.rate_setter} · {formatDate(worker.rate_set_at)}
          </p>
        )}
      </section>

      {(canPay || canEdit || canRate) && (
        <div className="ak-folds items-start @4xl:grid-cols-2">
          {canPay && (
            <FoldCard id="worker-advance-fold" title={p.advanceTitle} hint={p.advanceHint} open>
              <form id="worker-advance" action={advanceWorkerAction} className="grid gap-3">
                {hidden}
                <Field label={p.amount}>
                  <input id="wa-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num min-h-11 sm:w-48`} />
                </Field>
                <Field label={t.chantier.float.note} optional={t.common.optional}>
                  <input id="wa-note" name="note" maxLength={300} className="ui-input" />
                </Field>
                <div>
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {p.advanceGive}
                  </button>
                </div>
              </form>
            </FoldCard>
          )}
          {canRate && (
            <FoldCard id="worker-rate-fold" title={p.rateTitle} hint={p.rateFixHint}>
              <form id="worker-rate" action={setWorkerRateAction} className="flex flex-wrap items-end gap-2">
                {hidden}
                <Field label={`${p.rate} / ${units[worker.unit] ?? worker.unit}`}>
                  <input id="wr-rate" name="rate" required inputMode="decimal" dir="ltr" defaultValue={decimal(worker.day_rate)} className={`${inputCls} num min-h-11 w-36`} />
                </Field>
                <button type="submit" className={`${btnGhost} min-h-11`}>
                  {p.rateSave}
                </button>
              </form>
            </FoldCard>
          )}
          {canEdit && (
            <FoldCard id="worker-edit-fold" title={p.editTitle}>
              <form id="worker-edit" action={editSiteWorkerAction} className="grid gap-3">
                {hidden}
                <Field label={p.phone} optional={t.common.optional}>
                  <input id="we-phone" name="phone" inputMode="tel" dir="ltr" maxLength={20} defaultValue={worker.phone ?? ''} className={`${inputCls} num min-h-11 sm:w-56`} />
                </Field>
                <Field label={p.status}>
                  <select id="we-active" name="active" defaultValue={worker.active ? 'yes' : 'no'} className="ui-input min-h-11 sm:w-56">
                    <option value="yes">{p.activeYes}</option>
                    <option value="no">{p.activeNo}</option>
                  </select>
                </Field>
                <div>
                  <button type="submit" className={`${btnGhost} ${btnSmall} min-h-11`}>
                    {t.chantier.record}
                  </button>
                </div>
              </form>
            </FoldCard>
          )}
        </div>
      )}

      <div className="mt-3 grid items-start gap-3 @4xl:grid-cols-2">
        <Card title={p.moneyTitle}>
          {ledger.payments.length === 0 ? (
            <Empty>{p.noMoney}</Empty>
          ) : (
            <Fit min={200} label={p.moneyTitle}>
              <ul id="worker-money" className="grid gap-2">
                {ledger.payments.map((x) => (
                  <li key={x.id} className={`grid gap-2 rounded-lg border border-line p-3 ${x.cancelled ? 'opacity-60' : ''}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="text-sm text-ink">
                        <span className="num me-2 text-xs text-muted">{ltr(x.ref)}</span>
                        <Pill tone={x.kind === 'pay' ? 'green' : x.kind === 'settle' ? 'blue' : 'gold'}>{x.kind === 'pay' ? p.kindPay : x.kind === 'settle' ? p.kindSettle : p.kindAdvance}</Pill>
                        <span className="ms-2 text-xs text-muted">
                          {formatDate(x.paid_on)} · {p.saturday} {formatDate(x.week_end)} · {x.payer}
                          {x.method && ` · ${(t.chantier.float.methods as Record<string, string>)[x.method] ?? x.method}`}
                          {x.reference && ` · ${x.reference}`}
                        </span>
                      </span>
                      <span className={`num text-base font-bold ${x.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(x.amount)}</span>
                    </div>
                    {x.note && <p className="text-xs text-ink-soft">{x.note}</p>}
                    {x.cancelled && x.cancel_reason && <p className="text-xs text-bad">{x.cancel_reason}</p>}
                    {canCancel && !x.cancelled && (
                      <form action={cancelWorkerPaymentAction} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                        {hidden}
                        <input type="hidden" name="payment_id" value={x.id} />
                        <Field label={t.chantier.float.cancelReason}>
                          <input name="reason" required minLength={3} maxLength={300} aria-label={`${t.chantier.float.cancelReason} — ${x.ref}`} className="ui-input" />
                        </Field>
                        <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                          {t.chantier.float.cancel}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </Fit>
          )}
        </Card>

        <Card title={p.daysTitle}>
          {ledger.attendance.length === 0 ? (
            <Empty>{p.noDays}</Empty>
          ) : (
            <Fit min={200} label={p.daysTitle}>
              <ul id="worker-days" className="grid gap-2">
                {ledger.attendance.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                    <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                      {formatDate(l.report_date)}
                      <span className="text-xs text-muted">
                        <span className="num">{formatQuantity(l.quantity)}</span> {units[worker.unit] ?? worker.unit} × <span className="num">{formatMoney(l.unit_amount, locale)}</span> <AmountWords amount={l.unit_amount} locale={locale} block={false} className="ms-1" />
                      </span>
                      <ReportStatusPill status={l.status} t={t} />
                    </span>
                    <span className="num text-sm font-bold text-ink">{money(l.amount)}</span>
                  </li>
                ))}
              </ul>
            </Fit>
          )}
        </Card>
      </div>
    </>
  )
}

/** one form behind one line (admin compact, 09/12): the title, then the hint and the form when opened */
function FoldCard({ id, title, hint, open, children }: { id: string; title: string; hint?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details id={id} className="ak-fold" open={open}>
      <summary>{title}</summary>
      <div>
        {hint && <p className="mb-2 text-xs leading-5 text-muted">{hint}</p>}
        {children}
      </div>
    </details>
  )
}
