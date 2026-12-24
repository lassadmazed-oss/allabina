-- «شريك اللَّبنة» (24/12/2026، Saif: «make sure they are in the top always and valorise them in the section of the pages … even in the landing page»).
-- A partner the team pins stays first wherever partners are listed (/partenaires families, the filter list, the landing
-- page's «شركاؤنا», «شركاء آخرين» on a partner page) and its card carries the «✓ شريك اللَّبنة» ribbon.
-- Not «موثّق» (coordinates_verified_at): that one is cleared on its own when the partner edits its address; this mark
-- changes only by the team's hand (admin partner file → «ثبّتو في الفوق», lib/actions/suppliers.ts pinSupplierAction).
-- pinned_at orders the pinned ones among themselves (first pinned, first shown).

alter table suppliers add column if not exists pinned_at timestamptz;
alter table suppliers add column if not exists pinned_by uuid references users (id) on delete set null;

comment on column suppliers.pinned_at is '«شريك اللَّبنة»: pinned first in every public partner list; null = not pinned (set by the team only)';

-- same view as 20270510090000_comptes_produits.sql, with pinned_at added at the end
create or replace view partner_directory
with (security_invoker = true) as
select
  s.id as supplier_id, s.ref, s.company_name, s.trade, s.presentation, s.governorate_code, s.address, s.website,
  case when p.shows_phone then s.phone end as phone,
  p.code as pack_code, p.name_ar as pack_name_ar, p.name_fr as pack_name_fr,
  p.featured,
  case when not s.is_house then p.max_photos end as max_photos,
  case when not s.is_house then p.max_articles end as max_articles,
  p.sort as pack_sort,
  sub.starts_on, sub.ends_on,
  s.specialties, s.experience_years, s.order_number,
  (select m.id from partner_media m where m.supplier_id = s.id and m.is_logo limit 1) as logo_media_id,
  p.is_free and not s.is_house as is_free,
  s.tagline, s.tags, s.opening_hours, s.maps_url,
  s.company_name_fr, s.tagline_fr, s.presentation_fr,
  s.lat, s.lng, s.perk_label, s.perk_text, s.perk_label_fr, s.perk_text_fr,
  s.mission_types, s.availability, s.supply_mode,
  p.max_catalogs,
  case when not s.is_house then p.max_article_photos end as max_article_photos,
  p.max_ref_projects,
  p.max_collections, p.max_projects, p.max_project_photos,
  s.is_house,
  s.pinned_at
from suppliers s
left join lateral (
  select x.pack_code, x.starts_on, x.ends_on
  from partner_subscriptions x
  where x.supplier_id = s.id and x.status = 'active' and current_date >= x.starts_on and current_date < x.ends_on
  order by x.ends_on desc
  limit 1
) sub on true
join packs p on p.code = case
  -- any pack's row carries the house: its limits are lifted above, and it shows even with the free level closed
  when s.is_house then (select f.code from packs f order by f.is_free desc, f.featured, f.sort limit 1)
  else coalesce(
    sub.pack_code,
    (
      select f.code from packs f
      where f.is_free and f.is_active
        and (
          f.audience = 'all'
          or (f.audience = 'architect' and s.trade in ('architecte', 'architecteinterieur'))
          or (f.audience = 'supplier' and s.trade not in ('architecte', 'architecteinterieur'))
        )
      limit 1
    )
  )
end
where s.status = 'active';

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
