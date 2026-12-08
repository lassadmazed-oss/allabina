import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EQUIPE } from '@/lib/i18n/esp-equipe'
import { PIPELINE } from '@/lib/prospects'
import {
  QUICK_MATERIALS,
  TACHE_DEFS,
  TACHE_KEYS,
  VISIT_STAGE,
  bestOffer,
  forwardStage,
  fridayOf,
  grantsDiff,
  hasTeamRights,
  isDirector,
  myTaches,
  needStage,
  normalizeGrants,
  offerTotal,
  scopeOf,
  taskSeesPlans,
  taskSeesSite,
  tasksOnly,
  unitAllowed,
  type TaskGrant,
} from '@/lib/tache'

/**
 * «المهام بالكعبة» (T0 … T8، 07/12/2026، «استوديو التصميم»): المدير يعطي أيّ مهمّة من الثمانية لأيّ شخص، بالورشة
 * إن حبّ؛ الشخص يشوف شاشات مهامو برك. يحرس: نموذج المهمّة، قواعد الدخول (المهمّة تزيد برك)، والسلاسل
 * T5 ← T7 ← الكميون و T1 ← T2 / T6.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SITE_A = '11111111-1111-4111-8111-111111111111'
const SITE_B = '22222222-2222-4222-8222-222222222222'
const who = (kind: string, permissions: string[], tasks: TaskGrant[] = []) => ({ kind, permissions: new Set(permissions), tasks })

const ACTIONS = read('lib/actions/taches.ts')
const ACCESS = read('lib/tache-access.ts')
const QUERIES = read('lib/tache-queries.ts')
const AUTH = read('lib/auth.ts')
const SQL = read('supabase/migrations/20270404090000_taches_personne.sql')
const ROUTE = read('app/api/files/[kind]/[id]/route.ts')
const body = (name: string) => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = ACTIONS.indexOf('\nexport async function ', start + 10)
  return ACTIONS.slice(start, next < 0 ? undefined : next)
}

describe('نموذج المهمّة: شخص × مهمّة × ورشة اختيارية', () => {
  it('ثمانية، بالترتيب T1 … T8، والكوميرسيال والديفي بلا ورشة', () => {
    expect(TACHE_KEYS).toEqual(['photo', 'histoires', 'commercial', 'khlas', 'besoins', 'rapport', 'achats', 'devis'])
    expect(TACHE_DEFS.map((d) => d.code)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'])
    expect(TACHE_DEFS.filter((d) => !d.perSite).map((d) => d.key)).toEqual(['commercial', 'devis'])
  })

  it('النطاق: المدير الكلّ، مهمّة بلا ورشة الكلّ، ورشات بعينها هي برك، وبلا مهمّة لا شيء', () => {
    expect(scopeOf(who('staff', ['users.manage']), 'khlas')).toBe('all')
    expect(scopeOf(who('citizen', [], [{ task: 'photo', projectId: null }]), 'photo')).toBe('all')
    expect(scopeOf(who('citizen', [], [{ task: 'photo', projectId: SITE_A }]), 'photo')).toEqual([SITE_A])
    expect(scopeOf(who('citizen', [], [{ task: 'photo', projectId: SITE_A }, { task: 'photo', projectId: null }]), 'photo')).toBe('all')
    // مهمّة ما تتعطاش بالورشة: الورشة ما تقصّرهاش
    expect(scopeOf(who('citizen', [], [{ task: 'commercial', projectId: SITE_A }]), 'commercial')).toBe('all')
    expect(scopeOf(who('citizen', [], [{ task: 'photo', projectId: SITE_A }]), 'khlas')).toBeNull()
    // صلاحيات بلا مهمّة: حتّى مهمّة (الدور ما يعطيش شاشة)
    expect(scopeOf(who('staff', ['sites.work', 'sites.pay']), 'khlas')).toBeNull()
    expect(isDirector(who('citizen', ['users.manage']))).toBe(false)
  })

  it('حساب مهام برك: عندو مهمّة وما عندوش الإدارة — عضو فريق بصلاحيات يقعد كيما كان', () => {
    const grant: TaskGrant[] = [{ task: 'besoins', projectId: SITE_A }]
    expect(tasksOnly(who('citizen', [], grant))).toBe(true)
    expect(tasksOnly(who('staff', ['supplier.self'], grant))).toBe(true)
    expect(tasksOnly(who('staff', ['sites.work'], grant))).toBe(false)
    expect(tasksOnly(who('citizen', []))).toBe(false)
    expect(hasTeamRights(who('staff', ['sites.read']))).toBe(true)
    expect(hasTeamRights(who('citizen', ['sites.read']))).toBe(false)
    expect(myTaches(who('citizen', [], grant)).map((d) => d.key)).toEqual(['besoins'])
  })

  it('اللي علّمو المدير: الكلّ يغطّي، ورشة موش مفتوحة تتنحّى، والفرق يتحسب', () => {
    const open = new Set([SITE_A])
    expect(
      normalizeGrants(
        [
          { task: 'photo', projectId: SITE_A },
          { task: 'photo', projectId: SITE_A },
          { task: 'photo', projectId: SITE_B },
          { task: 'khlas', projectId: SITE_A },
          { task: 'khlas', projectId: null },
          { task: 'devis', projectId: SITE_A },
          { task: 'hacker', projectId: null },
          { task: 'besoins', projectId: 'not-a-uuid' },
        ],
        open
      )
    ).toEqual([
      { task: 'photo', projectId: SITE_A },
      { task: 'khlas', projectId: null },
      { task: 'devis', projectId: null },
    ])
    const before: TaskGrant[] = [{ task: 'photo', projectId: SITE_A }, { task: 'achats', projectId: null }]
    const after: TaskGrant[] = [{ task: 'photo', projectId: SITE_A }, { task: 'rapport', projectId: SITE_A }]
    expect(grantsDiff(before, after)).toEqual({ added: [{ task: 'rapport', projectId: SITE_A }], removed: [{ task: 'achats', projectId: null }] })
  })

  it('الملفّات: التصوير والقصص وتقرير الجمعة يشوفو تصاور ورشاتهم برك، والديفي المخطّطات برك', () => {
    const photo = who('citizen', [], [{ task: 'photo', projectId: SITE_A }])
    expect(taskSeesSite(photo, SITE_A)).toBe(true)
    expect(taskSeesSite(photo, SITE_B)).toBe(false)
    expect(taskSeesSite(who('citizen', [], [{ task: 'achats', projectId: null }]), SITE_A)).toBe(false)
    expect(taskSeesPlans(who('citizen', [], [{ task: 'devis', projectId: null }]))).toBe(true)
    expect(taskSeesPlans(photo)).toBe(false)
    const site = ROUTE.slice(ROUTE.indexOf("if (kind === 'site')"), ROUTE.indexOf("if (kind === 'photo')"))
    expect(site).toContain('taskSeesSite(viewer, media.project_id)')
    const project = ROUTE.slice(ROUTE.indexOf("if (kind === 'project')"))
    expect(project).toContain("if (plansOnly) return projectDocument(id, 'plan')")
    expect(project).toContain("if (kind) query = query.eq('kind', kind)")
  })

  it('الترحيل: إضافة برك، يتعاود بلا ضرر، وRLS مسكّرة', () => {
    expect(SQL).toContain('create table if not exists user_tasks')
    expect(SQL).toContain('create unique index if not exists user_tasks_one_idx')
    expect(SQL).toContain('alter table user_tasks enable row level security')
    expect(SQL).toContain('create table if not exists site_weekly_reports')
    expect(SQL).toContain('alter table site_weekly_reports enable row level security')
    for (const line of SQL.split('\n').filter((l) => /^\s*alter table \w+ add column/.test(l))) expect(line, line).toContain('if not exists')
    expect(SQL).not.toMatch(/\bdrop\s+(table|column)\b|\bdelete\s+from\b|\btruncate\b|disable row level security/i)
    for (const task of TACHE_KEYS) expect(SQL).toContain(`'${task}'`)
  })
})

describe('الدخول: المهمّة تزيد برك', () => {
  it('حساب مهام برك يتردّ من كلّ صفحة إدارة لـ/tache، والصلاحيات ما تتبدّلش', () => {
    const requireStaff = AUTH.slice(AUTH.indexOf('export async function requireStaff'))
    const redirectTasks = requireStaff.indexOf('if (tasksOnly(session)')
    expect(redirectTasks).toBeGreaterThan(-1)
    expect(redirectTasks).toBeLessThan(requireStaff.indexOf("if (session.kind !== 'staff') redirect(`/${locale}/interdit`)"))
    expect(requireStaff.slice(redirectTasks, redirectTasks + 200)).toContain('redirect(`/${locale}/tache`)')
    expect(AUTH).toContain("sb().from('user_tasks').select('task, project_id').eq('user_id', userId)")
    expect(AUTH).toContain('if (tasksOnly(session)) return `/${locale}/tache`')
    // الإدارة الكلّ تمرّ بـrequireStaff: الـlayout متاعها
    expect(read('app/[locale]/admin/layout.tsx')).toMatch(/requireStaff\(locale/)
  })

  it('كلّ عملية مهمّة تطلب مهمّتها هي، في أوّل سطورها — والمدير وحدو يعطي المهام', () => {
    const exported = [...ACTIONS.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]!)
    expect(exported.length).toBeGreaterThanOrEqual(28)
    const expected = (name: string): string => {
      if (name === 'saveUserTasksAction') return "await requireStaff(locale, 'users.manage')"
      if (name === 'tacheWeeklyDecideAction') return 'await requireRapport(locale)'
      if (/Photo|Video/.test(name)) return "await requireTask(locale, 'photo')"
      if (/Story|Feedback/.test(name)) return "await requireTask(locale, 'histoires')"
      if (/Prospect|Pack|Visit/.test(name)) return "await requireTask(locale, 'commercial')"
      if (/Attendance|Advance|Pay|Float/.test(name)) return "await requireTask(locale, 'khlas')"
      if (/^tacheNeed(Action|Arrived)/.test(name)) return "await requireTask(locale, 'besoins')"
      if (/Order|Truck|NeedRefuse/.test(name)) return "await requireTask(locale, 'achats')"
      if (/Weekly/.test(name)) return "await requireTask(locale, 'rapport')"
      if (/Metre/.test(name)) return "await requireTask(locale, 'devis')"
      return '??'
    }
    for (const name of exported) expect(body(name).slice(0, 600), name).toContain(expected(name))
  })

  it('المهمّة تفتح شاشتها: بلا مهمّة ← /tache، وورشة برّا النطاق ولّا مؤرشفة ← لا شيء', () => {
    const requireTask = ACCESS.slice(ACCESS.indexOf('export async function requireTask'), ACCESS.indexOf('export async function requireRapport'))
    expect(requireTask).toContain('const scope = scopeOf(session, key)')
    expect(requireTask).toContain('if (!scope) redirect(`/${locale}/tache`)')
    const taskSite = ACCESS.slice(ACCESS.indexOf('export async function taskSite('))
    expect(taskSite).toContain('!inScope(scope, projectId)')
    expect(taskSite).toContain(".neq('status', 'archived').is('deleted_at', null)")
    // تقرير الجمعة: اللي يصادق (موش من فريق الورشة) — كيما تقرير اليوم
    expect(ACCESS).toContain("session.permissions.has('sites.validate')")
    expect(body('tacheWeeklyDecideAction')).toContain("if (!(await validatesSite(session, report!.project_id as string))) fail(back, 'not_validator')")
    // النشر للمسؤول برك
    expect(body('tacheStoryPublishAction')).toContain("session.permissions.has('media.publish') || session.permissions.has('users.manage')")
  })

  it('T0 يكتب في user_tasks برك: لا صلاحيات، لا أدوار؛ ما يعطيش المهام لروحو ولا للمدير', () => {
    const save = body('saveUserTasksAction')
    expect(save).not.toMatch(/user_permissions'\)\.(insert|update|upsert|delete)|user_roles'\)\.(insert|update|upsert|delete)|set_user_permissions/)
    expect(save).toContain("from('user_tasks').delete()")
    expect(save).toMatch(/from\('user_tasks'\)\s*\.insert\(/)
    expect(save).toContain("'tasks_self'")
    expect(save).toContain("'tasks_director'")
    expect(save).toContain("await audit(actor, 'tache.assign'")
    const page = read('app/[locale]/admin/utilisateurs/[id]/page.tsx')
    expect(page).toContain('<TaskPanel')
    expect(page).toContain("const session = await requireStaff(locale, 'users.manage')")
  })

  it('ما يتبعث حتّى SMS ولا إيميل من المهام؛ الواتساب رابط wa.me يبعثو الإنسان', () => {
    expect(ACTIONS).not.toMatch(/@\/lib\/(sms|mail|email|outbox|winsms)/)
    const commercial = read('app/[locale]/tache/commercial/page.tsx')
    expect(commercial).toContain('https://wa.me/${wa}?text=${encodeURIComponent(message)}')
  })
})

describe('السلاسل', () => {
  it('T5 ← T7 ← الكميون: في الانتظار · تمّ الشراء · في الطريق · وصلت', () => {
    const base = { status: 'sent', order_id: null, transport_id: null, arrived_at: null }
    expect(needStage(base)).toBe('pending')
    expect(needStage({ ...base, status: 'approved', order_id: 'o' })).toBe('bought')
    expect(needStage({ ...base, status: 'approved', order_id: 'o', transport_id: 't' })).toBe('on_the_way')
    expect(needStage({ ...base, status: 'approved', order_id: 'o', transport_id: 't', arrived_at: '2026-12-07' })).toBe('arrived')
    expect(needStage({ ...base, status: 'refused' })).toBe('refused')

    // T5 يكتب الطلب (sent) ← يوصل لشاشة T7 وحدو
    expect(body('tacheNeedAction')).toContain(".from('site_needs')")
    expect(QUERIES).toContain('or(`status.eq.sent,and(status.eq.approved,arrived_at.is.null),arrived_at.gte.${since}`)')
    // T7: بون كموند يتبعث للشريك، والطلب يتربط بيه
    const order = body('tacheOrderAction')
    expect(order).toContain(".from('purchase_orders')")
    expect(order).toContain(".from('purchase_order_items')")
    expect(order).toContain("update({ status: 'sent', sent_by: session.userId")
    // الطلب الجديد (sent) يتقبل ويتربط؛ اللي تقبل من الإدارة القديمة بلا بون يتربط برك، والسطر محمي من بون ثاني
    expect(order).toContain("need.status === 'sent' ? { status: 'approved', decided_by: session.userId, decided_at: now } : {}")
    expect(order).toContain('order_id: order!.id, material_id: materialId, supplier_id: supplierId')
    expect(order).toContain(".is('order_id', null)")
    expect(order).toContain("if ((need.status !== 'sent' && need.status !== 'approved') || need.order_id) fail(list, 'already_decided')")
    // الكميون: نقلة مقرّرة، والطلب يتربط بيها ← الشاف يشوف «في الطريق»
    const truck = body('tacheTruckAction')
    expect(truck).toContain(".from('site_transports')")
    expect(truck).toContain("status: 'approved'")
    expect(truck).toContain("update({ transport_id: transport!.id })")
    // T5 «وصلت»: استلام الباقي من الطلبية
    const arrived = body('tacheNeedArrivedAction')
    expect(arrived).toContain("rpc('record_site_delivery'")
    expect(arrived).toContain('arrived_at: new Date().toISOString(), arrived_by: session.userId')
  })

  it('أحسن عرض: الأرخص للكمّية الكلّ مع النقل، والمرجع يتقارن بيه برك', () => {
    const offers = [
      { key: 'a', unitPrice: 30, transport: 0, reference: false },
      { key: 'b', unitPrice: 28, transport: 50, reference: false },
      { key: 'ref', unitPrice: 20, transport: 0, reference: true },
    ]
    expect(offerTotal(offers[0]!, 10)).toBe(300)
    expect(offerTotal(offers[1]!, 10)).toBe(330)
    expect(bestOffer(offers, 10)?.key).toBe('a')
    expect(bestOffer(offers, 100)?.key).toBe('b')
    expect(bestOffer([offers[2]!], 10)).toBeNull()
  })

  it('أزرار الموادّ: سمنت · رمل · قرافيي · حديد · آجر، كلّ وحدة بوحداتها', () => {
    expect(QUICK_MATERIALS.map((m) => m.key)).toEqual(['ciment', 'sable', 'gravier', 'fer', 'brique', 'autre'])
    expect(unitAllowed('ciment', 'SAC')).toBe(true)
    expect(unitAllowed('ciment', 'M3')).toBe(false)
    for (const m of QUICK_MATERIALS) expect(EQUIPE.ar.t5.materials[m.key]).toBeTruthy()
  })

  it('T1 ← T2 / T6: نفس الخام، بلا إعادة رفع', () => {
    const upload = body('tachePhotoUploadAction')
    expect(upload).toContain("storeUpload('site', file)")
    expect(upload).toContain('in_story: false')
    expect(upload).toContain('await notifyStoryMedia(site.id, session.userId)')
    // T2 يقرا الخام متاع الورشة، T6 يختار من تصاور الورشة
    const inbox = QUERIES.slice(QUERIES.indexOf('export async function storyInbox'))
    expect(inbox).toContain(".from('site_media')")
    expect(inbox).toContain(".is('discarded_at', null)")
    const weekly = QUERIES.slice(QUERIES.indexOf('export async function weeklyBoard'))
    expect(weekly).toContain(".eq('kind', 'photo')")
    // التقرير ياخو معرّفات تصاور هذي الورشة برك
    const send = body('tacheWeeklySendAction')
    expect(send).toContain(".in('id', ids).eq('project_id', site!.id).eq('kind', 'photo').is('discarded_at', null)")
    expect(send).toContain('if (ids.length > WEEKLY_MEDIA_MAX)')
  })

  it('T6: المراحل من القاعدة (بلا عدد مكتوب)، ويبان للحريف كي يتصادق عليه برك', () => {
    const page = read('app/[locale]/tache/rapport/page.tsx')
    expect(page).toContain('getPhases()')
    expect(page).toContain('phases.length')
    expect(page).not.toMatch(/\b20\b/)
    expect(body('tacheWeeklySendAction')).toContain('const phases = await getPhases()')
    expect(QUERIES).toContain(".eq('status', 'validated')")
    const lib = read('lib/client-site.ts')
    expect(lib).toContain(".from('site_weekly_reports').select('id').eq('project_id', projectId).eq('status', 'validated').contains('media_ids', [mediaId])")
    const client = read('app/[locale]/citoyen/(espace)/chantier/page.tsx')
    expect(client).toContain('<WeeklyClient reports={weekly} phases={phases} locale={locale} />')
    expect(read('components/tache/WeeklyClient.tsx')).not.toMatch(/<form|@\/lib\/actions/)
  })

  it('الجمعة: الإثنين … الجمعة ← نفس الأسبوع؛ السبت والأحد ← اللي فاتت', () => {
    expect(fridayOf('2026-12-07')).toBe('2026-12-11') // إثنين
    expect(fridayOf('2026-12-11')).toBe('2026-12-11') // جمعة
    expect(fridayOf('2026-12-12')).toBe('2026-12-11') // سبت
    expect(fridayOf('2026-12-13')).toBe('2026-12-11') // أحد
  })

  it('نتيجة الزيارة تقدّم المرحلة برك', () => {
    expect(forwardStage(PIPELINE, 'new', VISIT_STAGE.interested)).toBe('agreed')
    expect(forwardStage(PIPELINE, 'review', VISIT_STAGE.second_meeting)).toBeNull()
    expect(forwardStage(PIPELINE, 'postponed', VISIT_STAGE.signed_up)).toBe('review')
    expect(forwardStage(PIPELINE, 'refused', VISIT_STAGE.interested)).toBeNull()
  })
})

describe('الشاشات', () => {
  const screens = TACHE_KEYS.map((k) => [k, read(`app/[locale]/tache/${k}/page.tsx`)] as const)

  it('كلّ شاشة تبدا بمهمّتها، بلا loading.tsx، وبلا زرّ «رجوع» ثاني', () => {
    for (const [key, src] of screens) {
      if (key === 'rapport') expect(src).toContain('await requireRapport(locale)')
      else expect(src, key).toContain(`await requireTask(locale, '${key}')`)
      expect(src, key).not.toMatch(/t\.common\.back|رجوع/)
    }
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
    expect(walk('app/[locale]/tache').some((f) => f.endsWith('loading.tsx'))).toBe(false)
    expect(read('app/[locale]/tache/layout.tsx')).toContain('<BackArrow')
  })

  it('كلّ مبلغ بالحروف تحتو (Amount ← AmountWords)، والجداول بـui-th / ui-td', () => {
    expect(read('components/tache/Parts.tsx')).toContain('<AmountWords amount={n} locale={locale} />')
    for (const key of ['khlas', 'achats', 'devis', 'commercial'] as const) {
      const src = read(`app/[locale]/tache/${key}/page.tsx`)
      expect(src, key).toContain('<Amount ')
      expect(src, key).not.toMatch(/formatMoney\([^)]*\)\}?\s*<\/(td|span|p)>/)
    }
    for (const key of ['khlas', 'besoins', 'achats', 'devis'] as const) {
      const src = read(`app/[locale]/tache/${key}/page.tsx`)
      expect(src, key).toContain('className="ui-th"')
      expect(src, key).toContain('className="ui-td')
    }
  })

  it('الكلام في ملفّو وحدو، باللغتين وبنفس المفاتيح', () => {
    const keys = (o: unknown, prefix = ''): string[] =>
      o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => keys(v, `${prefix}${k}.`)) : [prefix]
    expect(keys(EQUIPE.fr).sort()).toEqual(keys(EQUIPE.ar).sort())
    expect(existsSync('lib/i18n/esp-equipe.ts')).toBe(true)
    // ما يتزادش لـar.ts ولا fr.ts
    expect(read('lib/i18n/ar.ts')).not.toContain('esp-equipe')
  })
})
