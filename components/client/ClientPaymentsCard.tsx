import AmountWords from '@/components/AmountWords'
import SubmitOnce from '@/components/SubmitOnce'
import { Card, Empty, Field, btnDanger, btnGhost, btnSmall } from '@/components/ui'
import { addClientPaymentAction, cancelClientPaymentAction } from '@/lib/actions/projects'
import { PAYMENT_METHODS, paymentsStatement, type InstallmentIn, type PaymentIn } from '@/lib/client-space-calc'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { todayIso } from '@/lib/form'

/**
 * «المقبوض من الحريف» في مالية المشروع (07/12/2026، «استوديو التصميم» C1 · C3): كلّ دفعة وصلت، مربوطة بقسط ولّا لا.
 * هي اللي تعمّر «المدفوع إلى اليوم» و«كشف الدفعات» في فضاء الحريف. الدفعة الغالطة تتلغى، ما تتفسخش.
 */
export default function ClientPaymentsCard({
  projectId,
  installments,
  payments,
  contractTtc,
  canManage,
  locale,
  t,
}: {
  projectId: string
  installments: InstallmentIn[]
  payments: PaymentIn[]
  contractTtc: number | null
  canManage: boolean
  locale: Locale
  t: Dict
}) {
  const d = t.clientSpace
  const statement = paymentsStatement(installments, payments, contractTtc)
  const labelOf = (id: string | null) => installments.find((i) => i.id === id)?.label ?? d.receiptNoInstallment
  const methodOf = (m: string) => (d.methods as Record<string, string>)[m] ?? m

  return (
    <Card title={d.receiptsTitle} hint={d.receiptsHint} className="mt-5">
      <div id="mqboudh" className="scroll-mt-4">
        {payments.length === 0 ? (
          <Empty>{d.receiptsNone}</Empty>
        ) : (
          <ol id="client-payments-list" className="grid gap-2">
            {payments.map((p) => (
              <li key={p.id} data-cancelled={p.cancelled_at ? 'yes' : 'no'} className={`grid gap-x-4 gap-y-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start ${p.cancelled_at ? 'border-dashed border-line opacity-60' : 'border-line'}`}>
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {formatDate(p.paid_on)} · {methodOf(p.method)}
                    {p.cancelled_at && <span className="ms-2 rounded-full bg-bad-soft px-2 py-0.5 text-[11px] font-bold text-bad">{d.receiptCancelled}</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {labelOf(p.installment_id)}
                    {p.reference && <span className="num ms-2">{ltr(p.reference)}</span>}
                  </p>
                </div>
                <div className="min-w-0 sm:text-end">
                  <span className={`num text-base font-bold ${p.cancelled_at ? 'text-muted line-through' : 'text-ink'}`}>{formatMoney(p.amount, locale)}</span>
                  <AmountWords amount={p.amount} locale={locale} />
                </div>
                {canManage && !p.cancelled_at && (
                  <form action={cancelClientPaymentAction} className="sm:col-span-2">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="project_id" value={projectId} />
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                      {d.receiptCancel}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ol>
        )}

        <dl id="client-payments-total" className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-canvas p-3">
            <dt className="text-xs font-semibold text-muted">{d.totalPaid}</dt>
            <dd className="num mt-1 text-base font-bold text-ink">
              {formatMoney(statement.paid, locale)}
              <AmountWords amount={statement.paid} locale={locale} />
            </dd>
          </div>
          <div className="rounded-lg border border-warn/25 bg-warn-soft p-3">
            <dt className="text-xs font-semibold text-warn">{d.totalRest}</dt>
            <dd className="num mt-1 text-base font-bold text-ink">
              {formatMoney(statement.rest, locale)}
              <AmountWords amount={statement.rest} locale={locale} />
            </dd>
          </div>
        </dl>

        {canManage && (
          <form action={addClientPaymentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={projectId} />
            {/* one payment per form (manager 10/12/2026): a new key each time the page is drawn; sent twice, it records once */}
            <input type="hidden" name="request_key" value={crypto.randomUUID()} />
            <Field label={d.receiptAmount}>
              <input id="pay-amount" name="amount" required inputMode="decimal" dir="ltr" maxLength={20} className="ui-input" />
            </Field>
            <Field label={d.receiptDate}>
              <input id="pay-date" name="paid_on" type="date" required dir="ltr" defaultValue={todayIso()} className="ui-input" />
            </Field>
            <Field label={d.receiptMethod}>
              <select id="pay-method" name="method" defaultValue="virement" className="ui-input">
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {methodOf(m)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={d.receiptInstallment} optional={t.common.optional}>
              <select id="pay-installment" name="installment_id" defaultValue="" className="ui-input">
                <option value="">{d.receiptNoInstallment}</option>
                {statement.lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={d.receiptRef} optional={t.common.optional}>
              <input id="pay-ref" name="reference" maxLength={80} dir="auto" className="ui-input" />
            </Field>
            <div className="flex items-end">
              <SubmitOnce id="pay-add" className={btnGhost} pendingLabel={t.common.sending}>
                {d.receiptAdd}
              </SubmitOnce>
            </div>
          </form>
        )}
      </div>
    </Card>
  )
}
