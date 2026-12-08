-- «الإعدادات» في فضاء الحريف (صاحب المشروع، 08/12/2026: «the settings page where he can change password or delete
-- account, can change phone number of course + SMS verification, cleanly»). هنا «احذف حسابي» بالطريقة الآمنة:
--
--   - حريف عندو مشروع (ملفّ مشروع، عقد، دفعات)، مطلب مقبول ولّا يتخدم، عرض قبلو، ولّا الحساب نفسو حساب فريق
--     ولّا شركة: ما يتحذفش وحدو. الصفحة تقلّو «كلّمنا باش نسكّرو حسابك».
--   - ما عندوش: الدخول يتسكّر (الحساب موقوف، وإيميل الدخول يتبدّل باش نفس الرقم ينجم يتسجّل من جديد)، واسمو
--     ورقمو وإيميلو وعنوانو يتمحاو من ملفّو. المطالب والعروض والتاريخ والوثائق يقعدو كيما هوما (يتحطّو في السلّة
--     كيما «احذف» متاع الفريق)؛ ما يتمسح حتّى مطلب ولا عرض ولا ديفي ولا عقد ولا دفعة. سجلّ المتابعة ما يتمسّش.
--
-- الفحص والتسكير في نفس اللحظة (close_citizen_account): الصفحة تسأل نفس السؤال (citizen_close_blocker) باش تعرف
-- شنوّة تورّي، والحذف يعاود يسألو وهو شادّ الملفّ ومطالبو.

-- ── 1. الحساب تسكّر بطلب صاحبو؛ الرقم يولّي فارغ — للحسابات المسكّرة برك ──────────────────────
alter table citizens add column if not exists closed_at timestamptz;
alter table citizens alter column phone drop not null;
alter table citizens drop constraint if exists citizens_phone_kept;
alter table citizens add constraint citizens_phone_kept check (phone is not null or closed_at is not null);

-- ── 2. شنوّة يمنع الحذف: 'shared' (الحساب حساب فريق ولّا شركة زادة) · 'project' · ولّا لا شيء ──────────
create or replace function citizen_close_blocker(p_citizen uuid) returns text
language sql stable as $$
  select case
    when exists (
      select 1 from citizens c join users u on u.id = c.user_id
       where c.id = p_citizen
         and (u.kind <> 'citizen'
              or exists (select 1 from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = u.id and r.code <> 'citoyen')
              or exists (select 1 from suppliers s where s.user_id = u.id))
    ) then 'shared'
    when exists (
      select 1 from housing_requests r
       where r.citizen_id = p_citizen
         and (r.project_id is not null or r.status in ('accepted_conditional', 'in_progress', 'completed'))
    ) then 'project'
    when exists (
      select 1 from client_offers o join housing_requests r on r.id = o.request_id
       where r.citizen_id = p_citizen and o.status = 'accepted'
    ) then 'project'
    else null
  end
$$;

-- ── 3. التسكير: يرجع 'ok'، 'closed' (تسكّر قبل)، ولّا سبب المنع ─────────────────────────────
create or replace function close_citizen_account(p_citizen uuid, p_user uuid) returns text
language plpgsql as $$
declare
  c citizens;
  v_block text;
  v_at timestamptz := now();
begin
  select * into c from citizens where id = p_citizen for update;
  if not found or c.user_id is distinct from p_user then
    raise exception 'citizen not found';
  end if;
  if c.closed_at is not null then
    return 'closed';
  end if;
  -- مطالبو مشدودين حتّى يكمل: ما يتربطش بيهم مشروع في الوسط
  perform 1 from housing_requests where citizen_id = p_citizen for update;
  v_block := citizen_close_blocker(p_citizen);
  if v_block is not null then
    return v_block;
  end if;

  update citizens
     set full_name = 'حساب محذوف', phone = null, email = null, address = null, closed_at = v_at,
         deleted_at = coalesce(deleted_at, v_at), deleted_by = coalesce(deleted_by, p_user)
   where id = p_citizen;
  update housing_requests set deleted_at = v_at, deleted_by = p_user where citizen_id = p_citizen and deleted_at is null;
  -- معطياتو الشخصية اللي ماهيش مطلب ولا عرض: الوضعية العائلية والمالية، والأجهزة المعروفة
  delete from financial_profiles where citizen_id = p_citizen;
  delete from citizen_devices where citizen_id = p_citizen;
  update password_reset_requests set status = 'handled', handled_by = p_user, handled_at = v_at where citizen_id = p_citizen and status = 'pending';
  update account_codes set used_at = v_at where citizen_id = p_citizen and used_at is null;
  update users
     set status = 'suspended', full_name = 'حساب محذوف', phone = null, email = 'deleted-' || p_user::text || '@citoyen.labina.invalid'
   where id = p_user;
  return 'ok';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
