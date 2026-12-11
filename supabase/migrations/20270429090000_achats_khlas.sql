-- «اختار الشركة، وكيفاش نخلّصوها» — الشراءات، القطعة 3أ (11/12/2026، صاحب المشروع: «نقولوا له تمشي تاخذ من عند
-- الشركة هذه … مش نعطيوها فلوس ولا مش نخلصوهم بالفيرمون ولا بالشيك ولا بالكمبيال»، ثمّ «اي ابنيها بالاقتراحات هذي»).
--
-- الطلبية تحفظ كيفاش تتخلّص وكيفاش تجي السلعة، باش الشيف يعرف «امشي خوذ من الشركة هذي» والمالية تعرف بماذا تخلّص:
--   payment_way   عهدة الشيف (ahda) · فيرمون (virement) · شيك (cheque) · كمبيالة (traite) — فارغ للطلبيات القديمة
--   traite_due    تاريخ استحقاق الكمبيالة: لازم مع الكمبيالة، وممنوع مع غيرها
--   collect_mode  الشيف يمشي ياخوها (pickup) ولّا الشركة توصّل (delivery) — فارغ للطلبيات القديمة
-- بلا نوع إشعار جديد: الشيف يتبلّغ بـ site_need_decided (status = pickup | coming).

alter table purchase_orders
  add column if not exists payment_way text,
  add column if not exists traite_due date,
  add column if not exists collect_mode text;

alter table purchase_orders drop constraint if exists purchase_orders_payment_way_check;
alter table purchase_orders add constraint purchase_orders_payment_way_check
  check (payment_way is null or payment_way in ('ahda', 'virement', 'cheque', 'traite'));

alter table purchase_orders drop constraint if exists purchase_orders_traite_due_check;
alter table purchase_orders add constraint purchase_orders_traite_due_check
  check ((payment_way is not distinct from 'traite') = (traite_due is not null));

alter table purchase_orders drop constraint if exists purchase_orders_collect_mode_check;
alter table purchase_orders add constraint purchase_orders_collect_mode_check
  check (collect_mode is null or collect_mode in ('pickup', 'delivery'));

comment on column purchase_orders.payment_way is 'كيفاش تتخلّص الطلبية: ahda | virement | cheque | traite (11/12/2026)';
comment on column purchase_orders.traite_due is 'تاريخ استحقاق الكمبيالة (payment_way = traite)';
comment on column purchase_orders.collect_mode is 'pickup: الشيف يمشي ياخوها · delivery: الشركة توصّل';
