import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FIELD_ROLES, PERMISSIONS, RETIRED_PERMISSIONS, ROLES, ROLE_MATRIX, isPermission, normalizeGrant, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * تفصيل صلاحيات المشاريع والديفيات — صاحب المشروع، 25/11/2026: «باهي كمّل تفصيل المشاريع والديفيات».
 *
 * كانت «ينشئ المشاريع ويعدّل بطاقاتها وأقساطها» تحمل معها حالة المشروع ومراحله واللوطات والمخابر؛ و«يحضّر الديفي»
 * تحمل المتري؛ و«يبدّل أجور اليد العاملة» تحمل نسبة الربح ونشر المحاكي للعموم. نحرس أنّ كلّ عملية بعلامتها، أنّ
 * لا أحد يخسر ولا يربح يوم التبديل، وأنّ خانات العقد لا تُكتب ممّن لا يكتب العقد ولو بعثها.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270108090000_droits_etude.sql')
const A = 'app/[locale]/admin'
const bodyOf = (file: string, name: string) => {
  const source = read(file)
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, `${file}: ${name}`).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const gate = (code: string) => `await requireStaff(locale, '${code}')`

const PROJECTS = ['projects.file', 'projects.contract', 'projects.status', 'projects.phases', 'projects.lots', 'projects.providers'] as const
const ESTIMATES = ['estimates.prepare', 'estimates.metre'] as const
const RATES = ['rates.labor', 'rates.workitems', 'rates.margin', 'rates.simulator', 'rates.publish'] as const
const NEW = [...PROJECTS, ...ESTIMATES, ...RATES] as const
const SPLIT_OF: Record<string, readonly string[]> = { 'projects.manage': PROJECTS, 'estimates.manage': ESTIMATES, 'rates.manage': RATES }
const holders = (code: string) => ROLES.filter((r) => (ROLE_MATRIX[r] as readonly string[]).includes(code)).sort()

describe('العلامات: ثلاث عشرة جديدة، وثلاث مقسَّمة', () => {
  it('كلّ علامة جديدة معروفة، والثلاث القديمة لا تُفحص ولا تُعرض', () => {
    expect(NEW.length).toBe(13)
    for (const code of NEW) expect(isPermission(code), code).toBe(true)
    for (const code of Object.keys(SPLIT_OF)) {
      expect(RETIRED_PERMISSIONS, code).toContain(code)
      expect(isPermission(code), code).toBe(false)
    }
    // القائمة كاملة: بلا مقسَّمة، بلا تكرار
    for (const code of RETIRED_PERMISSIONS) expect(PERMISSIONS as readonly string[], code).not.toContain(code)
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
  })

  it('في بطاقة الشخص: المشاريع وحدها، والديفي والأسعار والمحاكي وحدها — بأسمائها باللغتين', () => {
    const group = (key: string) => [...(RIGHTS_GROUPS.find((g) => g.key === key)?.codes ?? [])] as string[]
    // ومهام المعماريين (25/11/2026) في نفس المجموعة، بعدهم
    expect(group('projects')).toEqual(['projects.read', ...PROJECTS, 'projects.missions', 'projects.delete'])
    expect(group('study')).toEqual(['estimates.read', ...ESTIMATES, 'estimates.validate', 'estimates.prices', ...RATES])
    expect(ar.rights.groups.projects).toBe('المشاريع')
    expect(ar.rights.groups.study).toBe('الديفي والأسعار والمحاكي')
    expect(fr.rights.groups.study).toBe('Devis, prix et simulateur')
    expect(Object.keys(ar.rights.groups).sort()).toEqual(Object.keys(fr.rights.groups).sort())
    for (const g of RIGHTS_GROUPS) expect((ar.rights.groups as Record<string, string>)[g.key], g.key).toBeTruthy()
  })

  it('كلّ علامة تجرّ معها الاطّلاع وحده — والعقد يجرّ رؤية الديفيات ومبالغها (حيث يُعرض مبلغه)', () => {
    for (const code of [...PROJECTS.filter((c) => c !== 'projects.contract')]) expect(normalizeGrant('chef_chantier', [code]), code).toEqual(['projects.read', code])
    expect(normalizeGrant('chef_chantier', ['projects.contract'])).toEqual(['projects.read', 'projects.contract', 'estimates.read'])
    for (const code of [...ESTIMATES, ...RATES]) expect(normalizeGrant('chef_chantier', [code]), code).toEqual(['projects.read', 'estimates.read', code])
    // من ينشر المحاكي لا يبدّل أثمانه، ومن يكتب المتري لا يفتح ديفياً
    expect(normalizeGrant('chef_chantier', ['rates.publish'])).not.toContain('rates.simulator')
    expect(normalizeGrant('chef_chantier', ['estimates.metre'])).not.toContain('estimates.prepare')
  })

  it('من البطاقة: نزع قسمٍ واحد يُحفظ وحده', () => {
    const tech = new Set<string>(ROLE_MATRIX.resp_technique)
    expect(overridesFor(tech, [...tech].filter((p) => p !== 'rates.publish' && p !== 'projects.contract'))).toEqual({ grants: [], revokes: ['projects.contract', 'rates.publish'] })
  })
})

