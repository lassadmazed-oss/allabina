-- السيكيوريتي قبل فتح الـSMS (24/11/2026، بقوله «إيه، ابدا بالزوز متاع الـSMS»).
--
-- 1. المحاولات والحدود كانت تُقرأ ثمّ تُكتب في طلبين: طلبات كثيرة في نفس اللحظة تقرأ نفس العدد وتتعدّى
--    كلّها — تخمين الكود بلا حدّ، ورسائل فوق حدّ الرقم وفوق السقف اليومي. الآن كلّ محاولة تُحسب في
--    القاعدة قبل المقارنة، وحجز الكود يعدّ ويكتب في نفس اللحظة، طلب بعد طلب.
-- 2. حساب يُفتح بكلمة سرّ برقم موش متاعك، وكي يدخل صاحب الرقم بالكود يلقى روحو في حساب يعرف كلمتو
--    غيرو. الآن: أوّل مرّة يثبت فيها الرقم بالكود، الحساب يرجع لصاحب الرقم وحدو (lib/phone-login.ts).

-- ── 1. متى ثبت الرقم بكود ──────────────────────────────────────
alter table citizens add column if not exists phone_verified_at timestamptz;

-- رقم تبدّل (الفريق يبدّلو من الإدارة) ما عادش ثابت: يثبت من جديد بأوّل كود
create or replace function on_citizen_phone_changed() returns trigger
language plpgsql as $$
begin
  if new.phone is distinct from old.phone then
    new.phone_verified_at := null;
  end if;
  return new;
end $$;
drop trigger if exists citizens_phone_changed_trg on citizens;
create trigger citizens_phone_changed_trg before update of phone on citizens
  for each row execute function on_citizen_phone_changed();

-- ── 2. محاولة على كود SMS: تُحسب قبل المقارنة ──────────────────────
-- يرجع بصمة الكود إن بقيت محاولة (والمحاولة تُحسب معها)، وإلّا لا شيء: مستعمل، منتهٍ، أو استُنفد.
create or replace function claim_phone_code_attempt(p_id uuid, p_max int) returns text
language sql as $$
  update phone_codes set attempts = attempts + 1
  where id = p_id and used_at is null and expires_at > now() and attempts < p_max
  returning code_hash
$$;

-- ── 3. محاولة على رمز الاسترجاع (حريف أو شريك/فريق): آخر رمز صالح، تُحسب قبل المقارنة ──
create or replace function claim_account_code_attempt(p_citizen uuid, p_user uuid, p_max int)
returns table (claimed_id uuid, claimed_purpose text, claimed_hash text, claimed_sent_to text)
language sql as $$
  update account_codes c set attempts = c.attempts + 1
  where c.id = (
      select a.id from account_codes a
      where a.used_at is null
        and ((p_citizen is not null and a.citizen_id = p_citizen) or (p_user is not null and a.user_id = p_user))
      order by a.created_at desc
      limit 1
    )
    and c.used_at is null and c.expires_at > now() and c.attempts < p_max
  returning c.id, c.purpose, c.code_hash, c.sent_to
$$;

-- ── 4. حجز كود SMS: الحدود تُعدّ والكود يُكتب في نفس اللحظة ──────────
-- طلب بعد طلب (قفل قصير في القاعدة، يتحلّ مع آخر الطلب، قبل ما تخرج الرسالة). يرجع null إن تحجز الكود،
-- وإلّا رمز الرفض: code_wait · code_too_many · code_cap — نفس ترتيب lib/sms.ts (الأخصّ أوّلاً).
-- السقف اليومي يعدّ الأكواد المحجوزة (حتّى اللي ما خرجتش): ما يتعدّاش أبداً عدد الرسائل اللي يخلّصها.
create or replace function reserve_phone_code(
  p_id uuid, p_phone text, p_full_name text, p_email text, p_code_hash text, p_ttl_minutes int,
  p_ip_hash text, p_next text, p_locale text,
  p_resend_seconds int, p_per_phone_hour int, p_per_phone_day int, p_per_ip_hour int, p_daily_cap int
) returns text
language plpgsql as $$
declare
  v_last timestamptz;
  v_phone_hour int;
  v_phone_day int;
  v_ip_hour int := 0;
  v_today int;
begin
  perform pg_advisory_xact_lock(hashtext('phone_codes.reserve'));

  select max(created_at), count(*) filter (where created_at >= now() - interval '1 hour'), count(*)
    into v_last, v_phone_hour, v_phone_day
    from phone_codes
    where phone = p_phone and created_at >= now() - interval '1 day';
  if v_last is not null and v_last > now() - make_interval(secs => p_resend_seconds) then
    return 'code_wait';
  end if;
  if v_phone_hour >= p_per_phone_hour or v_phone_day >= p_per_phone_day then
    return 'code_too_many';
  end if;

  if p_ip_hash is not null then
    select count(*) into v_ip_hour from phone_codes where ip_hash = p_ip_hash and created_at >= now() - interval '1 hour';
    if v_ip_hour >= p_per_ip_hour then
      return 'code_too_many';
    end if;
  end if;

  select count(*) into v_today from phone_codes where created_at >= now() - interval '1 day';
  if v_today >= p_daily_cap then
    return 'code_cap';
  end if;

  -- كود جديد يُبطل ما قبله لنفس الرقم
  update phone_codes set used_at = now() where phone = p_phone and used_at is null;
  insert into phone_codes (id, phone, full_name, email, code_hash, expires_at, ip_hash, next, locale)
    values (p_id, p_phone, p_full_name, p_email, p_code_hash, now() + make_interval(mins => p_ttl_minutes), p_ip_hash, p_next, p_locale);
  return null;
end $$;

create index if not exists phone_codes_created_idx on phone_codes (created_at desc);

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
