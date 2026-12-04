import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import PrintButton from '@/components/PrintButton'
import { ReportStatusPill } from '@/components/site'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { cancelFloatReturnAction, recordFloatReturnAction, recordOfficePaymentAction } from '@/lib/actions/kashf'
import { requireStaff } from '@/lib/auth'
import { COMPANY } from '@/lib/company'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { partnerStatement } from '@/lib/invoices'
import { getInvoicedPartners, getInvoices, getPackSettings } from '@/lib/partner-queries'
import { getFloatHolders, getFloatLedger, getStatementSites, getWorkerLedgers, getWorkerList } from '@/lib/site-day-queries'
import { OFFICE_METHODS, floatStatement, tunisToday, workerStatement } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).kashf.title }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * «كشف الحساب» — المالية (30/11/2026، صاحب المشروع: «تختار الشخص والحضيرة وتاريخ «إلى غاية»، وتشوف تفاصيل الأيام
 * والتسبقات والدفعات. تنجّم تطبعه وتثبّت الخلاص الفعلي مع التاريخ والمرجع. نفس الدفعة ما تتسجّلش مرّتين»).
 * الشخص: خدّام (أيّامو وكلّ فلوس خذاها) ولّا صاحب عهدة (تسلّم، رجّع، صرف، خلّص الخدّامة). الكشف يتطبع؛ النماذج لا.
 */