describe('القالب: من كان يحمل القديمة يحمل أقسامها، لا أكثر', () => {
  it('المشاريع والأسعار: المدير العامّ، المدير، والمسؤول التقني', () => {
    for (const code of [...PROJECTS, ...RATES]) expect(holders(code), code).toEqual(['admin', 'resp_technique', 'super_admin'])
  })

  it('الديفي والمتري: ومعهم المهندس — والمهندس لا يصادق ولا يبدّل الأسعار', () => {
    for (const code of ESTIMATES) expect(holders(code), code).toEqual(['admin', 'ingenieur', 'resp_technique', 'super_admin'])
    expect(ROLE_MATRIX.ingenieur).not.toContain('estimates.validate')
    for (const code of RATES) expect(ROLE_MATRIX.ingenieur, code).not.toContain(code)
  })

  it('أدوار الميدان لم تأخذ شيئاً من المكتب', () => {
    // إلّا «تحليل المصاريف» لرئيس المشروع (صاحب المشروع، 09/12/2026: «Faten … and anyone with her role»): قراءة برك
    for (const role of FIELD_ROLES) expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
  })
})

describe('كلّ عملية بعلامتها', () => {
  it('المشاريع: البطاقة، الحالة، المراحل، اللوطات، والمخابر', () => {
    const P = 'lib/actions/projects.ts'
    expect(bodyOf(P, 'saveProjectAction')).toContain(gate('projects.file'))
    expect(bodyOf(P, 'setProjectStatusAction')).toContain(gate('projects.status'))
    expect(bodyOf(P, 'savePhaseAction')).toContain(gate('projects.phases'))
    for (const name of ['saveLotAction', 'toggleLotAction', 'deleteLotAction']) expect(bodyOf(P, name), name).toContain(gate('projects.lots'))
    for (const name of ['setProviderStatusAction', 'addProviderAction']) expect(bodyOf('lib/actions/providers.ts', name), name).toContain(gate('projects.providers'))
  })

  it('العقد: الأقساط لمن يكتب العقد أو أقساط الحريف؛ وخانات العقد لا تُقرأ ولا تُكتب بلا العلامة', () => {
    const P = 'lib/actions/projects.ts'
    for (const name of ['addInstallmentAction', 'removeInstallmentAction']) {
      expect(bodyOf(P, name), name).toContain("if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)")
    }
    const save = bodyOf(P, 'saveProjectAction')
    expect(save).toContain("const canContract = actor.permissions.has('projects.contract')")
    expect(save).toContain("const amountRaw = canContract ? str(form, 'contract_amount') : ''")
    expect(save).toContain("const taxMode = (canContract && str(form, 'contract_tax_mode')) || 'HT'")
    expect(save).toContain("const rateRaw = canContract ? str(form, 'contract_vat_rate') : ''")
    expect(save).toContain("const signedOn = (canContract && str(form, 'contract_signed_on')) || null")
    // التحيين لا يلمس العقد بلا العلامة: الخانات كلّها داخل الشرط
    const payload = save.slice(save.indexOf('const payload = {'), save.indexOf('if (id) {'))
    expect(payload).toContain('...(canContract\n      ? {\n          contract_amount:')
    expect(payload.match(/contract_[a-z_]+:/g)?.length).toBe(5)
    expect(payload.slice(0, payload.indexOf('...(canContract'))).not.toMatch(/contract_/)
  })

  it('الديفي: يحضّره ويفتحه من يحضّر الديفيات — ومن الاختيارات أو من المتري كذلك', () => {
    const E = 'lib/actions/estimates.ts'
    for (const name of ['createEstimateAction', 'saveEstimateParamsAction', 'addItemAction', 'saveItemAction', 'deleteItemAction', 'addItemMaterialAction', 'saveItemMaterialAction', 'deleteItemMaterialAction', 'moveEstimateAction', 'newVersionAction']) {
      expect(bodyOf(E, name), name).toContain(gate('estimates.prepare'))
    }
    expect(bodyOf(E, 'decideEstimateAction')).toContain(gate('estimates.validate'))
    expect(bodyOf('lib/actions/metres.ts', 'generateDevisAction')).toContain(gate('estimates.prepare'))
    const board = bodyOf('lib/actions/board-admin.ts', 'boardToEstimateAction')
    expect(board).toContain(gate('estimates.prepare'))
    expect(board).toContain("if (!actor.permissions.has('projects.file')) redirect(`/${locale}/interdit`)")
  })

  it('المتري: يكتبه من يكتب المتري، ويصادق عليه من يصادق على الديفيات', () => {
    const M = 'lib/actions/metres.ts'
    for (const name of ['createMetreAction', 'saveMetreAction', 'addMetreLineAction', 'saveMetreLineAction', 'deleteMetreLineAction', 'importMetreAction']) expect(bodyOf(M, name), name).toContain(gate('estimates.metre'))
    expect(bodyOf(M, 'validateMetreAction')).toContain(gate('estimates.validate'))
  })

  it('الأسعار: الأجور، الفصول، الربح، المحاكي، والنشر — خمس علامات', () => {
    for (const name of ['saveLaborCategoryAction', 'toggleLaborCategoryAction', 'setLaborRateAction', 'setEquipmentRateAction']) expect(bodyOf('lib/actions/rates.ts', name), name).toContain(gate('rates.labor'))
    for (const name of ['saveWorkItemPricesAction', 'saveWorkItemAction']) expect(bodyOf('lib/actions/work-items.ts', name), name).toContain(gate('rates.workitems'))
    expect(bodyOf('lib/actions/estimates.ts', 'saveEstimateSettingsAction')).toContain(gate('rates.margin'))
    for (const name of ['saveSimulatorRatesAction', 'saveConstructionMethodAction', 'saveSimulatorOptionsAction']) expect(bodyOf('lib/actions/simulator.ts', name), name).toContain(gate('rates.simulator'))
    expect(bodyOf('lib/actions/simulator.ts', 'publishSimulatorAction')).toContain(gate('rates.publish'))
  })
})

