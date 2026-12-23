/**
 * الأدوار والصلاحيات — كرّاس الشروط §11.1.
 *
 * الصلاحيات الفعلية تُقرأ من القاعدة (role_permissions) فتبقى قابلة
 * للتعديل من اللوحة. وهذه المصفوفة هي **البذرة**: ما يزرعه الترحيل
 * 20261117090200. واختبار tests/rbac.test.ts يحرس أنّ الاثنين متطابقان،
 * وأنّ كلّ صلاحية تُفحص في الشفرة موجودة فعلاً في القاعدة.
 *
 * 24/11/2026 — «نحب ندقق أكثر في الصلاحيات … كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما
 * نعطيوهاش»: الدور نقطة بداية، والصلاحية تُعطى وتُنزع **للشخص** (user_permissions). ما يحقّ لحسابٍ
 * فعلاً يُقرأ من النظرة user_effective_permissions، في الموقع وفي إشعارات الفريق.
 */

export const PERMISSIONS = [
  // الكاتالوج والأسعار مفصّلة (25/11/2026): «كل تاس تخرج لنا ويخرج لنا قدامها واش نعطيوها واش ما نعطيوهاش»
  'catalog.read',
  'catalog.materials',
  'catalog.validate',
  'catalog.structure',
  'prices.read',
  'prices.manage',
  'prices.validate',
  'prices.reference',
  // الشركاء مفصّلون: من يعدّل البطاقة ليس من يفعّل الحساب، ولا من يسجّل خلاص الفاتورة
  'suppliers.read',
  'suppliers.file',
  'suppliers.approve',
  'suppliers.packs',
  'suppliers.subscribe',
  'suppliers.invoices',
  'suppliers.followup',
  'suppliers.email',
  'suppliers.content',
  'suppliers.choices',
  'suppliers.ads',
  // سلّة الشركاء والمسح النهائي (09/12/2026، Saif: «فما حوايج دي تيست»): المدير العامّ، ولّا شكون تعطيهولو الإدارة
  'suppliers.delete',
  // المشاريع والديفيات مفصّلة (25/11/2026): من يفتح المشروع ليس من يكتب عقده، ولا من يحرّكه، ولا من ينشر المحاكي
  'projects.read',
  'projects.file',
  'projects.contract',
  'projects.status',
  'projects.phases',
  'projects.lots',
  'projects.providers',
  // مهام المعماريين (الـCRM، 25/11/2026): يكلّف معماري، يعتمد عرضه ويستلم خدمته
  'projects.missions',
  // سلّة المشاريع والمسح النهائي (30/11/2026، «تجارب»): المدير العامّ، ولّا شكون تعطيهولو الإدارة
  'projects.delete',
  'estimates.read',
  'estimates.prepare',
  'estimates.metre',
  'estimates.validate',
  // يعتمد أسوام سطور الديفي (26/11/2026): «المالية تراجع الأسعار» — المؤقّت يولّي معتمد، والناقص يتكتب
  'estimates.prices',
  'rates.labor',
  'rates.workitems',
  'rates.margin',
  'rates.simulator',
  'rates.publish',
  // الميزانية مفصّلة (25/11/2026): من يعتمدها ليس من يحيّنها، ولا من يكتب أقساط الحريف
  'budgets.read',
  'budgets.adopt',
  'budgets.revise',
  'budgets.instalments',
  // المال والشراءات مفصّلة (24/11/2026): «برشا مديرين ماليين اما كل واحد نعطيه حاجه»
  'purchases.read',
  'purchases.request',
  'purchases.validate',
  'purchases.needs',
  'purchases.transport',
  'purchases.order',
  'purchases.receive',
  'expenses.invoice',
  'expenses.pay',
  'expenses.direct',
  'expenses.advance',
  'expenses.cancel',
  // «تحليل المصاريف» (09/12/2026، «Faten … and anyone with her role»): المصاريف الكلّ مجمّعة، قراءة برك. ما تجرّ حتّى
  // صلاحية اطّلاع: رئيس المشروع يشوف التحليل وما يتحلّلوش المشاريع ولا الميزانيات
  'expenses.analytics',
  // الحرفاء مفصّلون: من يسجّل الحريف ليس من يولّد رمز دخوله، ولا من يبعث له عرض الأشغال
  'citizens.read',
  'citizens.register',
  'citizens.requests',
  'citizens.access',
  'citizens.email',
  'citizens.models',
  'citizens.finance',
  'citizens.decide',
  'citizens.offer',
  // السلّة والمسح النهائي (29/11/2026، «كله تجارب»): المدير العامّ، ولّا شكون تعطيهولو الإدارة
  'citizens.delete',
  // الحضيرة مفصّلة (24/11/2026): كانت «إدارة الحضائر كلّها» تحمل ستّة أشياء في علامة واحدة
  'sites.work',
  'sites.all',
  'sites.team',
  'sites.tasks',
  'sites.pay',
  'sites.costs',
  // يطلب سلعة لحضيرته (24/11/2026): المزوّد، الحاجة، عنوان التسليم — والقرار لمن يصادق على الشراءات
  'sites.supply',
  // يسجّل استلام السلعة في حضيرته (25/11/2026): من صفحة الحضيرة، بلا قائمة الشراءات ولا مبالغ الطلبيات
  'sites.receive',
  // يطلب نقلة لحضيرته (25/11/2026): «النقلة كطلب وحدها» — والقرار لمن يقرّر في النقلة
  'sites.transport',
  'sites.story',
  'sites.validate',
  // مسؤول النشر والمونتاج (25/11/2026): تصاوير الحضائر الكلّ، يختار وينحّي ويطلّع المونتاج وينشر — هو وحدو
  'media.publish',
  // ملفّات الفريق (10/12/2026، «فريق اللّبنة» المرحلة الأولى): يطّلع، ويفتح ويعدّل (المناصب، التعيين، المسؤول)
  'staff.read',
  'staff.manage',
  'users.manage',
  'audit.read',
  // «الإحصائيات» (23/12/2026): زوّار الموقع، والناس الكلّ بأرقامهم وشنوّة شافو — المدير العامّ برك، ويعطيها هو لمن يحبّ
  'stats.read',
  'supplier.self',
] as const

