import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { STAFF_NOTIFICATION_KINDS, notificationLine } from '@/lib/notifications'
import { FIELD_ROLES, PERMISSIONS, ROLES, ROLE_MATRIX, isPermission, normalizeGrant } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'
import { TRANSPORT_STATUSES, accessOf, seesTransports } from '@/lib/sites'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * النقلة كطلب وحدها — صاحب المشروع، 25/11/2026: «باهي كمّل النقلة كطلب وحدها»؛ وقبلها (24/11/2026) «يطلب نقلة
 * وتسجيل مصروف».
 *
 * نحرس: الطلب من صفحة الحضيرة بعلامته، القرار في «الشراءات» بعلامته، والنقلة الموافَق عليها تُسجَّل في مصاريف
 * اليوم بضغطة — سطر «نقل» بالناقل والمبلغ، في معاملة واحدة، ونقلة سطرها نُحّي ترجع «موافَق عليها».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270113090000_naqla.sql')
const ACTIONS = read('lib/actions/sites.ts')
const MONEY = read('lib/actions/site-money.ts')
const A = 'app/[locale]/admin'
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}
const holders = (code: string) => ROLES.filter((r) => (ROLE_MATRIX[r] as readonly string[]).includes(code)).sort()
const perms = (...codes: string[]) => new Set(codes)

describe('العلامتان', () => {
  it('معروفتان، كلٌّ في مجموعتها من بطاقة الشخص', () => {
    expect(isPermission('sites.transport')).toBe(true)
    expect(isPermission('purchases.transport')).toBe(true)
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
    // العدد الكلّي في آخر ترحيل (tests/missions.test.ts: 75 مع «يكلّف معماري بمهمة»)
    const group = (key: string) => [...(RIGHTS_GROUPS.find((g) => g.key === key)?.codes ?? [])] as string[]
    expect(group('sites')).toContain('sites.transport')
    expect(group('sites').indexOf('sites.transport')).toBe(group('sites').indexOf('sites.receive') + 1)
    expect(group('purchases').indexOf('purchases.transport')).toBe(group('purchases').indexOf('purchases.needs') + 1)
  })

  it('من يطلب السلعة يطلب النقلة، ومن يقرّر في السلعة يقرّر في النقلة — والميدان لم يأخذ غير علامة الحضيرة', () => {
    expect(holders('sites.transport')).toEqual(holders('sites.supply'))
    expect(holders('purchases.transport')).toEqual(holders('purchases.needs'))
    // (إلّا «تحليل المصاريف» لرئيس المشروع، 09/12/2026: قراءة برك)
    for (const role of FIELD_ROLES) expect(ROLE_MATRIX[role].every((p) => p.startsWith('sites.') || (role === 'chef_projet' && p === 'expenses.analytics')), role).toBe(true)
    expect(normalizeGrant('chef_chantier', ['sites.transport'])).toEqual(['sites.work', 'sites.transport'])
    expect(normalizeGrant('chef_chantier', ['purchases.transport'])).toEqual(['projects.read', 'purchases.read', 'purchases.transport'])
  })

  it('باب الحضيرة يعرف من يطلب النقلة، ومن يرى طلباتها', () => {
    expect(accessOf(perms('sites.work', 'sites.transport'), 'chef_projet')?.transport).toBe(true)
    expect(accessOf(perms('sites.work'), 'chef_projet')?.transport).toBe(false)
    const see = (codes: string[]) => {
      const a = accessOf(perms('sites.work', ...codes), 'chef_projet')
      return a ? seesTransports(a) : false
    }
    expect(see(['sites.transport'])).toBe(true)
    expect(see(['sites.costs'])).toBe(true)
    expect(see(['sites.all'])).toBe(true)
    // عضو في فريق الحضيرة ما يصادقش عليها (28/11/2026): «يصادق» وحدها ما تورّيلوش النقلات؛ الإدارة برّا الفريق تشوفها
    expect(see(['sites.validate'])).toBe(false)
    const office = accessOf(perms('sites.work', 'sites.all', 'sites.validate'), null)
    expect(office ? seesTransports(office) : false).toBe(true)
    expect(see([])).toBe(false)
  })
})

