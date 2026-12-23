import type { Permission } from '@/lib/rbac'

/**
 * بطاقة صلاحيات الشخص: العمليات مجمّعة حسب الخدمة، بترتيب ما يُسأل عنه أوّلاً — الحضيرة والمال قبل
 * الكاتالوج. أسماء العمليات نفسها في القاعدة (permissions.label_ar / label_fr)، مكتوبة أفعالاً.
 * اختبار tests/droits-personne.test.ts يحرس أنّ كلّ صلاحية للموظّفين في مجموعة واحدة بالضبط.
 */
export const RIGHTS_GROUPS = [
  { key: 'sites', codes: ['sites.work', 'sites.all', 'sites.team', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'sites.story', 'sites.validate', 'media.publish'] },
  { key: 'money', codes: ['budgets.read', 'budgets.adopt', 'budgets.revise', 'budgets.instalments', 'expenses.invoice', 'expenses.pay', 'expenses.direct', 'expenses.advance', 'expenses.cancel', 'expenses.analytics'] },
  { key: 'purchases', codes: ['purchases.read', 'purchases.request', 'purchases.validate', 'purchases.needs', 'purchases.transport', 'purchases.order', 'purchases.receive'] },
  { key: 'projects', codes: ['projects.read', 'projects.file', 'projects.contract', 'projects.status', 'projects.phases', 'projects.lots', 'projects.providers', 'projects.missions', 'projects.delete'] },
  {
    key: 'study',
    codes: ['estimates.read', 'estimates.prepare', 'estimates.metre', 'estimates.validate', 'estimates.prices', 'rates.labor', 'rates.workitems', 'rates.margin', 'rates.simulator', 'rates.publish'],
  },
  { key: 'clients', codes: ['citizens.read', 'citizens.register', 'citizens.requests', 'citizens.access', 'citizens.email', 'citizens.models', 'citizens.finance', 'citizens.decide', 'citizens.offer', 'citizens.delete'] },
  { key: 'catalogue', codes: ['catalog.read', 'catalog.materials', 'catalog.validate', 'catalog.structure', 'prices.read', 'prices.manage', 'prices.validate', 'prices.reference'] },
  {
    key: 'partners',
    codes: ['suppliers.read', 'suppliers.file', 'suppliers.approve', 'suppliers.packs', 'suppliers.subscribe', 'suppliers.invoices', 'suppliers.followup', 'suppliers.email', 'suppliers.content', 'suppliers.choices', 'suppliers.ads', 'suppliers.delete'],
  },
  // ملفّات الفريق (10/12/2026): الموارد البشرية والإدارة
  { key: 'team', codes: ['staff.read', 'staff.manage'] },
  { key: 'access', codes: ['audit.read', 'stats.read', 'users.manage'] },
] as const satisfies readonly { key: string; codes: readonly Permission[] }[]

export type RightsGroupKey = (typeof RIGHTS_GROUPS)[number]['key']

/**
 * صفحة الفريق على طريقة مزاد — صاحب المشروع، 02/12/2026 (تصويرة «Admin complet · … · Sur mesure»): «دونك كيف نتعامل
 * معها كيف من هكاك … بالنظام هذاك». لكلّ عضو: دور بنقرة (يعمّر الأقسام)، ولّا «على القياس» وتعلّم الأقسام وحدة بوحدة.
 * القسم = كلّ عمليات خدمة وحدة في القائمة؛ «جزئي» = عندو بعضها (يتبدّل بالتفصيل من بطاقة الصلاحيات).
 * المنشورات والمونتاج قسم وحدو كيما «Réseaux» في مزاد. إدارة الحسابات مقفولة: موش قسم.
 */
export const TEAM_SECTIONS = [
  { key: 'publications', codes: ['media.publish'] },
  { key: 'sites', codes: ['sites.work', 'sites.all', 'sites.team', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'sites.story', 'sites.validate'] },
  { key: 'projects', codes: RIGHTS_GROUPS[3].codes },
  { key: 'study', codes: RIGHTS_GROUPS[4].codes },
  { key: 'money', codes: RIGHTS_GROUPS[1].codes },
  { key: 'purchases', codes: RIGHTS_GROUPS[2].codes },
  { key: 'clients', codes: RIGHTS_GROUPS[5].codes },
  { key: 'partners', codes: RIGHTS_GROUPS[7].codes },
  { key: 'catalogue', codes: RIGHTS_GROUPS[6].codes },
  { key: 'staff', codes: RIGHTS_GROUPS[8].codes },
  { key: 'journal', codes: ['audit.read'] },
  { key: 'stats', codes: ['stats.read'] },
] as const satisfies readonly { key: string; codes: readonly Permission[] }[]

export type TeamSectionKey = (typeof TEAM_SECTIONS)[number]['key']
export type SectionState = 'full' | 'partial' | 'none'

export const isTeamSection = (v: string): v is TeamSectionKey => TEAM_SECTIONS.some((s) => s.key === v)

/** عندو كلّ عمليات القسم، بعضها، ولّا حتّى وحدة */
export function sectionState(held: ReadonlySet<string>, codes: readonly string[]): SectionState {
  const n = codes.filter((c) => held.has(c)).length
  return n === 0 ? 'none' : n === codes.length ? 'full' : 'partial'
}

/**
 * من علامات الأقسام إلى العمليات المختارة (تمشي بعدها في overridesFor متاع البطاقة):
 * قسم معلَّم ← عملياتو الكلّ؛ «جزئي» ما تمسّش ← اللي عندو منو يقعد كيما هو؛ موش معلَّم ← حتّى وحدة.
 * عمليات خارج الأقسام (إدارة الحسابات المقفولة) تقعد كيما هي.
 */
export function pickedFromSections(held: ReadonlySet<string>, full: readonly string[], keep: readonly string[]): string[] {
  const inSections = new Set<string>(TEAM_SECTIONS.flatMap((s) => s.codes as readonly string[]))
  const out = new Set<string>([...held].filter((c) => !inSections.has(c)))
  for (const s of TEAM_SECTIONS) {
    const codes = s.codes as readonly string[]
    if (full.includes(s.key)) for (const c of codes) out.add(c)
    else if (keep.includes(s.key)) for (const c of codes) if (held.has(c)) out.add(c)
  }
  return [...out].sort()
}

/** الزرّ المعلَّم أوّل ما تتحلّ الصفحة: دورو كان عندو دور واحد وما تبدّل لو شيء وحدو، وإلّا «على القياس» */
export function presetOf(roles: readonly string[], adjusted: boolean): string {
  return roles.length === 1 && !adjusted ? roles[0] : 'custom'
}
