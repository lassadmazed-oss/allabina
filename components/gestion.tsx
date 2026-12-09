import AmountWords from '@/components/AmountWords'
import { Empty, Field, Pill, btnGhost, tdCls, type Tone } from '@/components/ui'
import { uploadProjectDocumentAction } from '@/lib/actions/expenses'
import { DOCUMENT_KINDS, type BudgetStatus } from '@/lib/budget'
import LargeFileInput from '@/components/LargeFileInput'
import { acceptOf, fileTypeLabel, sizeLabel } from '@/lib/files'
import { formatDate, formatMoney, ltr } from '@/lib/format'
import type { ProjectDoc } from '@/lib/gestion'
import type { Dict, Locale } from '@/lib/i18n'

/** قطع المرحلة 3 المشتركة: الحالات، جدول الميزانية، الوثائق */

const REQUEST_TONE: Record<string, Tone> = { draft: 'gray', submitted: 'amber', validated: 'green', refused: 'red', ordered: 'blue', cancelled: 'gray' }
const ORDER_TONE: Record<string, Tone> = { draft: 'gray', sent: 'blue', partially_received: 'amber', received: 'green', cancelled: 'gray' }

export function RequestStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={REQUEST_TONE[status] ?? 'gray'}>{(t.purchases.requestStatus as Record<string, string>)[status] ?? status}</Pill>
}

export function OrderStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={ORDER_TONE[status] ?? 'gray'}>{(t.purchases.orderStatus as Record<string, string>)[status] ?? status}</Pill>
}

export function BudgetAlert({ status, t }: { status: BudgetStatus; t: Dict }) {
  if (status.alert === 'over') return <Pill tone="red">{t.budget.alertOver}</Pill>
  if (status.alert === 'near') return <Pill tone="amber">{t.budget.alertNear}</Pill>
  return null
}

/** شريط: الملتزَم به من الميزانية (أزرق)، والمدفوع منه (ذهبي). أحمر عند التجاوز. */
export function BudgetBar({ status }: { status: BudgetStatus }) {
  const base = Math.max(status.current, status.committed, 0.001)
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / base) * 100)).toFixed(1)}%`
  return (
    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
      <div className={`absolute inset-y-0 start-0 ${status.alert === 'over' ? 'bg-bad' : 'bg-brand'}`} style={{ width: pct(status.committed) }} />
      <div className="absolute inset-y-0 start-0 bg-gold-light" style={{ width: pct(status.paid) }} />
      {status.alert === 'over' && <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ insetInlineStart: pct(status.current) }} />}
    </div>
  )
}

export type BudgetTableRow = { key: string; label: string; status: BudgetStatus; action?: React.ReactNode }

export function BudgetTable({ rows, total, locale, t }: { rows: BudgetTableRow[]; total: BudgetStatus; locale: Locale; t: Dict }) {
  const money = (n: number, cls = '') => <td className={`${tdCls} num ${cls}`}>{formatMoney(n, locale)}
  <AmountWords amount={n} locale={locale} /></td>
  const line = (label: React.ReactNode, s: BudgetStatus, key: string, strong = false, action?: React.ReactNode) => (
    <tr key={key} className={strong ? 'bg-canvas font-bold' : ''} data-total={strong ? '' : undefined}>
      <td className="ui-td">
        <span className="flex flex-wrap items-center gap-2">
          {label}
          <BudgetAlert status={s} t={t} />
        </span>
        <span className="mt-1.5 block min-w-32">
          <BudgetBar status={s} />
        </span>
      </td>
      {money(s.initial, 'text-muted')}
      {money(s.current)}
      {money(s.committed)}
      {money(s.paid)}
      {money(s.remaining, s.remaining < 0 ? 'font-bold text-bad' : '')}
      {money(s.finalEstimate)}
      {action !== undefined && <td className="ui-td">{action}</td>}
    </tr>
  )
  const withAction = rows.some((r) => r.action !== undefined)
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="ui-th">{t.estimates.lot}</th>
            <th className="ui-th">{t.budget.initial}</th>
            <th className="ui-th">{t.budget.current}</th>
            <th className="ui-th">{t.budget.committed}</th>
            <th className="ui-th">{t.budget.paid}</th>
            <th className="ui-th">{t.budget.remaining}</th>
            <th className="ui-th">{t.budget.finalEstimate}</th>
            {withAction && <th className="ui-th" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => line(r.label, r.status, r.key, false, withAction ? (r.action ?? null) : undefined))}
          {line(t.budget.total, total, 'total', true, withAction ? null : undefined)}
        </tbody>
      </table>
    </div>
  )
}

const fileCls =
  'block w-full text-sm text-muted file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand'

/** وثائق مشروع أو مطلب أو طلبية (§8.3): تُرفق وتُقرأ، ولا تُحذف */
export function ProjectDocuments({
  docs,
  locale,
  t,
  canAdd,
  projectId,
  back,
  link = {},
  kinds = DOCUMENT_KINDS,
  idPrefix = 'pdoc',
}: {
  docs: ProjectDoc[]
  locale: Locale
  t: Dict
  canAdd: boolean
  projectId: string
  back: string
  link?: { request_id?: string; order_id?: string }
  kinds?: readonly string[]
  /** بادئة معرّفات الخانات: صفحةٌ فيها نموذجان (وثائق البطاقة، والبلانات) لا تكرّر معرّفاً */
  idPrefix?: string
}) {
  const kindName = (k: string) => (t.purchases.documentKinds as Record<string, string>)[k] ?? k
  return (
    <>
      {docs.length === 0 ? (
        <Empty>{t.purchases.noDocuments}</Empty>
      ) : (
        <ul className="grid gap-2">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
              <a href={`/api/files/project/${d.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
                {d.title}
                <span className="num ms-2 text-xs font-normal text-faint">{ltr(`${fileTypeLabel(d.mime)} · ${sizeLabel(d.size_bytes)}`)}</span>
              </a>
              <span className="text-xs text-muted">
                {kindName(d.kind)} · {formatDate(d.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <form action={uploadProjectDocumentAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 @xl:grid-cols-[12rem_1fr_1fr_auto] lg:items-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="project_id" value={projectId} />
          {link.request_id && <input type="hidden" name="request_id" value={link.request_id} />}
          {link.order_id && <input type="hidden" name="order_id" value={link.order_id} />}
          <Field label={t.purchases.documentKind}>
            <select id={`${idPrefix}-kind`} name="kind" defaultValue={kinds[0]} className="ui-input">
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {kindName(k)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.materials.documentTitle} optional={t.common.optional}>
            <input id={`${idPrefix}-title`} name="title" maxLength={120} className="ui-input" />
          </Field>
          <Field label={t.common.file}>
            <LargeFileInput id={`${idPrefix}-file`} name="file" kind="project" required accept={acceptOf('project')} className={fileCls} labels={t.notify.bigFile} />
          </Field>
          <button type="submit" className={btnGhost}>
            {t.purchases.addDocument}
          </button>
        </form>
      )}
    </>
  )
}
