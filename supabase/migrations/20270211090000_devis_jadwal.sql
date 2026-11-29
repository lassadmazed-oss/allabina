-- الديفي يتحضّر في جدول «حضّر الديفي» (29/11/2026، صاحب المشروع على شاشة الديفي القديمة: «ما تبدل حتى شيء في الانترفاس
-- نتاع الدوفيات»). إصدار ديفي مازال يتحضّر يتحلّ في الجدول: ميتري «خدمة» مربوط بالإصدار (version_id) — الكمّيات والأسوام
-- فيه، و«ابعث للمصادقة» يعمّر نفس الإصدار (موش ديفي جديد). ميتري خدمة واحد لكلّ إصدار ما دام يتكتب.

alter table metres add column if not exists version_id uuid references estimate_versions (id) on delete set null;
create unique index if not exists metres_version_draft_idx on metres (version_id) where version_id is not null and status = 'draft';

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