export type Permission = (typeof PERMISSIONS)[number]

/**
 * صلاحيات قُسّمت: باقية في القاعدة (الكود المنشور قبل تقسيمها يقرؤها) لكنّ هذا الكود لا يفحصها ولا
 * يعرضها ولا يحملها في الجلسة.
 */
export const RETIRED_PERMISSIONS: readonly string[] = ['sites.manage', 'expenses.manage', 'purchases.manage', 'citizens.manage', 'suppliers.manage', 'catalog.manage', 'projects.manage', 'estimates.manage', 'rates.manage', 'budgets.manage']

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
  // التصوير وحده (25/11/2026): «تصوير بروفيسيونيل وإكيب وحدها» — يدخل ما كُلّف بقصّته، لا غير
  'photographe',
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
  'photographe',
]

/** أدوار الميدان: تدخل فضاء الحضائر وحده (الترحيل 20261123090000) */
export const FIELD_ROLES: readonly RoleCode[] = ['chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur', 'photographe']

/** دفتر المال كلّه: فاتورة، دفعة، مصروف مباشر، عهدة، وإلغاء */
const LEDGER_FULL: readonly Permission[] = ['expenses.invoice', 'expenses.pay', 'expenses.direct', 'expenses.advance', 'expenses.cancel']
/** دورة الشراء لمن يحضّرها: المطلب، الطلبية، والاستلام */
const BUYING_FULL: readonly Permission[] = ['purchases.request', 'purchases.order', 'purchases.receive']

/** الكاتالوج كلّه: بطاقة المادّة، المصادقة عليها، والأصناف والوحدات — ما كان في «يضيف ويعدّل الأصناف والموادّ والوحدات» */
const CATALOG_FULL: readonly Permission[] = ['catalog.materials', 'catalog.validate', 'catalog.structure']
/** الشركاء: كلّ ما كان في «يدير المزوّدين والشركاء ويفعّل حساباتهم» */
const PARTNERS_FULL: readonly Permission[] = [
  'suppliers.file',
  'suppliers.approve',
  'suppliers.packs',
  'suppliers.subscribe',
  'suppliers.invoices',
  'suppliers.followup',
  'suppliers.email',
  'suppliers.content',
  'suppliers.choices',
  'suppliers.ads',
]
/** الحرفاء: كلّ ما كان في «يسجّل الحرفاء ويعالج مطالبهم» */
const CLIENTS_FULL: readonly Permission[] = ['citizens.register', 'citizens.requests', 'citizens.access', 'citizens.email', 'citizens.models']

