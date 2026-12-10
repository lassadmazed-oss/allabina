import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Manager 10/12/2026: project_members has TWO links to users (user_id, added_by), so a bare `users(…)` embed is refused
 * by PostgREST (PGRST201: «more than one relationship was found»). The «chef_projet» member was never found and the
 * client saw the technical lead in his place («مشروعي», the worksite page, the architect's mission). Checked on the
 * local database: the bare embed → 300 PGRST201; the embed naming `project_members_user_id_fkey` → the chef's name.
 */
const LIB = readFileSync('lib/client-space.ts', 'utf8')

describe('the chef de projet is read through the member’s own link', () => {
  it('the one embed names the FK of user_id (not added_by), for one project and for many', () => {
    expect(LIB).toContain("const CHIEF = 'users!project_members_user_id_fkey(full_name, phone)'")
    expect(LIB).not.toContain('project_members_added_by_fkey')
    expect(LIB).toContain(".from('project_members').select(CHIEF)")
    expect(LIB).toContain(".from('project_members').select(`project_id, ${CHIEF}`)")
  })
  it('no bare users(…) embed from project_members is left in the client’s reads', () => {
    for (const file of ['lib/client-space.ts', 'components/espaces/client/projects.ts', 'app/[locale]/citoyen/(espace)/chantier/page.tsx']) {
      const src = readFileSync(file, 'utf8')
      expect(src, file).not.toMatch(/from\('project_members'\)\.select\('[^']*\busers\(/)
    }
  })
})
