-- مسار الحريف — الشطر الأوّل (صاحب المشروع، 20/11/2026: «ابدا ابني المسار متاع الحريف»).
--
-- ما اتّفقنا عليه: «تحبّ تبني، تكمّل ولا تجدّد؟ … اختار مشروعك وين موجود وشنوّة تحبّ تعمل» ·
-- «المحاكي هذاك يقعد» (دار، سور، تهيئة محلّ، بلا أنواع جديدة فيه) · «عمارة، مصنع، توسعة … ما
-- نجموش نعطيوه ميترو هكاكا … يبعثلنا البلان نتاعو ونعطيوه ديفي، ولّا يتّصل بواحد من الأرشيتكت
-- يعمله البلان ويبعثلنا» · «قدّاش عندك مهمّة برشا، قبل ما يعمل كونت» · الحساب وقت «ابعثلنا».
--
-- 1. أنواع المطلب على البلان: عمارة، مصنع، توسعة، وبناء موجود (يكمّل أو يجدّد) — بلا سعر متر، ديفي
--    على البلان. المحاكي لا يعرفها.
-- 2. «قدّاش عندك للبداية؟» لكلّ مطلب، والمدينة، وعدد الطوابق، وهل عنده بلان، والمعماري الذي اختاره.
-- البلان نفسه وثيقة من وثائق المطلب (application_documents، النوع plan).

alter table housing_requests drop constraint housing_requests_work_kind_check;
alter table housing_requests add constraint housing_requests_work_kind_check
  check (work_kind in ('construction', 'cloture', 'amenagement', 'immeuble', 'usine', 'extension', 'existant'));

alter table housing_requests
  -- «قدّاش عندك للبداية؟» بالدينار — يعاون الفريق في الدراسة، لا يُحسب به شيء
  add column budget_amount numeric(14, 3) check (budget_amount is null or (budget_amount >= 0 and budget_amount <= 1000000000)),
  add column city text check (city is null or length(trim(city)) between 1 and 120),
  add column floors smallint check (floors is null or floors between 1 and 50),
  -- على البلان: عنده بلان (يرفعه) أم لا (معماري يعمله)
  add column has_plan boolean,
  -- المعماري الذي اختاره ليعمل البلان أو التصوّر (شريك من الدليل)
  add column architect_id uuid references suppliers (id) on delete set null;

-- مطلب على البلان يقول هل عنده بلان
alter table housing_requests add constraint housing_requests_plan_answer
  check (work_kind not in ('immeuble', 'usine', 'extension', 'existant') or has_plan is not null);
