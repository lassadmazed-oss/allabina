-- طلب السلعة سطور (11/12/2026، صاحب المشروع: «الشاف ينجم يختار السلعة من قائمة فيها برشا، وإذا حاجة موش موجودة
-- في القائمة يكتبها بيدو» … «تظهر لنا أقرب شركة للشانتي»، ثمّ «اي ابدا»).
--
-- 1. كلّ سطر: السلعة (مادّة من الكاتالوج، ولّا نصّ كتبو الشاف كي ما لقاهاش)، الكمّية والوحدة.
-- 2. site_needs.need يقعد: نصّ الطلب مكتوب من السطور (+ ملاحظة الشاف)، باش الشاشات والإشعارات القديمة تقعد تخدم.
--    الطلبات القديمة ما عندهاش سطور: تتقرا بالنصّ كيما كانت.
-- 3. «شكون يبيع؟» في شاشة الطلب يقرا السطور اللي عندها مادّة: أسوام الشركات المصادق عليها، الأقرب للحضيرة الأوّلين.
--
-- هذا الترحيل يزيد برك: جدول جديد، ما يبدّل حتّى سطر موجود.

create table if not exists site_need_lines (
  id uuid primary key default gen_random_uuid(),
  need_id uuid not null references site_needs (id) on delete cascade,
  position smallint not null check (position between 1 and 60),
  -- المادّة كي يختارها من القائمة؛ فارغة كي كتبها بيدو (ولّا المادّة تنحّات من الكاتالوج من بعد)
  material_id uuid references materials (id) on delete set null,
  -- الاسم كيما بان للشاف نهار الطلب (ولّا كيما كتبو)
  label text not null check (char_length(trim(label)) between 1 and 200),
  quantity numeric(14, 3) not null check (quantity > 0 and quantity <= 9999999),
  unit_code text references material_units (code),
  created_at timestamptz not null default now(),
  unique (need_id, position)
);
alter table site_need_lines enable row level security;
create index if not exists site_need_lines_need_idx on site_need_lines (need_id, position);
create index if not exists site_need_lines_material_idx on site_need_lines (material_id) where material_id is not null;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
