-- The session in one call (speed report #8, 09/12/2026). getSession (lib/auth.ts) asked the database 7 times, in
-- parallel, on every signed-in request (pages and server actions): the session's state, the account, its roles, its
-- effective permissions, its company, its client file and its tasks. This returns the same answers in one call.
-- It only reads; it decides nothing: lib/auth.ts still refuses a dead session and a non-active account, drops retired
-- permissions, needs supplier.self for the company and keeps the temporary-password flag, as before. The auth.users
-- part stays in session_state (security definer), called from here. suppliers.user_id and citizens.user_id are
-- unique: one company, one client file per account.
create or replace function session_bundle(p_session uuid, p_user uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'state', (select to_jsonb(s) from session_state(p_session, p_user) s limit 1),
    'profile', (select jsonb_build_object('id', u.id, 'kind', u.kind, 'full_name', u.full_name, 'email', u.email, 'status', u.status, 'display_prefs', u.display_prefs) from users u where u.id = p_user),
    'roles', coalesce((select jsonb_agg(r.code) from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(p.permission_code) from user_effective_permissions p where p.user_id = p_user), '[]'::jsonb),
    'supplier', (select jsonb_build_object('id', s.id, 'status', s.status) from suppliers s where s.user_id = p_user),
    'citizen', (select jsonb_build_object('id', c.id) from citizens c where c.user_id = p_user),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('task', t.task, 'project_id', t.project_id)) from user_tasks t where t.user_id = p_user), '[]'::jsonb)
  )
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
