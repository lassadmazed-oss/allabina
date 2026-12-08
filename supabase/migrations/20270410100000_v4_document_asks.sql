-- «وثائقي» in the client space (owner, 08/12/2026: «another page for my documents, where he tracks anything required
-- to submit by us»). Until now the team could only ask with a free note (status missing_documents). Here the team asks
-- for one document at a time; the client sees each ask as a line of the checklist and sends the file for it.
--   open      → asked, nothing sent yet
--   sent      → the client sent a file for it (document_id), the team has not looked yet
--   accepted  → the team took it
--   refused   → the team wants another file (review_note says why); the client can send again → sent
--   cancelled → the team no longer needs it
-- The file itself stays in application_documents (append-only, unchanged), so the request's page and the admin list
-- keep showing every file sent. Additive only: no existing table or function changes.
-- Cascades on both keys: the client-trash purge (20270212090000) deletes application_documents then housing_requests,
-- and its asks go with them.

create table if not exists document_asks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references housing_requests (id) on delete cascade,
  kind text not null check (kind in ('identite', 'revenus', 'propriete', 'plan', 'autre')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  note text check (note is null or char_length(trim(note)) between 1 and 500),
  status text not null default 'open' check (status in ('open', 'sent', 'accepted', 'refused', 'cancelled')),
  document_id uuid references application_documents (id) on delete cascade,
  review_note text check (review_note is null or char_length(trim(review_note)) between 1 and 500),
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  reviewed_by uuid references users (id),
  reviewed_at timestamptz,
  -- a file is there once the client sent one
  check (status in ('open', 'cancelled') or (document_id is not null and sent_at is not null)),
  -- a refusal always says why
  check (status <> 'refused' or review_note is not null)
);

create index if not exists document_asks_request_idx on document_asks (request_id, created_at);

alter table document_asks enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
