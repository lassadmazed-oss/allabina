import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIELD_ROLES, PERMISSIONS, RETIRED_PERMISSIONS, ROLES, ROLE_MATRIX, isPermission, normalizeGrant, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * تفصيل صلاحية الميزانية — صاحب المشروع، 25/11/2026: «باهي كمّل تفصيل الميزانية».
 *
 * كانت «يعتمد ميزانية المشروع ويحيّنها» علامة واحدة، ومعها كتابة أقساط خلاص الحريف لمن لا يكتب العقد. نحرس أنّ
 * كلّ عملية بعلامتها، أنّ لا أحد يخسر ولا يربح يوم التبديل، وأنّ القديمة لا تُفحص في أيّ مكان.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270109090000_droits_budget.sql')
const bodyOf = (file: string, name: string) => {
  const source = read(file)
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, `${file}: ${name}`).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const NEW = ['budgets.adopt', 'budgets.revise', 'budgets.instalments'] as const
const holders = (code: string) => ROLES.filter((r) => (ROLE_MATRIX[r] as readonly string[]).includes(code)).sort()

describe('العلامات: ثلاث جديدة، والقديمة مقسَّمة', () => {
  it('كلّ علامة جديدة معروفة، والقديمة لا تُفحص ولا تُعرض', () => {
    for (const code of NEW) expect(isPermission(code), code).toBe(true)
    expect(RETIRED_PERMISSIONS).toContain('budgets.manage')
    expect(isPermission('budgets.manage')).toBe(false)
    for (const code of RETIRED_PERMISSIONS) expect(PERMISSIONS as readonly string[], code).not.toContain(code)
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
    // العدد الكلّي في آخر ترحيل (tests/missions.test.ts)
  })

  it('في بطاقة الشخص: تحت «المال»، بعد «يرى الميزانية» وقبل دفتر المال', () => {
    const money = [...(RIGHTS_GROUPS.find((g) => g.key === 'money')?.codes ?? [])] as string[]
    expect(money.slice(0, 4)).toEqual(['budgets.read', ...NEW])
    for (const g of RIGHTS_GROUPS) expect(g.codes as readonly string[], g.key).not.toContain('budgets.manage')
  })

  it('الاعتماد والتحيين يجرّان رؤية الميزانية؛ الأقساط تجرّ رؤية الديفيات ومبالغها (حيث يُعرض العقد)', () => {
    expect(normalizeGrant('chef_chantier', ['budgets.adopt'])).toEqual(['projects.read', 'budgets.read', 'budgets.adopt'])
    expect(normalizeGrant('chef_chantier', ['budgets.revise'])).toEqual(['projects.read', 'budgets.read', 'budgets.revise'])
    expect(normalizeGrant('chef_chantier', ['budgets.instalments'])).toEqual(['projects.read', 'estimates.read', 'budgets.instalments'])
    // من يعتمد لا يحيّن، ومن يكتب الأقساط لا يرى الميزانية ولا يكتب العقد
    expect(normalizeGrant('chef_chantier', ['budgets.adopt'])).not.toContain('budgets.revise')
    for (const code of ['budgets.read', 'projects.contract']) expect(normalizeGrant('chef_chantier', ['budgets.instalments']), code).not.toContain(code)
  })

  it('من البطاقة: نزع قسمٍ واحد يُحفظ وحده', () => {
    const finance = new Set<string>(ROLE_MATRIX.resp_financier)
    expect(overridesFor(finance, [...finance].filter((p) => p !== 'budgets.revise'))).toEqual({ grants: [], revokes: ['budgets.revise'] })
  })
})

describe('القالب: من كان يحمل القديمة يحمل أقسامها، لا أكثر', () => {
  it('المدير العامّ، المدير، والمسؤول المالي — كما كانت', () => {
    for (const code of NEW) expect(holders(code), code).toEqual(['admin', 'resp_financier', 'super_admin'])
  })

  it('المسؤول التقني يكتب الأقساط بالعقد كما كان، ولا يعتمد الميزانية ولا يحيّنها', () => {
    expect(ROLE_MATRIX.resp_technique).toContain('projects.contract')
    for (const code of NEW) expect(ROLE_MATRIX.resp_technique, code).not.toContain(code)
  })

  it('أدوار الميدان لم تأخذ شيئاً من المكتب', () => {
    // إلّا «تحليل المصاريف» لرئيس المشروع (صاحب المشروع، 09/12/2026: «Faten … and anyone with her role»): قراءة برك
    for (const role of FIELD_ROLES) expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
  })
})

