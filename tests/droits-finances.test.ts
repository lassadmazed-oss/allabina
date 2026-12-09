import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, RETIRED_PERMISSIONS, ROLES, ROLE_MATRIX, normalizeGrant, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * صلاحيات المال والشراءات بالتفصيل — صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «ينجم يكونوا عندنا برشا مديرين ماليين اما كل واحد نعطيه حاجه … كل تاس تخرج لنا ويخرج لنا قدامها واش
 *   نعطيوها واش ما نعطيوهاش، ونحب تفصيل كبير في العمليات الكل»، ثمّ: «كمّل تفصيل صلاحيات المال والشراءات».
 *
 * الخطأ هنا يفتح باب مال: نحرس أنّ كلّ عملية تطلب صلاحيتها هي، أنّ كلّ زرّ يظهر لمن يحملها وحده، وأنّ
 * يوم الترحيل لا أحد يخسر شيئاً ولا يربح شيئاً.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270104093000_droits_finances.sql')
const EXPENSES = read('lib/actions/expenses.ts')
const PURCHASES = read('lib/actions/purchases.ts')
const SITE_MONEY = read('lib/actions/site-money.ts')
const ORDER_PAGE = read('app/[locale]/admin/commandes/[id]/page.tsx')
const REQUEST_PAGE = read('app/[locale]/admin/achats/[id]/page.tsx')
const BUDGET_PAGE = read('app/[locale]/admin/projets/[id]/budget/page.tsx')

const body = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const LEDGER = ['expenses.invoice', 'expenses.pay', 'expenses.direct', 'expenses.advance', 'expenses.cancel'] as const
const BUYING = ['purchases.request', 'purchases.order', 'purchases.receive'] as const

describe('كلّ عملية صلاحية وحدها', () => {
  it('المال: فاتورة · دفعة · مصروف مباشر · عهدة · إلغاء', () => {
    const gates: [string, string, string][] = [
      [EXPENSES, 'recordInvoiceAction', 'expenses.invoice'],
      [EXPENSES, 'recordPaymentAction', 'expenses.pay'],
      [EXPENSES, 'recordExpenseAction', 'expenses.direct'],
      [SITE_MONEY, 'addSiteAdvanceAction', 'expenses.advance'],
      // إلغاء أيّ سطر مال — دفعة، مصروف، عهدة — صلاحية واحدة: من يسجّل ليس بالضرورة من يلغي
      [EXPENSES, 'cancelPaymentAction', 'expenses.cancel'],
      [EXPENSES, 'cancelExpenseAction', 'expenses.cancel'],
      [SITE_MONEY, 'cancelSiteAdvanceAction', 'expenses.cancel'],
    ]
    for (const [source, fn, code] of gates) expect(body(source, fn), fn).toContain(`await requireStaff(locale, '${code}')`)
  })

  it('الشراءات: مطلب · مصادقة · قرار طلب الحضيرة · طلبية · استلام', () => {
    for (const fn of ['createRequestAction', 'addRequestItemAction', 'deleteRequestItemAction', 'setRequestSuppliersAction', 'moveRequestAction']) expect(body(PURCHASES, fn), fn).toContain("requireStaff(locale, 'purchases.request')")
    expect(body(PURCHASES, 'decideRequestAction')).toContain("await requireStaff(locale, 'purchases.validate')")
    expect(body(SITE_MONEY, 'decideSiteNeedAction')).toContain("await requireStaff(locale, 'purchases.needs')")
    for (const fn of ['createOrderAction', 'saveOrderAction', 'saveOrderItemAction', 'moveOrderAction']) expect(body(PURCHASES, fn), fn).toContain("requireStaff(locale, 'purchases.order')")
    expect(body(PURCHASES, 'recordDeliveryAction')).toContain("await requireStaff(locale, 'purchases.receive')")
  })

  it('لا عملية تفحص صلاحية مقسَّمة: من يحملها وحدها في القاعدة لا يفعل بها شيئاً', () => {
    expect([...RETIRED_PERMISSIONS]).toEqual(expect.arrayContaining(['expenses.manage', 'purchases.manage']))
    for (const source of [EXPENSES, PURCHASES, SITE_MONEY, ORDER_PAGE, REQUEST_PAGE, BUDGET_PAGE, read('app/[locale]/admin/depenses/page.tsx'), read('app/[locale]/admin/achats/page.tsx'), read('app/[locale]/admin/projets/[id]/page.tsx'), (read('app/[locale]/admin/layout.tsx') + read('lib/admin-nav.ts'))]) {
      expect(source).not.toContain("'expenses.manage'")
      expect(source).not.toContain("'purchases.manage'")
    }
    for (const code of [...LEDGER, ...BUYING, 'purchases.needs']) expect(PERMISSIONS as readonly string[], code).toContain(code)
  })
})

