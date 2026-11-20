import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { PROVIDER_KINDS, PROVIDER_STATUSES, isProviderKind, isProviderStatus } from '@/lib/providers'

/**
 * «مخابر ومكاتب مراقبة» — صاحب المشروع (20/11/2026): «والمخابر قائمة وحدهم». لمشاريع الشركة، لا
 * شركاء ولا باكات، ولا شيء للعموم.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261205090000_prestataires.sql')
const PAGE = read('app/[locale]/admin/prestataires/page.tsx')
const ACTIONS = read('lib/actions/providers.ts')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('مخابر ومكاتب مراقبة', () => {
  it('قائمة وحدها: جدولها، لا مزوّدون ولا شركات نتّصل بها ولا نظرة عمومية', () => {
    expect(SQL).toContain('create table service_providers (')
    expect(SQL).toContain('alter table service_providers enable row level security;')
    expect(SQL).not.toMatch(/create view|insert into suppliers|partner_prospects|partner_directory/)
  })

  it('الخمسة من الملخّص، بلا هاتف ولا إيميل، كلّ واحد بنوعه', () => {
    const rows = [...SQL.matchAll(/^ {2}\((\d+), '([a-z_]+)', '([^']+)',/gm)]
    expect(rows.map((r) => Number(r[1]))).toEqual([1, 2, 3, 4, 5])
    for (const r of rows) expect(isProviderKind(r[2]), r[3]).toBe(true)
    expect(rows.filter((r) => r[2] === 'labo_sol').length).toBe(2)
    expect(rows.filter((r) => r[2] === 'controle').length).toBe(3)
    expect(SQL).toContain('insert into service_providers (kind, name, speciality, source)')
  })

  it('القيود في القاعدة هي نفس القوائم في الشفرة', () => {
    expect(SQL).toContain(`check (kind in (${PROVIDER_KINDS.map((k) => `'${k}'`).join(', ')}))`)
    expect(SQL).toContain(`check (status in (${PROVIDER_STATUSES.map((s) => `'${s}'`).join(', ')}))`)
    for (const s of PROVIDER_STATUSES) {
      expect(ar.providers.statuses[s]).toBeTruthy()
      expect(fr.providers.statuses[s]).toBeTruthy()
    }
    for (const k of PROVIDER_KINDS) {
      expect(ar.providers.kinds[k] && ar.providers.kindOne[k]).toBeTruthy()
      expect(fr.providers.kinds[k] && fr.providers.kindOne[k]).toBeTruthy()
    }
    expect(isProviderStatus('signed')).toBe(false)
  })

  it('الفريق وحده: القراءة بصلاحية المشاريع، والكتابة بإدارتها، وكلّ تغيير في سجلّ التدقيق', () => {
    expect(PAGE).toContain("await requireStaff(locale, 'projects.read')")
    expect(PAGE).toContain("session.permissions.has('projects.manage')")
    for (const name of ['setProviderStatusAction', 'addProviderAction']) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain("await requireStaff(locale, 'projects.manage')")
      expect(body, name).toContain('await audit(actor, ')
    }
    const access = read('scripts/check-access.mjs')
    expect(access).toContain("['/ar/admin/prestataires', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }]")
    expect(access).toContain("['/ar/admin/prestataires', field('forbidden')]")
  })
})