describe('الصفحات: كلّ نموذج يظهر لمن يحمل علامته', () => {
  it('بطاقة المشروع: التعديل، الحالة، المراحل، الأقساط، الديفي، والمتري', () => {
    const page = read(`${A}/projets/[id]/page.tsx`)
    expect(page).toContain("const canManage = has('projects.file')")
    expect(page).toContain("const canPlanPayments = (has('projects.contract') || has('budgets.instalments')) && status !== 'archived'")
    expect(page).toContain("{has('projects.status') && (\n            <form id=\"project-status\" action={setProjectStatusAction}")
    expect(page).toContain("canManage={has('projects.phases')} />")
    // V4 (agent 3): a new quote opens in the sheet, for estimates.prepare on a project that is not archived
    expect(page).toContain("const canPrepare = has('estimates.prepare') && status !== 'archived'")
    expect(page).toContain("{canSeeEstimates && canPrepare && (\n          <Sheet id={ESTIMATE_SHEET}")
    expect(page).toContain('<form action={createEstimateAction}')
    expect(page).toContain("canManage={has('estimates.metre') && status !== 'archived'}")
  })

  it('نموذج البطاقة: خانات العقد لمن يكتب العقد وحده — في الإنشاء وفي التعديل', () => {
    const form = read('components/ProjectForm.tsx')
    expect(form).toContain('  contract = true,\n')
    // admin compact (09/12/2026): the contract is one fold of the form, still drawn only with the permission
    expect(form).toContain('{contract && (\n          <details id="prj-contract"')
    // V4 (agent 3): editing opens in the file's sheet, only for projects.file; the old address checks it, then opens it
    const edit = read(`${A}/projets/[id]/modifier/page.tsx`)
    expect(edit).toContain("await requireStaff(locale, 'projects.file')")
    const file = read(`${A}/projets/[id]/page.tsx`)
    expect(file).toContain("const editing = canManage && sp.modifier === '1'")
    expect(file).toContain("contract={has('projects.contract')}")
    // V4 (agent 3): «مشروع جديد» opens in the list's sheet, only for projects.file (the save action checks it again)
    const create = read(`${A}/projets/page.tsx`)
    expect(create).toContain("const canManage = session.permissions.has('projects.file')")
    expect(create).toContain("const creating = canManage && sp.nouveau === '1'")
    expect(create).toContain("contract={session.permissions.has('projects.contract')}")
    expect(read(`${A}/projets/nouveau/page.tsx`)).toContain('redirect(`/${locale}/admin/projets?${q}`)')
  })

  it('اللوطات، المخابر، الديفي، المتري، والأسعار', () => {
    expect(read(`${A}/lots/page.tsx`)).toContain("session.permissions.has('projects.lots')")
    expect(read(`${A}/prestataires/page.tsx`)).toContain("session.permissions.has('projects.providers')")
    expect(read(`${A}/devis/[id]/page.tsx`)).toContain("const canManage = has('estimates.prepare')")
    expect(read(`${A}/devis/page.tsx`)).toContain("const canSet = session.permissions.has('rates.margin')")
    const metre = read(`${A}/metres/[id]/page.tsx`)
    // «استورد الكمّيات» شاشة وحدها (29/11/2026): لمن عندو الميتري برك
    expect(read(`${A}/metres/[id]/import/page.tsx`)).toContain("await requireStaff(locale, 'estimates.metre')")
    // «حضّر الديفي» (28/11/2026): الكمّية بالميتري، السوم بأسوام الديفي، والبعث للمصادقة بتحضير الديفي
    expect(metre).toContain("canQty={has('estimates.metre')}")
    expect(metre).toContain("canPrice={has('estimates.prices')}")
    expect(metre).toContain("canSend={has('estimates.prepare')}")
    expect(read(`${A}/postes/page.tsx`)).toContain("session.permissions.has('rates.workitems')")
    expect(read(`${A}/tarifs/page.tsx`)).toContain("session.permissions.has('rates.labor')")
    expect(read(`${A}/demandes/[id]/page.tsx`)).toContain("has('estimates.prepare') && has('projects.file') && (")
  })

  it('المحاكي: من يبدّل الأثمان أو ينشر يفتح الشاشة؛ النشر لمن ينشر، والخانات مقفولة لمن لا يبدّل', () => {
    const page = read(`${A}/simulateur/page.tsx`)
    expect(page).toContain("const session = await requireStaff(locale, 'estimates.read')")
    expect(page).toContain('if (!canEdit && !canPublish) redirect(`/${locale}/interdit`)')
    // (admin compact 09/12/2026: the switch sits in the state row, the same form)
    expect(page).toMatch(/\{canPublish && \(\s+<form action=\{publishSimulatorAction\}>/)
    expect(page).toContain('<fieldset id="sim-edit" disabled={!canEdit}')
    // الخانات الثلاث تحت القفل: الأثمان، الاختيارات، وطرق البناء
    const locked = page.slice(page.indexOf('<fieldset id="sim-edit"'), page.indexOf('</fieldset>'))
    for (const action of ['saveSimulatorRatesAction', 'saveSimulatorOptionsAction', 'saveConstructionMethodAction']) expect(locked, action).toContain(`action={${action}}`)
    expect((read(`${A}/layout.tsx`) + read('lib/admin-nav.ts'))).toContain("if (has('rates.simulator') || has('rates.publish')) items.push({ href: `${base}/simulateur`")
    expect(read('app/[locale]/simulateur/simulateur-view.tsx')).toContain("(session.permissions.has('rates.simulator') || session.permissions.has('rates.publish'))")
  })
})

describe('القاعدة', () => {
  const splits = [...SQL.slice(SQL.indexOf('insert into permission_splits'), SQL.indexOf('insert into role_permissions')).matchAll(/\('([a-z]+\.[a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => ({ from: m[1], to: m[2] }))

  it('الثلاث عشرة في الإدراج، بأسمائها، كلٌّ في خدمته', () => {
    const block = SQL.slice(SQL.indexOf('insert into permissions'), SQL.indexOf('on conflict (code) do nothing'))
    const rows = [...block.matchAll(/\('([a-z]+\.[a-z_]+)', '([a-z]+)', '([^']+)', '([^']+)'\)/g)].map((m) => ({ code: m[1], module: m[2], ar: m[3] }))
    expect(rows.map((r) => r.code).sort()).toEqual([...NEW].sort())
    for (const r of rows) {
      // الأسعار في خدمة الديفي، كما كانت «يبدّل أجور اليد العاملة»
      expect(r.module, r.code).toBe(r.code.startsWith('rates.') ? 'estimates' : r.code.split('.')[0])
      expect(/[0-9]/.test(r.ar), r.ar).toBe(false)
    }
  })

  it('جدول التقسيم: كلّ قديمة بأقسامها، ولا قسم يتيم', () => {
    expect(splits.length).toBe(13)
    for (const [old, parts] of Object.entries(SPLIT_OF)) expect(splits.filter((s) => s.from === old).map((s) => s.to), old).toEqual([...parts])
  })

  it('لا أحد يخسر ولا يربح: الأدوار كما هي في القاعدة، ثمّ ما زِيد لشخص أو نُزع منه؛ والقديمة لا تُمحى', () => {
    expect(SQL).toContain('select rp.role_id, s.new_code\nfrom role_permissions rp\njoin permission_splits s on s.old_code = rp.permission_code\non conflict do nothing;')
    expect(SQL).toContain('select x.user_id, s.new_code, x.granted, x.set_by, x.set_at\nfrom user_permissions x\njoin permission_splits s on s.old_code = x.permission_code\non conflict (user_id, permission_code) do nothing;')
    expect(SQL).not.toMatch(/delete from (role_|user_)?permissions/)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })
})
