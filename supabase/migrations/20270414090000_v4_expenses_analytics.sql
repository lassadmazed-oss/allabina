-- «تحليل المصاريف» (صاحب المشروع، 09/12/2026): «Faten's account should have an analytics page that tracks all the
-- expenses, and anyone with her role too». فاتن «رئيس مشروع» (chef_projet)، وعلامتها الوحيدة في المصاريف هي العهدة
-- (expenses.advance): يلزم علامة جديدة، تعطي الصفحة وحدها — كلّ المصاريف مجمّعة ومقارنة بالميزانية، قراءة برك.
--
-- هذا الترحيل فيه العلامة وإسنادها للأدوار الأربعة، لا غير (الإدارة تطبّقو وحدو على القاعدة الحيّة، بنسخة احتياطية قبل).
-- العلامة تظهر في محرّر الأدوار كيما الباقي: صاحب المشروع يعطيها لأيّ دور آخر ولّا لأيّ شخص.

insert into permissions (code, module, label_ar, label_fr) values
  ('expenses.analytics', 'budgets',
   'يشوف تحليل المصاريف: الكلّ، بالشهر والمشروع والنوع واللوط والمزوّد، ومقارنة بالميزانية',
   'Voir l’analyse des dépenses : toutes, par mois, projet, nature, lot et fournisseur, comparées au budget')
on conflict (code) do nothing;

insert into role_permissions (role_id, permission_code)
select r.id, p.code
from (values
  ('super_admin', 'expenses.analytics'),
  ('admin', 'expenses.analytics'),
  ('resp_financier', 'expenses.analytics'),
  ('chef_projet', 'expenses.analytics')
) as m (role_code, permission_code)
join roles r on r.code = m.role_code
join permissions p on p.code = m.permission_code
on conflict do nothing;
