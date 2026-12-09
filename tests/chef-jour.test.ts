import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { ROLE_MATRIX } from '@/lib/rbac'
import { ADVANCE_METHODS, NEED_STATUSES, accessOf, cleanWorkerName, floatState, knownWorkers, workerKey } from '@/lib/sites'

/**
 * نهار رئيس المشروع — صاحب المشروع، 24/11/2026 (كلام منطوق):
 *   «نعطيوه رئيس المشروع فلوس يدفعهم يوميا … نحبوا ديتاي للمصروف: خلص خدام كذا، شو اسمه الخدام اللي خذا
 *   فلوس … يكتب الاسم بيدو … يطلب نقلة وتسجيل مصروف … يعمل كوموند نتاع سلع، يخرجوا له اسامي لي كونتوار
 *   باش يبعث البزوان نتاعو، يبعث البزوان والادريس، ويصادق عليها المدير.»
 *   ثمّ: «كمّل الأمر كلّه وخلّي له تجربة سهلة، حاجة معمّرة … ما ياخذش برشا وقت … لمّا باش يخدم على
 *   الأبليكاسيون مش هاذيك خدمته … واليوتيليزاسيون تكون سهلة برشا».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270103093000_chef_jour.sql')
const ACTIONS = read('lib/actions/sites.ts')
const MONEY = read('lib/actions/site-money.ts')
const STEP = read('components/SiteDay.tsx')
const REPORT = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')
const body = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('الخدّامة بأسمائهم: يُكتب الاسم مرّة، ثمّ ضغطة', () => {
  it('الاسم كما يُحفظ وكما يُقارَن', () => {
    expect(cleanWorkerName('  محمّد   بن  علي ')).toBe('محمّد بن علي')
    expect(workerKey('Ali  BEN Salah')).toBe(workerKey('ali ben salah'))
    expect(cleanWorkerName('x'.repeat(200))).toHaveLength(80)
  })

  it('خدّامة الحضيرة: لكلّ اسم آخر صنعة وآخر أجر (السطور الأحدث أوّلاً)', () => {
    const lines = [
      { payee: 'علي', labor_category_id: 'macon', unit: 'jour', quantity: 1, unit_amount: 85 },
      { payee: 'صالح', labor_category_id: 'manoeuvre', unit: 'jour', quantity: 1, unit_amount: 50 },
      { payee: ' علي ', labor_category_id: 'manoeuvre', unit: 'jour', quantity: 1, unit_amount: 47.5 },
      { payee: null, labor_category_id: 'macon', unit: 'jour', quantity: 3, unit_amount: 80 },
      { payee: 'x', labor_category_id: 'macon', unit: 'jour', quantity: 1, unit_amount: 80 },
    ]
    expect(knownWorkers(lines)).toEqual([
      { name: 'علي', labor_category_id: 'macon', unit: 'jour', unit_amount: 85 },
      { name: 'صالح', labor_category_id: 'manoeuvre', unit: 'jour', unit_amount: 50 },
    ])
  })

  it('العملية: الاسم لا يتكرّر في اليوم، وما لم يُكتب يُعمَّر من آخر مرّة أو من تعريفة الصنعة', () => {
    const add = body(ACTIONS, 'addReportWorkerAction')
    expect(add).toContain("await costsGate(session, locale, projectId, date, 'equipe')")
    expect(add).toContain("if (todays.some((c) => c.kind === 'labor' && c.payee && workerKey(c.payee) === workerKey(name))) redirect(withFlash(page, 'err', 'worker_twice'))")
    expect(add).toContain("const tradeId = str(form, 'labor_category_id') || before?.labor_category_id || ''")
    // الأجرة: متاع قائمة الحضيرة كان موجودة (30/11/2026)، وإلّا تعريفة الصنعة
    expect(add).toContain('before && before.unit_amount > 0 ? before.unit_amount : trade.amount')
    expect(add).toContain('payee: worker.name,')
    expect(add).toContain('worker_id: worker.id,')
    // «كيما آخر نهار»: من كُتب اليوم لا يتكرّر، ويوم واحد لكلّ خدّام
    const copy = body(ACTIONS, 'copyLastCrewAction')
    expect(copy).toContain('if (name.length < 2 || !trade || have.has(workerKey(name))) continue')
    expect(copy).toContain("quantity: trade.unit === 'jour' ? 1 : line.quantity,")
  })

  it('الشاشة: «كيما آخر نهار»، ضغطة على اسمٍ معروف، ونموذج خدّام جديد معمَّر', () => {
    for (const piece of ['<form action={copyLastCrewAction}>', 'id="crew-known"', '<input type="hidden" name="worker_name" value={w.name} />', '<WorkerAdd', '<AmountWords amount={l.amount} locale={locale} />']) expect(STEP, piece).toContain(piece)
    expect(REPORT).toContain("<WorkersStep lines={laborLines} labor={labor} known={known} last={lastCrew}")
    // النموذج القديم (عدد لكلّ اختصاص) خرج
    expect(REPORT).not.toContain('name={`qty_${c.id}`}')
    expect(ACTIONS).not.toContain('export async function saveReportCrewAction')
    const client = read('components/WorkerAdd.tsx')
    expect(client.startsWith("'use client'")).toBe(true)
    expect(client).toContain('name="worker_name" required minLength={2} maxLength={80} list="worker-names"')
  })

  it('القاعدة: المستفيد على السطر، سطر لكلّ خدّام، والاسم يدخل دفتر المصاريف', () => {
    expect(SQL).toContain('add column if not exists payee text check (payee is null or char_length(trim(payee)) between 2 and 80);')
    expect(SQL).toContain('drop index if exists site_report_costs_labor_idx;')
    expect(SQL).toContain('project_id, work_category_id, kind, label, amount, vat_rate, expense_date, source, payee, created_by')
    expect(SQL).toContain('rep.project_id, rep.work_category_id, c.kind, c.label, c.amount, c.vat_rate, rep.report_date, rep.ref, c.payee, p_actor')
  })

  it('«يطلب نقلة وتسجيل مصروف»: لمن دُفع على المصروف الآخر، واقتراح ما كُتب من قبل', () => {
    expect(body(ACTIONS, 'addReportCostAction')).toContain('payee: payee || null,')
    expect(REPORT).toContain('name="payee" minLength={2} maxLength={80} list="cost-payees"')
    expect(REPORT).toContain('name="label" required minLength={2} maxLength={160} list="cost-labels"')
  })
})

describe('طلب السلعة: رئيس المشروع يبعث، ومن يصادق على الشراءات يقرّر', () => {
  it('الصلاحية للشخص، وفي قالب رئيس المشروع', () => {
    expect(ROLE_MATRIX.chef_projet).toContain('sites.supply')
    expect(ROLE_MATRIX.chef_chantier).not.toContain('sites.supply')
    expect(accessOf(new Set(['sites.work', 'sites.supply']), 'chef_projet')?.supply).toBe(true)
    expect(accessOf(new Set(['sites.work']), 'chef_projet')?.supply).toBe(false)
  })

  it('البعث يمرّ بباب الحضيرة؛ المزوّد من القائمة أو لا أحد', () => {
    const send = body(ACTIONS, 'sendSiteNeedAction')
    expect(send).toContain("await requireStaff(locale, 'sites.supply')")
    expect(send).toContain('await gate(session, locale, projectId)')
    expect(send).toContain("if (!suppliers.some((s) => s.id === supplierId)) redirect(withFlash(page, 'err', 'not_found'))")
    expect([...NEED_STATUSES]).toEqual(['sent', 'approved', 'refused'])
  })

  it('القرار: مرّة واحدة، والرفض بسبب — في العملية وفي القاعدة', () => {
    const decide = body(MONEY, 'decideSiteNeedAction')
    // القرار في طلب سلعة الحضيرة صار صلاحية وحدها (تفصيل الشراءات، 24/11/2026)
    expect(decide).toContain("await requireStaff(locale, 'purchases.needs')")
    expect(decide).toContain("if (to === 'refused' && note.length < 3) redirect(back('err', 'reason_required'))")
    expect(decide).toContain(".eq('status', 'sent')")
    expect(SQL).toContain("check ((status = 'sent') = (decided_at is null)),")
    expect(SQL).toContain("check (status <> 'refused' or char_length(trim(coalesce(decision_note, ''))) >= 3)")
    expect(SQL).toContain('alter table site_needs enable row level security;')
  })

  it('الإشعار: الطلب لمن يصادق، والقرار لصاحبه', () => {
    expect(SQL).toContain("perform notify_staff('purchases.validate', 'staff.site_need', jsonb_build_object('ref', new.ref), '/admin/achats#besoins');")
    expect(SQL).toContain("values (new.requested_by, 'site_need_decided', jsonb_build_object('ref', new.ref, 'status', new.status), '/admin/chantiers/' || new.project_id);")
    for (const dict of [ar, fr]) for (const key of ['staff.site_need', 'site_need_approved', 'site_need_refused']) expect((dict.notify.kinds as Record<string, string>)[key], key).toBeTruthy()
  })

  it('«اطلب سلعة» شاشة وحدها، وفلاشها يرجّع للحضيرة', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/besoin/page.tsx')
    expect(page).toContain("const session = await requireStaff(locale, 'sites.supply')")
    expect(page).toContain('const access = await getSiteAccess(session, id)')
    // «عاود اطلب» يعمّر من طلبات هذه الحضيرة وحدها
    expect(page).toContain('needs.find((x) => x.id === sp.again)')
    expect(parentOf('/ar/admin/chantiers/abc/besoin')).toBe('/ar/admin/chantiers/abc')
  })
})

describe('العهدة: ما سُلّم له، ما صرفه، وما بقي عنده', () => {
  it('الحساب بالملّيم، والمسودّة تنقص من الباقي من أوّل ما تتكتب (30/11)', () => {
    expect(floatState([500, 300], [120.5, 79.5], [40])).toEqual({ given: 800, returned: 0, spent: 200, pending: 40, left: 560 })
    expect(floatState([0.1, 0.2], [0.3], [])).toEqual({ given: 0.3, returned: 0, spent: 0.3, pending: 0, left: 0 })
    // صرف أكثر ممّا سُلّم له: السالب يُعرض كما هو
    expect(floatState([100], [130], []).left).toBe(-30)
    expect(floatState([], [], [])).toEqual({ given: 0, returned: 0, spent: 0, pending: 0, left: 0 })
  })

  it('يسجّلها من يسجّل المصاريف، لعضوٍ في فريق الحضيرة، ولا تُمحى (تُلغى بسبب)', () => {
    const give = body(MONEY, 'addSiteAdvanceAction')
    // التسليم صلاحية، والإلغاء مع إلغاء كلّ سطر مال (تفصيل المال، 24/11/2026)
    expect(give).toContain("await requireStaff(locale, 'expenses.advance')")
    expect(body(MONEY, 'cancelSiteAdvanceAction')).toContain("await requireStaff(locale, 'expenses.cancel')")
    expect(give).toContain("sb().from('project_members').select('user_id').eq('project_id', projectId).eq('user_id', userId).maybeSingle()")
    expect(give).toContain("if (!DATE.test(givenOn) || givenOn > todayIso()) redirect(back('err', 'date_bad'))")
    expect(body(MONEY, 'cancelSiteAdvanceAction')).toContain("if (reason.length < 3) redirect(back('err', 'reason_required'))")
    expect(SQL).toContain('create trigger site_advances_guard_trg before update or delete on site_advances\n  for each row execute function money_guard();')
    expect(SQL).toContain('alter table site_advances enable row level security;')
    expect([...ADVANCE_METHODS]).toEqual(['especes', 'virement', 'cheque'])
  })

  it('كلّ مبلغ تحته حروفه', () => {
    expect(STEP.split('<AmountWords amount=').length - 1).toBeGreaterThanOrEqual(6)
  })
})

describe('النصوص: نفس المفاتيح باللغتين، ولا رقم مخترَع', () => {
  it('الفرنسية كاملة', () => {
    expect(Object.keys(fr.chantier.needs).sort()).toEqual(Object.keys(ar.chantier.needs).sort())
    expect(Object.keys(fr.chantier.float).sort()).toEqual(Object.keys(ar.chantier.float).sort())
    for (const key of ['crewLast', 'crewKnown', 'crewKnownHint', 'noWorkers', 'workerNew', 'workerName', 'workerTrade', 'workerDays', 'workerAdd', 'payee', 'payeeHint'] as const) {
      expect(ar.chantier[key].length, key).toBeGreaterThan(1)
      expect(fr.chantier[key].length, key).toBeGreaterThan(1)
    }
    for (const code of ['worker_name', 'worker_twice', 'worker_trade', 'crew_none', 'payee_short', 'need_required', 'need_decided'] as const) expect(ar.err[code] && fr.err[code], code).toBeTruthy()
    for (const code of ['worker_added', 'crew_copied', 'crew_already', 'need_sent', 'need_approved', 'need_refused', 'advance_given'] as const) expect(ar.msg[code] && fr.msg[code], code).toBeTruthy()
  })

  it('لا رقم في نصوص الخدّامة والسلعة والعهدة', () => {
    for (const dict of [ar, fr]) expect(JSON.stringify([dict.chantier.needs, dict.chantier.float, dict.chantier.crewHint, dict.chantier.crewKnownHint])).not.toMatch(/\d/)
  })
})
