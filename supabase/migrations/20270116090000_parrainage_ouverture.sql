-- الـCRM، الدفعة الرابعة (25/11/2026). خطّة الشركاء:
--   «الأسابيع 4–6: نوسّع في صفاقس ونغطّيو الأصناف الناقصة. نطلق الإحالات: كل شريك ينجم يعرّفنا على شريك آخر.»
--   «وقتاش نفتحو للعموم؟ … نستناو التغطية والجودة: عندنا مزوّدين بدلاء في الأصناف الأساسية، معماريين متاحين حسب
--   الخدمة المطلوبة، والكاتالوج ما فيهش منتجات أو شركاء وهميين ظاهرين كعروض حقيقية. وقبل الحملة نجرّبوا عمليًا طلب
--   سعر لمزوّد ومهمة لمعماري على مشروع تجريبي، من الإسناد حتى الردّ واعتماد اللبنة.»
-- إضافي: لا شيء قديم يتبدّل، ولا نوع إشعار جديد (الإحالة تبان في الـCRM: «جديد»، مصدرها «إحالة»).

-- ── 1. الإحالات ─────────────────────────────────────────────
-- الشريك اللي عرّفنا بالجهة (حسابو). يقعد حتّى كي يتنحّى الحساب: نعرفو منين جات (المصدر).
alter table partner_prospects add column referred_by uuid references suppliers (id) on delete set null;
create index partner_prospects_referred_idx on partner_prospects (referred_by, created_at) where referred_by is not null;

-- ── 2. الأصناف الأساسية ─────────────────────────────────────
-- المنسّق «يحدّد الأصناف والمناطق الناقصة كل أسبوع»: الأصناف اللي لازم يكون فيها زوز مزوّدين مفعّلين قبل الفتح.
create table opening_settings (
  id boolean primary key default true check (id),
  basic_categories text[] not null default '{}',
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
insert into opening_settings (id) values (true);
alter table opening_settings enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
