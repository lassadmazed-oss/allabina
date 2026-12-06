-- «اقتراحي وجودة الخدمة» في فضاء الحريف (06/12/2026):
-- الحريف يقيّم تجربته بالنجوم (1..5)، يبعث اقتراحاً للإدارة، ويقدر يصوّر أو يرفع فيديو قصير
-- (يُصغَّر حجمه تلقائياً في المتصفّح) يمشي مباشرة للإدارة والمونتاج للنشر على قصص النجاح ووسائل التواصل الاجتماعي.
-- يزيد برك (Add-only): لا يغيّر ولا يحذف أيّ جدول قائم.

create table if not exists citizen_feedback (
  id uuid primary key default gen_random_uuid(),
  citizen_id uuid not null references citizens(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  message text not null default '',
  video_path text,
  video_mime text,
  video_size integer,
  allow_social boolean not null default true,
  status text not null default 'new' check (status in ('new', 'montage', 'published', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists idx_citizen_feedback_citizen on citizen_feedback (citizen_id, created_at desc);
create index if not exists idx_citizen_feedback_status on citizen_feedback (status, created_at desc);

alter table citizen_feedback enable row level security;
