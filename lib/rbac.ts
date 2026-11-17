/**
 * الأدوار والصلاحيات — كرّاس الشروط §11.1.
 *
 * الصلاحيات الفعلية تُقرأ من القاعدة (role_permissions) فتبقى قابلة
 * للتعديل من اللوحة. وهذه المصفوفة هي **البذرة**: ما يزرعه الترحيل
 * 20261117090200. واختبار tests/rbac.test.ts يحرس أنّ الاثنين متطابقان،
 * وأنّ كلّ صلاحية تُفحص في الشفرة موجودة فعلاً في القاعدة.
 */

export const PERMISSIONS = [
  'catalog.read',
  'catalog.manage',
  'prices.read',
  'prices.manage',
  'prices.validate',
  'suppliers.read',
  'suppliers.manage',
  'users.manage',
  'audit.read',
  'supplier.self',
] as const

export type Permission = (typeof PERMISSIONS)[number]

export const ROLES = [
  'super_admin',
  'admin',
  'resp_financier',
  'resp_technique',
  'ingenieur',
  'resp_achats',
  'agent_commercial',
  'fournisseur',
  'citoyen',
] as const

export type RoleCode = (typeof ROLES)[number]

export const STAFF_ROLES: readonly RoleCode[] = [
  'super_admin',
  'admin',
  'resp_financier',
  'resp_technique',
  'ingenieur',
  'resp_achats',
  'agent_commercial',
]

export const ROLE_MATRIX: Record<RoleCode, readonly Permission[]> = {
  super_admin: [
    'catalog.read',
    'catalog.manage',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'suppliers.read',
    'suppliers.manage',
    'users.manage',
    'audit.read',
  ],
  admin: [
    'catalog.read',
    'catalog.manage',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'suppliers.read',
    'suppliers.manage',
    'audit.read',
  ],
  resp_financier: ['catalog.read', 'prices.read', 'suppliers.read', 'audit.read'],
  resp_technique: ['catalog.read', 'catalog.manage', 'prices.read', 'prices.manage', 'suppliers.read'],
  ingenieur: ['catalog.read', 'prices.read', 'suppliers.read'],
  resp_achats: [
    'catalog.read',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'suppliers.read',
    'suppliers.manage',
  ],
  agent_commercial: ['catalog.read', 'suppliers.read'],
  fournisseur: ['supplier.self'],
  citoyen: [],
}

export const isPermission = (v: string): v is Permission =>
  (PERMISSIONS as readonly string[]).includes(v)

export const can = (granted: ReadonlySet<string>, permission: Permission): boolean =>
  granted.has(permission)

/** اتّحاد صلاحيات عدّة أدوار — من المصفوفة البذرة (للاختبار والزرع) */
export function permissionsOfRoles(roles: readonly RoleCode[]): Set<Permission> {
  const out = new Set<Permission>()
  for (const r of roles) for (const p of ROLE_MATRIX[r] ?? []) out.add(p)
  return out
}
