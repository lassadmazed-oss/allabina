-- حماية الفورمات العمومية من السبام (24/11/2026، بقوله «إيه، ابدا بحماية الفورمات من السبام»).
--
-- الفورمات اللي يبعثها الزائر بلا حساب (تسجيل شريك وحريف، الدخول، «نسيت كلمة السرّ»، طلبات الديفي
-- والاستشارة، «مهني تحبّ تخدم؟»، طلب الإشهار) كانت محدودة بالرقم اللي يكتبو بركة: روبوت يبدّل الرقم
-- في كلّ طلب يتعدّى. تسجيل الشريك يبعث إيميل ترحيب لأيّ عنوان يتكتب — الموقع يولّي يبعث إيميلات لناس
-- ما طلبوهاش من contact@. الآن: حدّ لكلّ جهاز (بصمة عنوان الشبكة، لا العنوان نفسه) في مدّة، وسقف
-- يومي للفورم الكلّ، يُعدّان ويُكتبان في نفس اللحظة.

create table if not exists form_hits (
  id bigint generated always as identity primary key,
  -- اسم الفورم: partner_signup، citizen_signup، login_ip، …
  form text not null check (form ~ '^[a-z_]{2,40}$'),
  -- بصمة (عنوان الشبكة، ولّا المعرّف المكتوب في الدخول) — لا شيء مقروء
  key_hash text check (key_hash is null or key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists form_hits_key_idx on form_hits (form, key_hash, created_at desc);
create index if not exists form_hits_day_idx on form_hits (form, created_at desc);
alter table form_hits enable row level security;

-- يحجز مرّة لفورم: يرجع null إن تقبلت، 'key' إن الجهاز (ولّا المعرّف) تعدّى حدّو في المدّة، 'day' إن
-- الفورم الكلّ تعدّى سقفو في 24 ساعة. طلب بعد طلب لنفس الفورم (قفل قصير يتحلّ مع آخر الطلب).
-- p_per_day فارغ: بلا سقف يومي (الدخول). وما فات يومين يتمحى، لنفس الفورم.
create or replace function take_form_slot(p_form text, p_key_hash text, p_window_minutes int, p_per_key int, p_per_day int)
returns text
language plpgsql as $$
declare
  v_key int := 0;
  v_day int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('form_hits:' || p_form));
  delete from form_hits where form = p_form and created_at < now() - interval '2 days';

  if p_key_hash is not null then
    select count(*) into v_key from form_hits
      where form = p_form and key_hash = p_key_hash and created_at >= now() - make_interval(mins => p_window_minutes);
    if v_key >= p_per_key then
      return 'key';
    end if;
  end if;

  if p_per_day is not null then
    select count(*) into v_day from form_hits where form = p_form and created_at >= now() - interval '1 day';
    if v_day >= p_per_day then
      return 'day';
    end if;
  end if;

  insert into form_hits (form, key_hash) values (p_form, p_key_hash);
  return null;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