/** المشاريع: كلّ ما كان في «ينشئ المشاريع ويعدّل بطاقاتها وأقساطها» */
const PROJECTS_FULL: readonly Permission[] = ['projects.file', 'projects.contract', 'projects.status', 'projects.phases', 'projects.lots', 'projects.providers']
/** الديفي والمتري: ما كان في «يحضّر الديفي» */
const ESTIMATES_FULL: readonly Permission[] = ['estimates.prepare', 'estimates.metre']
/** الأسعار والمحاكي: ما كان في «يبدّل أجور اليد العاملة وكراء المعدّات» */
const RATES_FULL: readonly Permission[] = ['rates.labor', 'rates.workitems', 'rates.margin', 'rates.simulator', 'rates.publish']
/** الميزانية: ما كان في «يعتمد ميزانية المشروع ويحيّنها» — ومعها أقساط الحريف */
const BUDGET_FULL: readonly Permission[] = ['budgets.adopt', 'budgets.revise', 'budgets.instalments']

/** من يسيّر الحضائر كلّها: كلّ ما في الحضيرة */
const SITES_FULL: readonly Permission[] = ['sites.work', 'sites.all', 'sites.team', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'sites.story', 'sites.validate']

export const ROLE_MATRIX: Record<RoleCode, readonly Permission[]> = {
  super_admin: [
    'catalog.read',
    ...CATALOG_FULL,
    'prices.read',
    'prices.manage',
    'prices.validate',
    'prices.reference',
    'suppliers.read',
    ...PARTNERS_FULL,
    'projects.read',
    ...PROJECTS_FULL,
    'projects.missions',
    'estimates.read',
    ...ESTIMATES_FULL,
    'estimates.validate',
    'estimates.prices',
    ...RATES_FULL,
    'budgets.read',
    ...BUDGET_FULL,
    'purchases.read',
    ...BUYING_FULL,
    'purchases.validate',
    'purchases.needs',
    'purchases.transport',
    ...LEDGER_FULL,
    'expenses.analytics',
    'citizens.read',
    ...CLIENTS_FULL,
    'citizens.finance',
    'citizens.decide',
    'citizens.offer',
    'citizens.delete',
    'projects.delete',
    'suppliers.delete',
    ...SITES_FULL,
    'media.publish',
    'staff.read',
    'staff.manage',
    'users.manage',
    'audit.read',
    'stats.read',
  ],
  admin: [
    'catalog.read',
    ...CATALOG_FULL,
    'prices.read',
    'prices.manage',
    'prices.validate',
    'prices.reference',
    'suppliers.read',
    ...PARTNERS_FULL,
    'projects.read',
    ...PROJECTS_FULL,
    'projects.missions',
    'estimates.read',
    ...ESTIMATES_FULL,
    'estimates.validate',
    'estimates.prices',
    ...RATES_FULL,
    'budgets.read',
    ...BUDGET_FULL,
    'purchases.read',
    ...BUYING_FULL,
    'purchases.validate',
    'purchases.needs',
    'purchases.transport',
    ...LEDGER_FULL,
    'expenses.analytics',
    'citizens.read',
    ...CLIENTS_FULL,
    'citizens.finance',
    'citizens.decide',
    'citizens.offer',
    ...SITES_FULL,
    'media.publish',
    'staff.read',
    'staff.manage',
    'audit.read',
  ],
  resp_financier: [
    'catalog.read',
    'prices.read',
    'suppliers.read',
    'projects.read',
    'estimates.read',
    'estimates.prices',
    'budgets.read',
    ...BUDGET_FULL,
    'purchases.read',
    'purchases.validate',
    'purchases.needs',
    'purchases.transport',
    ...LEDGER_FULL,
    'expenses.analytics',
    'citizens.read',
    'citizens.finance',
    'audit.read',
  ],
  resp_technique: [
    'catalog.read',
    ...CATALOG_FULL,
    'prices.read',
    'prices.manage',
    'suppliers.read',
    'projects.read',
    ...PROJECTS_FULL,
    'projects.missions',
    'estimates.read',
    ...ESTIMATES_FULL,
    'estimates.validate',
    ...RATES_FULL,
    'budgets.read',
    'purchases.read',
    ...BUYING_FULL,
    'citizens.read',
    ...SITES_FULL,
  ],
  ingenieur: [
    'catalog.read',
    'prices.read',
    'suppliers.read',
    'projects.read',
    'estimates.read',
    ...ESTIMATES_FULL,
    'budgets.read',
    'purchases.read',
    ...BUYING_FULL,
    'sites.work',
  ],
  resp_achats: [
    'catalog.read',
    'prices.read',
    'prices.manage',
    'prices.validate',
    'prices.reference',
    'suppliers.read',
    ...PARTNERS_FULL,
    'projects.read',
    'estimates.read',
    'budgets.read',
    'purchases.read',
    ...BUYING_FULL,
  ],
  // الشركات برك (Saif 11/12/2026: «لاجون دو بروسبكسيون … يشوف لي فورنيسور … اما لي فاكتور ولي ريفوني مشوفهمش … باش يعمل لنا
  // حاجة واحدة»): اللوحة، المزوّدون، الباكات وباب الزيارة. الفواتير والفلوس موش متاعو (lib/partner-office.ts)؛ الحرفاء
  // والمشاريع والكاتالوج تنحّاو (20270419090000_agent_commercial_partners.sql)
  agent_commercial: ['suppliers.read'],
  // الميدان. رئيس المشروع: مهامّ حضائره وخدّامتها ومصاريفها — حضائره وحدها، ولا يكوّن الفريق
  // («يظهروا له كان المشاريع اللي عطيناهم له … لا ما يزيدش عباد»). رئيس الحضيرة: خدّامة يومه ومصاريفه.
  chef_projet: ['sites.work', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'expenses.analytics'],
  chef_chantier: ['sites.work', 'sites.pay', 'sites.costs'],
  architecte: ['sites.work'],
  architecte_interieur: ['sites.work'],
  photographe: ['sites.work'],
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
  'catalog.materials': 'catalog.read',
  'catalog.validate': 'catalog.read',
  'catalog.structure': 'catalog.read',
  'prices.manage': 'prices.read',
  'prices.validate': 'prices.read',
  'prices.reference': 'prices.read',
  'suppliers.file': 'suppliers.read',
  'suppliers.approve': 'suppliers.read',
  'suppliers.packs': 'suppliers.read',
  'suppliers.subscribe': 'suppliers.read',
  'suppliers.invoices': 'suppliers.read',
  'suppliers.followup': 'suppliers.read',
  'suppliers.email': 'suppliers.read',
  'suppliers.content': 'suppliers.read',
  'suppliers.choices': 'suppliers.read',
  'suppliers.ads': 'suppliers.read',
  'suppliers.delete': 'suppliers.read',
  'projects.file': 'projects.read',
  // مبلغ العقد وأقساطه يُرى ممّن يرى الديفيات ومبالغها: من يكتبه يراه
  'projects.contract': 'estimates.read',
  'projects.status': 'projects.read',
  'projects.phases': 'projects.read',
  'projects.lots': 'projects.read',
  'projects.providers': 'projects.read',
  'projects.missions': 'projects.read',
  'projects.delete': 'projects.read',
  // الديفي يُفتح من مشروعه
  'estimates.read': 'projects.read',
  'estimates.prepare': 'estimates.read',
  'estimates.metre': 'estimates.read',
  'estimates.validate': 'estimates.read',
  'estimates.prices': 'estimates.read',
  'rates.labor': 'estimates.read',
  'rates.workitems': 'estimates.read',
  'rates.margin': 'estimates.read',
  'rates.simulator': 'estimates.read',
  'rates.publish': 'estimates.read',
  // الميزانية والشراءات تُفتح من المشروع
  'budgets.read': 'projects.read',
  'budgets.adopt': 'budgets.read',
  'budgets.revise': 'budgets.read',
  // أقساط الحريف تُكتب حيث يُعرض مبلغ العقد: مع الديفيات ومبالغها
  'budgets.instalments': 'estimates.read',
  'purchases.read': 'projects.read',
  'purchases.request': 'purchases.read',
  'purchases.validate': 'purchases.read',
  'purchases.needs': 'purchases.read',
  'purchases.transport': 'purchases.read',
  'purchases.order': 'purchases.read',
  'purchases.receive': 'purchases.read',
  // الفاتورة ودفعتها تُسجَّلان على الطلبية؛ المصروف المباشر والعهدة في ميزانية المشروع؛ والإلغاء في الاثنين
  'expenses.invoice': 'purchases.read',
  'expenses.pay': 'purchases.read',
  'expenses.direct': 'budgets.read',
  'expenses.advance': 'budgets.read',
  'expenses.cancel': ['budgets.read', 'purchases.read'],
  'citizens.register': 'citizens.read',
  'citizens.requests': 'citizens.read',
  'citizens.access': 'citizens.read',
  'citizens.email': 'citizens.read',
  'citizens.models': 'citizens.read',
  'citizens.finance': 'citizens.read',
  'citizens.decide': 'citizens.read',
  'citizens.offer': 'citizens.read',
  'citizens.delete': 'citizens.read',
  // كلّ ما يُفعل في الحضيرة يبدأ بدخولها
  'sites.all': 'sites.work',
  'sites.team': 'sites.work',
  'sites.tasks': 'sites.work',
  'sites.pay': 'sites.work',
  'sites.costs': 'sites.work',
  'sites.supply': 'sites.work',
  'sites.receive': 'sites.work',
  'sites.transport': 'sites.work',
  'sites.story': 'sites.work',
  'sites.validate': 'sites.work',
  'media.publish': 'sites.work',
  'staff.manage': 'staff.read',
}

