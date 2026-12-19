-- «جرّب 3 شهور ببلاش» (Saif 19/12/2026): زرّ «عندك شركة؟» يولّي «جرّب 3 شهور ببلاش»، والفريق يضغط «وافق» برك؛
-- ثمّ «ابدا، والمعماريين زادة». التجربة كانت للمزوّدين برك (14/12): توّا المعماريين والمعماريين الداخليين زادة.
--
-- 1. باك تجربة ثاني للمعماريين «essai-archi»: المعماري عندو مستوى مجّاني (architect-free: 12 تصويرة، 6 مشاريع)،
--    وتجربة المزوّد (6 تصاور، 10 منتوجات) أقلّ منو. فالتجربة متاعو نسخة أصغر من «Studio»: 20 تصويرة، 10 مشاريع،
--    10 تصاور للمشروع، 3 مجموعات، بلا بانيير. ما يتباعش (is_active false)، والحدود تتبدّل من /admin/packs.
-- 2. مرّة وحدة لكلّ شركة: الفهرس الفريد يشدّ الزوز كودات.
-- 3. start_partner_trial: تختار الباك حسب النشاط (المعماري ← essai-archi، الباقي ← essai)؛ البنوك برك ما عندهمش تجربة.

-- ── 1. the architects' trial pack ──
insert into packs (
  code, name_ar, name_fr, monthly_price, annual_price, sells_monthly, sells_annual, max_photos, max_articles, shows_phone,
  featured, sort, is_active, is_free, trades, has_banner, audience, max_catalogs, max_article_photos, max_ref_projects,
  max_collections, max_projects, max_project_photos, service_ar, service_fr, price_on_request, welcome_free_months,
  branches_included, branch_monthly_price, free_cards, is_trial
)
select
  'essai-archi', 'تجربة 3 شهور', 'Essai 3 mois', 0, null, true, false, 20, 0, true,
  false, s.sort, false, false, s.trades, false, 'architect', 0, s.max_article_photos, 0,
  3, 10, 10, null, null, false, 0,
  0, null, 0, true
from packs s
where s.code = 'architect-studio'
on conflict (code) do nothing;

-- ── 2. once per company, whichever trial ──
drop index if exists partner_subscriptions_one_trial;
create unique index if not exists partner_subscriptions_one_trial
  on partner_subscriptions (supplier_id) where pack_code in ('essai', 'essai-archi') and status = 'active';

-- ── 3. the trial follows the trade ──
create or replace function start_partner_trial(p_supplier uuid, p_start date, p_actor uuid)
returns uuid
language plpgsql
as $$
declare
  v_months int;
  v_trade text;
  v_code text;
  v_sub uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('start_partner_trial:' || p_supplier::text, 0));
  select trial_months into v_months from pack_settings where id;
  if coalesce(v_months, 0) < 1 then
    raise exception 'trial is off';
  end if;
  select trade into v_trade from suppliers where id = p_supplier and status = 'active';
  if not found then
    raise exception 'partner must be active';
  end if;
  if v_trade = 'banque' then
    raise exception 'trial not offered to this trade';
  end if;
  v_code := case when v_trade in ('architecte', 'architecteinterieur') then 'essai-archi' else 'essai' end;
  if not exists (select 1 from packs where code = v_code and is_trial) then
    raise exception 'trial pack missing';
  end if;
  -- once per company: a trial ever taken (even cancelled) counts, and so does any pack not cancelled
  if exists (select 1 from partner_subscriptions where supplier_id = p_supplier and (status <> 'cancelled' or pack_code in ('essai', 'essai-archi'))) then
    raise exception 'trial only before any pack';
  end if;
  insert into partner_subscriptions (supplier_id, pack_code, starts_on, months, free_months, ends_on, monthly_price, created_by)
  values (p_supplier, v_code, p_start, v_months, 0, (p_start + make_interval(months => v_months))::date, 0, p_actor)
  returning id into v_sub;
  return v_sub;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
