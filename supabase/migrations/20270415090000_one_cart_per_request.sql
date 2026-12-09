-- «اختياراتي» per project (owner 09/12/2026, his yes through the manager): one open cart PER REQUEST, not one per client.
--
-- Before: client_projects_one_draft, one draft per client, so picking for a second request moved the pieces over.
-- Now:
--   - each request of a client has at most one open cart (status 'draft', request_id set);
--   - the cart with no request (the catalogue before any request) stays one per client, as before;
--   - a sent set stays frozen (client_project_frozen) and is kept as history: «بدّل اختياراتك» on a sent request opens
--     a new cart for it, copied from its newest sent set, and the team reads the newest sent set of a request.
-- The cart he works on is the draft he touched last (updated_at, set by client_projects_updated).
--
-- Only the uniqueness rule changes: no row is moved, changed or deleted. The rows of today already satisfy both new
-- rules (one draft per client at most).

drop index if exists client_projects_one_draft;

-- one open cart per request of a client
create unique index if not exists client_projects_one_draft_per_request
  on client_projects (citizen_id, request_id)
  where status = 'draft' and request_id is not null;

-- one open cart with no request, per client (as before)
create unique index if not exists client_projects_one_loose_draft
  on client_projects (citizen_id)
  where status = 'draft' and request_id is null;

-- the newest sent set of a request (the team's view, the request page)
create index if not exists client_projects_request_sent_idx
  on client_projects (request_id, sent_at desc)
  where status = 'sent';
