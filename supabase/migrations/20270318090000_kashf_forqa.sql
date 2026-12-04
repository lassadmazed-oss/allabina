-- «كشف الفرقة» و«سجّل عملية في الكشف» (04/12/2026، صاحب المشروع: «انا ندخل خلصت هذا عطيتو 20,000 كونت، عندي اخر
-- الجمعة حساب نكملو … يخرج لي طول قداش نكملو»، كيما الماكيتة V2).
--
-- 1. المكتب يعطي تسبقة لخدّام زادة (source = 'office', kind = 'advance')، كيما الشيف من العهدة: بطريقة (نقداً، تحويل،
--    شيك) والتحويل والشيك بمرجع. ما تخرجش من عهدة حدّ (getFloats يحسب 'float' برك)، وتنقص من اللي يتسال.
-- 2. إشعار «المكتب خلّص خدّام» يحمل نوع العملية (تسبقة ولّا خلاص) باش النصّ يقول الصحيح.

-- ── 1. تسبقة من المكتب ────────────────────────────────────────
alter table site_worker_payments drop constraint if exists site_worker_payments_source_check2;
alter table site_worker_payments add constraint site_worker_payments_source_check2 check (
  (source = 'float' and kind in ('advance', 'pay') and method is null)
  or (source = 'office' and kind in ('advance', 'settle') and method is not null and (method = 'especes' or reference is not null))
);

-- ── 2. الإشعار: نوع العملية ───────────────────────────────────
create or replace function on_site_worker_paid_office() returns trigger
language plpgsql as $$
declare
  w site_workers;
  p projects;
begin
  if new.source <> 'office' then
    return new;
  end if;
  select * into w from site_workers where id = new.worker_id;
  select * into p from projects where id = new.project_id;
  insert into notifications (user_id, kind, payload, link)
  select distinct m.user_id, 'site_worker_paid_office',
         jsonb_build_object('ref', new.ref, 'site', p.name, 'name', w.name, 'amount', new.amount, 'kind', new.kind),
         '/admin/chantiers/' || new.project_id || '/khlas/' || new.worker_id
    from project_members m
    join users u on u.id = m.user_id and u.status = 'active'
    join user_effective_permissions e on e.user_id = m.user_id and e.permission_code = 'sites.pay'
   where m.project_id = new.project_id
     and m.user_id is distinct from new.paid_by;
  return new;
exception when others then
  return new;
end $$;

-- الدوال ما تتنفّذش من المفتاح العمومي (tests/guards.test.ts)
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
