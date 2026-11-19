-- أنواع الأشغال — وجهة صاحب المشروع (20/11/2026، كلام منطوق):
--
-- «هم حاجتين مهمّين برشا: الصور [السور] والأميناجمون. واحد يحبّ يعمل سور، نعطيوه التكلفة بالمتر
-- لينيير. واحد يحبّ يعمل أميناجمون نتاع صالون دو تي … ما نخرّجوش عندنا جروز أوفر، أمّا نمشيو طول
-- في الاختيار، وفي علاقته بالأرشيتاكت والأرشيتاكت أنتيريور، وبالمشروع. كيف كيف ينجم يكون عنده مطلب».
--
-- ثلاثة أنواع: بناء دار (كما كان)، سور (بالمتر الطولي)، وتهيئة محلّ (بلا أشغال كبرى). لا ثمن مزروع:
-- ثمن المتر الطولي يكتبه صاحب المشروع، وصفر = لا رقم يُعرض.

-- ── 1. ثمن السور بالمتر الطولي، بجانب أثمان المحاكي ─────────
alter table simulator_settings
  add column cloture_ml_rate numeric(12, 3) not null default 0 check (cloture_ml_rate >= 0 and cloture_ml_rate <= 1000000);

-- ── 2. المطلب: نوع الأشغال، طول السور، نوع المحلّ ───────────
alter table housing_requests
  add column work_kind text not null default 'construction' check (work_kind in ('construction', 'cloture', 'amenagement')),
  add column linear_meters numeric(10, 2) check (linear_meters is null or (linear_meters > 0 and linear_meters <= 100000)),
  add column space_kind text check (space_kind is null or space_kind in ('cafe', 'restaurant', 'commerce', 'showroom', 'bureau', 'logement', 'autre'));
-- سورٌ بلا طول، أو تهيئةٌ بلا نوع محلّ، لا تُقبل
alter table housing_requests add constraint housing_requests_cloture_length check (work_kind <> 'cloture' or linear_meters is not null);
alter table housing_requests add constraint housing_requests_amenagement_space check (work_kind <> 'amenagement' or space_kind is not null);

-- ── 3. لوحة «مشروعي»: دار، أو تهيئة محلّ (الاختيارات وحدها، بلا أشغال كبرى) ──
alter table client_projects
  add column work_kind text not null default 'construction' check (work_kind in ('construction', 'amenagement')),
  add column space_kind text check (space_kind is null or space_kind in ('cafe', 'restaurant', 'commerce', 'showroom', 'bureau', 'logement', 'autre'));
alter table client_projects add constraint client_projects_amenagement_space check (work_kind <> 'amenagement' or space_kind is not null);
