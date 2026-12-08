-- فضاء الشريك والمعماري كيما «استوديو التصميم» بالضبط (07/12/2026، P1–P5 في public/pitch/design-proposal.html).
-- صاحب المشروع: «اعملهم بالضبط … موش التصميم، التنظيم والخدمات وكيفاش تخدم».
--
-- إضافة برك، ويتعاود بلا ضرر (if not exists / drop … if exists ثمّ add):
--   1. القطعة «مسودّة» (P3): الشريك يكتبها ويخبّيها عندو، ما تمشيش للفريق حتّى يقول «انشر».
--      المسودّة ما تبانش للعموم (choice_catalogue يقرا المنشورة برك) وما تنبّهش الفريق (on_partner_article_event
--      ينبّه على 'pending' برك). تتحسب في حدّ الباك كيما أيّ قطعة موش مسحوبة.
--   2. طلب سعر من حريف على قطعة (P4): الكمّية اللي يحبّها، وردّ الشركة داخل المنصّة بالسوم والأجل
--      (قبل كان بالتليفون برك). الحالات: new · seen · answered (بعث السوم) · declined (اعتذر).
--   3. رابط الإحالة الشخصي (P5): كلّ شريك عندو رمز، والشركة اللي تدخل بالرابط تتسجّل «جات من عند فلان».
--      الإحالة بالاستمارة (partner_prospects.referred_by، 20270116090000) تقعد كيما هي.
--
-- ما تبدّلش: حساب الديفي والكالكيلاتير، الإشعارات وأنواعها، ولا عمود قديم.

-- ── 1. القطعة مسودّة ─────────────────────────────────────────
alter table partner_articles drop constraint if exists partner_articles_status_check;
alter table partner_articles add constraint partner_articles_status_check
  check (status in ('draft', 'pending', 'published', 'refused', 'archived'));

-- ── 2. طلب السعر: الكمّية وردّ الشركة ─────────────────────────
alter table partner_leads
  add column if not exists quantity numeric(14, 3),
  add column if not exists reply_price numeric(14, 3),
  add column if not exists reply_days smallint,
  add column if not exists reply_note text,
  add column if not exists replied_at timestamptz,
  add column if not exists replied_by uuid references users (id) on delete set null;

alter table partner_leads drop constraint if exists partner_leads_quantity_check;
alter table partner_leads add constraint partner_leads_quantity_check
  check (quantity is null or (quantity > 0 and quantity <= 100000));
alter table partner_leads drop constraint if exists partner_leads_reply_price_check;
alter table partner_leads add constraint partner_leads_reply_price_check
  check (reply_price is null or (reply_price > 0 and reply_price <= 100000000));
alter table partner_leads drop constraint if exists partner_leads_reply_days_check;
alter table partner_leads add constraint partner_leads_reply_days_check
  check (reply_days is null or reply_days between 0 and 365);
alter table partner_leads drop constraint if exists partner_leads_reply_note_check;
alter table partner_leads add constraint partner_leads_reply_note_check
  check (reply_note is null or char_length(reply_note) <= 1000);

alter table partner_leads drop constraint if exists partner_leads_status_check;
alter table partner_leads add constraint partner_leads_status_check
  check (status in ('new', 'seen', 'answered', 'declined'));
-- السوم ما يكونش بلا تاريخ ردّ، و«بعث السوم» ما يكونش بلا سوم
alter table partner_leads drop constraint if exists partner_leads_reply_complete;
alter table partner_leads add constraint partner_leads_reply_complete
  check (status <> 'answered' or (reply_price is not null and replied_at is not null));

-- ── 3. رابط الإحالة ──────────────────────────────────────────
-- ثمانية حروف عشوائية (موش المرجع FRN-…): الرابط يتبدّل كان لزم بلا ما يتبدّل المرجع العمومي
alter table suppliers
  add column if not exists referral_code text default lower(substr(md5(gen_random_uuid()::text), 1, 8)),
  add column if not exists referred_by uuid references suppliers (id) on delete set null;
update suppliers set referral_code = lower(substr(md5(gen_random_uuid()::text), 1, 8)) where referral_code is null;
alter table suppliers drop constraint if exists suppliers_referral_code_check;
alter table suppliers add constraint suppliers_referral_code_check
  check (referral_code is null or referral_code ~ '^[a-z0-9]{6,16}$');
alter table suppliers drop constraint if exists suppliers_referred_self_check;
alter table suppliers add constraint suppliers_referred_self_check
  check (referred_by is null or referred_by <> id);
create unique index if not exists suppliers_referral_code_idx on suppliers (referral_code);
create index if not exists suppliers_referred_by_idx on suppliers (referred_by) where referred_by is not null;
