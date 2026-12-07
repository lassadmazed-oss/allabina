-- المرحلة 2 — ربط المعماري وطلبات اللقاء بملفّ المشروع + إدخال عرض المزوّد المعتمد في الديفي (06/12/2026)
--
-- 1. ملفّ المشروع يحمل المعماري المختار (`projects.architect_id`) وطلبات اللقاء (`partner_leads.project_id`, `preferred_date`, `meeting_mode`).
-- 2. عرض المزوّد (`supplier_quotes`) يمكن اعتماده للديفي وإدخاله كسطر مسعّر في إصدار ديفي مفتوح مع التتبّعية الكاملة
--    (`supplier_quote_id` على `estimate_items` و`estimate_item_materials` و`price_origin = 'supplier_quote'`).
-- يزيد برك — لا يمسّ أيّ بيانات قديمة ولا أيّ إصدار ديفي مصادَق عليه.

-- ── 1. المعماري وطلبات اللقاء في ملفّ المشروع ─────────────────────────────────

alter table projects
  add column if not exists architect_id uuid references suppliers (id) on delete set null;
create index if not exists projects_architect_idx on projects (architect_id) where architect_id is not null;

-- نقل المعماري المختار من المطالب المربوطة بمشاريع موجودة (بلا مساس بما كُتب يدوياً)
update projects p
set architect_id = hr.architect_id
from housing_requests hr
where hr.project_id = p.id
  and hr.architect_id is not null
  and p.architect_id is null;

alter table partner_leads
  add column if not exists project_id uuid references projects (id) on delete set null,
  add column if not exists preferred_date date,
  add column if not exists meeting_mode text;

alter table partner_leads drop constraint if exists partner_leads_meeting_mode_check;
alter table partner_leads add constraint partner_leads_meeting_mode_check
  check (meeting_mode is null or meeting_mode in ('call', 'visit', 'video'));
create index if not exists partner_leads_project_idx on partner_leads (project_id) where project_id is not null;

-- ── 2. اعتماد عرض المزوّد وإدخاله في الديفي ──────────────────────────────────

alter table supplier_quotes
  add column if not exists devis_approved_at timestamptz,
  add column if not exists devis_approved_by uuid references users (id),
  add column if not exists devis_version_id uuid references estimate_versions (id) on delete set null,
  add column if not exists devis_item_id uuid references estimate_items (id) on delete set null;

alter table estimate_items
  add column if not exists supplier_quote_id uuid references supplier_quotes (id) on delete set null;
create index if not exists estimate_items_quote_idx on estimate_items (supplier_quote_id) where supplier_quote_id is not null;

alter table estimate_item_materials
  add column if not exists supplier_quote_id uuid references supplier_quotes (id) on delete set null;

alter table estimate_item_materials drop constraint if exists estimate_item_materials_price_origin_check;
alter table estimate_item_materials add constraint estimate_item_materials_price_origin_check
  check (price_origin in ('reference', 'indicative', 'manual', 'choice', 'supplier_quote'));

-- الصلاحيات تبقى للخادم فقط
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
