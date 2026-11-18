import { Field, btnPrimary, inputCls } from '@/components/ui'
import { recordExpenseAction } from '@/lib/actions/expenses'
import { EXPENSE_KINDS } from '@/lib/budget'
import type { Lot } from '@/lib/estimates'
import { todayIso } from '@/lib/form'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'

/** تسجيل مصروف حقيقي (السيناريو 11) — نفس النموذج في ميزانية المشروع وفي دفتر المصاريف */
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
  return (
    <form action={recordExpenseAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {projectId ? (
        <input type="hidden" name="project_id" value={projectId} />
      ) : (
        <Field label={t.estimates.project}>
          <select id="exp-project" name="project_id" required defaultValue="" className={inputCls}>
            <option value="" disabled>
              —
            </option>
            {(projects ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.ref} — ${p.name}`}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={t.estimates.lot}>
        <select id="exp-lot" name="work_category_id" defaultValue="" className={inputCls}>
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
      <Field label={t.expenses.kind}>
        <select id="exp-kind" name="kind" defaultValue="labor" className={inputCls}>
          {EXPENSE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t.expenses.kinds[k]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.common.date}>
        <input id="exp-date" name="expense_date" type="date" dir="ltr" required max={todayIso()} defaultValue={todayIso()} className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.expenses.label}>
          <input id="exp-label" name="label" required minLength={2} maxLength={200} className={inputCls} />
        </Field>
      </div>
      <Field label={t.expenses.amount}>
        <input id="exp-amount" name="amount" inputMode="decimal" dir="ltr" required placeholder="0,000" className={inputCls} />
      </Field>
      {/* «يعطينا الهور TVA، والTVA يحسبها وحدو، ويعطينا المونطون تو تاكس» (18/11/2026) */}
      <Field label={t.expenses.basis}>
        <select id="exp-basis" name="amount_basis" defaultValue="HT" className={inputCls}>
          <option value="HT">{t.expenses.basisHt}</option>
          <option value="TTC">{t.expenses.basisTtc}</option>
        </select>
      </Field>
      <Field label={t.expenses.vatRate} hint={t.expenses.vatHint}>
        <input id="exp-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue="19" className={inputCls} />
      </Field>
      <Field label={t.expenses.payee} optional={t.common.optional}>
        <input id="exp-payee" name="payee" maxLength={120} className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.expenses.source} optional={t.common.optional} hint={t.expenses.sourceHint}>
          <input id="exp-source" name="source" maxLength={120} className={inputCls} />
        </Field>
      </div>
      <div className="sm:col-span-2 lg:col-span-4">
        <button type="submit" className={btnPrimary}>
          {t.expenses.new}
        </button>
      </div>
    </form>
  )
}
