-- «بطاقات اللّبنة» مجّانية مع كلّ باك (صاحب المشروع، 12/12/2026): «the first gives 1 card avantage, the second 2,
-- the third 4». العدد يتكتب من الإدارة (/admin/packs) ويبان في صفحة الباكات. كيفاش البطاقات توصل للشركة (لمين،
-- وتتجدّد ولّا لا) مازال ما تقرّرش: هذي الخانة العدد برك.
alter table packs
  add column if not exists free_cards smallint not null default 0;

alter table packs drop constraint if exists packs_free_cards_check;
alter table packs add constraint packs_free_cards_check check (free_cards between 0 and 50);

update packs set free_cards = 1 where code = 'essentiel' and free_cards = 0;
update packs set free_cards = 2 where code = 'pro' and free_cards = 0;
update packs set free_cards = 4 where code = 'premium' and free_cards = 0;
