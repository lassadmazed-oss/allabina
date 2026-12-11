import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { accessOf, storyAccessOf } from '@/lib/sites'

/**
 * Speed (Agent 1, 11/12/2026), second batch: reads start with the session (what needs only the address) or beside the
 * access check (what needs a right, started on the permission that opens it). Same gates in the same order; nothing read
 * early is used before its gate. Signed file links are never minted before the session.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const A = 'app/[locale]/admin'

describe('signed links only after the session', () => {
  for (const f of [
    `${A}/chantiers/[id]/dossier/page.tsx`,
    `${A}/chantiers/[id]/histoire/page.tsx`,
    `${A}/chantiers/[id]/rapport/[date]/page.tsx`,
    `${A}/montage/[id]/page.tsx`,
    `${A}/montage/page.tsx`,
  ])
    it(f, () => {
      const page = read(f)
      const session = page.indexOf('await requireStaff(')
      expect(session).toBeGreaterThan(0)
      for (const call of ['videoLinks(', 'videoDownloadLinks('])
        for (let at = page.indexOf(call); at >= 0; at = page.indexOf(call, at + 1)) {
          if (page.startsWith('import', page.lastIndexOf('\n', at) + 1)) continue
          expect(at, `${call} at ${at}`).toBeGreaterThan(session)
        }
    })
})

describe('story page: the staff list starts beside the access check, used only by who manages the team', () => {
  it('manage always comes with sites.team (storyAccessOf), so the early read covers the door', () => {
    const perms = ['sites.all', 'sites.team', 'sites.story', 'media.publish']
    for (let mask = 0; mask < 1 << perms.length; mask++)
      for (const role of [null, 'chef_chantier'])
        for (const mission of [null, 'morning']) {
          const set = new Set(['sites.work', ...perms.filter((_, i) => mask & (1 << i))])
          const story = storyAccessOf(set, accessOf(set, role), mission)
          if (story?.manage) expect(set.has('sites.team')).toBe(true)
        }
    const page = read(`${A}/chantiers/[id]/histoire/page.tsx`)
    expect(page).toContain("const staffRead = started(session.permissions.has('sites.team') ? getSiteStaff() : Promise.resolve([]))")
    expect(page).toContain('access.manage ? staffRead : Promise.resolve([]),')
    expect(page.match(/getSiteStaff\(/g)).toHaveLength(1)
  })
})

describe('an order in one round', () => {
  it('loadOrder reads the order, its lines, deliveries and invoices together; null when the order is not there', () => {
    const lib = read('lib/orders.ts')
    const fn = lib.slice(lib.indexOf('export async function loadOrder('))
    expect(fn.indexOf('await Promise.all([')).toBeLessThan(fn.indexOf("from('purchase_orders')"))
    expect(fn.indexOf("from('invoices')")).toBeLessThan(fn.indexOf('if (!order) return null'))
    expect(fn.slice(0, fn.indexOf('if (!order) return null')).match(/await /g)).toHaveLength(1)
  })
  it('the order page and its print start the read with the session, gates in the same order', () => {
    for (const f of [`${A}/commandes/[id]/page.tsx`, `${A}/commandes/[id]/imprimer/page.tsx`]) {
      const page = read(f)
      expect(page.indexOf('const dataRead = started(valid ? Promise.all([loadOrder(id)')).toBeLessThan(page.indexOf("requireStaff(locale, 'purchases.read')"))
      expect(page.indexOf("requireStaff(locale, 'purchases.read')")).toBeLessThan(page.indexOf('if (!valid) notFound()'))
      expect(page.indexOf('if (!valid) notFound()')).toBeLessThan(page.indexOf('(await dataRead)!'))
    }
  })
})

describe('trash: a client’s file in two rounds, the same rule as purge_citizen', () => {
  it('the site activity is read for the projects and used only for the client’s own ones', () => {
    const page = read(`${A}/corbeille/[id]/page.tsx`)
    expect(page).toContain('const activity = own.map((p) => activeOf.get(p.id) === true)')
    expect(page.indexOf("await requireStaff(locale, 'citizens.delete')")).toBeLessThan(page.indexOf('if (!valid) notFound()'))
    expect(page.indexOf('if (!valid) notFound()')).toBeLessThan(page.indexOf('if (!c || !c.deleted_at) notFound()'))
    expect(page.indexOf('if (!c || !c.deleted_at) notFound()')).toBeLessThan(page.indexOf('await Promise.all([requestsRead, restRead])'))
    // the function only reads (stable): it is safe to start before the trash check
    expect(read('supabase/migrations/20270212090000_corbeille_clients.sql')).toContain('create or replace function project_has_site_activity(p_project uuid) returns boolean\nlanguage sql stable as $$')
  })
})