describe('كلّ عملية بعلامتها', () => {
  it('الطلب: علامته، باب الحضيرة، وحضيرة غير مؤرشفة', () => {
    const send = bodyOf(ACTIONS, 'sendSiteTransportAction')
    expect(send).toContain("const session = await requireStaff(locale, 'sites.transport')")
    expect(send).toContain('await gate(session, locale, projectId)')
    expect(send).toContain("if (!project || project.status === 'archived') redirect(withFlash(site, 'err', 'site_closed'))")
    expect(send).toContain("audit(session, 'site.transport_send'")
  })

  it('القرار: علامته وحدها، والشرط في التحيين نفسه', () => {
    const decide = bodyOf(MONEY, 'decideSiteTransportAction')
    expect(decide).toContain("const actor = await requireStaff(locale, 'purchases.transport')")
    expect(decide).toContain(".eq('id', id)\n    .eq('status', 'sent')")
    expect(decide).toContain("if (to === 'refused' && note.length < 3) redirect(back('err', 'reason_required'))")
  })

  it('التسجيل في مصاريف اليوم: باب التقرير (يسجّل المصاريف، مسودّة)، ثمّ الدالّة في القاعدة', () => {
    const record = bodyOf(ACTIONS, 'recordTransportCostAction')
    expect(record).toContain("await costsGate(session, locale, projectId, date, 'frais')")
    expect(record).toContain("sb().rpc('record_site_transport', { p_transport: id, p_report: report.id, p_amount: amount, p_actor: session.userId })")
    expect(record).not.toMatch(/from\('site_report_costs'\)/)
  })
})

