-- كلّ إشعار في فضاءو (04/12/2026). صاحب المشروع، على إشعارات الإدارة اللي طلعت في «ملفّي»: «هذه الإشعارات تظهر لأي
-- حريف وتظهر لأي شريك وتظهر للإدارة؟» — ما تبانش لحدّ آخر (كلّ إشعار لحساب بعينو)، أمّا الحساب الواحد فيه الحريف
-- والشركة والإدارة، والجرس و«ملفّي» كانو يوريو الكلّ. جوابو: «اعملها، والجرس كلّ فضاء وحدو».
--
-- الفضاء يتحسب من الإشعار نفسو، للقديم وللجديد، بلا ما يتبدّل حتّى مكان يكتب إشعار:
--   · نوع «staff.…» ولّا رابط «/admin…»                                  ← الإدارة
--   · رابط «/fournisseur…»، نوع «partner.…»، ولّا إشعارات المزوّد القديمة
--     بلا رابط (طلب سوم، عرض تقبل ولّا ترفض، طلبية تبعثت)                  ← الشركة
--   · الباقي (مطالب الحريف، «حضيرتك»، الإدارة تسكّرت…)                    ← الحريف

alter table notifications
  add column if not exists space text generated always as (
    case
      when kind like 'staff.%' or link like '/admin%' then 'admin'
      when link like '/fournisseur%' or kind like 'partner.%' or kind in ('rfq', 'quote_accepted', 'quote_declined', 'order_sent') then 'company'
      else 'client'
    end
  ) stored;

-- الجرس والعدد لكلّ فضاء: آخر الإشعارات، واللي ما تقراوش
create index if not exists notifications_user_space_idx on notifications (user_id, space, created_at desc);
create index if not exists notifications_unread_space_idx on notifications (user_id, space) where read_at is null;
