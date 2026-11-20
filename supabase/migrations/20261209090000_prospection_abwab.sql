-- «البروسبكسيون» مبوّبة — صاحب المشروع (20/11/2026، بعد نشر الدليلين): «لي بروسبكسيون خليهم
-- الاركتيكت وحده، الانجينير جيني سيفيل وحده، دونك خليهم مبوبين والشركات وحدهم ولي توبوغراف وحدهم،
-- لي زارشيتيكت المهندسين الداخليين وحدهم في البروسبكسيون».
--
-- خمسة أبواب في «من نتّصل بهم»: الشركات · المعماريون · المعماريون الداخليون · مهندسو الهندسة المدنية
-- · الطوبوغرافيون (الباب يُقرأ من المهنة، lib/prospects.ts). البابان الأخيران مهنتان جديدتان في هذه
-- القائمة وحدها: لا في دليل الشركاء ولا في التسجيل ولا في الباكات.
--
-- مكاتب الدراسات (34) والطوبوغرافيون (22) الذين دخلوا «مخابر ومكاتب فنّية» في الترحيل السابق
-- ينتقلون إليها بكلّ ما فيهم، والقائمة الفنّية ترجع مخابر ومكاتب مراقبة وحدها («والمخابر قائمة وحدهم»).

alter table partner_prospects drop constraint partner_prospects_trade_check;
alter table partner_prospects add constraint partner_prospects_trade_check check (trade is null or trade in (
  'materiaux', 'architecte', 'architecteinterieur', 'menuiserie', 'aluminium', 'vitrerie', 'peinture', 'revetement',
  'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin', 'banque', 'autre',
  'genie_civil', 'topographe'
));

-- لا شيء كتبه الفريق يضيع في النقل: حالة، هاتف، إيميل، ملاحظة أو مكتب زاده بيده ← نتوقّف هنا
do $$
begin
  if exists (
    select 1 from service_providers
    where kind in ('etudes', 'topographe')
      and (status <> 'new' or phone is not null or email is not null or note is not null or created_by is not null)
  ) then
    raise exception 'في مكاتب الدراسات أو الطوبوغرافيين ما كتبه الفريق: يُنقل يدوياً قبل هذا الترحيل';
  end if;
end $$;

-- مكاتب الدراسات أوّلاً ثمّ الطوبوغرافيون، كلٌّ بترتيبه في القائمة الفنّية
insert into partner_prospects (company_name, trade, speciality, address, website, source_contact, source)
select s.name, case s.kind when 'etudes' then 'genie_civil' else 'topographe' end,
  s.speciality, s.address, s.website, s.source_contact, s.source
from service_providers s
where s.kind in ('etudes', 'topographe')
  and not exists (select 1 from partner_prospects p where lower(p.company_name) = lower(s.name))
order by case s.kind when 'etudes' then 1 else 2 end, s.ref;

delete from service_providers where kind in ('etudes', 'topographe');

alter table service_providers drop constraint service_providers_kind_check;
alter table service_providers add constraint service_providers_kind_check
  check (kind in ('labo_sol', 'controle'));
