import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, ROLES, ROLE_MATRIX, STAFF_ROLES, isPermission, permissionsOfRoles } from '@/lib/rbac'

/**
 * الأدوار والصلاحيات — كرّاس الشروط §11.1 والسيناريو 15 («Les droits d'accès
 * sont respectés entre les trois espaces»).
 *
 * الخطأ هنا لا يُسقط صفحة: يفتح باباً. فنحرس ثلاثة أشياء: أنّ المصفوفة في
 * الشفرة هي ما يزرعه الترحيل، أنّ كلّ صلاحية تُفحص موجودة فعلاً، وأنّ
 * الفضاءات لا تتداخل.
 */

const seed = readFileSync('supabase/migrations/20261117090200_reference_data.sql', 'utf8')

const block = (startMarker: string, endMarker: string) => {
  const start = seed.indexOf(startMarker)
  const end = seed.indexOf(endMarker, start)
  expect(start, `البداية: ${startMarker}`).toBeGreaterThan(-1)
  expect(end, `النهاية: ${endMarker}`).toBeGreaterThan(start)
  return seed.slice(start, end)
}

describe('البذرة في الترحيل = المصفوفة في الشفرة', () => {
  it('نفس الأدوار', () => {
    const sql = block('insert into roles', 'on conflict (code) do nothing')
    const codes = [...sql.matchAll(/\(\s*'([a-z_]+)'\s*,/g)].map((m) => m[1])
    expect(codes.sort()).toEqual([...ROLES].sort())
  })

  it('نفس الصلاحيات', () => {
    const sql = block('insert into permissions', 'on conflict (code) do nothing')
    const codes = [...sql.matchAll(/\(\s*'([a-z]+\.[a-z_]+)'\s*,/g)].map((m) => m[1])
    expect(codes.sort()).toEqual([...PERMISSIONS].sort())
  })

  it('نفس الإسناد: دور ← صلاحية', () => {
    const sql = block('insert into role_permissions', 'as m (role_code, permission_code)')
    const seeded = [...sql.matchAll(/\('([a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => `${m[1]}:${m[2]}`)
    const coded = ROLES.flatMap((role) => ROLE_MATRIX[role].map((p) => `${role}:${p}`))
    expect(seeded.sort()).toEqual(coded.sort())
  })
})

describe('الفضاءات الثلاثة لا تتداخل', () => {
  it('المزوّد لا يملك أيّ صلاحية إدارية', () => {
    const supplier = permissionsOfRoles(['fournisseur'])
    expect([...supplier]).toEqual(['supplier.self'])
  })

  it('ولا موظّف يتصرّف باسم مزوّد', () => {
    for (const role of STAFF_ROLES) {
      expect(ROLE_MATRIX[role], role).not.toContain('supplier.self')
    }
  })

  it('والمواطن لا صلاحية له في الإدارة ولا عند المزوّدين', () => {
    expect(ROLE_MATRIX.citoyen).toEqual([])
  })

  it('إدارة الحسابات عند المدير العامّ وحده', () => {
    const holders = ROLES.filter((r) => ROLE_MATRIX[r].includes('users.manage'))
    expect(holders).toEqual(['super_admin'])
  })

  it('من يثبّت السعر المرجعي يقرأ الأسعار أصلاً', () => {
    for (const role of ROLES) {
      if (ROLE_MATRIX[role].includes('prices.validate')) {
        expect(ROLE_MATRIX[role], role).toContain('prices.read')
      }
    }
  })
})

describe('كلّ صلاحية تُفحص في الشفرة موجودة في القاعدة', () => {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const p = join(dir, entry)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(p)) files.push(p)
    }
  }
  walk('app')
  walk('lib')
  walk('components')

  it('لا رمز صلاحية مكتوب خطأً — «prices.validat» يمرّ بصمت ويمنع الجميع', () => {
    const used = new Set<string>()
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/(?:requireStaff\(\s*locale\s*,|\bhas\(|permissions\.has\()\s*'([a-z]+\.[a-z_]+)'/g)) {
        used.add(m[1])
      }
    }
    expect(used.size).toBeGreaterThan(5)
    for (const code of used) expect(isPermission(code), `صلاحية غير معروفة: ${code}`).toBe(true)
  })

  it('كلّ عملية تطلب صلاحيتها هي، لا صلاحية أخفّ', () => {
    // الجدول مكتوب باليد عمداً: من يُرخي صلاحية عملية يجب أن يبدّل هذا السطر أيضاً
    const REQUIRED: Record<string, string> = {
      saveCategoryAction: "requireStaff(locale, 'catalog.manage')",
      toggleCategoryAction: "requireStaff(locale, 'catalog.manage')",
      saveMaterialAction: "requireStaff(locale, 'catalog.manage')",
      setMaterialStatusAction: "requireStaff(locale, 'catalog.manage')",
      recordIndicativeAction: "requireStaff(locale, 'prices.manage')",
      setReferenceAction: "requireStaff(locale, 'prices.validate')",
      decidePriceAction: "requireStaff(locale, 'prices.validate')",
      saveSupplierAction: "requireStaff(locale, 'suppliers.manage')",
      setSupplierStatusAction: "requireStaff(locale, 'suppliers.manage')",
      verifySupplierAction: "requireStaff(locale, 'suppliers.manage')",
      createStaffAction: "requireStaff(locale, 'users.manage')",
      setUserRolesAction: "requireStaff(locale, 'users.manage')",
      setUserStatusAction: "requireStaff(locale, 'users.manage')",
      saveCompanyAction: 'requireSupplier(locale)',
      addProductAction: 'requireSupplier(locale)',
      proposePriceAction: 'requireSupplier(locale)',
    }
    const PUBLIC = ['loginAction', 'logoutAction', 'supplierSignupAction']
    const seen: string[] = []
    for (const f of files.filter((p) => p.replace(/\\/g, '/').startsWith('lib/actions/'))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/export async function (\w+)\(/g)) {
        const name = m[1]
        if (PUBLIC.includes(name)) continue
        seen.push(name)
        expect(REQUIRED[name], `عملية جديدة بلا سطر في الجدول: ${name}`).toBeTruthy()
        const head = src.slice(m.index, m.index + 600)
        expect(head.includes(`await ${REQUIRED[name]}`), `${name} يجب أن يطلب ${REQUIRED[name]}`).toBe(true)
      }
    }
    expect(seen.sort()).toEqual(Object.keys(REQUIRED).sort())
  })

  it('كلّ عملية (server action) تبدأ بفحص الهويّة', () => {
    for (const f of files.filter((p) => p.replace(/\\/g, '/').startsWith('lib/actions/'))) {
      const src = readFileSync(f, 'utf8')
      const actions = [...src.matchAll(/export async function (\w+)\(/g)].map((m) => m[1])
      for (const name of actions) {
        // الدخول والخروج والتسجيل هي ما قبل الهويّة — كلّ ما عداها محروس
        if (['loginAction', 'logoutAction', 'supplierSignupAction'].includes(name)) continue
        const body = src.slice(src.indexOf(`export async function ${name}(`))
        const head = body.slice(0, 600)
        expect(/await require(Staff|Supplier)\(/.test(head), `${f}: ${name} بلا فحص هويّة`).toBe(true)
      }
    }
  })
})
