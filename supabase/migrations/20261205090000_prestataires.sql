-- «مخابر ومكاتب مراقبة» — كلمة صاحب المشروع (20/11/2026): «والمخابر قائمة وحدهم».
--
-- مخابر التربة (سبر التربة، نوع الأساسات) ومكاتب المراقبة (الخرسانة، العزل، السلامة، الضمان العشري)
-- تخدم مشاريع الشركة نفسها: ليست شركاء ولا باكات، ولا تظهر للعموم. قائمة للفريق: من نتّصل به،
-- من نخدم معه، وملاحظته.
--
-- الأسماء الخمسة من ملخّص «Repertoire_Intervenants_Batiment_Tunisie» الذي لصقه: غير مؤكَّدة، بلا هاتف.

create sequence service_provider_ref_seq;
create table service_providers (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PST-' || lpad(nextval('service_provider_ref_seq')::text, 4, '0'),
  -- labo_sol: مخبر تربة · controle: مكتب مراقبة
  kind text not null check (kind in ('labo_sol', 'controle')),
  name text not null check (length(trim(name)) between 2 and 160),
  speciality text check (speciality is null or length(speciality) <= 600),
  address text check (address is null or length(address) <= 300),
  website text check (website is null or length(website) <= 200),
  phone text check (phone is null or phone ~ '^[0-9]{8}$'),
  email text check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  source text check (source is null or length(source) <= 160),
  -- new: لم نتّصل به · contacted: اتّصلنا به · agreed: نخدم معه · refused: لا يناسبنا
  status text not null default 'new' check (status in ('new', 'contacted', 'agreed', 'refused')),
  note text check (note is null or length(note) <= 500),
  created_by uuid references users (id),
  updated_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index service_providers_kind_idx on service_providers (kind, status, created_at);
create trigger service_providers_updated before update on service_providers
  for each row execute function set_updated_at();
alter table service_providers enable row level security;

insert into service_providers (kind, name, speciality, source)
select v.kind, v.name, v.speciality, 'ملخّص Repertoire Intervenants Bâtiment Tunisie (20/11/2026)'
from (values
  (1, 'labo_sol', 'Hydrosol Fondations', 'سبر التربة وتحديد نوع الأساسات'),
  (2, 'labo_sol', 'CETEC',               'سبر التربة وتحديد نوع الأساسات'),
  (3, 'controle', 'Bureau Veritas',      'مراقبة الخرسانة والعزل والسلامة، والضمان العشري'),
  (4, 'controle', 'APAVE',               'مراقبة الخرسانة والعزل والسلامة، والضمان العشري'),
  (5, 'controle', 'SECURAS',             'مراقبة الخرسانة والعزل والسلامة، والضمان العشري')
) as v (n, kind, name, speciality)
order by v.n;
