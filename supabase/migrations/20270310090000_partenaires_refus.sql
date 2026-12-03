-- الشركاء على طريقة مزاد، الجزء الرابع (03/12/2026): «Non retenues» — طلب شركة ينجم يترفض بسبب يقراه الشريك في
-- فضاءو، ويعاود يبعثو كي يصلّح (يرجع «ينتظر التفعيل»). الحالة الجديدة ما تتستعملش في نفس الترحيل (قاعدة Postgres).
alter type supplier_status add value if not exists 'rejected';

alter table suppliers
  add column if not exists rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 300),
  add column if not exists rejected_at timestamptz;
