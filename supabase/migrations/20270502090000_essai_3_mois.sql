-- «التجربة 3 شهور ببلاش» (Saif 14/12/2026، دليل دعوة المزوّدين): «تعوّضها» — التجربة تعوّض شهور الترحيب، ثمّ
-- «إيه، ابدا» على الخطّة. المزوّد يجرّب 3 شهور ببلاش من نهار الفريق يقبل صفحتو وينشرها؛ بلا فاتورة، بلا تجديد
-- أوتوماتيكي. كي توفى، الصفحة والمنتوجات يتخبّاو على العموم (partner_directory ما يلقاش اشتراك جاري، والمستوى المجّاني
-- مسكّر) والمعطيات الكلّ تقعد في الحساب.
--
-- 1. packs.is_trial: باك «تجربة» (essai) ما يتباعش — is_active ديما false، وهكّا ما يطلعش في حتّى ليستة باكات تتشرى
--    (getPacks() يجيب المفعّلين برك)، أما حدودو (6 تصاور، 10 منتوجات، كاتالوج واحد) تتبدّل من /admin/packs.
-- 2. pack_settings.trial_months: مدّة التجربة (3)، و0 = ما فمّاش تجربة.
-- 3. شهور الترحيب (2 / 3 / 4) → 0: التجربة تعوّضها. الاشتراكات اللي خذاتها قبل تقعد كيما هي.
-- 4. start_partner_trial: مرّة وحدة لكلّ شركة، للمزوّدين برك (موش البنوك وموش المعماريين)، وكان الشركة ما عندهاش
--    حتّى اشتراك (ملغى ما يتحسبش)؛ بقفل على الشركة، وفهرس فريد يمنع زوز تجارب جاريين.
-- 5. نوعين تنبيه: «trial_ending» للشركة و«prospect_trial_ending» للعون، قبل ما توفى بـ15 يوم.

-- ── 1. the trial pack ──
alter table packs add column if not exists is_trial boolean not null default false;
alter table packs drop constraint if exists packs_trial_check;
alter table packs add constraint packs_trial_check check (not is_trial or (not is_active and not is_free));

insert into packs (
  code, name_ar, name_fr, monthly_price, annual_price, sells_monthly, sells_annual, max_photos, max_articles, shows_phone,
  featured, sort, is_active, is_free, trades, has_banner, audience, max_catalogs, max_article_photos, max_ref_projects,
  max_collections, max_projects, max_project_photos, service_ar, service_fr, price_on_request, welcome_free_months,
  branches_included, branch_monthly_price, free_cards, is_trial
)
select
  'essai', 'تجربة 3 شهور', 'Essai 3 mois', 0, null, true, false, 6, 10, true,
  false, e.sort, false, false, e.trades, false, e.audience, 1, e.max_article_photos, 0,
  e.max_collections, e.max_projects, e.max_project_photos, null, null, false, 0,
  0, null, 0, true
from packs e
where e.code = 'essentiel'
on conflict (code) do nothing;

-- ── 2. how long ──
alter table pack_settings
  add column if not exists trial_months smallint not null default 3 check (trial_months between 0 and 12);

-- ── 3. the trial replaces the welcome months ──
update packs set welcome_free_months = 0 where code in ('essentiel', 'pro', 'premium') and welcome_free_months <> 0;

-- ── 4. once per company ──
create unique index if not exists partner_subscriptions_one_trial
  on partner_subscriptions (supplier_id) where pack_code = 'essai' and status = 'active';

create or replace function start_partner_trial(p_supplier uuid, p_start date, p_actor uuid)
returns uuid
language plpgsql
as $$
declare
  v_months int;
  v_trade text;
  v_sub uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('start_partner_trial:' || p_supplier::text, 0));
  select trial_months into v_months from pack_settings where id;
  if coalesce(v_months, 0) < 1 then
    raise exception 'trial is off';
  end if;
  if not exists (select 1 from packs where code = 'essai' and is_trial) then
    raise exception 'trial pack missing';
  end if;
  select trade into v_trade from suppliers where id = p_supplier and status = 'active';
  if not found then
    raise exception 'partner must be active';
  end if;
  if v_trade in ('banque', 'architecte', 'architecteinterieur') then
    raise exception 'trial not offered to this trade';
  end if;
  -- once per company: a trial ever taken (even cancelled) counts, and so does any pack not cancelled
  if exists (select 1 from partner_subscriptions where supplier_id = p_supplier and (status <> 'cancelled' or pack_code = 'essai')) then
    raise exception 'trial only before any pack';
  end if;
  insert into partner_subscriptions (supplier_id, pack_code, starts_on, months, free_months, ends_on, monthly_price, created_by)
  values (p_supplier, 'essai', p_start, v_months, 0, (p_start + make_interval(months => v_months))::date, 0, p_actor)
  returning id into v_sub;
  return v_sub;
end $$;

-- ── 5. the two notices ──
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in (
    'request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined',
    'order_sent', 'client_offer', 'staff.request_new', 'staff.offer_answered', 'staff.complement', 'staff.pro_application',
    'staff.ad_request', 'staff.report_submitted', 'staff.estimate_submitted', 'staff.partner_signup', 'staff.pack_request', 'partner.lead',
    'partner.chosen', 'staff.partner_lead', 'staff.password_reset', 'staff.citizen_new', 'staff.site_need', 'site_need_decided',
    'story_mission', 'staff.site_delivery', 'partner.mission', 'staff.mission', 'staff.site_transport', 'site_transport_decided',
    'staff.report_issue', 'site_report_returned', 'site_report_validated', 'site_task_assigned', 'site_task_done', 'site_member_added',
    'site_advance_given', 'staff.site_need_approved', 'staff.purchase_submitted', 'purchase_decided', 'staff.purchase_validated', 'purchase_quote_received',
    'order_cancelled', 'staff.invoice_recorded', 'invoice_paid', 'project_lead_assigned', 'staff.price_proposed', 'price_decided',
    'staff.material_proposed', 'material_decided', 'staff.article_pending', 'article_decided', 'staff.banner_pending', 'banner_decided',
    'partner_status', 'partner_verified', 'pack_subscribed', 'pack_invoice_paid', 'staff.model_submitted', 'model_decided',
    'mission_documents_shared', 'request_assigned', 'staff.client_document', 'client_document_added', 'offer_withdrawn', 'estimate_decided',
    'staff.estimate_validated', 'staff.metre_validated', 'account_rights_changed', 'admin_opened', 'admin_closed', 'prospect_assigned',
    'prospect_signed_up', 'staff.prospect_referred', 'staff.story_media', 'client_site_report', 'staff.site_advance_request', 'site_advance_refused',
    'staff.site_worker_no_rate', 'staff.site_no_report', 'site_pay_day', 'site_worker_rate_changed', 'site_worker_paid_office', 'site_float_returned',
    'staff.consultation', 'staff.rfq_response', 'rfq_team_reply', 'lead_replied', 'staff.choices_sent', 'prospect_mission',
    'staff.prospect_story', 'prospect_story_decided', 'staff.card_request', 'card_activated', 'card_use', 'card_use_decided',
    'staff.card_use_refused', 'prime_line_added', 'staff.prime_closed', 'staff.prime_approved', 'prime_approved', 'prime_paid',
    'prime_correction', 'team_news',
    -- «التجربة 3 شهور» (14/12/2026): قبل ما توفى بـ15 يوم، للشركة وللعون المسؤول عليها
    'trial_ending', 'prospect_trial_ending'
  ));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