describe('كلّ زرّ يظهر لمن يحمل عمليّته', () => {
  it('الطلبية: تحريرها وإرسالها، الاستلام، الفاتورة، الدفعة، وإلغاء الدفعة — خمس علامات', () => {
    expect(ORDER_PAGE).toContain("const canOrder = has('purchases.order')")
    expect(ORDER_PAGE).toContain("const canReceive = has('purchases.receive')")
    expect(ORDER_PAGE).toContain("const canInvoice = has('expenses.invoice')")
    expect(ORDER_PAGE).toContain("const canPay = has('expenses.pay')")
    expect(ORDER_PAGE).toContain("const canCancelMoney = has('expenses.cancel')")
    expect(ORDER_PAGE).toContain("const draft = canOrder && status === 'draft'")
    // compact (09/12/2026): «record a delivery» and «record an invoice» open in a sheet; payments stay on their invoice
    expect(ORDER_PAGE).toMatch(/\{canReceive && awaiting && \(\s*<Sheet id=\{DELIVERY_SHEET\}[^>]*>\s*<form action=\{recordDeliveryAction\}/)
    // 09/12 (money walk): the form carries an id of its own, for its in-page reason note
    expect(ORDER_PAGE).toMatch(/canCancelMoney && \(\s*<form [^>]*?action=\{cancelPaymentAction\}/)
    expect(ORDER_PAGE).toMatch(/\{canPay && remaining > 0 && \(\s*<form action=\{recordPaymentAction\}/)
    expect(ORDER_PAGE).toMatch(/\{canInvoice && invoiceable && \(\s*<Sheet id=\{INVOICE_SHEET\}[^>]*>\s*<form action=\{recordInvoiceAction\}/)
  })

  it('مطلب الشراء: يحضّره من يحضّر، وطلبيته ينشئها من يحرّر الطلبيات', () => {
    expect(REQUEST_PAGE).toContain("const canManage = has('purchases.request')")
    expect(REQUEST_PAGE).toContain("{status === 'validated' && has('purchases.order') && !order && (")
    expect(REQUEST_PAGE).toContain("{status === 'submitted' && has('purchases.validate') && (")
    expect(read('app/[locale]/admin/projets/[id]/page.tsx')).toContain("canCreate={has('purchases.request') && status !== 'archived'}")
  })

  it('ميزانية المشروع: مصروف مباشر، إلغاء، وعهدة — ثلاث علامات', () => {
    expect(BUDGET_PAGE).toContain("const canExpense = has('expenses.direct')")
    expect(BUDGET_PAGE).toContain("const canCancelMoney = has('expenses.cancel')")
    expect(BUDGET_PAGE).toContain(') : canCancelMoney ? (\n                              <form action={cancelExpenseAction}')
    expect(BUDGET_PAGE).toContain("canGive={has('expenses.advance')} canCancel={canCancelMoney}")
    const card = read('components/SiteDay.tsx')
    expect(card).toContain('{canCancel && !a.cancelled_at && (\n                  <form id={`advance-cancel-${a.id}`} action={cancelSiteAdvanceAction}')
    expect(card).toContain('{canGive &&\n          (members.length === 0 ? (')
    expect(read('app/[locale]/admin/depenses/page.tsx')).toContain("const canExpense = session.permissions.has('expenses.direct')")
  })

  it('طلب سلعة الحضيرة: الأزرار والشارة والإشعار لمن يقرّر فيه', () => {
    expect(read('app/[locale]/admin/achats/page.tsx')).toContain("canDecide={session.permissions.has('purchases.needs')}")
    // العدّادات مخبّية (lib/admin-nav-counts.ts، 09/12/2026): الشرط والعدّاد مربوطين بالاسم
    expect(read('lib/admin-nav.ts')).toContain("needsWaiting: has('purchases.read') && has('purchases.needs'),")
    expect(read('lib/admin-nav-counts.ts')).toContain("when('needsWaiting', () => countPendingNeeds(), 0),")
    expect(read('lib/queries.ts')).toContain("sb().from('site_needs').select('id', { count: 'exact', head: true }).eq('status', 'sent')")
    expect(SQL).toContain("perform notify_staff('purchases.needs', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');")
    // القرار يرجع لصاحب الطلب كما كان
    expect(SQL).toContain("values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);")
  })
})

describe('يوم الترحيل: لا أحد يخسر شيئاً ولا يربح شيئاً', () => {
  const splits = [...SQL.slice(SQL.indexOf('insert into permission_splits'), SQL.indexOf('insert into role_permissions')).matchAll(/\('([a-z]+\.[a-z_]+)',\s*'([a-z]+\.[a-z_]+)'\)/g)].map((m) => `${m[1]} → ${m[2]}`)

  it('كلّ علامة قديمة تُقسَّم إلى عملياتها بالضبط', () => {
    expect(splits).toEqual([
      ...LEDGER.map((code) => `expenses.manage → ${code}`),
      ...BUYING.map((code) => `purchases.manage → ${code}`),
      // المصادقة على مطلب الشراء تبقى، والقرار في طلب الحضيرة يخرج منها
      'purchases.validate → purchases.needs',
    ])
  })

  it('الأدوار كما هي اليوم في القاعدة (لا كما زُرعت)، ثمّ بطاقات الأشخاص — ما زِيد وما نُزع', () => {
    expect(SQL).toContain('insert into role_permissions (role_id, permission_code)\nselect rp.role_id, s.new_code\nfrom role_permissions rp\njoin permission_splits s on s.old_code = rp.permission_code\non conflict do nothing;')
    expect(SQL).toContain('insert into user_permissions (user_id, permission_code, granted, set_by, set_at)\nselect x.user_id, s.new_code, x.granted, x.set_by, x.set_at\nfrom user_permissions x\njoin permission_splits s on s.old_code = x.permission_code\non conflict (user_id, permission_code) do nothing;')
    // لا اسم دور في الترحيل: علامات صاحب المنصّة على الإنتاج هي المرجع
    for (const role of ROLES) expect(SQL, role).not.toContain(`'${role}'`)
  })

  it('القديمة لا تُمحى (الكود المنشور قبل الترحيل يقرؤها، والرجوع إليه يشتغل)', () => {
    expect(SQL).not.toMatch(/delete from/)
    expect(SQL).not.toMatch(/drop (function|view|table (?!permission_splits))/)
    expect(SQL).toContain('drop table permission_splits;')
  })

  it('الأدوار في الشفرة = ما يعطيه التقسيم على البذرة', () => {
    // من كان يسجّل المال يحمل الدفتر كلّه، ومن كان يصادق يقرّر في طلب الحضيرة
    for (const role of ['super_admin', 'admin', 'resp_financier'] as const) {
      for (const code of [...LEDGER, 'purchases.validate', 'purchases.needs'] as const) expect(ROLE_MATRIX[role], `${role}: ${code}`).toContain(code)
    }
    // من كان يحضّر الشراء يحمل المطلب والطلبية والاستلام
    for (const role of ['super_admin', 'admin', 'resp_technique', 'ingenieur', 'resp_achats'] as const) {
      for (const code of BUYING) expect(ROLE_MATRIX[role], `${role}: ${code}`).toContain(code)
    }
    // الميدان لا يأخذ شيئاً من المكتب بالتقسيم: يُعطى بالبطاقة، شخصاً شخصاً
    // (إلّا «تحليل المصاريف» لرئيس المشروع، 09/12/2026: قراءة برك، ما تسجّل ولا تلغي شيء)
    for (const role of ['chef_projet', 'chef_chantier', 'architecte', 'architecte_interieur', 'agent_commercial'] as const) {
      expect(ROLE_MATRIX[role].some((p) => p !== 'expenses.analytics' && /^(expenses|purchases|budgets)\./.test(p)), role).toBe(false)
    }
    expect(ROLES.filter((r) => ROLE_MATRIX[r].includes('expenses.analytics')).sort()).toEqual(['admin', 'chef_projet', 'resp_financier', 'super_admin'])
  })
})

describe('البطاقة: المال والشراءات عملية عملية', () => {
  it('مجموعة المال ومجموعة الشراءات، بترتيب الدورة', () => {
    const group = (key: string) => [...(RIGHTS_GROUPS.find((g) => g.key === key)?.codes ?? [])]
    expect(group('money')).toEqual(['budgets.read', 'budgets.adopt', 'budgets.revise', 'budgets.instalments', ...LEDGER, 'expenses.analytics'])
    expect(group('purchases')).toEqual(['purchases.read', 'purchases.request', 'purchases.validate', 'purchases.needs', 'purchases.transport', 'purchases.order', 'purchases.receive'])
  })

  it('كلّ عملية جديدة باسمها الواضح، فعلاً', () => {
    for (const code of [...LEDGER, ...BUYING, 'purchases.needs']) {
      const line = SQL.split('\n').find((l) => l.includes(`('${code}',`))
      expect(line, code).toBeTruthy()
      const label = /'(ي[^']+)', '/.exec(line as string)?.[1]
      expect(label, code).toBeTruthy()
      // لا رقم بجانب كلمة لاتينية في الاسم العربي
      expect(/[0-9A-Za-z]/.test(label as string), code).toBe(false)
    }
    expect(SQL).toContain("label_ar = 'يصادق على مطلب الشراء أو يرفضه'")
  })

  it('مسؤول مالي يُنزع منه الإلغاء وحده: الباقي كما في دوره', () => {
    const role = new Set<string>(normalizeGrant('resp_financier', ROLE_MATRIX.resp_financier) ?? [])
    const picked = [...role].filter((p) => p !== 'expenses.cancel')
    expect(overridesFor(role, picked)).toEqual({ grants: [], revokes: ['expenses.cancel'] })
  })

  it('رئيس مشروع يُعطى الاستلام وحده: يجرّ الاطّلاع على الشراءات والمشاريع، لا أكثر', () => {
    const role = new Set<string>(ROLE_MATRIX.chef_projet)
    expect(overridesFor(role, [...role, 'purchases.receive'])).toEqual({ grants: ['projects.read', 'purchases.read', 'purchases.receive'], revokes: [] })
  })
})
