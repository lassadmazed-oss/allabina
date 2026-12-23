-- عرض الافتتاح متاع التقسيط: أوّل 10 ديار، موش 50 (سيف 23/12/2026: «the first 10 houses not 50»).
-- كي الإدارة تكون بدّلت العدد من قبل، ما نمسّوهش.
alter table simulator_settings alter column facilite_offer_total set default 10;
update simulator_settings
   set facilite_offer_total = 10, updated_at = now()
 where facilite_offer_total = 50 and facilite_offer_taken <= 10;
