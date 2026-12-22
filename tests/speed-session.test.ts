import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 09/12/2026, report #8): getSession read the account in 7 calls on every signed-in request. Now ONE
 * call, session_bundle; the 7 reads stay only as the way back if the function is missing or fails. Every decision after
 * the reading is the same, line for line. Checked on the local database, field by field, for every account: 0 differences.
 */
const AUTH = readFileSync('lib/auth.ts', 'utf8')
const SQL = readFileSync('supabase/migrations/20270416090000_session_bundle.sql', 'utf8')
const READ = AUTH.slice(AUTH.indexOf('async function readSessionRows('), AUTH.indexOf('export const getSession = cache('))
const GET = AUTH.slice(AUTH.indexOf('export const getSession = cache('), AUTH.indexOf('export function homeOf('))

describe('the session in one call', () => {
  it('getSession reads through readSessionRows only: one call, the bundle', () => {
    expect(GET).toContain('= await readSessionRows(sessionId, userId)')
    expect(GET).not.toMatch(/sb\(\)\.(from|rpc)\(/)
    expect(READ.indexOf("await sb().rpc('session_bundle', { p_session: sessionId, p_user: userId })")).toBeGreaterThan(0)
  })

  it('the 7 reads only when the bundle fails or is missing, noted once', () => {
    expect(READ).toContain('const bundle = (error ? null : data) as SessionBundle | null')
    expect(READ.indexOf('if (bundle) {')).toBeLessThan(READ.indexOf('await Promise.all(['))
    expect(READ).toContain('if (!bundleNoted) {\n    bundleNoted = true')
    // + كونتوات المنتوجات (22/12/2026): العضويّة، وشركة الإدارة كي تكون
    expect(READ.match(/sb\(\)\.(from|rpc)\(/g)).toHaveLength(10)
  })

  it('every decision stays as it was', () => {
    for (const line of [
      'if (!state?.alive) return null',
      "if (!profile || profile.status !== 'active') return null",
      'if (!RETIRED_PERMISSIONS.includes(row.permission_code)) permissions.add(row.permission_code)',
      "const company = supplier && permissions.has('supplier.self') ? supplier : null",
      'const citizenId: string | null = (citizen?.id as string | undefined) ?? null',
      'mustChangePassword: state.temp_password === true',
      '.filter((r) => isTacheKey(r.task))',
    ])
      expect(GET, line).toContain(line)
  })
})

describe('session_bundle: the same sources, read only', () => {
  it('reads what the 7 calls read', () => {
    expect(SQL).toContain("'state', (select to_jsonb(s) from session_state(p_session, p_user) s limit 1)")
    expect(SQL).toContain("'profile', (select jsonb_build_object('id', u.id, 'kind', u.kind, 'full_name', u.full_name, 'email', u.email, 'status', u.status, 'display_prefs', u.display_prefs) from users u where u.id = p_user)")
    expect(SQL).toContain('from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = p_user')
    expect(SQL).toContain('from user_effective_permissions p where p.user_id = p_user')
    expect(SQL).not.toContain('role_permissions')
    expect(SQL).toContain("'supplier', (select jsonb_build_object('id', s.id, 'status', s.status) from suppliers s where s.user_id = p_user)")
    expect(SQL).toContain("'citizen', (select jsonb_build_object('id', c.id) from citizens c where c.user_id = p_user)")
    expect(SQL).toContain("jsonb_agg(jsonb_build_object('task', t.task, 'project_id', t.project_id)) from user_tasks t where t.user_id = p_user")
  })

  it('stable, not security definer (auth.users stays behind session_state), server only', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function session_bundle('))
    expect(fn).toContain('returns jsonb\nlanguage sql stable as $$')
    expect(fn).not.toMatch(/security definer|public\./)
    expect(SQL.trimEnd().endsWith('revoke execute on all functions in schema public from public, anon, authenticated;\ngrant execute on all functions in schema public to service_role;')).toBe(true)
  })
})
