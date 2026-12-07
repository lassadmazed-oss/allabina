-- «المدفوع إلى اليوم» و«كشف الدفعات» في فضاء الحريف (07/12/2026، «استوديو التصميم» C1 · C3):
-- اللي خلّصو الحريف فعلاً. الأقساط (project_installments) هي المتّفق عليه؛ هذا الجدول هو المقبوض.
-- كلّ دفعة تتسجّل مرّة، وتتلغى (cancelled_at) وما تتفسخش، باش الكشف يبقى صحيح والسجلّ كامل.
-- يزيد برك: لا يبدّل ولا يفسخ حتّى جدول قائم.

create table if not exists client_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete restrict,
  installment_id uuid references project_installments (id) on delete set null,
  amount numeric(16, 3) not null check (amount > 0),
  paid_on date not null,
  method text not null default 'virement' check (method in ('especes', 'cheque', 'virement', 'traite', 'autre')),
  reference text check (reference is null or char_length(trim(reference)) between 1 and 80),
  note text check (note is null or char_length(trim(note)) between 1 and 300),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users (id),
  check ((cancelled_at is null) = (cancelled_by is null))
);

create index if not exists client_payments_project_idx on client_payments (project_id, paid_on desc, created_at desc);
create index if not exists client_payments_installment_idx on client_payments (installment_id) where installment_id is not null;

alter table client_payments enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
