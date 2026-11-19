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
  'projects.read',
  'projects.manage',
  'estimates.read',
  'estimates.manage',
  'estimates.validate',
  'rates.manage',
  'budgets.read',
  'budgets.manage',
  'purchases.read',
  'purchases.manage',
  'purchases.validate',
  'expenses.manage',
  'citizens.read',
  'citizens.manage',
  'citizens.finance',
  'citizens.decide',
  'sites.work',
  'sites.manage',
  'sites.validate',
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
  'chef_projet',
  'chef_chantier',
  'architecte',
  'architecte_interieur',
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
  'chef_projet',
  'chef_chantier',
  'architecte',
  'architecte_interieur',
]

/** أدوار الميدان: تدخل فضاء الحضائر وحده (الترحيل 20261123090000) */
export const FIELD_ROLES: readonly RoleCode[] = ['chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur']

export const ROLE_MATRIX: Record<RoleCode, readonly Permission[]> = {
  super_admin: [
    'catalog.read',
    'catalog.manage',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'suppliers.read',
    'suppliers.manage',
    'projects.read',
    'projects.manage',
    'estimates.read',
    'estimates.manage',
    'estimates.validate',
    'rates.manage',
    'budgets.read',
    'budgets.manage',
    'purchases.read',
    'purchases.manage',
    'purchases.validate',
    'expenses.manage',
    'citizens.read',
    'citizens.manage',
    'citizens.finance',
    'citizens.decide',
    'sites.work',
    'sites.manage',
    'sites.validate',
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
    'projects.read',
    'projects.manage',
    'estimates.read',
    'estimates.manage',
    'estimates.validate',
    'rates.manage',
    'budgets.read',
    'budgets.manage',
    'purchases.read',
    'purchases.manage',
    'purchases.validate',
    'expenses.manage',
    'citizens.read',
    'citizens.manage',
    'citizens.finance',
    'citizens.decide',
    'sites.work',
    'sites.manage',
    'sites.validate',
    'audit.read',
  ],
  resp_financier: [
    'catalog.read',
    'prices.read',
    'suppliers.read',
    'projects.read',
    'estimates.read',
    'budgets.read',
    'budgets.manage',
    'purchases.read',
    'purchases.validate',
    'expenses.manage',
    'citizens.read',
    'citizens.finance',
    'audit.read',
  ],
  resp_technique: [
    'catalog.read',
    'catalog.manage',
    'prices.read',
    'prices.manage',
    'suppliers.read',
    'projects.read',
    'projects.manage',
    'estimates.read',
    'estimates.manage',
    'estimates.validate',
    'rates.manage',
    'budgets.read',
    'purchases.read',
    'purchases.manage',
    'citizens.read',
    'sites.work',
    'sites.manage',
    'sites.validate',
  ],
  ingenieur: [
    'catalog.read',
    'prices.read',
    'suppliers.read',
    'projects.read',
    'estimates.read',
    'estimates.manage',
    'budgets.read',
    'purchases.read',
    'purchases.manage',
    'sites.work',
  ],
  resp_achats: [
    'catalog.read',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'suppliers.read',
    'suppliers.manage',
    'projects.read',
    'estimates.read',
    'budgets.read',
    'purchases.read',
    'purchases.manage',
  ],
  agent_commercial: ['catalog.read', 'suppliers.read', 'projects.read', 'citizens.read', 'citizens.manage', 'citizens.finance'],
  // الميدان: رئيس المشروع يدير الحضائر ويوزّع المهامّ؛ الباقي يشتغل في حضائره وحدها
  chef_projet: ['sites.work', 'sites.manage'],
  chef_chantier: ['sites.work'],
  architecte: ['sites.work'],
  architecte_interieur: ['sites.work'],
  fournisseur: ['supplier.self'],
  citoyen: [],
}

export const isPermission = (v: string): v is Permission =>
  (PERMISSIONS as readonly string[]).includes(v)

// ── تعديل المصفوفة من اللوحة ─────────────────────────────────
// ثلاثة أقفال، مكرَّرة في القاعدة (set_role_permissions):
// المدير العامّ لا تُنقَص صلاحياته (لا أحد يُقفل الباب على نفسه)، وإدارة
// الحسابات لا تُعطى لدور آخر، وفضاء المزوّد لا يُعطى لموظّف.

/** الأدوار التي تُعدَّل صلاحياتها من اللوحة */
export const EDITABLE_ROLES: readonly RoleCode[] = STAFF_ROLES.filter((r) => r !== 'super_admin')

/** صلاحيات لا تُمنح ولا تُسحب من اللوحة */
export const LOCKED_PERMISSIONS: readonly Permission[] = ['users.manage', 'supplier.self']

export const isEditableRole = (v: string): v is RoleCode => (EDITABLE_ROLES as readonly string[]).includes(v)

/** من يدير أو يصادق يقرأ: صلاحية الفعل تجرّ معها صلاحية الاطّلاع */
const IMPLIES: Partial<Record<Permission, Permission | readonly Permission[]>> = {
  'catalog.manage': 'catalog.read',
  'prices.manage': 'prices.read',
  'prices.validate': 'prices.read',
  'suppliers.manage': 'suppliers.read',
  'projects.manage': 'projects.read',
  // الديفي يُفتح من مشروعه
  'estimates.read': 'projects.read',
  'estimates.manage': 'estimates.read',
  'estimates.validate': 'estimates.read',
  'rates.manage': 'estimates.read',
  // الميزانية والشراءات تُفتح من المشروع
  'budgets.read': 'projects.read',
  'budgets.manage': 'budgets.read',
  'purchases.read': 'projects.read',
  'purchases.manage': 'purchases.read',
  'purchases.validate': 'purchases.read',
  // الفاتورة تُسجَّل على طلبية، والمصروف يُقرأ في الميزانية
  'expenses.manage': ['budgets.read', 'purchases.read'],
  'citizens.manage': 'citizens.read',
  'citizens.finance': 'citizens.read',
  'citizens.decide': 'citizens.read',
  // من يدير الحضائر أو يصادق على تقاريرها يدخلها
  'sites.manage': 'sites.work',
  'sites.validate': 'sites.work',
}

/**
 * ما يُكتب فعلاً لدورٍ من اختيارات النموذج: الرموز المعروفة وحدها، بلا
 * المقفولة، ومع صلاحيات الاطّلاع التي يستلزمها الباقي. null لدور مقفول.
 */
export function normalizeGrant(role: string, picked: readonly string[]): Permission[] | null {
  if (!isEditableRole(role)) return null
  const out = new Set<Permission>()
  for (const code of picked) {
    if (!isPermission(code) || LOCKED_PERMISSIONS.includes(code)) continue
    // السلسلة كاملة: «يحضّر الديفي» ← «يطّلع عليه» ← «يطّلع على المشاريع»
    const queue: Permission[] = [code]
    while (queue.length) {
      const p = queue.pop() as Permission
      if (out.has(p)) continue
      out.add(p)
      const implied = IMPLIES[p]
      if (implied) queue.push(...(typeof implied === 'string' ? [implied] : implied))
    }
  }
  return PERMISSIONS.filter((p) => out.has(p))
}

export const can = (granted: ReadonlySet<string>, permission: Permission): boolean =>
  granted.has(permission)

/** اتّحاد صلاحيات عدّة أدوار — من المصفوفة البذرة (للاختبار والزرع) */
export function permissionsOfRoles(roles: readonly RoleCode[]): Set<Permission> {
  const out = new Set<Permission>()
  for (const r of roles) for (const p of ROLE_MATRIX[r] ?? []) out.add(p)
  return out
}