describe('القاعدة', () => {
  it('الطلب: الحالات الأربع، والقرار والسطر مربوطان بالحالة', () => {
    expect(SQL).toContain("status text not null default 'sent' check (status in ('sent', 'approved', 'refused', 'done'))")
    expect([...TRANSPORT_STATUSES]).toEqual(['sent', 'approved', 'refused', 'done'])
    expect(SQL).toContain("check ((status = 'sent') = (decided_at is null))")
    expect(SQL).toContain("check (status <> 'refused' or char_length(trim(coalesce(decision_note, ''))) >= 3)")
    expect(SQL).toContain("check ((status = 'done') = (cost_id is not null))")
    expect(SQL).toContain('alter table site_transports enable row level security;')
  })

  it('record_site_transport: النقلة لهذه الحضيرة، موافَق عليها، والتقرير مسودّة — ثمّ السطر والحالة معاً', () => {
    const fn = SQL.slice(SQL.indexOf('create or replace function record_site_transport('), SQL.indexOf('create or replace function site_transport_cost_gone('))
    expect(fn).toContain('for update;')
    expect(fn).toContain("if tr.status <> 'approved' then")
    expect(fn).toContain('if not found or rp.project_id is distinct from tr.project_id then')
    expect(fn).toContain("if rp.status <> 'draft' then")
    expect(fn).toContain("values (p_report, 'transport', left(tr.ref || ' · ' || regexp_replace(trim(tr.load), '\\s+', ' ', 'g'), 160), 'forfait', 1, round(p_amount, 3), tr.carrier, p_actor)")
    expect(fn).toContain("update site_transports set status = 'done', cost_id = v_cost, done_at = now() where id = p_transport;")
  })

  it('سطر النقلة نُحّي من المسودّة: النقلة ترجع «موافَق عليها»', () => {
    expect(SQL).toContain("update site_transports set status = 'approved', cost_id = null, done_at = null where cost_id = old.id;")
    expect(SQL).toContain('create trigger site_report_costs_transport_trg before delete on site_report_costs')
  })

  it('العلامتان بأسمائهما، والأدوار بأسمائها كما في الشفرة', () => {
    expect(SQL).toMatch(/\('sites\.transport', 'sites', '[^']{10,}', '[^']{10,}'\)/)
    expect(SQL).toMatch(/\('purchases\.transport', 'purchases', '[^']{10,}', '[^']{10,}'\)/)
  })

  it('الإشعار: الطلب لمن يقرّر في النقلة، والقرار لصاحبه — والقائمة كاملة، مع أنواع «مهامّ المعماريين»', () => {
    expect(SQL).toContain("perform notify_staff('purchases.transport', 'staff.site_transport', jsonb_build_object('ref', new.ref), '/admin/achats#transports');")
    expect(SQL).toContain("values (new.requested_by, 'site_transport_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id || '#transports');")
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.site_transport', 'purchases.transport')")
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    // الأنواع اللي جات من بعد (مشكل في الحضيرة، 20270129090000_mochkel_rapport.sql) في ترحيلها هي
    for (const k of ['request_status', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', 'partner.mission', 'staff.mission', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.report_issue' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report')]) expect(list, k).toContain(`'${k}'`)
  })
})

describe('الشاشات', () => {
  it('«اطلب نقلة»: علامتها، باب الحضيرة، وخاناتها كما يقرؤها الخادم', () => {
    const page = read(`${A}/chantiers/[id]/transport/page.tsx`)
    expect(page).toContain("const session = await requireStaff(locale, 'sites.transport')")
    expect(page).toContain('const access = await getSiteAccess(session, id)\n  if (!access) notFound()')
    for (const name of ['load', 'pickup', 'dropoff', 'needed_on', 'carrier', 'price']) expect(page, name).toContain(`name="${name}"`)
    // «عاود اطلب» لا يفتح طلب حضيرة أخرى
    expect(page).toContain('transports.find((x) => x.id === sp.again)')
  })

  it('صفحة الحضيرة، «الشراءات»، وتقرير اليوم', () => {
    const site = read(`${A}/chantiers/[id]/page.tsx`)
    expect(site).toContain("canAsk={access.transport && project.status !== 'archived'} askHref={`${page}/transport`}")
    const purchases = read(`${A}/achats/page.tsx`)
    expect(purchases).toContain("canDecide={session.permissions.has('purchases.transport')}")
    const report = read(`${A}/chantiers/[id]/rapport/[date]/page.tsx`)
    // تتقرا مع الباقي في رحلة وحدة، وتتعرض في المسودّة برك (السرعة، 25/11/2026)
    expect(report).toContain("mayStep === 'frais' && may.expenses ? getApprovedTransports(id) : Promise.resolve([])")
    expect(report).toContain("const approvedAll = step === 'frais' && access.expenses ? approvedRead : []")
    expect(report).toContain('const approvedTransports = draft ? approvedAll : []')
    expect(report).toContain('{draft && <TransportCostsBox transports={approvedTransports} hidden={hidden} locale={locale} t={t} />}')
    expect(read('lib/admin-nav.ts')).toContain("transportsWaiting: has('purchases.read') && has('purchases.transport'),")
    expect(read('lib/admin-nav-counts.ts')).toContain("when('transportsWaiting', () => countPendingTransports(), 0),")
  })

  it('الإشعار يُقرأ بلغة القارئ: الطلب، الموافقة والرفض', () => {
    const row = (kind: string, status?: string) => ({ id: 1, kind, request_id: null, payload: { ref: 'NQL-00001', status }, link: '/admin/achats#transports', read_at: null, created_at: '2026-11-25T10:00:00Z' })
    expect(notificationLine(row('staff.site_transport'), ar, 'ar').text).toBe(ar.notify.kinds['staff.site_transport'])
    expect(notificationLine(row('site_transport_decided', 'approved'), ar, 'ar').text).toBe(ar.notify.kinds.site_transport_approved)
    expect(notificationLine(row('site_transport_decided', 'refused'), fr, 'fr').text).toBe(fr.notify.kinds.site_transport_refused)
    expect(notificationLine(row('staff.site_transport'), ar, 'ar').ref).toBe('NQL-00001')
  })

  it('النصوص باللغتين، بنفس المفاتيح، بلا أرقام', () => {
    const a = ar.chantier.transports
    const f = fr.chantier.transports
    expect(Object.keys(a).sort()).toEqual(Object.keys(f).sort())
    expect(Object.keys(a.status).sort()).toEqual([...TRANSPORT_STATUSES].sort())
    for (const [key, text] of Object.entries(a)) if (typeof text === 'string') expect(/[0-9٠-٩]/.test(text), key).toBe(false)
    expect(ar.chantier.sections.transports).toBeTruthy()
    expect(fr.chantier.sections.transports).toBeTruthy()
  })
})
