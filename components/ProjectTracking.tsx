import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { RequestStatusPill } from '@/components/gestion'
import { Card, Empty, Field, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { savePhaseAction } from '@/lib/actions/projects'
import { createRequestAction } from '@/lib/actions/purchases'
import type { Lot } from '@/lib/estimates'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

/** متابعة المشروع (§7.2) وشراءاته (§8.1) — قسمان في صفحة المشروع */

export type Phase = { code: string; name_ar: string; name_fr: string }
export type PhaseProgress = {
  phase_code: string
  planned_date: string | null
  actual_date: string | null
  responsible_id: string | null
  progress: number
  note: string | null
}

/** التقدّم العامّ: معدّل المراحل الثماني — مرحلة لم تُفتح تُحسب صفراً */
export const overallProgress = (phases: readonly Phase[], rows: readonly PhaseProgress[]): number =>
  phases.length === 0 ? 0 : Math.round(phases.reduce((sum, p) => sum + (rows.find((r) => r.phase_code === p.code)?.progress ?? 0), 0) / phases.length)

export function ProjectPhases({
  locale,
  t,
  projectId,
  phases,
  rows,
  staff,
  canManage,
}: {
  locale: Locale
  t: Dict
  projectId: string
  phases: Phase[]
  rows: PhaseProgress[]
  staff: { id: string; full_name: string }[]
  canManage: boolean
}) {
  const overall = overallProgress(phases, rows)
  return (
    <Card title={t.projects.phases} hint={t.projects.phasesHint} className="mt-5">
      <div id="phases" className="mb-4 flex scroll-mt-4 items-center gap-3">
        <span className="text-sm font-semibold">{t.projects.overallProgress}</span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div className="h-full bg-brand" style={{ width: `${overall}%` }} />
        </div>
        <span className="num text-sm font-bold text-brand">{ltr(`${overall} %`)}</span>
      </div>

      {canManage ? (
        <ul className="grid gap-2">
          {phases.map((p) => {
            const row = rows.find((r) => r.phase_code === p.code)
            return (
              <li key={p.code}>
                <form action={savePhaseAction} className="grid items-end gap-2 rounded-md bg-canvas p-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_9rem_9rem_10rem_5rem_auto]">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="project_id" value={projectId} />
                  <input type="hidden" name="phase_code" value={p.code} />
                  <span className="pb-2 text-sm font-bold text-brand">{nameOf(locale, p)}</span>
                  <Field label={t.projects.plannedDate}>
                    <input id={`ph-${p.code}-planned`} name="planned_date" type="date" dir="ltr" defaultValue={row?.planned_date ?? ''} className={inputCls} />
                  </Field>
                  <Field label={t.projects.actualDate}>
                    <input id={`ph-${p.code}-actual`} name="actual_date" type="date" dir="ltr" defaultValue={row?.actual_date ?? ''} className={inputCls} />
                  </Field>
                  <Field label={t.projects.responsible}>
                    <select id={`ph-${p.code}-resp`} name="responsible_id" defaultValue={row?.responsible_id ?? ''} className={inputCls}>
                      <option value="">—</option>
                      {staff.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t.projects.progress}>
                    <input id={`ph-${p.code}-progress`} name="progress" type="number" min={0} max={100} dir="ltr" defaultValue={row?.progress ?? 0} className={inputCls} />
                  </Field>
                  <button type="submit" className={`${btnGhost} ${btnSmall} mb-1`}>
                    {t.common.save}
                  </button>
                </form>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={thCls}>{t.projects.phase}</th>
                <th className={thCls}>{t.projects.plannedDate}</th>
                <th className={thCls}>{t.projects.actualDate}</th>
                <th className={thCls}>{t.projects.responsible}</th>
                <th className={thCls}>{t.projects.progress}</th>
              </tr>
            </thead>
            <tbody>
              {phases.map((p) => {
                const row = rows.find((r) => r.phase_code === p.code)
                return (
                  <tr key={p.code}>
                    <td className={`${tdCls} font-semibold`}>{nameOf(locale, p)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(row?.planned_date)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(row?.actual_date)}</td>
                    <td className={`${tdCls} text-muted`}>{staff.find((u) => u.id === row?.responsible_id)?.full_name ?? '—'}</td>
                    <td className={`${tdCls} num`}>{formatNumber(row?.progress ?? 0)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export type RequestLine = { id: string; ref: string; reason: string; status: string; estimated_amount: number | null; created_at: string }

export function ProjectPurchases({
  locale,
  t,
  projectId,
  requests,
  lots,
  canCreate,
}: {
  locale: Locale
  t: Dict
  projectId: string
  requests: RequestLine[]
  lots: Lot[]
  canCreate: boolean
}) {
  return (
    <Card title={t.projects.purchases} className="mt-5">
      {requests.length === 0 ? (
        <Empty>{t.projects.noPurchases}</Empty>
      ) : (
        <ul className="grid gap-2">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
              <span className="min-w-0">
                <Link href={`/${locale}/admin/achats/${r.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                  {ltr(r.ref)}
                </Link>
                <span className="ms-2 text-sm text-muted">{r.reason}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {r.estimated_amount !== null && <span className="num text-sm">{formatMoney(Number(r.estimated_amount), locale)}
                <AmountWords amount={Number(r.estimated_amount)} locale={locale} /></span>}
                <RequestStatusPill status={r.status} t={t} />
                <span className="text-xs text-faint">{formatDate(r.created_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {canCreate && (
        <form action={createRequestAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 @2xl:grid-cols-[14rem_10rem_1fr_auto] lg:items-end">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="project_id" value={projectId} />
          <Field label={t.purchases.lot} hint={t.purchases.lotHint}>
            <select id="pr-lot" name="work_category_id" defaultValue="" className={inputCls}>
              <option value="">{t.budget.general}</option>
              {lots
                .filter((l) => l.is_active)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {nameOf(locale, l)}
                  </option>
                ))}
            </select>
          </Field>
          <Field label={t.purchases.neededBy} optional={t.common.optional}>
            <input id="pr-date" name="needed_by" type="date" dir="ltr" className={inputCls} />
          </Field>
          <Field label={t.purchases.reason}>
            <input id="pr-reason" name="reason" required minLength={3} maxLength={500} className={inputCls} />
          </Field>
          <button type="submit" className={`${btnPrimary} lg:mb-6`}>
            {t.purchases.newRequest}
          </button>
        </form>
      )}
    </Card>
  )
}
