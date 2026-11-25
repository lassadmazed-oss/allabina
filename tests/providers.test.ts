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
const ANNUAIRES = read('supabase/migrations/20261208090000_annuaires.sql')
const ABWAB = read('supabase/migrations/20261209090000_prospection_abwab.sql')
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

  it('القيود في القاعدة هي نفس القوائم في الشفرة (الأنواع: آخر قيدٍ كتبه ترحيل الأبواب)', () => {
    expect(ABWAB).toContain(`check (kind in (${PROVIDER_KINDS.map((k) => `'${k}'`).join(', ')}))`)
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

  it('الدليلان (20/11/2026): 71 معمارياً إلى «شركات نتّصل بها»، و58 مكتباً فنّياً إلى هذه القائمة، بلا هيئات رسمية', () => {
    const [archiPart, providerPart] = ANNUAIRES.split('alter table service_providers drop constraint')
    const archi = [...archiPart.matchAll(/^ {2}\((\d+), '((?:[^']|'')+)', '([a-z]+)', /gm)]
    expect(archi.map((r) => Number(r[1]))).toEqual(Array.from({ length: 71 }, (_, i) => i + 1))
    for (const r of archi) expect(['architecte', 'architecteinterieur'], r[2]).toContain(r[3])
    expect(archi.filter((r) => r[3] === 'architecteinterieur').length).toBe(20)
    const prov = [...providerPart.matchAll(/^ {2}\((\d+), '([a-z_]+)', '((?:[^']|'')+)', /gm)]
    expect(prov.map((r) => Number(r[1]))).toEqual(Array.from({ length: 58 }, (_, i) => i + 1))
    // يومها: مخبران ومكاتب دراسات وطوبوغرافيون (انتقل هذان النوعان بعدُ إلى «من نتّصل بهم»)
    for (const r of prov) expect(['labo_sol', 'etudes', 'topographe'], r[3]).toContain(r[2])
    // ما تكرّر بين الملفّين سطرٌ واحد
    const names = prov.map((r) => r[3].toLowerCase())
    expect(new Set(names).size).toBe(names.length)
    const rows = [...archi.map((r) => r[2]), ...prov.map((r) => r[3])].join('\n')
    for (const official of ['Ordre des Architectes', 'MEHAT', 'عمادة المهندسين', 'ديوان قيس الأراضي']) expect(rows, official).not.toContain(official)
    // الأرقام في «التواصل حسب المصدر» وحده، لا في خانة الهاتف
    expect(ANNUAIRES).toContain('insert into partner_prospects (company_name, trade, speciality, address, source_contact, source)')
    expect(ANNUAIRES).toContain('insert into service_providers (kind, name, speciality, address, source_contact, source)')
    expect(PAGE).toContain('{p.sourceContact}')
  })

  it('ترجع مخابر ومكاتب مراقبة وحدها: مكاتب الدراسات والطوبوغرافيون انتقلوا بعد النسخ', () => {
    expect(PROVIDER_KINDS).toEqual(['labo_sol', 'controle'])
    expect(ar.nav.providers).toBe('مخابر ومكاتب مراقبة')
    const copy = ABWAB.indexOf('insert into partner_prospects')
    const del = ABWAB.indexOf("delete from service_providers where kind in ('etudes', 'topographe');")
    expect(copy).toBeGreaterThan(0)
    expect(del).toBeGreaterThan(copy)
  })

  it('الفريق وحده: القراءة بصلاحية المشاريع، والكتابة بإدارتها، وكلّ تغيير في سجلّ التدقيق', () => {
    expect(PAGE).toContain("await requireStaff(locale, 'projects.read')")
    expect(PAGE).toContain("session.permissions.has('projects.providers')")
    for (const name of ['setProviderStatusAction', 'addProviderAction']) {
      const body = bodyOf(ACTIONS, name)
      expect(body, name).toContain("await requireStaff(locale, 'projects.providers')")
      expect(body, name).toContain('await audit(actor, ')
    }
    const access = read('scripts/check-access.mjs')
    expect(access).toContain("['/ar/admin/prestataires', { ...ALL_STAFF, fournisseur: 'forbidden', citoyen: 'forbidden', anonyme: 'login' }]")
    expect(access).toContain("['/ar/admin/prestataires', field('forbidden')]")
  })
})