/**
 * الاختيارات كما تُحفظ: الرموز المعروفة وحدها، بلا المقفولة، ومع صلاحيات الاطّلاع التي يستلزمها
 * الباقي. السلسلة كاملة: «يحضّر الديفي» ← «يطّلع عليه» ← «يطّلع على المشاريع».
 */
function closure(picked: readonly string[]): Set<Permission> {
  const out = new Set<Permission>()
  for (const code of picked) {
    if (!isPermission(code) || LOCKED_PERMISSIONS.includes(code)) continue
    const queue: Permission[] = [code]
    while (queue.length) {
      const p = queue.pop() as Permission
      if (out.has(p)) continue
      out.add(p)
      const implied = IMPLIES[p]
      if (implied) queue.push(...(typeof implied === 'string' ? [implied] : implied))
    }
  }
  return out
}

/**
 * ما يُكتب فعلاً لدورٍ من اختيارات النموذج: الرموز المعروفة وحدها، بلا
 * المقفولة، ومع صلاحيات الاطّلاع التي يستلزمها الباقي. null لدور مقفول.
 */
export function normalizeGrant(role: string, picked: readonly string[]): Permission[] | null {
  if (!isEditableRole(role)) return null
  const out = closure(picked)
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

// ── بطاقة الشخص: ما زِيد له على أدواره وما نُزع منه ──────────

export type PermissionOverride = { permission_code: string; granted: boolean }

/** صلاحيات شخص = صلاحيات أدواره، ناقص ما نُزع منه، زائد ما زِيد له (نفس قاعدة النظرة في القاعدة) */
export function effectivePermissions(fromRoles: Iterable<string>, overrides: readonly PermissionOverride[]): Set<string> {
  const out = new Set(fromRoles)
  for (const o of overrides) {
    if (o.granted) out.add(o.permission_code)
    else out.delete(o.permission_code)
  }
  return out
}

/**
 * من اختيارات البطاقة إلى ما يُحفظ: الفرق بين ما اختير وما تعطيه الأدوار.
 * - ما اختير وليس في الأدوار ← يُزاد له. ما في الأدوار ولم يُختر ← يُنزع منه.
 * - ما يستلزمه اختيارٌ يبقى: من يكتب الخدّامة يدخل الحضيرة، ولو أُزيلت علامتها.
 * - المقفولة (إدارة الحسابات، فضاء المزوّد) والمقسَّمة لا تُمسّ: تبقى كما في الدور.
 */
export function overridesFor(fromRoles: ReadonlySet<string>, picked: readonly string[]): { grants: Permission[]; revokes: Permission[] } {
  const wanted = closure(picked)
  const touchable = PERMISSIONS.filter((p) => !LOCKED_PERMISSIONS.includes(p))
  return {
    grants: touchable.filter((p) => wanted.has(p) && !fromRoles.has(p)),
    revokes: touchable.filter((p) => !wanted.has(p) && fromRoles.has(p)),
  }
}