export default async function StatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; chantier?: string; personne?: string; jusqua?: string; type?: string; partenaire?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'budgets.read')
  const k = t.kashf
  const today = tunisToday()
  const until = sp.jusqua && DATE.test(sp.jusqua) && sp.jusqua <= today ? sp.jusqua : today
  const money = (v: number) => (
    <>
      {formatMoney(v, locale)}
      <AmountWords amount={v} locale={locale} />
    </>
  )

  // «كشف حساب الشريك» (04/12/2026، «زيد الخصم والصافي في كشف الحساب زادة»): فواتير الباكات، لمن يشوف الشركاء برك
  const canPartners = session.permissions.has('suppliers.read')
  const partnerMode = canPartners && sp.type === 'partenaire'
  const modes = canPartners ? (
    <nav id="kashf-modes" aria-label={k.modes} className="mb-4 flex flex-wrap gap-2">
      <Link href={`/${locale}/admin/kashf`} aria-current={partnerMode ? undefined : 'page'} className={`${partnerMode ? btnGhost : btnPrimary} ${btnSmall}`}>
        {k.modeSite}
      </Link>
      <Link href={`/${locale}/admin/kashf?type=partenaire`} aria-current={partnerMode ? 'page' : undefined} className={`${partnerMode ? btnPrimary : btnGhost} ${btnSmall}`}>
        {k.modePartner}
      </Link>
    </nav>
  ) : null

  if (partnerMode) {
    const p = t.partners
    const [partners, settings] = await Promise.all([getInvoicedPartners(), getPackSettings()])
    const partner = sp.partenaire && isUuid(sp.partenaire) ? (partners.find((x) => x.id === sp.partenaire) ?? null) : null
    const invoices = partner ? await getInvoices({ supplierId: partner.id, limit: 2000 }) : []
    const st = partner ? partnerStatement(invoices, { rate: settings.withholding_rate, threshold: settings.withholding_threshold }, until) : null
    const payMethods = t.purchases.methods as Record<string, string>
    const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
    return (
      <>
        <div className="no-print">
          <PageHeader title={k.title} lede={k.partnerLede} />
          <Flash ok={sp.ok} err={sp.err} t={t} />
          {modes}

          <Card>
            <form id="kashf-partner-pick" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end">
              <input type="hidden" name="type" value="partenaire" />
              <Field label={k.partner}>
                <select id="kashf-partner" name="partenaire" defaultValue={partner?.id ?? ''} className="ui-input min-h-11">
                  <option value="">{k.pickPartner}</option>
                  {partners.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.ref} · {x.company_name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={k.until}>
                <input id="kashf-partner-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} className="ui-input min-h-11" />
              </Field>
              <button type="submit" className={`${btnPrimary} min-h-11`}>
                {k.show}
              </button>
            </form>
          </Card>
        </div>

        {!partner || !st ? (
          <div className="no-print mt-5">
            <Empty>{partners.length === 0 ? k.noPartners : k.pickPartnerHint}</Empty>
          </div>
        ) : (
          <>
            <div className="no-print mt-5 flex flex-wrap items-center justify-end gap-2">
              <Link href={`/${locale}/admin/fournisseurs/${partner.id}#pack`} className={`${btnGhost} ${btnSmall}`}>
                {k.openPartner}
              </Link>
              <PrintButton label={k.print} className={`${btnGhost} ${btnSmall}`} />
            </div>

            <article id="kashf-partner-doc" className="print-doc mt-3 rounded-xl border border-line bg-white p-4 sm:p-8">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="display text-lg font-bold text-brand">{COMPANY.legalName[locale]}</p>
                  <p className="text-xs text-muted">{k.partnerTitle}</p>
                </div>
                <div className="text-end text-sm">
                  <p className="font-bold text-ink">{partner.company_name}</p>
                  <p className="text-xs text-muted">
                    {k.partnerLabel} · <span className="num">{ltr(partner.ref)}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {k.untilLabel} {formatDate(until)} · {k.printedOn} {formatDate(today)}
                  </p>
                </div>
              </header>

              <dl id="kashf-partner-totals" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted">{t.subs.count}</dt>
                  <dd className="num text-base font-bold text-ink">{formatQuantity(st.count)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{p.totalTTC}</dt>
                  <dd className="num text-base font-bold text-ink">{money(st.ttc)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{p.withholding}</dt>
                  <dd className="num text-base font-bold text-ink">
                    {st.withholding > 0 ? (
                      <>
                        {ltr(`− ${formatMoney(st.withholding, locale)}`)}
                        <AmountWords amount={st.withholding} locale={locale} />
                      </>
                    ) : (
                      money(0)
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{p.netToPay}</dt>
                  <dd className="num text-base font-bold text-ink">{money(st.net)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{k.paidNet}</dt>
                  <dd className="num text-base font-bold text-ink">{money(st.paidNet)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{k.dueNet}</dt>
                  <dd className="num display text-xl font-extrabold text-brand">{money(st.dueNet)}</dd>
                </div>
              </dl>

              <h2 className="mt-6 text-sm font-bold text-brand">{k.invoicesTitle}</h2>
              {st.lines.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{k.none}</p>
              ) : (
                <div className="table-wrap mt-2">
                  <table id="kashf-partner-invoices">
                    <thead>
                      <tr>
                        <th className="ui-th">{p.invoice}</th>
                        <th className="ui-th">{p.pack}</th>
                        <th className="ui-th">{p.totalTTC}</th>
                        <th className="ui-th">{p.withholding}</th>
                        <th className="ui-th">{p.netToPay}</th>
                        <th className="ui-th">{t.common.status}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {st.lines.map(({ invoice: i, state, withholding, net }) => (
                        <tr key={i.id} className={state === 'cancelled' ? 'text-muted' : ''}>
                          <td className="ui-td">
                            <span className="num font-semibold">{ltr(i.ref)}</span>
                            <span className="num block text-xs text-muted">{formatDate(i.issued_on)}</span>
                          </td>
                          <td className="ui-td">
                            {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                            <span className="num block text-xs text-muted">
                              {formatQuantity(i.months)} {p.monthsUnit}
                            </span>
                          </td>
                          <td className={`${tdCls} num whitespace-nowrap`}>
                            {formatMoney(i.amount_ttc, locale)}
                            <AmountWords amount={i.amount_ttc} locale={locale} />
                          </td>
                          <td className={`${tdCls} num whitespace-nowrap text-muted`}>
                            {withholding !== null ? (
                              <>
                                {ltr(`− ${formatMoney(withholding, locale)}`)}
                                <AmountWords amount={withholding} locale={locale} />
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className={`${tdCls} num font-semibold whitespace-nowrap`}>
                            {net === null ? (
                              '—'
                            ) : (
                              <>
                                {formatMoney(net, locale)}
                                <AmountWords amount={net} locale={locale} />
                              </>
                            )}
                          </td>
                          <td className="ui-td">
                            <Pill tone={tone[state]}>{p.statuses[state]}</Pill>
                            {state === 'paid' && i.paid_on && (
                              <span className="mt-0.5 block text-xs text-muted">
                                <span className="num">{formatDate(i.paid_on)}</span>
                                {i.payment_method ? ` · ${payMethods[i.payment_method] ?? i.payment_method}` : ''}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p id="kashf-partner-note" className="mt-4 text-xs leading-6 text-muted">
                {k.partnerNote}
              </p>
            </article>
          </>
        )}
      </>
    )
  }

  const sites = await getStatementSites()
  const site = sp.chantier && isUuid(sp.chantier) ? (sites.find((s) => s.id === sp.chantier) ?? null) : null
  const [workers, holders] = site ? await Promise.all([getWorkerList(site.id), getFloatHolders(site.id)]) : [[], []]
  const person = sp.personne ?? ''
  const workerId = person.startsWith('w:') && isUuid(person.slice(2)) ? person.slice(2) : null
  const userId = person.startsWith('u:') && isUuid(person.slice(2)) ? person.slice(2) : null
  const worker = workerId ? (workers.find((w) => w.id === workerId) ?? null) : null
  const holder = userId ? (holders.find((h) => h.id === userId) ?? null) : null

  const [workerLedger, floatLedger] = await Promise.all([
    site && worker ? getWorkerLedgers(site.id, worker.id) : Promise.resolve(null),
    site && holder ? getFloatLedger(site.id, holder.id) : Promise.resolve(null),
  ])

  const methods = t.chantier.float.methods as Record<string, string>
  const kinds = k.kinds as Record<string, string>
  const units = t.chantier.units as Record<string, string>
  const canPay = session.permissions.has('expenses.pay')
  const canReturn = session.permissions.has('expenses.advance')
  const canCancel = session.permissions.has('expenses.cancel')
  const hidden = site ? (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="project_id" value={site.id} />
      <input type="hidden" name="jusqua" value={until} />
    </>
  ) : null

  // الخدّام إلى غاية النهار
  const wDays = workerLedger ? workerLedger.attendance.filter((l) => l.report_date <= until) : []
  const wMoney = workerLedger ? workerLedger.payments.filter((p) => p.paid_on <= until) : []
  const wTotals = workerLedger ? workerStatement(workerLedger.attendance, workerLedger.payments, until) : null
  // العهدة إلى غاية النهار
  const fAdv = floatLedger ? floatLedger.advances.filter((a) => a.given_on <= until) : []
  const fRet = floatLedger ? floatLedger.returns.filter((r) => r.returned_on <= until) : []
  const fCosts = floatLedger ? floatLedger.costs.filter((c) => c.report_date <= until) : []
  const fPays = floatLedger ? floatLedger.workerPays.filter((p) => p.paid_on <= until) : []
  const fTotals = floatLedger
    ? floatStatement({
        given: fAdv.filter((a) => !a.cancelled_at).map((a) => a.amount),
        returned: fRet.filter((r) => !r.cancelled_at).map((r) => r.amount),
        spent: fCosts.map((c) => c.amount),
        paidWorkers: fPays.filter((p) => !p.cancelled).map((p) => p.amount),
      })
    : null

  const row = 'flex flex-wrap items-start justify-between gap-2 border-b border-line py-2 last:border-0'

  return (
    <>
      <div className="no-print">
        <PageHeader title={k.title} lede={k.lede} />
        <Flash ok={sp.ok} err={sp.err} t={t} />
        {modes}

        <Card>
          <form id="kashf-pick" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11rem_auto] sm:items-end">
            <Field label={k.site}>
              <select id="kashf-site" name="chantier" defaultValue={site?.id ?? ''} className="ui-input min-h-11">
                <option value="">{k.pickSite}</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ref} · {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={k.person}>
              <select id="kashf-person" name="personne" defaultValue={worker ? `w:${worker.id}` : holder ? `u:${holder.id}` : ''} disabled={!site} className="ui-input min-h-11">
                <option value="">{site ? k.pickPerson : k.pickSiteFirst}</option>
                {holders.length > 0 && (
                  <optgroup label={k.holders}>
                    {holders.map((h) => (
                      <option key={h.id} value={`u:${h.id}`}>
                        {h.full_name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {workers.length > 0 && (
                  <optgroup label={k.workers}>
                    {workers.map((w) => (
                      <option key={w.id} value={`w:${w.id}`}>
                        {w.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </Field>
            <Field label={k.until}>
              <input id="kashf-until" name="jusqua" type="date" dir="ltr" max={today} defaultValue={until} className="ui-input min-h-11" />
            </Field>
            <button type="submit" className={`${btnPrimary} min-h-11`}>
              {k.show}
            </button>
          </form>
        </Card>
      </div>

      {!site || (!worker && !holder) ? (
        <div className="no-print mt-5">
          <Empty>{sites.length === 0 ? k.noSites : k.pickHint}</Empty>
        </div>
      ) : (
        <>
          <div className="no-print mt-5 flex flex-wrap items-center justify-end gap-2">
            {worker && (
              <Link href={`/${locale}/admin/chantiers/${site.id}/khlas/${worker.id}`} className={`${btnGhost} ${btnSmall}`}>
                {k.openWorker}
              </Link>
            )}
            <PrintButton label={k.print} className={`${btnGhost} ${btnSmall}`} />
          </div>

          <article id="kashf-doc" className="print-doc mt-3 rounded-xl border border-line bg-white p-4 sm:p-8">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <p className="display text-lg font-bold text-brand">{COMPANY.legalName[locale]}</p>
                <p className="text-xs text-muted">{k.title}</p>
              </div>
              <div className="text-end text-sm">
                <p className="font-bold text-ink">{worker ? worker.name : holder?.full_name}</p>
                <p className="text-xs text-muted">{worker ? k.workerLabel : k.holderLabel}</p>
                <p className="text-xs text-muted">
                  <span className="num">{ltr(site.ref)}</span> · {site.name}
                </p>
                <p className="text-xs text-muted">
                  {k.untilLabel} {formatDate(until)} · {k.printedOn} {formatDate(today)}
                </p>
              </div>
            </header>

            {worker && wTotals && (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted">{worker.unit === 'm2' ? k.meters : k.days}</dt>
                    <dd className="num text-base font-bold text-ink">{formatQuantity(wTotals.quantity)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.earned}</dt>
                    <dd className="num text-base font-bold text-ink">{money(wTotals.earned)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.taken}</dt>
                    <dd className="num text-base font-bold text-ink">{money(wTotals.advances + wTotals.paid + wTotals.settled)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{wTotals.balance < 0 ? k.balanceOver : k.balance}</dt>
                    <dd className={`num display text-xl font-extrabold ${wTotals.balance < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(wTotals.balance))}</dd>
                  </div>
                </dl>

                <h2 className="mt-6 text-sm font-bold text-brand">{k.daysTitle}</h2>
                {wDays.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-days" className="mt-2">
                    {wDays.map((l) => (
                      <li key={l.id} className={row}>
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
                )}

                <h2 className="mt-6 text-sm font-bold text-brand">{k.moneyTitle}</h2>
                {wMoney.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-money" className="mt-2">
                    {wMoney.map((p) => (
                      <li key={p.id} className={`${row} ${p.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(p.paid_on)}
                          <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                          <Pill tone={p.kind === 'advance' ? 'gold' : p.kind === 'settle' ? 'blue' : 'green'}>{kinds[p.kind] ?? p.kind}</Pill>
                          <span className="text-xs text-muted">
                            {p.method ? methods[p.method] : k.fromFloat} {p.reference ? `· ${p.reference}` : ''} · {p.payer}
                          </span>
                          {p.cancelled && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${p.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {holder && fTotals && (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <dt className="text-xs text-muted">{k.given}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.given)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.returned}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.returned)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.spent}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.spent)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{k.paidWorkers}</dt>
                    <dd className="num text-base font-bold text-ink">{money(fTotals.paidWorkers)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{fTotals.inHand < 0 ? k.inHandOver : k.inHand}</dt>
                    <dd className={`num display text-xl font-extrabold ${fTotals.inHand < 0 ? 'text-warn' : 'text-brand'}`}>{money(Math.abs(fTotals.inHand))}</dd>
                  </div>
                </dl>

                <h2 className="mt-6 text-sm font-bold text-brand">{k.givenTitle}</h2>
                {fAdv.length === 0 && fRet.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-float" className="mt-2">
                    {fAdv.map((a) => (
                      <li key={a.id} className={`${row} ${a.cancelled_at ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(a.given_on)}
                          <span className="num text-xs text-muted">{ltr(a.ref)}</span>
                          <Pill tone="green">{k.givenPill}</Pill>
                          <span className="text-xs text-muted">{methods[a.method] ?? a.method}</span>
                          {a.cancelled_at && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${a.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{money(a.amount)}</span>
                      </li>
                    ))}
                    {fRet.map((r) => (
                      <li key={r.id} className={`${row} ${r.cancelled_at ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(r.returned_on)}
                          <span className="num text-xs text-muted">{ltr(r.ref)}</span>
                          <Pill tone="gold">{k.returnedPill}</Pill>
                          <span className="text-xs text-muted">
                            {methods[r.method] ?? r.method} {r.reference ? `· ${r.reference}` : ''}
                          </span>
                          {r.cancelled_at && <Pill tone="red">{t.chantier.float.cancelled}</Pill>}
                        </span>
                        <span className={`num text-sm font-bold ${r.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{money(r.amount)}</span>
                        {canCancel && !r.cancelled_at && (
                          <form action={cancelFloatReturnAction} className="no-print flex w-full flex-wrap items-end gap-2">
                            {hidden}
                            <input type="hidden" name="user_id" value={holder.id} />
                            <input type="hidden" name="return_id" value={r.id} />
                            <input name="reason" required minLength={3} maxLength={300} placeholder={t.chantier.float.cancelReason} aria-label={`${t.chantier.float.cancelReason} — ${r.ref}`} className={`${inputCls} min-w-0 flex-1`} />
                            <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                              {t.chantier.float.cancel}
                            </button>
                          </form>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <h2 className="mt-6 text-sm font-bold text-brand">{k.spentTitle}</h2>
                {fCosts.length === 0 && fPays.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{k.none}</p>
                ) : (
                  <ul id="kashf-spent" className="mt-2">
                    {fPays.map((p) => (
                      <li key={p.id} className={`${row} ${p.cancelled ? 'opacity-60' : ''}`}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(p.paid_on)}
                          <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                          <Pill tone={p.kind === 'advance' ? 'gold' : 'green'}>{kinds[p.kind] ?? p.kind}</Pill>
                          <span className="text-xs text-muted">{p.worker}</span>
                        </span>
                        <span className={`num text-sm font-bold ${p.cancelled ? 'text-muted line-through' : 'text-ink'}`}>{money(p.amount)}</span>
                      </li>
                    ))}
                    {fCosts.map((c) => (
                      <li key={c.id} className={row}>
                        <span className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          {formatDate(c.report_date)}
                          <span>{c.label}</span>
                          {c.payee && <span className="text-xs text-muted">{c.payee}</span>}
                          <ReportStatusPill status={c.status} t={t} />
                        </span>
                        <span className="num text-sm font-bold text-ink">{money(c.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </article>

          {worker && canPay && wTotals && (
            <Card title={k.payTitle} hint={k.payHint} className="no-print mt-5">
              <form id="kashf-pay" action={recordOfficePaymentAction} className="grid scroll-mt-4 gap-3 sm:grid-cols-2">
                {hidden}
                <input type="hidden" name="worker_id" value={worker.id} />
                <Field label={k.amount}>
                  <input id="kp-amount" name="amount" required inputMode="decimal" dir="ltr" defaultValue={wTotals.balance > 0 ? String(wTotals.balance).replace('.', ',') : ''} className={`${inputCls} num min-h-11`} />
                </Field>
                <Field label={k.date}>
                  <input id="kp-date" name="paid_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input min-h-11" />
                </Field>
                <Field label={k.method}>
                  <select id="kp-method" name="method" defaultValue="virement" className="ui-input min-h-11">
                    {OFFICE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methods[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={k.reference} hint={k.referenceHint}>
                  <input id="kp-ref" name="reference" maxLength={60} dir="ltr" className={`${inputCls} min-h-11`} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label={t.chantier.float.note} optional={t.common.optional}>
                    <input id="kp-note" name="note" maxLength={300} className="ui-input" />
                  </Field>
                </div>
                <div>
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {k.paySave}
                  </button>
                </div>
              </form>
            </Card>
          )}

          {holder && canReturn && (
            <Card title={k.returnTitle} hint={k.returnHint} className="no-print mt-5">
              <form id="kashf-return" action={recordFloatReturnAction} className="grid scroll-mt-4 gap-3 sm:grid-cols-2">
                {hidden}
                <input type="hidden" name="user_id" value={holder.id} />
                <Field label={k.amount}>
                  <input id="kr-amount" name="amount" required inputMode="decimal" dir="ltr" className={`${inputCls} num min-h-11`} />
                </Field>
                <Field label={k.date}>
                  <input id="kr-date" name="returned_on" type="date" dir="ltr" required max={today} defaultValue={today} className="ui-input min-h-11" />
                </Field>
                <Field label={k.method}>
                  <select id="kr-method" name="method" defaultValue="especes" className="ui-input min-h-11">
                    {OFFICE_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methods[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={k.reference} hint={k.referenceHint}>
                  <input id="kr-ref" name="reference" maxLength={60} dir="ltr" className={`${inputCls} min-h-11`} />
                </Field>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <button type="submit" className={`${btnPrimary} min-h-11`}>
                    {k.returnSave}
                  </button>
                  <Link href={`/${locale}/admin/projets/${site.id}/ahda?pour=${holder.id}`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
                    {k.giveMore}
                  </Link>
                </div>
              </form>
            </Card>
          )}
        </>
      )}
    </>
  )
}
