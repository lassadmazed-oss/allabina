import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Btn, Empty, Field, FormGrid, PageHead, Pill, Section, Sheet, Submit } from '@/components/admin/kit'
import { correctionWhat, quarterLabel } from '@/components/admin/prime/CorrectionsList'
import { primeMoney, primeSigned } from '@/components/admin/prime/PrimeCards'
import PrimeNotice from '@/components/admin/prime/PrimeNotice'
import QuarterNav from '@/components/admin/prime/QuarterNav'
import {
  addPrimeAdjustmentAction,
  approvePrimeStatementAction,
  payPrimeRowAction,
  removePrimeAdjustmentAction,
  reopenPrimeStatementAction,
} from '@/lib/actions/prime'
import { requireStaff } from '@/lib/auth'
import { dayText } from '@/lib/fariq'
import { fillText, formatNumber } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { PAY_METHODS, costOf, isPayMethod, pctLabel, primeRoles, quarterFromKey, shiftQuarter, statementLeftover, statementParts, statementTotal, type MoneySource, type PrimeSettings } from '@/lib/prime'
import { getPrimeBoard, getPrimeStatement, type StatementRow } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).kTitle }
}

/**
 * «كشف البريم» — القطعة 3أ (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»). الأرقام اللي تثبّتت نهار «سكّر الثلاثي»:
 * المراجعة («زيد ولّا نقّص»، staff.manage)، القبول (المدير العامّ)، والخلاص لكلّ موظّف (expenses.pay). المالية ما
 * عندهاش staff.read: الصفحة تتحلّ للّي يشوف الفريق ولّا للّي يخلّص.
 */
