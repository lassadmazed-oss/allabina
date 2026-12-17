-- «بطاقة اللّبنة» مخبّية على الزوّار والحرفاء (Saif 17/12/2026: «نخبيوها الساعة على خاطر مازلنا ما عندناش برشا شركاء
-- وما نحبوش نجوجموه الكليون كيف يدخل»). زرّ واحد في الإدارة (/admin/cartes) يحلّها كي يكثرو الشركاء.
-- مسكّرة بالأساس: الصفحة الأولى، أسفل الصفحة، Google، صفحتها، وحساب الحريف (إلاّ اللي عندو بطاقة ولّا طلب).
-- الشركاء يقعدو يحطّو التخفيض متاعهم من فضاءهم، وصفحة التحقّق متاع الـ QR تقعد تخدم.
create table card_settings (
  id boolean primary key default true check (id),
  public_open boolean not null default false,
  updated_by uuid references users (id),
  updated_at timestamptz not null default now()
);
alter table card_settings enable row level security;
insert into card_settings (id) values (true);

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
