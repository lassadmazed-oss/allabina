import type { Permission } from '@/lib/rbac'

/**
 * بطاقة صلاحيات الشخص: العمليات مجمّعة حسب الخدمة، بترتيب ما يُسأل عنه أوّلاً — الحضيرة والمال قبل
 * الكاتالوج. أسماء العمليات نفسها في القاعدة (permissions.label_ar / label_fr)، مكتوبة أفعالاً.
 * اختبار tests/droits-personne.test.ts يحرس أنّ كلّ صلاحية للموظّفين في مجموعة واحدة بالضبط.
 */
export const RIGHTS_GROUPS = [
  { key: 'sites', codes: ['sites.work', 'sites.all', 'sites.team', 'sites.tasks', 'sites.pay', 'sites.costs', 'sites.supply', 'sites.receive', 'sites.transport', 'sites.story', 'sites.validate', 'media.publish'] },
  { key: 'money', codes: ['budgets.read', 'budgets.adopt', 'budgets.revise', 'budgets.instalments', 'expenses.invoice', 'expenses.pay', 'expenses.direct', 'expenses.advance', 'expenses.cancel'] },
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
    codes: ['suppliers.read', 'suppliers.file', 'suppliers.approve', 'suppliers.packs', 'suppliers.subscribe', 'suppliers.invoices', 'suppliers.followup', 'suppliers.email', 'suppliers.content', 'suppliers.choices', 'suppliers.ads'],
  },
  { key: 'access', codes: ['audit.read', 'users.manage'] },
] as const satisfies readonly { key: string; codes: readonly Permission[] }[]

export type RightsGroupKey = (typeof RIGHTS_GROUPS)[number]['key']
