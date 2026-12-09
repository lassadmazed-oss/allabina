import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EDITABLE_ROLES, PERMISSIONS, RETIRED_PERMISSIONS, ROLE_MATRIX, normalizeGrant } from '@/lib/rbac'

/**
 * The role templates (manager 09/12, settings sweep A): the form sends every role, and the retired rights are never shown
 * in it. Before, one tick on «مصوّر» rewrote and logged every role still holding a retired right (8 audit rows on the
 * local database). Now only a role whose shown rights changed is written, with one audit row, and a role keeps its
 * retired rights. Reset does the same, role by role. The real actions, on a small database in memory.
 */
const db = new Map<string, Set<string>>()
const rpc = vi.fn(async (name: string, args: { p_role: string; p_permissions: string[] }) => {
  if (name === 'set_role_permissions') db.set(args.p_role, new Set(args.p_permissions))
  return { error: null }
})
const audit = vi.fn(async () => {})

vi.mock('server-only', () => ({}))
vi.mock('@/lib/revalidate', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/notify-user', () => ({ notifyUser: async () => {} }))
vi.mock('@/lib/audit', () => ({ audit }))
vi.mock('@/lib/auth', () => ({ STAFF_PASSWORD_MIN: 12, requireStaff: async () => ({ userId: 'u-direction', fullName: 'Direction' }) }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`)
  },
}))
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    rpc,
    from: () => {
      let code = ''
      const q = {
        select: () => q,
        eq: (_col: string, value: string) => ((code = value), q),
        maybeSingle: async () => ({
          data: { role_permissions: [...(db.get(code) ?? [])].map((permission_code) => ({ permission_code })) },
        }),
      }
      return q
    },
  }),
}))

const { setRolePermissionsAction, resetRolePermissionsAction } = await import('@/lib/actions/users')

/** what the page shows and sends: each role's rights, never the retired ones */
function templateForm(change: (role: string, shown: string[]) => string[] = (_r, s) => s): FormData {
  const form = new FormData()
  form.set('locale', 'ar')
  for (const role of EDITABLE_ROLES) {
    const shown = [...(db.get(role) ?? [])].filter((p) => !RETIRED_PERMISSIONS.includes(p))
    for (const p of change(role, shown)) form.append(`grant:${role}`, p)
  }
  return form
}

const ADMIN_RETIRED = [...RETIRED_PERMISSIONS]
const sorted = (xs: Iterable<string>) => [...xs].sort()

beforeEach(() => {
  db.clear()
  for (const role of EDITABLE_ROLES) db.set(role, new Set(ROLE_MATRIX[role]))
  for (const p of ADMIN_RETIRED) db.get('admin')!.add(p)
  db.get('chef_projet')!.add('sites.manage')
  rpc.mockClear()
  audit.mockClear()
})

describe('saving the role templates', () => {
  it('the defaults are closed (a role at its default is never rewritten by a save)', () => {
    for (const role of EDITABLE_ROLES) expect(sorted(normalizeGrant(role, ROLE_MATRIX[role])!), role).toEqual(sorted(ROLE_MATRIX[role]))
  })

  it('one tick on «مصوّر»: one role written, one audit row, the retired rights of the others untouched', async () => {
    const form = templateForm((role, shown) => (role === 'photographe' ? [...shown, 'sites.tasks'] : shown))
    await expect(setRolePermissionsAction(form)).rejects.toThrow(/ok=permissions_saved/)

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('set_role_permissions', { p_role: 'photographe', p_permissions: ['sites.tasks', 'sites.work'] })
    expect(audit).toHaveBeenCalledTimes(1)
    expect(audit).toHaveBeenCalledWith(expect.anything(), 'role.permissions', 'role', 'photographe', {
      before: { permissions: ['sites.work'] },
      after: { permissions: ['sites.tasks', 'sites.work'] },
    })
    for (const p of ADMIN_RETIRED) expect(db.get('admin')!.has(p), p).toBe(true)
    expect(db.get('chef_projet')!.has('sites.manage')).toBe(true)
  })

  it('a change on a role holding retired rights keeps them, and the log shows only the change', async () => {
    const extra = PERMISSIONS.find(
      (p) =>
        !ROLE_MATRIX.admin.includes(p) &&
        sorted(normalizeGrant('admin', [...ROLE_MATRIX.admin, p])!).length === ROLE_MATRIX.admin.length + 1,
    )!
    expect(extra).toBeTruthy()
    const form = templateForm((role, shown) => (role === 'admin' ? [...shown, extra] : shown))
    await expect(setRolePermissionsAction(form)).rejects.toThrow(/ok=permissions_saved/)

    expect(rpc).toHaveBeenCalledTimes(1)
    const written = rpc.mock.calls[0][1]
    expect(written.p_role).toBe('admin')
    expect(written.p_permissions).toEqual(sorted([...ROLE_MATRIX.admin, extra, ...ADMIN_RETIRED]))
    expect(audit).toHaveBeenCalledTimes(1)
    expect(audit).toHaveBeenCalledWith(expect.anything(), 'role.permissions', 'role', 'admin', {
      before: { permissions: sorted(ROLE_MATRIX.admin) },
      after: { permissions: sorted([...ROLE_MATRIX.admin, extra]) },
    })
  })

  it('nothing changed: nothing written, nothing logged', async () => {
    await expect(setRolePermissionsAction(templateForm())).rejects.toThrow(/ok=permissions_saved/)
    expect(rpc).not.toHaveBeenCalled()
    expect(audit).not.toHaveBeenCalled()
  })
})

describe('resetting the role templates', () => {
  it('only the role that left its default is written back, and the retired rights stay', async () => {
    db.get('photographe')!.add('sites.tasks')
    const form = new FormData()
    form.set('locale', 'ar')
    await expect(resetRolePermissionsAction(form)).rejects.toThrow(/ok=permissions_reset/)

    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('set_role_permissions', { p_role: 'photographe', p_permissions: ['sites.work'] })
    expect(audit).toHaveBeenCalledTimes(1)
    expect(audit).toHaveBeenCalledWith(expect.anything(), 'role.reset', 'role', 'photographe', {
      before: { permissions: ['sites.tasks', 'sites.work'] },
      after: { permissions: ['sites.work'] },
    })
    for (const p of ADMIN_RETIRED) expect(db.get('admin')!.has(p), p).toBe(true)
  })
})