describe('كلّ عملية بعلامتها', () => {
  it('الاعتماد والتحيين: كلٌّ بعلامته في الخادم', () => {
    expect(bodyOf('lib/actions/expenses.ts', 'adoptBudgetAction')).toContain("await requireStaff(locale, 'budgets.adopt')")
    expect(bodyOf('lib/actions/expenses.ts', 'reviseBudgetAction')).toContain("await requireStaff(locale, 'budgets.revise')")
  })

  it('أقساط الحريف: لمن يكتب العقد أو يكتب الأقساط — زيادةً ونزعاً', () => {
    for (const name of ['addInstallmentAction', 'removeInstallmentAction', 'addClientPaymentAction', 'cancelClientPaymentAction']) {
      expect(bodyOf('lib/actions/projects.ts', name), name).toContain("if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)")
    }
  })

  it('القديمة لا تُفحص في أيّ مكان من الشفرة', () => {
    const files = ['lib/actions/expenses.ts', 'lib/actions/projects.ts', 'app/[locale]/admin/projets/[id]/page.tsx', 'app/[locale]/admin/projets/[id]/budget/page.tsx', 'lib/rights.ts']
    for (const file of files) expect(read(file), file).not.toContain('budgets.manage')
  })
})

describe('الصفحات: كلّ نموذج يظهر لمن يحمل علامته', () => {
  it('الميزانية: نموذج الاعتماد لمن يعتمد، ونموذج التحيين لمن يحيّن', () => {
    const page = read('app/[locale]/admin/projets/[id]/budget/page.tsx')
    expect(page).toContain("const canAdopt = has('budgets.adopt')")
    expect(page).toContain("const canRevise = has('budgets.revise')")
    expect(page).toContain(') : canAdopt ? (\n            <form action={adoptBudgetAction}')
    expect(page).toContain('{canRevise && adopted && (\n          <details id="budget-revise" className="ak-fold">\n            <summary>{t.budget.reviseTitle}</summary>')
    // من يرى الميزانية بلا اعتمادها يجد السطر الذي يقول إنّها لم تُعتمد بعد
    expect(page).toContain(') : (\n            <Empty>{t.budget.notAdopted}</Empty>')
  })

  it('بطاقة المشروع: الأقساط لمن يكتب العقد أو يكتب الأقساط', () => {
    expect(read('app/[locale]/admin/projets/[id]/page.tsx')).toContain("const canPlanPayments = (has('projects.contract') || has('budgets.instalments')) && status !== 'archived'")
  })
})

describe('القاعدة', () => {
  const splits = [...SQL.slice(SQL.indexOf('insert into permission_splits'), SQL.indexOf('insert into role_permissions')).matchAll(/\('([a-z]+\.[a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ from: m[1], to: m[2] }))

  it('الثلاث في الإدراج، بأسمائها، في خدمة الميزانية، بلا أرقام', () => {
    const block = SQL.slice(SQL.indexOf('insert into permissions'), SQL.indexOf('on conflict (code) do nothing'))
    const rows = [...block.matchAll(/\('([a-z]+\.[a-z_]+)', '([a-z]+)', '([^']+)', '([^']+)'\)/g)].map((m) => ({ code: m[1], module: m[2], ar: m[3] }))
    expect(rows.map((r) => r.code)).toEqual([...NEW])
    for (const r of rows) {
      expect(r.module, r.code).toBe('budgets')
      expect(/[0-9]/.test(r.ar), r.ar).toBe(false)
      expect(r.ar.length, r.code).toBeGreaterThan(8)
    }
  })

  it('جدول التقسيم: القديمة بأقسامها الثلاثة، ولا قسم يتيم', () => {
    expect(splits).toEqual(NEW.map((to) => ({ from: 'budgets.manage', to })))
  })

  it('لا أحد يخسر ولا يربح: الأدوار كما هي في القاعدة، ثمّ ما زِيد لشخص أو نُزع منه؛ والقديمة لا تُمحى', () => {
    expect(SQL).toContain('select rp.role_id, s.new_code\nfrom role_permissions rp\njoin permission_splits s on s.old_code = rp.permission_code\non conflict do nothing;')
    expect(SQL).toContain('select x.user_id, s.new_code, x.granted, x.set_by, x.set_at\nfrom user_permissions x\njoin permission_splits s on s.old_code = x.permission_code\non conflict (user_id, permission_code) do nothing;')
    expect(SQL).not.toMatch(/delete from (role_|user_)?permissions/)
    expect(SQL).not.toMatch(/(insert into|update|delete from) notification_routes/)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})
