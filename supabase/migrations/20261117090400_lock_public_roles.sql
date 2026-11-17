-- القفل الثاني على القاعدة.
--
-- RLS بلا سياسات يمنع المفتاح العمومي من قراءة أيّ سطر — ذاك القفل الأوّل.
-- لكنّ Supabase يمنح الدورين anon و authenticated صلاحيات الجداول افتراضياً،
-- فلو أُطفئ RLS على جدولٍ خطأً يوماً ما لانفتح. نسحب الصلاحيات نفسها:
-- لا أحد يصل إلى مخطّط public إلّا الخادم بدور service_role.
--
-- (كرّاس الشروط §10.3: «Aucune donnée financière ou personnelle d'un citoyen
--  ne doit être accessible à un fournisseur» — ولا لأيّ متصفّح.)

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
