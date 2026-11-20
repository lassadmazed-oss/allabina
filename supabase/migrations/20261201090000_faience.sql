-- صنف «الفايونس» في كاتالوج الاختيارات — كلمة صاحب المشروع (20/11/2026): «زيد الفايونس للكاتالوج».
--
-- فايونس الجدران (المطبخ، بيوت الاستحمام) صنفٌ وحده بجانب الأرضيات: ثمنه للمتر المربّع، ويُحسب
-- في لوط «التغطية والبلاط» كالأرضيات. مزوّد الجليز يكتب قطعه فيه من فضائه، كأيّ صنف.
--
-- المعامل 0,4 اجتهادٌ أوّل، لا رقمٌ منه: دار 120 م² ← 48 م² فايونس مقترحة (مطبخ وبيتا استحمام).
-- يُصحَّح من /admin/choix، والحريف يبدّل الكمّية في «مشروعي».

-- يأتي مباشرةً بعد الأرضيات
update choice_categories set sort = sort + 1 where sort >= 3 and code <> 'faience';

insert into choice_categories (code, name_ar, name_fr, quantity_mode, area_factor, count_per_100m2, sort, is_active, lot_code)
values ('faience', 'الفايونس', 'Faïence', 'area', 0.4, 0, 3, true, 'revetements')
on conflict (code) do update set
  name_ar = excluded.name_ar,
  name_fr = excluded.name_fr,
  quantity_mode = excluded.quantity_mode,
  sort = excluded.sort,
  is_active = true,
  lot_code = excluded.lot_code;
