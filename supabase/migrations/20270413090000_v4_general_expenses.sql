-- General expenses (owner 09/12/2026, agent 4: «adding expenses doesn't work at all … the user experience is so bad»):
-- an expense the office pays that belongs to no worksite (rent, phone, fuel for the office car, a tax stamp…) is
-- recorded in the ledger «بلا مشروع (مصاريف عامّة)». Until now actual_expenses.project_id was required, so these
-- had nowhere to go.
--
-- What changes: project_id may be null. Two rules keep the ledger coherent:
--   · a general expense has no lot (a lot belongs to a project's budget);
--   · a supplier-invoice payment (payment_id) always stays on its project (record_payment sets it from the order).
-- Budget figures are unchanged: project_budget_overview and expense_amounts read by project, so a general expense
-- counts in the month's outflow (lib/esp-admin-queries.ts) and in the ledger, never in a project's budget.
-- Money stays immutable: the money_guard trigger is untouched (cancel with a reason, never update or delete).

alter table actual_expenses alter column project_id drop not null;

alter table actual_expenses drop constraint if exists actual_expenses_general_no_lot;
alter table actual_expenses add constraint actual_expenses_general_no_lot
  check (project_id is not null or work_category_id is null);

alter table actual_expenses drop constraint if exists actual_expenses_payment_has_project;
alter table actual_expenses add constraint actual_expenses_payment_has_project
  check (project_id is not null or payment_id is null);

comment on column actual_expenses.project_id is
  'The worksite this expense belongs to; null = a general (office) expense, with no lot and no invoice payment.';
