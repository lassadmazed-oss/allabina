import Link from 'next/link'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import OffWhen from '@/components/admin/kit/OffWhen'
import { Field, btnPrimary } from '@/components/ui'
import { recordExpenseAction } from '@/lib/actions/expenses'
import { EXPENSE_KINDS } from '@/lib/budget'
import type { Lot } from '@/lib/estimates'
import { todayIso } from '@/lib/form'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

/**
 * تسجيل مصروف حقيقي (السيناريو 11) — نفس النموذج في ميزانية المشروع وفي دفتر المصاريف.
 *
 * Expenses UX (owner 09/12/2026, «adding expenses doesn't work at all … the user experience is so bad»): the few things
 * in a clear order, what → how much → when → which project. On the ledger the project can be «بلا مشروع (مصاريف عامّة)»
 * (value 'general', read by recordExpenseAction; then no lot). The payee and the voucher number fold behind one line.
 */
export default function ExpenseForm({
  locale,
  t,
  lots,
  back,
  projectId,
  projects,
}: {
  locale: Locale
  t: Dict
  lots: Lot[]
  back: string
  /** مشروع محدَّد (صفحة ميزانيته)، أو قائمة يُختار منها */
  projectId?: string
  projects?: { id: string; ref: string; name: string }[]
}) {
  const x = t.expenses
  return (
    <form id="expense-form" action={recordExpenseAction} className="grid grid-cols-2 gap-3 @4xl:grid-cols-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {/* a missing or wrong field says so under itself, in words: never a form that silently does nothing */}
      <FieldMessages messages={x.need} fallback={x.needAny} />

      {/* 1 · what */}
      <div className="col-span-2 @4xl:col-span-3">
        <Field label={x.label}>
          <input id="exp-label" name="label" required minLength={2} maxLength={200} placeholder={x.whatPh} className="ui-input" />
        </Field>
      </div>
      <div className="col-span-1">
        <Field label={x.kind}>
          <select id="exp-kind" name="kind" defaultValue="labor" className="ui-input">
            {EXPENSE_KINDS.map((k) => (
              <option key={k} value={k}>
                {x.kinds[k]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {/* 2 · how much — «يعطينا الهور TVA، والTVA يحسبها وحدو، ويعطينا المونطون تو تاكس» (18/11/2026) */}
      <div className="col-span-1 @4xl:col-span-2">
        <Field label={x.amount}>
          <input id="exp-amount" name="amount" inputMode="decimal" dir="ltr" required pattern="\s*[0-9][0-9 .,]*\s*" placeholder="0,000" className="ui-input" />
        </Field>
      </div>
      <Field label={x.basis}>
        <select id="exp-basis" name="amount_basis" defaultValue="HT" className="ui-input">
          <option value="HT">{x.basisHt}</option>
          <option value="TTC">{x.basisTtc}</option>
        </select>
      </Field>
      <Field label={x.vatRate}>
        <input id="exp-vat" name="vat_rate" inputMode="decimal" dir="ltr" required pattern="\s*[0-9]+([.,][0-9]+)?\s*" defaultValue="19" title={x.vatHint} className="ui-input" />
      </Field>

      {/* 3 · when */}
      <Field label={t.common.date}>
        <input id="exp-date" name="expense_date" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className="ui-input" />
      </Field>

      {/* 4 · which project (and its lot) */}
      {projectId ? (
        <input type="hidden" name="project_id" value={projectId} />
      ) : (
        <div className="col-span-1 @4xl:col-span-2">
          <Field label={t.estimates.project}>
            <select id="exp-project" name="project_id" required defaultValue="" className="ui-input">
              <option value="" disabled>
                {x.pickProject}
              </option>
              <option value="general">{x.generalProject}</option>
              {(projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.ref} — ${p.name}`}
                </option>
              ))}
            </select>
          </Field>
          {/* «بلا مشروع»: ما ثمّاش لوط — الخانة تطفى */}
          <OffWhen watch="exp-project" value="general" target="exp-lot" />
        </div>
      )}
      <div className={projectId ? 'col-span-1 @4xl:col-span-3' : 'col-span-1'}>
        <Field label={t.estimates.lot}>
          <select id="exp-lot" name="work_category_id" defaultValue="" className="ui-input disabled:cursor-not-allowed disabled:opacity-50!">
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
      </div>
      {!projectId && (
        <p className="col-span-2 -mt-1 text-xs leading-5 text-muted @4xl:col-span-4">
          {(projects ?? []).length === 0 ? (
            // no open project to pick: say so, and the two ways out
            <>
              {x.noProject}{' '}
              <Link href={`/${locale}/admin/projets`} className="font-semibold text-brand underline-offset-4 hover:underline">
                {x.openProjects}
              </Link>
            </>
          ) : (
            x.generalHint
          )}
        </p>
      )}

      {/* the rest, folded: who was paid, the voucher's number */}
      <details id="exp-more" className="ak-fold col-span-2 mb-0 @4xl:col-span-4">
        <summary>
          {x.more} <span className="text-xs font-normal text-muted">({t.common.optional})</span>
        </summary>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <Field label={x.payee}>
            <input id="exp-payee" name="payee" maxLength={120} className="ui-input" />
          </Field>
          <Field label={x.source} hint={x.sourceHint}>
            <input id="exp-source" name="source" maxLength={120} className="ui-input" />
          </Field>
        </div>
      </details>

      <div className="col-span-2 @4xl:col-span-4">
        <button type="submit" className={btnPrimary}>
          {x.new}
        </button>
      </div>
    </form>
  )
}
