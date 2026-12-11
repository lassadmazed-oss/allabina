import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, PARTNER_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { FIELD_ROLES, ROLES, ROLE_MATRIX, normalizeGrant, overridesFor } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'
import { DELIVERY_NOTES_PER_ORDER, DELIVERY_NOTES_PER_UPLOAD, accessOf, isAwaiting, receptionLines, remainingQuantity, seesGoods } from '@/lib/sites'

/**
 * استلام السلعة من صفحة الحضيرة — صاحب المشروع، 25/11/2026: «باهي كمّل استلام السلعة من صفحة الحضيرة».
 *
 * ما كان: الاستلام في صفحة الطلبية وحدها، وعلامتها (purchases.receive) تفتح قائمة الشراءات والمشاريع كلّها
 * ومبالغ الطلبيات. الخطأ هنا يفتح ذلك لرئيس مشروع: نحرس أنّ العلامة الجديدة لا تجرّ معها إلّا دخول الحضيرة،
 * أنّ ما يُقرأ للميدان بلا ثمن، وأنّ طلبية حضيرة لا تُستلَم من باب حضيرة أخرى.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270106090000_reception_chantier.sql')
const ACTIONS = read('lib/actions/sites.ts')
const QUERIES = read('lib/site-day-queries.ts')
const SITE = 'app/[locale]/admin/chantiers/[id]'
const SCREEN = read(`${SITE}/reception/[order]/page.tsx`)
const CARD = read('components/SiteReception.tsx')
const body = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const perms = (...codes: string[]) => new Set(codes)

describe('العلامة: للشخص، في مجموعة الحضيرة، ولا تفتح الشراءات', () => {
  it('في بطاقة الشخص مع علامات الحضيرة، لا مع الشراءات', () => {
    const group = (key: string) => [...(RIGHTS_GROUPS.find((g) => g.key === key)?.codes ?? [])] as string[]
    expect(group('sites')).toContain('sites.receive')
    expect(group('purchases')).not.toContain('sites.receive')
    expect(group('sites').indexOf('sites.receive')).toBe(group('sites').indexOf('sites.supply') + 1)
  })

  it('تجرّ معها دخول الحضيرة وحده — لا قائمة الشراءات ولا المشاريع', () => {
    expect(normalizeGrant('chef_chantier', ['sites.receive'])).toEqual(['sites.work', 'sites.receive'])
    const foreman = new Set<string>(ROLE_MATRIX.chef_chantier)
    expect(overridesFor(foreman, [...foreman, 'sites.receive'])).toEqual({ grants: ['sites.receive'], revokes: [] })
    // والعلامة القديمة هي التي تفتح الباب كلّه: لذلك لا تُعطى للميدان
    const office = normalizeGrant('chef_chantier', ['purchases.receive']) ?? []
    expect(office).toContain('purchases.read')
    expect(office).toContain('projects.read')
  })

  it('القالب: من يطلب السلعة لحضيرته هو من تصله — رئيس المشروع، لا رئيس الحضيرة ولا المعمارية', () => {
    const holders = ROLES.filter((r) => ROLE_MATRIX[r].includes('sites.receive'))
    expect([...holders].sort()).toEqual(['admin', 'chef_projet', 'resp_technique', 'super_admin'])
    expect([...holders].sort()).toEqual(ROLES.filter((r) => ROLE_MATRIX[r].includes('sites.supply')).sort())
    // (إلّا «تحليل المصاريف» لرئيس المشروع، 09/12/2026: قراءة برك)
    for (const role of FIELD_ROLES) expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
    // من يستلم من الشراءات (المهندس، مسؤول الشراءات) لا يأخذ بذلك باب الحضيرة
    expect(ROLE_MATRIX.resp_achats).not.toContain('sites.receive')
    expect(ROLE_MATRIX.ingenieur).not.toContain('sites.receive')
  })

  it('باب الحضيرة يحملها، ومن يرى «السلعة الجاية» أوسع ممّن يستلمها', () => {
    expect(accessOf(perms('sites.work', 'sites.receive'), 'chef_projet')?.receive).toBe(true)
    expect(accessOf(perms('sites.work', 'sites.supply'), 'chef_projet')?.receive).toBe(false)
    // العلامة بلا عضوية في الفريق لا تفتح الحضيرة
    expect(accessOf(perms('sites.work', 'sites.receive'), null)).toBeNull()
    const off = { receive: false, supply: false, all: false, validator: false }
    expect(seesGoods(off)).toBe(false)
    for (const key of ['receive', 'supply', 'all', 'validator'] as const) expect(seesGoods({ ...off, [key]: true }), key).toBe(true)
  })
})

describe('الكمّيات: ما كُتب في الشاشة ← سطور الاستلام', () => {
  const lines = [
    { id: 'a', remaining: 40 },
    { id: 'b', remaining: 2.5 },
    { id: 'c', remaining: 10 },
  ]
  const from = (values: Record<string, number | null>) => (id: string) => (id in values ? values[id] : undefined)

  it('وصل الكلّ: الباقي كما هو', () => {
    expect(receptionLines(lines, from({ a: 40, b: 2.5, c: 10 }))).toEqual([
      { item: 'a', quantity: 40 },
      { item: 'b', quantity: 2.5 },
      { item: 'c', quantity: 10 },
    ])
  })

  it('وصل ناقص: صفرٌ أو خانة فارغة = لم يصل، ولا يُكتب له سطر', () => {
    expect(receptionLines(lines, from({ a: 25, b: 0 }))).toEqual([{ item: 'a', quantity: 25 }])
  })

  it('أكثر من الباقي، رقم سالب، أو ما ليس رقماً: يُرفض الكلّ', () => {
    expect(receptionLines(lines, from({ a: 40.001 }))).toBe('delivery_exceeds')
    expect(receptionLines(lines, from({ a: 10, b: -1 }))).toBe('quantity_invalid')
    expect(receptionLines(lines, from({ a: null }))).toBe('quantity_invalid')
    expect(receptionLines(lines, from({ a: Number.NaN }))).toBe('quantity_invalid')
  })

  it('لا شيء وصل: لا استلام فارغ', () => {
    expect(receptionLines(lines, from({}))).toBe('delivery_empty')
    expect(receptionLines(lines, from({ a: 0, b: 0, c: 0 }))).toBe('delivery_empty')
  })

  it('سطرٌ ليس من الطلبية لا يدخل ولو كُتب في النموذج', () => {
    expect(receptionLines(lines, from({ a: 1, zzz: 999 }))).toEqual([{ item: 'a', quantity: 1 }])
  })

  it('الباقي بجزء الألف، ولا ينزل تحت الصفر', () => {
    expect(remainingQuantity(10, 3.5)).toBe(6.5)
    expect(remainingQuantity(0.3, 0.1)).toBe(0.2)
    expect(remainingQuantity(1, 1.2)).toBe(0)
    expect(isAwaiting('sent') && isAwaiting('partially_received')).toBe(true)
    for (const status of ['draft', 'received', 'cancelled']) expect(isAwaiting(status), status).toBe(false)
  })
})

describe('ما يُقرأ للميدان: بلا ثمن ولا مبلغ، ومن هذه الحضيرة وحدها', () => {
  const goods = QUERIES.slice(QUERIES.indexOf('// ───────────────────────────────────────────────── السلعة الجاية والاستلام'))

  it('أعمدة الطلبية مسمّاة واحداً واحداً، والثمن ليس منها', () => {
    expect(goods.length).toBeGreaterThan(500)
    for (const column of ['unit_price', 'vat_rate', 'tax_mode', 'price_ref_id', 'amount', 'payment_terms', "select('*"]) expect(goods, column).not.toContain(column)
    expect(goods).toContain("const SITE_ORDER = 'id, ref, status, expected_date, sent_at, suppliers(company_name), purchase_order_items(id, unit_code, quantity, created_at, label, materials(name_ar, name_fr), delivery_items(quantity))'")
  })

  it('طلبية واحدة: الشرط على الحضيرة في القراءة نفسها، ولا مسودّة ولا ملغاة', () => {
    const one = goods.slice(goods.indexOf('export async function getSiteOrder('), goods.indexOf('export type SiteArrival'))
    expect(one).toContain(".eq('id', orderId)")
    expect(one).toContain(".eq('project_id', projectId)")
    expect(one).toContain(".in('status', [...ORDER_AWAITING, 'received'])")
    expect(goods).toContain(".eq('project_id', projectId).in('status', [...ORDER_AWAITING])")
    expect(goods).toContain(".eq('purchase_orders.project_id', projectId)")
  })

  it('الشاشة والبطاقة: لا مبلغ يُعرض ولا يُحسب', () => {
    for (const [name, src] of [
      ['الشاشة', SCREEN],
      ['البطاقة', CARD],
    ] as const) {
      for (const money of ['formatMoney', 'AmountWords', 'unit_price', 'orderLineAmount', 'loadOrder', 'totals']) expect(src, `${name}: ${money}`).not.toContain(money)
    }
  })
})

describe('الشاشات', () => {
  it('شاشة الاستلام: علامتها، ثمّ باب الحضيرة، ثمّ طلبية من هذه الحضيرة', () => {
    expect(SCREEN).toContain("const session = await requireStaff(locale, 'sites.receive')")
    expect(SCREEN).toContain('const access = await getSiteAccess(session, id)\n  if (!access) notFound()')
    expect(SCREEN).toContain('getSiteOrder(id, orderId)')
    expect(SCREEN).toContain('if (!project || !order) notFound()')
    expect(SCREEN).not.toContain('getStoryAccess')
    // معمَّرة بالباقي: وصل الكلّ؟ ضغطة واحدة
    expect(SCREEN).toContain('defaultValue={decimal(l.remaining)}')
    // مشروع مؤرشَف أو طلبية اكتملت: لا نموذج
    expect(SCREEN).toContain("const canRecord = isAwaiting(order.status) && open.length > 0 && project.status !== 'archived'")
  })

  it('صفحة الحضيرة: البطاقة لمن يرى السلعة، والزرّ لمن يستلم', () => {
    const page = read(`${SITE}/page.tsx`)
    expect(page).toContain('const showGoods = seesGoods(access)')
    expect(page).toContain("const canReceive = access.receive && project.status !== 'archived'")
    expect(page).toContain('{showGoods && <IncomingGoodsCard ')
    expect(page).toContain('{canReceive && orders.length > 0 && (')
    // لا شيء من الطلبيات يُحمَّل قبل باب الحضيرة
    expect(page.indexOf('getSiteOrders(id)')).toBeGreaterThan(page.indexOf('const canStory'))
    expect(CARD).toContain('{canReceive && (')
    // من كُلّف بالقصّة وحدها لا يرى استلاماً
    const landing = read('components/StoryTeam.tsx')
    expect(landing.slice(landing.indexOf('export function StoryMissionLanding'))).not.toContain('/reception')
  })

  it('قائمة الحضائر: عدد ما ينتظر لمن يستلم وحده، ولا لمن دخل من باب القصّة', () => {
    const list = read('lib/site-queries.ts')
    expect(list).toContain("const receives = session.permissions.has('sites.receive')")
    expect(list).toContain("receives ? sb().from('purchase_orders').select('project_id')")
    expect(list).toContain('incoming: storyOnly ? 0 : count(')
  })

  it('الفلاش: من شاشة الاستلام إلى حضيرتها', () => {
    expect(parentOf('/ar/admin/chantiers/x1/reception/o1')).toBe('/ar/admin/chantiers/x1')
    expect(parentOf('/fr/admin/chantiers/x1/reception/o1')).toBe('/fr/admin/chantiers/x1')
  })
})

describe('العمليات', () => {
  it('الاستلام: العلامة، باب الحضيرة، طلبية من هذه الحضيرة، وسطورها هي', () => {
    const record = body(ACTIONS, 'recordSiteDeliveryAction')
    expect(record).toContain("await requireStaff(locale, 'sites.receive')")
    expect(record).toContain('const access = await gate(session, locale, projectId)')
    expect(record).toContain('const order = await getSiteOrder(projectId, orderId)')
    expect(record).toContain('const lines = receptionLines(order.lines, (lineId) => {')
    // لا معرّف سطر يُقرأ من النموذج: المفاتيح تُبنى من سطور الطلبية
    expect(record).not.toContain('form.entries()')
    expect(record).toContain("if (order.status === 'received') redirect(withFlash(page, 'err', 'order_locked'))")
    expect(record).toContain("if (!reportDateOk(receivedOn, today, access.all)) redirect(withFlash(page, 'err', 'date_bad'))")
    expect(record).toContain("await sb().rpc('record_site_delivery', {")
    expect(record).toContain('p_project: projectId,')
    expect(record).toContain('p_actor: session.userId,')
    expect(record).toContain("await audit(session, 'site.delivery', 'purchase_order', order.id, {")
    // النتيجة في أعلى شاشة الاستلام نفسها
    expect(record).toContain("redirect(withFlash(page, 'ok', 'delivery_recorded'))")
    expect(record).not.toContain('purchases.receive')
  })

  it('صورة الوصل: نفس الباب، على استلامٍ سُجّل، وبحدّ على العدد', () => {
    const upload = body(ACTIONS, 'uploadDeliveryNoteAction')
    expect(upload).toContain("await requireStaff(locale, 'sites.receive')")
    expect(upload).toContain('await gate(session, locale, projectId)')
    expect(upload).toContain('const order = isUuid(orderId) ? await getSiteOrder(projectId, orderId) : null')
    expect(upload).toContain("if (!order || !last) return { ok: false, error: 'not_found' }")
    expect(upload).toContain("if (files.length > DELIVERY_NOTES_PER_UPLOAD || order.notes + files.length > DELIVERY_NOTES_PER_ORDER) return { ok: false, error: 'too_many_files' }")
    expect(upload).toContain("const stored = await storeUpload('project', file)")
    expect(upload).toContain("kind: 'bon_livraison', order_id: order.id, title: last.ref,")
    expect(upload).toContain("await removeStored('project', stored.file.path)")
    expect(DELIVERY_NOTES_PER_UPLOAD).toBeLessThanOrEqual(DELIVERY_NOTES_PER_ORDER)
    expect(read('components/DeliveryNoteInput.tsx')).toContain('await uploadDeliveryNoteAction(form)')
  })
})

describe('القاعدة', () => {
  it('القفل في القاعدة: طلبية ليست لهذا المشروع لا تُستلَم من بابه', () => {
    expect(SQL).toContain('create or replace function record_site_delivery(')
    expect(SQL).toContain('if not found or o.project_id is distinct from p_project then')
    expect(SQL).toContain("raise exception 'order is not for this site';")
    // الاستلام هو الاستلام: نفس الدالّة التي تفحص الكمّيات وتبدّل حالة الطلبية
    expect(SQL).toContain('v_delivery := record_delivery(p_order, p_received_on, p_note_no, p_note, p_lines, p_actor);')
    expect(SQL).not.toMatch(/create table/)
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('العلامة وأسماء العلامتين', () => {
    expect(SQL).toContain("('sites.receive', 'sites', 'يسجّل استلام السلعة في حضيرته: الكمّيات التي وصلت، وصورة وصل التسليم',")
    for (const role of ['super_admin', 'admin', 'resp_technique', 'chef_projet']) expect(SQL, role).toContain(`('${role}', 'sites.receive')`)
    expect(SQL).toContain("label_ar = 'يسجّل استلام السلعة على أيّ طلبية، من صفحة الشراءات',")
    expect(SQL).toContain("where code = 'purchases.receive';")
  })

  it('الإشعار: لمن يحرّر الطلبيات، إلّا من سجّل الاستلام — والقائمة كاملة مع النوع الجديد', () => {
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_transport' && x !== 'staff.report_issue' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) {
      expect(SQL, k).toContain(`'${k}'`)
    }
    expect(STAFF_NOTIFICATION_KINDS).toContain('staff.site_delivery')
    expect(SQL).toContain("select distinct u.id, 'staff.site_delivery', jsonb_build_object('ref', o.ref, 'delivery', v_ref, 'status', v_status), '/admin/commandes/' || p_order")
    expect(SQL).toContain("where u.kind = 'staff' and u.status = 'active' and e.permission_code = 'purchases.order' and u.id is distinct from p_actor;")
  })
})

describe('الكلام', () => {
  it('الإشعار بلغة القارئ: كاملة أو جزء، والمرجع وحده', () => {
    const row = { id: 1, kind: 'staff.site_delivery', request_id: null, payload: { ref: 'BC-00002', delivery: 'BR-00003', status: 'received' }, link: '/admin/commandes/abc', read_at: null, created_at: '2026-11-25T10:00:00Z' }
    const full = notificationLine(row, ar, 'ar')
    expect(full.text).toBe(ar.notify.kinds['staff.site_delivery'])
    expect(full.ref).toBe('BC-00002')
    expect(full.href).toBe('/ar/admin/commandes/abc')
    const part = notificationLine({ ...row, payload: { ...row.payload, status: 'partially_received' } }, fr, 'fr')
    expect(part.text).toBe(fr.notify.kinds.site_delivery_partial)
    expect(part.href).toBe('/fr/admin/commandes/abc')
  })

  it('نفس المفاتيح بالعربية والفرنسية، ولكلّ حالة اسمها', () => {
    expect(Object.keys(ar.chantier.goods).sort()).toEqual(Object.keys(fr.chantier.goods).sort())
    for (const dict of [ar, fr]) {
      for (const status of ['sent', 'partially_received', 'received'] as const) expect(dict.chantier.goods.status[status], status).toBeTruthy()
      expect(dict.chantier.sections.incoming).toBeTruthy()
      expect(dict.msg.delivery_note_added).toBeTruthy()
      expect(dict.msg.delivery_recorded).toBeTruthy()
      expect((dict.journal.actions as Record<string, string>)['site.delivery']).toBeTruthy()
      for (const code of ['delivery_empty', 'delivery_exceeds', 'order_locked', 'date_bad', 'quantity_invalid', 'not_found'] as const) expect(dict.err[code], code).toBeTruthy()
    }
    // لا رقم ولا كلمة لاتينية في الجمل العربية
    for (const value of Object.values(ar.chantier.goods)) {
      for (const text of typeof value === 'string' ? [value] : Object.values(value)) expect(/[0-9A-Za-z]/.test(text), text).toBe(false)
    }
  })
})