export default async function PrimeStatementPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; ok?: string; err?: string; open?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const session = await requireStaff(locale)
  const canTeam = session.permissions.has('staff.read')
  const canPay = session.permissions.has('expenses.pay')
  if (!canTeam && !canPay) redirect(`/${locale}/interdit`)
  const canManage = session.permissions.has('staff.manage')
  const isGm = canManage && session.roles.includes('super_admin')
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const [{ rules, settings }, st] = await Promise.all([getPrimeBoard(), getPrimeStatement(quarter.key)])

  const team = `/${locale}/admin/equipe`
  const path = `${team}/primes/kashf`
  const here = `${path}?q=${quarter.key}`
  const dt = (m: number) => primeMoney(m, locale)
  const roles = primeRoles(rules)
  const roleName = (ar: string | null) => (ar ? (locale === 'fr' && roles.find((r) => r.ar === ar)?.fr) || ar : null)
  const qName = fillText(d.quarterName[quarter.q], { y: quarter.year })

  const head = (
    <>
      <PageHead back={canTeam ? { href: `${team}/primes/trimestre?q=${quarter.key}`, label: d.kBackQuarter } : { href: `/${locale}/admin`, label: d.kLink }} title={d.kTitle} sub={d.kSub} />
      <QuarterNav quarter={quarter} today={today} path={path} locale={locale} d={d} running={null} />
    </>
  )
  if (!st) {
    return (
      <>
        {head}
        <PrimeNotice ok={sp.ok} err={sp.err} d={d} />
        <Empty ai="roadmap" title={d.kNone} />
        {canTeam ? (
          <p className="mt-3">
            <Btn href={`${team}/primes/trimestre?q=${quarter.key}`} kind="line">
              {d.kBackQuarter}
            </Btn>
          </p>
        ) : null}
      </>
    )
  }

  const review = st.status === 'review'
  // القطعة 3ب: المبلغ النهائي = البريم + الصندوق + الزيادات/الخصومات + التصحيحات + الباقي المرحّل (ما يهبطش تحت الصفر)
  const totalOf = (r: StatementRow) => statementTotal(r.prime, r.jar, statementParts(r))
  const adjOf = (r: StatementRow) => statementParts(r).reduce((s, a) => s + a, 0)
  const prevName = quarterLabel(shiftQuarter(quarter, -1).key, d)
  const jarShared = Math.max(0, st.jarOwn + st.jarCarryIn + st.jarCorrection)
  const rows = [...st.rows].sort((a, b) => totalOf(b) - totalOf(a) || a.name.localeCompare(b.name))
  const sum = (f: (r: StatementRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  const grand = sum(totalOf)
  const paidSum = sum((r) => r.paid?.amount ?? 0)
  const anyPaid = rows.some((r) => r.paid)
  // الإعدادات وقت التسكير (الهوامش والخطّ الأحمر)، والناقص من توّا
  const snap = { ...settings, ...(st.settings as Partial<PrimeSettings>) } as PrimeSettings
  const cost = costOf(grand, st.money as Partial<Record<MoneySource, number>>, snap)
  const lineName = (l: StatementRow['lines'][number]) =>
    l.source === 'activity' ? (locale === 'fr' && l.unitFr) || l.unitAr || '—' : (d.sourceShort as Record<string, string>)[l.source] ?? l.source
  const signed = (m: number) => primeSigned(m, locale)
  const methodName = (m: string) => (isPayMethod(m) ? d.methods[m] : m)
  const openErr = (id: string) => sp.open === id && !!sp.err
  const sheetErr = ['adjust', 'approve', ...rows.map((r) => `pay-${r.id}`)].some(openErr)

  return (
    <>
      {head}
      {!sheetErr ? <PrimeNotice ok={sp.ok} err={sp.err} d={d} /> : null}

      <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <Pill tone={review ? 'warn' : 'ok'}>{d.status[st.status]}</Pill>
            <span className="text-sm text-ink-soft">{fillText(d.closedBy, { name: st.closedBy ?? '—', date: dayText(st.closedAt.slice(0, 10)) })}</span>
          </p>
          {st.approvedAt ? <p className="mt-1 text-sm text-ink-soft">{fillText(d.approvedBy, { name: st.approvedBy ?? '—', date: dayText(st.approvedAt.slice(0, 10)) })}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {review && canManage && rows.length ? (
            <Btn sheet="adjust" kind="line" size="sm" ai="calculator">
              {d.adjustBtn}
            </Btn>
          ) : null}
          {review && isGm ? (
            <Btn sheet="approve" kind="gold" size="sm" ai="medal">
              {d.approveBtn}
            </Btn>
          ) : null}
          <Btn href={`${path}/imprimer?q=${quarter.key}`} kind="line" size="sm">
            {d.printBtn}
          </Btn>
          {!review && isGm && !anyPaid ? (
            <form action={reopenPrimeStatementAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="quarter" value={quarter.key} />
              <Submit kind="quiet" size="sm" pending={d.saving}>
                {d.reopenBtn}
              </Submit>
            </form>
          ) : null}
        </div>
        {review && !isGm ? <p className="w-full text-xs text-muted">{d.approveWaitGm}</p> : null}
        {!review && isGm && !anyPaid ? <p className="w-full text-xs text-muted">{d.reopenHint}</p> : null}
      </section>

      <Section id="kashf" title={qName}>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr>
                <th className="ui-th">{d.kCols.person}</th>
                <th className="ui-th text-end">{d.kCols.prime}</th>
                <th className="ui-th text-end">{d.kCols.jar}</th>
                <th className="ui-th">{d.kCols.adjust}</th>
                <th className="ui-th text-end">{d.kCols.total}</th>
                <th className="ui-th">{d.kCols.paid}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const total = totalOf(r)
                return (
                  <tr key={r.id} id={`row-${r.id}`}>
                    <td className="ui-td">
                      <bdi className="font-semibold text-ink">{r.name}</bdi>
                      {r.away ? (
                        <span className="block text-xs text-warn">{d.corrAway}</span>
                      ) : (
                        <span className="block text-xs text-muted">
                          {r.role ? <bdi>{roleName(r.role)}</bdi> : <span className="text-warn">{d.noRole}</span>}
                          {' · '}
                          {fillText(d.daysOf, { n: formatNumber(r.days) })}
                        </span>
                      )}
                      <a href={`${path}/waraqa?q=${quarter.key}&row=${r.id}`} className="mt-1 inline-block text-xs font-semibold text-brand underline-offset-2 hover:underline">
                        {d.slipBtn}
                      </a>
                    </td>
                    <td className="ui-td text-end">
                      <span className="num">{dt(r.prime)}</span>
                      {r.lines
                        .filter((l) => l.amount > 0)
                        .map((l, i) => (
                          <span key={`${l.ruleId}-${i}`} className="block whitespace-nowrap text-xs text-muted">
                            {lineName(l)} <span className="num">{dt(l.amount)}</span>
                          </span>
                        ))}
                    </td>
                    <td className="ui-td num text-end">{st.jarReleased ? dt(r.jar) : <span className="text-muted">—</span>}</td>
                    <td className="ui-td">
                      {r.adjustments.length === 0 && r.corrections.length === 0 && !r.debtIn ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <ul className="grid gap-1">
                          {r.corrections.map((c) => (
                            <li key={c.id} className="min-w-0">
                              <span className={`num font-semibold ${c.amount < 0 ? 'text-bad' : 'text-ok'}`}>{signed(c.amount)}</span>
                              <span className="block text-xs text-ink-soft">{correctionWhat(c, d)}</span>
                            </li>
                          ))}
                          {r.debtIn ? (
                            <li className="min-w-0">
                              <span className="num font-semibold text-bad">{signed(r.debtIn)}</span>
                              <span className="block text-xs text-ink-soft">{fillText(d.debtLine, { q: prevName })}</span>
                            </li>
                          ) : null}
                          {r.adjustments.map((a) => (
                            <li key={a.id} className="flex items-start justify-between gap-2">
                              <span className="min-w-0">
                                <span className={`num font-semibold ${a.amount < 0 ? 'text-bad' : 'text-ok'}`}>{signed(a.amount)}</span>
                                <span className="block text-xs text-ink-soft">{locale === 'fr' ? `« ${a.note} »` : `«${a.note}»`}</span>
                                <span className="block text-xs text-muted">{fillText(d.adjustBy, { name: a.createdBy ?? '—', date: dayText(a.createdAt.slice(0, 10)) })}</span>
                              </span>
                              {review && canManage ? (
                                <form action={removePrimeAdjustmentAction} className="shrink-0">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="quarter" value={quarter.key} />
                                  <input type="hidden" name="id" value={a.id} />
                                  <Submit kind="quiet" size="sm" pending={d.saving}>
                                    {d.adjustRemove}
                                  </Submit>
                                </form>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="ui-td text-end">
                      <span className="num font-bold text-ink">{dt(total)}</span>
                      <AmountWords amount={total / 1000} locale={locale} />
                      {statementLeftover(r.prime, r.jar, statementParts(r)) < 0 && !r.away ? (
                        <span className="mt-1 block text-xs text-warn">{fillText(d.leftoverNote, { amount: signed(statementLeftover(r.prime, r.jar, statementParts(r))) })}</span>
                      ) : null}
                    </td>
                    <td className="ui-td">
                      {r.paid ? (
                        <>
                          <Pill tone="ok">{fillText(d.paidOn, { date: dayText(r.paid.on), method: methodName(r.paid.method) })}</Pill>
                          {r.paid.ref ? <span dir="ltr" className="num block text-xs text-muted">{r.paid.ref}</span> : null}
                          <span className="block text-xs text-muted">{fillText(d.paidBy, { name: r.paid.by ?? '—' })}</span>
                        </>
                      ) : total <= 0 ? (
                        <span className="text-muted">—</span>
                      ) : review ? (
                        <span className="text-xs text-muted">{d.payWait}</span>
                      ) : canPay ? (
                        <Btn sheet={`pay-${r.id}`} kind="gold" size="sm" ai="wallet">
                          {d.payBtn}
                        </Btn>
                      ) : (
                        <span className="text-xs text-muted">{d.unpaid}</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th className="ui-th">{d.qTotal}</th>
                <th className="ui-th num text-end">{dt(sum((r) => r.prime))}</th>
                <th className="ui-th num text-end">{dt(sum((r) => r.jar))}</th>
                <th className="ui-th num">{signed(sum(adjOf))}</th>
                <th className="ui-th num text-end">{dt(grand)}</th>
                <th className="ui-th">
                  <span className="block text-xs font-normal text-muted">
                    {d.kPaidSum} <span className="num">{dt(paidSum)}</span>
                  </span>
                  <span className="block text-xs font-normal text-muted">
                    {d.kLeftSum} <span className="num">{dt(Math.max(0, grand - paidSum))}</span>
                  </span>
                </th>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">{d.floorNote}</p>
      </Section>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-3">
          <h2 className="text-sm font-semibold text-ink-soft">{d.jar}</h2>
          <dl className="mt-2 grid gap-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{d.jarOwn}</dt>
              <dd className="num">{dt(st.jarOwn)}</dd>
            </div>
            {st.jarCarryIn > 0 ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{d.jarCarryIn}</dt>
                <dd className="num">{dt(st.jarCarryIn)}</dd>
              </div>
            ) : null}
            {st.jarCorrections.map((c) => (
              <div key={c.id} className="flex justify-between gap-3">
                <dt className="text-muted">{correctionWhat(c, d)}</dt>
                <dd className={`num ${c.amount < 0 ? 'text-bad' : 'text-ok'}`}>{signed(c.amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3">
              <dt className="font-semibold text-ink">{st.jarReleased ? d.jarShared : d.jarCarryOut}</dt>
              <dd className="text-end">
                <span className="num font-bold">{dt(st.jarReleased ? jarShared : st.jarCarryOut)}</span>
                <AmountWords amount={(st.jarReleased ? jarShared : st.jarCarryOut) / 1000} locale={locale} />
              </dd>
            </div>
          </dl>
        </section>
        <section className={`rounded-xl border p-3 ${cost.level === 'over' ? 'border-bad' : cost.level === 'near' ? 'border-warn' : 'border-line'} bg-surface`}>
          <h2 className="text-sm font-semibold text-ink-soft">{d.costTitle}</h2>
          <p className="mt-2 text-sm text-ink">{fillText(d.approveCost, { total: dt(grand), pct: pctLabel(cost.ratioBp), ceiling: pctLabel(snap.ceiling_bp) })}</p>
          {cost.level === 'over' ? <p className="mt-1 text-sm font-semibold text-bad">{d.approveOver}</p> : null}
        </section>
      </div>

      {review && canManage && rows.length ? (
        <Sheet
          id="adjust"
          title={d.adjustTitle}
          kicker={qName}
          closeLabel={d.close}
          size="wide"
          defaultOpen={openErr('adjust')}
          closeHref={here}
          notice={openErr('adjust') ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="adjust-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <p className="mb-3 text-sm text-ink-soft">{d.adjustHint}</p>
          <form id="adjust-form" action={addPrimeAdjustmentAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="quarter" value={quarter.key} />
            <FormGrid>
              <Field label={d.adjustPerson} required={d.required}>
                <select name="row_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {[...rows]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {dt(totalOf(r))}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={d.adjustSign} required={d.required}>
                <select name="sign" required defaultValue="plus" className="ui-input">
                  <option value="plus">{d.signs.plus}</option>
                  <option value="minus">{d.signs.minus}</option>
                </select>
              </Field>
              <Field label={d.adjustAmount} required={d.required}>
                <input name="amount" required inputMode="decimal" dir="ltr" className="ui-input" />
              </Field>
              <Field label={d.adjustNote} hint={d.adjustNoteHint} required={d.required} wide>
                <input name="note" required minLength={2} maxLength={300} dir="auto" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      ) : null}

      {review && isGm ? (
        <Sheet
          id="approve"
          title={d.approveTitle}
          kicker={qName}
          closeLabel={d.close}
          defaultOpen={openErr('approve')}
          closeHref={here}
          notice={openErr('approve') ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="approve-form" kind="gold" pending={d.saving}>
              {d.approveBtn}
            </Submit>
          }
        >
          <p className="text-sm text-ink">{fillText(d.approveCost, { total: dt(grand), pct: pctLabel(cost.ratioBp), ceiling: pctLabel(snap.ceiling_bp) })}</p>
          <AmountWords amount={grand / 1000} locale={locale} />
          {cost.level === 'over' ? <p className="ak-notice mt-3 text-sm font-semibold">{d.approveOver}</p> : null}
          <p className="mt-3 text-sm text-ink-soft">{d.approveHint}</p>
          <form id="approve-form" action={approvePrimeStatementAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="quarter" value={quarter.key} />
          </form>
        </Sheet>
      ) : null}

      {!review && canPay
        ? rows
            .filter((r) => !r.paid && totalOf(r) > 0)
            .map((r) => (
              <Sheet
                key={r.id}
                id={`pay-${r.id}`}
                title={`${d.payTitle} — ${r.name}`}
                kicker={qName}
                closeLabel={d.close}
                defaultOpen={openErr(`pay-${r.id}`)}
                closeHref={here}
                notice={openErr(`pay-${r.id}`) ? <PrimeNotice err={sp.err} d={d} /> : undefined}
                footer={
                  <Submit form={`pay-form-${r.id}`} kind="gold" pending={d.saving}>
                    {d.payBtn}
                  </Submit>
                }
              >
                <p className="text-sm text-ink-soft">{d.payAmount}</p>
                <p className="num text-xl font-extrabold text-ink">{dt(totalOf(r))}</p>
                <AmountWords amount={totalOf(r) / 1000} locale={locale} />
                <form id={`pay-form-${r.id}`} action={payPrimeRowAction} className="mt-3">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="quarter" value={quarter.key} />
                  <input type="hidden" name="row_id" value={r.id} />
                  <FormGrid>
                    <Field label={d.payDate} required={d.required}>
                      <input name="paid_on" type="date" required defaultValue={today} max={today} dir="ltr" className="ui-input" />
                    </Field>
                    <Field label={d.payMethod} required={d.required}>
                      <select name="method" required defaultValue="transfer" className="ui-input">
                        {PAY_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {d.methods[m]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={d.payRef} hint={d.payRefHint} optional={d.optional} wide>
                      <input name="ref" maxLength={80} dir="ltr" className="ui-input" />
                    </Field>
                  </FormGrid>
                </form>
              </Sheet>
            ))
        : null}
    </>
  )
}
