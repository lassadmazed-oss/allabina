-- المنشورات، الدفعة الثالثة (30/11/2026، سيف): «أي تقدّم في أي مشروع … يتحضّر البيبليون … يمشي للسوشيال ميديا …
-- زاد أي شريك جديد يدخل … أي أرشيتكت جديد … ولا أي من المهندسين … كيف أي بنك».
--
-- مصدران جداد في «المنشورات»، كلّ واحد منشور «يستنّى المصادقة»:
--   · شريك جديد (مزوّد، معماري، معماري داخلي، بنك…): كي يولّي «فعّال» أوّل مرّة — موش أمثلة «(مثال)».
--   · تقدّم الأشغال: تقرير يومي صودق عليه وفيه تصاور.
-- الشريك يرجع موش فعّال، ولّا التقرير يتفسخ ← المنشور اللي مازال ما تنشرش يتنحّى.

alter table social_posts add column if not exists supplier_id uuid references suppliers (id) on delete cascade;
alter table social_posts add column if not exists report_id uuid references site_reports (id) on delete cascade;

alter table social_posts drop constraint if exists social_posts_source_kind_check;
alter table social_posts add constraint social_posts_source_kind_check check (source_kind in ('story', 'model', 'video', 'partner', 'progress'));
alter table social_posts drop constraint if exists social_posts_partner_check;
alter table social_posts add constraint social_posts_partner_check check ((source_kind = 'partner') = (supplier_id is not null));
alter table social_posts drop constraint if exists social_posts_progress_check;
alter table social_posts add constraint social_posts_progress_check check ((source_kind = 'progress') = (report_id is not null));
create unique index if not exists social_posts_supplier_idx on social_posts (supplier_id) where supplier_id is not null;
create unique index if not exists social_posts_report_idx on social_posts (report_id) where report_id is not null;

-- ── شريك جديد ──
create or replace function social_post_from_supplier() returns trigger
language plpgsql as $$
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status is distinct from 'active')
     and new.company_name not like '%(مثال)' then
    insert into social_posts (source_kind, supplier_id) values ('partner', new.id) on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status <> 'active' then
    delete from social_posts where supplier_id = new.id and status in ('pending', 'scheduled');
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_supplier: %', sqlerrm;
  return new;
end $$;

drop trigger if exists suppliers_social on suppliers;
create trigger suppliers_social after insert or update of status on suppliers
  for each row execute function social_post_from_supplier();

-- ── تقدّم الأشغال: تقرير صودق عليه وفيه تصويرة على الأقلّ ──
create or replace function social_post_from_report() returns trigger
language plpgsql as $$
begin
  if new.status = 'validated' and old.status is distinct from 'validated'
     and exists (select 1 from site_media m where m.report_id = new.id and m.kind = 'photo' and m.discarded_at is null) then
    insert into social_posts (source_kind, report_id) values ('progress', new.id) on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'social_post_from_report: %', sqlerrm;
  return new;
end $$;

drop trigger if exists site_reports_social on site_reports;
create trigger site_reports_social after update of status on site_reports
  for each row execute function social_post_from_report();

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
