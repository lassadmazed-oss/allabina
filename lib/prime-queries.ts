import 'server-only'
import {
  PRIME_DEFAULTS,
  htFromTtc,
  isFirstYear,
  isPrimeCounter,
  itemKey,
  paymentLabel,
  pendingCorrections,
  serviceDays,
  statementLeftover,
  statementParts,
  tiersOf,
  type ItemShare,
  type PrimeCorrection,
  type PrimeCounter,
  type PrimeItem,
  type PrimeRule,
  type PreviousState,
  type PrimeSettings,
  type QuarterPerson,
} from '@/lib/prime'
import { started } from '@/lib/early-read'
import { sb } from '@/lib/supabase'

/** «قواعد البريم» — القواعد الكلّ (الماشية والمنحّية) والإعدادات (سطر واحد). القواعد قلال: نقراوهم الكلّ. */
export async function getPrimeBoard(): Promise<{ rules: PrimeRule[]; settings: PrimeSettings }> {
  const [r, s] = await Promise.all([
    sb()
      .from('prime_rules')
      .select('id, source, to_jar, role_ar, role_fr, unit_ar, unit_fr, note_ar, note_fr, rate_bp, tiers, amount_millimes, counter, active, sort')
      .order('sort')
      .order('created_at'),
    sb()
      .from('prime_settings')
      .select('margin_platform_bp, margin_construction_bp, ceiling_bp, charges_bp, jar_goal_millimes, jar_split, starts_on')
      .maybeSingle(),
  ])
  if (r.error) throw r.error
  const rules = (r.data ?? []).map(
    (x) =>
      ({
        ...x,
        rate_bp: x.rate_bp == null ? null : Number(x.rate_bp),
        amount_millimes: x.amount_millimes == null ? null : Number(x.amount_millimes),
        sort: Number(x.sort),
        tiers: tiersOf(x.tiers),
        counter: isPrimeCounter(x.counter) ? x.counter : null,
      }) as PrimeRule
  )
  const row = s.data
  const settings: PrimeSettings = row
    ? {
        margin_platform_bp: Number(row.margin_platform_bp),
        margin_construction_bp: Number(row.margin_construction_bp),
        ceiling_bp: Number(row.ceiling_bp),
        charges_bp: Number(row.charges_bp),
        jar_goal_millimes: Number(row.jar_goal_millimes),
        jar_split: row.jar_split === 'equal' ? 'equal' : 'days',
        starts_on: (row.starts_on as string | null) ?? PRIME_DEFAULTS.starts_on,
      }
    : PRIME_DEFAULTS
  return { rules, settings }
}

const millimes = (v: unknown): number => Math.round(Number(v ?? 0) * 1000)
/** تونس UTC+1 طول العام: حدود النهار بالوقت المحلّي */
const dayStart = (day: string) => `${day}T00:00:00+01:00`
const dayEnd = (day: string) => `${day}T23:59:59.999+01:00`

export type PrimePositionRole = { id: string; title_ar: string; title_fr: string | null; prime_role: string | null; active: boolean }

/** سطر يدوي (القطعة 2): وحدات من قاعدة «يدوي» لموظّف في ثلاثي، بالسبب */
export type PrimeLineRow = {
  id: string
  staffId: string
  staffName: string
  ruleId: string
  quantity: number
  note: string
  project: { id: string; ref: string; name: string } | null
  createdAt: string
  createdBy: string | null
}

export type PrimeQuarterData = {
  people: (QuarterPerson & { staffId: string; userId: string | null })[]
  totals: { platform_new: number; platform_renewal: number; construction: number }
  /** ناس عندهم فلوس ولّا نشاط في الثلاثي، أمّا ما عندهمش ملفّ موظّف */
  withoutFile: { id: string; name: string }[]
  positions: PrimePositionRole[]
  /** السطور اليدوية الماشية في الثلاثي (المنحّية لا) */
  lines: PrimeLineRow[]
  /** القطعة 3ب: كلّ فاتورة باك ودفعة حريف تحسبت، بشكون خذا منها */
  items: PrimeItem[]
}

/**
 * العدّاد (القطعة 1): يقرا من القاعدة اللي صار في الشبّاك [from, to] ويرجّع لكلّ موظّف فلوسو ونشاطو.
 *  · الباكات: الفواتير «خالصة» (الملغاة لا) HT، للعون المسؤول على الشركة في «الشركاء المحتملون» (owner_id)؛
 *    «العام الأوّل» كي تتخلّص قبل 12 شهر من أوّل فاتورة خالصة متاع الشركة، وإلّا «تجديد»؛
 *  · البناء: دفعات الحريف (موش الملغاة) HT بالـTVA متاع العقد، لأعضاء المشروع واللي «جابو» (مرّة وحدة للواحد)، وتتقسم
 *    على اللي عندهم نفس الدور فيه؛
 *  · الزيارات: «زيارة» «تلاقينا»، شركة وحدة مرّة في الثلاثي؛ القصص: المقبولة؛ الرابور الأسبوعي: المأكّد.
 *  · اليدوي: السطور اللي زادها المدير للثلاثي هذا (`quarter`)، والمنحّية لا.
 * الدور: «دور البريم» متاع المنصب في آخر نهار من الشبّاك. الفريق صغير: نقراو ونربطو في الشفرة.
 */
export async function getPrimeQuarter(
  from: string,
  to: string,
  quarter: string,
  /** speed (11/12/2026): `withoutFile: false` skips the last read (their names), for callers that never show the list */
  opts: { withoutFile?: boolean } = {},
): Promise<PrimeQuarterData> {
  const [files, asg, pos, inv, pays, visits, stories, weeks, manual] = await Promise.all([
    sb().from('staff_files').select('id, user_id, full_name, status, left_on').limit(1000),
    sb().from('staff_assignments').select('staff_id, position_id, starts_on, ends_on').lte('starts_on', to).limit(5000),
    sb().from('staff_positions').select('id, title_ar, title_fr, prime_role, active').order('title_ar').limit(500),
    sb().from('pack_invoices').select('id, ref, supplier_id, amount_ht, paid_on').eq('status', 'paid').gte('paid_on', from).lte('paid_on', to).limit(5000),
    sb().from('client_payments').select('id, project_id, amount, paid_on').is('cancelled_at', null).gte('paid_on', from).lte('paid_on', to).limit(5000),
    sb()
      .from('partner_prospect_contacts')
      .select('prospect_id, created_by')
      .eq('kind', 'visit')
      .eq('outcome', 'reached')
      .gte('created_at', dayStart(from))
      .lte('created_at', dayEnd(to))
      .limit(10000),
    sb().from('partner_prospect_stories').select('agent_id').eq('status', 'approved').gte('reviewed_at', dayStart(from)).lte('reviewed_at', dayEnd(to)).limit(5000),
    sb().from('site_weekly_reports').select('sent_by').eq('status', 'validated').gte('decided_at', dayStart(from)).lte('decided_at', dayEnd(to)).limit(5000),
    sb()
      .from('prime_lines')
      .select('id, staff_id, rule_id, quantity, note, project_id, created_at, created_by, project:projects(id, ref, name), author:users!prime_lines_created_by_fkey(full_name)')
      .eq('quarter', quarter)
      .is('removed_at', null)
      .order('created_at', { ascending: false })
      .limit(2000),
  ])
  for (const r of [files, asg, pos, inv, pays, visits, stories, weeks, manual]) if (r.error) throw r.error

  // الباكات: أوّل فاتورة خالصة لكلّ شركة، والعون المسؤول عليها
  const invoices = (inv.data ?? []).map((r) => ({ id: r.id as string, ref: (r.ref as string | null) ?? '', supplier: r.supplier_id as string, ht: millimes(r.amount_ht), paidOn: r.paid_on as string }))
  const suppliers = [...new Set(invoices.map((r) => r.supplier))]
  const payments = (pays.data ?? []).map((r) => ({ id: r.id as string, project: r.project_id as string, ttc: millimes(r.amount), paidOn: r.paid_on as string }))
  const projectIds = [...new Set(payments.map((p) => p.project))]
  // speed (11/12/2026): the packs' second reads (by the invoices' companies) and the construction's (by the payments'
  // projects) need only the first wave, so they go together (before: one wave after the other). Same reads, and the
  // errors are checked in the same order as before.
  const [[firsts, owners], [projects, members]] = await Promise.all([
    suppliers.length
      ? Promise.all([
          sb().from('pack_invoices').select('supplier_id, paid_on').eq('status', 'paid').in('supplier_id', suppliers).order('paid_on').limit(10000),
          sb().from('partner_prospects').select('supplier_id, owner_id, updated_at').in('supplier_id', suppliers).not('owner_id', 'is', null).order('updated_at').limit(5000),
        ])
      : [{ data: [], error: null }, { data: [], error: null }],
    projectIds.length
      ? Promise.all([
          sb().from('projects').select('id, ref, contract_vat_rate, brought_by_staff').in('id', projectIds).is('deleted_at', null).limit(5000),
          sb().from('project_members').select('project_id, user_id').in('project_id', projectIds).limit(10000),
        ])
      : [{ data: [], error: null }, { data: [], error: null }],
  ])
  if (firsts.error) throw firsts.error
  if (owners.error) throw owners.error
  const firstPaid = new Map<string, string>()
  for (const r of firsts.data ?? []) if (!firstPaid.has(r.supplier_id as string)) firstPaid.set(r.supplier_id as string, r.paid_on as string)
  const ownerOf = new Map<string, string>()
  for (const r of owners.data ?? []) ownerOf.set(r.supplier_id as string, r.owner_id as string) // الأحدث يغلب

  // البناء: TVA المشروع وأعضاؤه (مقروّين فوق، مع الباكات)
  if (projects.error) throw projects.error
  if (members.error) throw members.error
  const vatOf = new Map((projects.data ?? []).map((p) => [p.id as string, Number(p.contract_vat_rate ?? 19)]))
  const bringerOf = new Map((projects.data ?? []).map((p) => [p.id as string, (p.brought_by_staff as string | null) ?? null]))
  const refOf = new Map((projects.data ?? []).map((p) => [p.id as string, (p.ref as string | null) ?? '']))
  const projectHt = new Map<string, number>()
  for (const p of payments) if (vatOf.has(p.project)) projectHt.set(p.project, (projectHt.get(p.project) ?? 0) + htFromTtc(p.ttc, vatOf.get(p.project) ?? 19))

  // الناس: ملفّ موظّف، دورو في آخر الشبّاك، وأيّام خدمتو
  const positions = (pos.data ?? []) as PrimePositionRole[]
  const roleOfPosition = new Map(positions.map((p) => [p.id, (p.prime_role ?? '').trim() || null]))
  const periods = new Map<string, { position_id: string; starts_on: string; ends_on: string | null }[]>()
  for (const a of asg.data ?? []) {
    const list = periods.get(a.staff_id as string) ?? []
    list.push({ position_id: a.position_id as string, starts_on: a.starts_on as string, ends_on: (a.ends_on as string | null) ?? null })
    periods.set(a.staff_id as string, list)
  }
  const byUser = new Map<string, number>()
  const byStaff = new Map<string, number>()
  const people: PrimeQuarterData['people'] = []
  for (const f of files.data ?? []) {
    const list = (periods.get(f.id as string) ?? []).map((p) => ({ ...p, ends_on: p.ends_on ?? ((f.left_on as string | null) || null) }))
    const days = serviceDays(list, from, to)
    if (days <= 0) continue
    const at = list.filter((p) => p.starts_on <= to).sort((x, y) => (x.starts_on < y.starts_on ? 1 : -1))[0]
    const userId = (f.user_id as string | null) ?? null
    if (userId) byUser.set(userId, people.length)
    byStaff.set(f.id as string, people.length)
    people.push({ id: f.id as string, staffId: f.id as string, userId, name: f.full_name as string, role: at ? (roleOfPosition.get(at.position_id) ?? null) : null, days, money: {}, counts: {} })
  }

  const totals = { platform_new: 0, platform_renewal: 0, construction: 0 }
  const orphans = new Set<string>()
  const credit = (userId: string | null | undefined, apply: (p: QuarterPerson) => void) => {
    if (!userId) return
    const i = byUser.get(userId)
    if (i === undefined) orphans.add(userId)
    else apply(people[i])
  }
  const add = (p: QuarterPerson, k: keyof typeof totals, v: number) => (p.money[k] = (p.money[k] ?? 0) + v)
  const bump = (p: QuarterPerson, k: PrimeCounter, n = 1) => (p.counts[k] = (p.counts[k] ?? 0) + n)

  // القطعة 3ب: كلّ فاتورة ودفعة بشكون خذا منها، باش كي تتلغى ولّا تجي متأخّرة بعد التسكير نعرفو نصحّحو
  const items: PrimeItem[] = []
  const taker = (i: number, ht: number) => ({ staffId: people[i].staffId, role: people[i].role, ht })
  for (const i of invoices) {
    const first = firstPaid.get(i.supplier) ?? i.paidOn
    const k = isFirstYear(i.paidOn, first) ? 'platform_new' : 'platform_renewal'
    totals[k] += i.ht
    const owner = ownerOf.get(i.supplier)
    const oi = owner ? byUser.get(owner) : undefined
    credit(owner, (p) => add(p, k, i.ht))
    const takers = oi !== undefined ? [taker(oi, i.ht)] : []
    items.push({ kind: 'pack_invoice', id: i.id, label: i.ref, source: k, ht: i.ht, takers })
  }

  const membersOf = new Map<string, string[]>()
  for (const m of members.data ?? []) membersOf.set(m.project_id as string, [...(membersOf.get(m.project_id as string) ?? []), m.user_id as string])
  const takersOf = new Map<string, number[]>()
  for (const [project, ht] of projectHt) {
    totals.construction += ht
    // اللي ياخذو على المشروع: أعضاؤه واللي «جابو»، كلّ واحد مرّة؛ اللي ما عندوش ملفّ موظّف يتسجّل باش يبان
    const takers = new Set<number>()
    for (const u of membersOf.get(project) ?? []) {
      const i = byUser.get(u)
      if (i === undefined) orphans.add(u)
      else takers.add(i)
    }
    const bringer = bringerOf.get(project)
    const b = bringer ? byStaff.get(bringer) : undefined
    if (b !== undefined) takers.add(b)
    const list = [...takers]
    takersOf.set(project, list)
    for (const i of list) {
      const same = list.filter((x) => people[x].role === people[i].role).length || 1
      add(people[i], 'construction', Math.round(ht / same))
    }
  }
  // كلّ دفعة وحدها، بنفس القسمة على اللي عندهم نفس الدور
  for (const pay of payments) {
    if (!vatOf.has(pay.project)) continue
    const ht = htFromTtc(pay.ttc, vatOf.get(pay.project) ?? 19)
    const list = takersOf.get(pay.project) ?? []
    const takers = list.map((i) => taker(i, Math.round(ht / (list.filter((x) => people[x].role === people[i].role).length || 1))))
    items.push({ kind: 'client_payment', id: pay.id, label: paymentLabel(refOf.get(pay.project) ?? '', pay.paidOn), source: 'construction', ht, takers })
  }

  const seen = new Set<string>()
  for (const v of visits.data ?? []) {
    const key = `${v.created_by}|${v.prospect_id}`
    if (!v.created_by || seen.has(key)) continue
    seen.add(key)
    credit(v.created_by as string, (p) => bump(p, 'prospect_visit'))
  }
  for (const s of stories.data ?? []) credit(s.agent_id as string, (p) => bump(p, 'story_approved'))
  for (const w of weeks.data ?? []) credit(w.sent_by as string, (p) => bump(p, 'weekly_report'))

  // اليدوي: وحدات كلّ قاعدة، لكلّ موظّف (اللي ما خدمش في الثلاثي ما يتحسبلوش، والسطر يبان)
  const nameOf = new Map((files.data ?? []).map((f) => [f.id as string, f.full_name as string]))
  const lines: PrimeLineRow[] = []
  for (const r of manual.data ?? []) {
    const staffId = r.staff_id as string
    const ruleId = r.rule_id as string
    const quantity = Number(r.quantity)
    const i = byStaff.get(staffId)
    if (i !== undefined) {
      const m = (people[i].manual ??= {})
      m[ruleId] = (m[ruleId] ?? 0) + quantity
    }
    const pr = r.project as unknown as { id: string; ref: string; name: string } | null
    const au = r.author as unknown as { full_name: string | null } | null
    lines.push({
      id: r.id as string,
      staffId,
      staffName: nameOf.get(staffId) ?? '—',
      ruleId,
      quantity,
      note: r.note as string,
      project: pr ? { id: pr.id, ref: pr.ref, name: pr.name } : null,
      createdAt: r.created_at as string,
      createdBy: au?.full_name ?? null,
    })
  }

  let withoutFile: { id: string; name: string }[] = []
  if (orphans.size && opts.withoutFile !== false) {
    const { data } = await sb().from('users').select('id, full_name').in('id', [...orphans]).limit(500)
    withoutFile = (data ?? []).map((u) => ({ id: u.id as string, name: (u.full_name as string | null) ?? '—' }))
  }
  return { people, totals, withoutFile, positions, lines, items }
}

/** المشاريع اللي ينجم السطر اليدوي يتربط بيها (اختياري): الموجودة، الأحدث أوّلاً */
export async function getPrimeLineProjects(): Promise<{ id: string; ref: string; name: string }[]> {
  const { data, error } = await sb().from('projects').select('id, ref, name').is('deleted_at', null).order('created_at', { ascending: false }).limit(300)
  if (error) throw error
  return (data ?? []) as { id: string; ref: string; name: string }[]
}

// ── القطعة 3أ: الكشف ───────────────────────────────────────────

export type StatementLine = { ruleId: string; unitAr: string | null; unitFr: string | null; source: string; base: number; amount: number }
export type StatementAdjustment = { id: string; amount: number; note: string; createdAt: string; createdBy: string | null }
export type StatementPaid = { on: string; method: string; ref: string | null; amount: number; by: string | null }
export type StatementRow = {
  id: string
  staffId: string
  name: string
  role: string | null
  days: number
  lines: StatementLine[]
  prime: number
  jar: number
  adjustments: StatementAdjustment[]
  /** القطعة 3ب: تصحيحات على كشوف قديمة دخلت هنا، والباقي المرحّل من الكشف اللي قبل (≤ 0) */
  corrections: StatementCorrection[]
  debtIn: number
  /** عندو تصحيح أمّا ما خدمش في الثلاثي هذا */
  away: boolean
  paid: StatementPaid | null
}
export type StatementCorrection = { id: string; originQuarter: string; kind: string; label: string; reason: 'cancelled' | 'late'; amount: number }
export type PrimeStatement = {
  id: string
  quarter: string
  status: 'review' | 'approved'
  money: Record<string, number>
  collected: number
  jarOwn: number
  jarCarryIn: number
  /** القطعة 3ب: تصحيح الصندوق (مجموع سطور الصندوق في التصحيحات) */
  jarCorrection: number
  jarCorrections: StatementCorrection[]
  jarReleased: boolean
  jarCarryOut: number
  settings: Record<string, unknown>
  closedAt: string
  closedBy: string | null
  approvedAt: string | null
  approvedBy: string | null
  rows: StatementRow[]
}

const nameOfUser = (u: unknown): string | null => (u as { full_name: string | null } | null)?.full_name ?? null

/** الكشف متاع ثلاثي (null كي مازال ما تسكّرش): الأرقام المثبّتة، الزيادات والخصومات الماشية، والخلاص */
export async function getPrimeStatement(quarter: string): Promise<PrimeStatement | null> {
  const { data: st, error } = await sb()
    .from('prime_statements')
    .select(
      'id, quarter, status, money, collected_millimes, jar_own_millimes, jar_carry_in_millimes, jar_correction_millimes, jar_released, jar_carry_out_millimes, settings, closed_at, approved_at, closer:users!prime_statements_closed_by_fkey(full_name), approver:users!prime_statements_approved_by_fkey(full_name)'
    )
    .eq('quarter', quarter)
    .maybeSingle()
  if (error) throw error
  if (!st) return null
  // speed (11/12/2026): the corrections need only the statement's id, so they are read with its rows (before: after the
  // rows and their adjustments). Same reads; the errors are checked in the same order as before. Promise.resolve sends
  // the query once (a query builder sends a new request at each then).
  const corrRead = started(
    Promise.resolve(
      sb()
        .from('prime_corrections')
        .select('id, row_id, origin_quarter, kind, label, reason, amount_millimes')
        .eq('statement_id', st.id)
        .order('origin_quarter')
        .limit(5000),
    ),
  )
  const { data: rows, error: e2 } = await sb()
    .from('prime_statement_rows')
    .select('id, staff_id, full_name, role_ar, days, lines, prime_millimes, jar_millimes, debt_in_millimes, away, paid_on, paid_method, paid_ref, paid_amount_millimes, payer:users!prime_statement_rows_paid_by_fkey(full_name)')
    .eq('statement_id', st.id)
    .order('full_name')
    .limit(1000)
  if (e2) throw e2
  const ids = (rows ?? []).map((r) => r.id as string)
  const { data: adj, error: e3 } = ids.length
    ? await sb()
        .from('prime_adjustments')
        .select('id, row_id, amount_millimes, note, created_at, author:users!prime_adjustments_created_by_fkey(full_name)')
        .in('row_id', ids)
        .is('removed_at', null)
        .order('created_at')
        .limit(5000)
    : { data: [], error: null }
  if (e3) throw e3
  const { data: corr, error: e4 } = await corrRead
  if (e4) throw e4
  const corrOf = new Map<string, StatementCorrection[]>()
  const jarCorrections: StatementCorrection[] = []
  for (const c of corr ?? []) {
    const one: StatementCorrection = {
      id: c.id as string,
      originQuarter: c.origin_quarter as string,
      kind: c.kind as string,
      label: (c.label as string) ?? '',
      reason: c.reason === 'late' ? 'late' : 'cancelled',
      amount: Number(c.amount_millimes),
    }
    if (!c.row_id) jarCorrections.push(one)
    else corrOf.set(c.row_id as string, [...(corrOf.get(c.row_id as string) ?? []), one])
  }
  const byRow = new Map<string, StatementAdjustment[]>()
  for (const a of adj ?? []) {
    const list = byRow.get(a.row_id as string) ?? []
    list.push({ id: a.id as string, amount: Number(a.amount_millimes), note: a.note as string, createdAt: a.created_at as string, createdBy: nameOfUser(a.author) })
    byRow.set(a.row_id as string, list)
  }
  const num = (v: unknown) => Number(v ?? 0)
  const money: Record<string, number> = {}
  for (const [k, v] of Object.entries((st.money as Record<string, unknown> | null) ?? {})) money[k] = num(v)
  return {
    id: st.id as string,
    quarter: st.quarter as string,
    status: st.status === 'approved' ? 'approved' : 'review',
    money,
    collected: num(st.collected_millimes),
    jarOwn: num(st.jar_own_millimes),
    jarCarryIn: num(st.jar_carry_in_millimes),
    jarCorrection: num(st.jar_correction_millimes),
    jarCorrections,
    jarReleased: !!st.jar_released,
    jarCarryOut: num(st.jar_carry_out_millimes),
    settings: (st.settings as Record<string, unknown> | null) ?? {},
    closedAt: st.closed_at as string,
    closedBy: nameOfUser(st.closer),
    approvedAt: (st.approved_at as string | null) ?? null,
    approvedBy: nameOfUser(st.approver),
    rows: (rows ?? []).map((r) => ({
      id: r.id as string,
      staffId: r.staff_id as string,
      name: r.full_name as string,
      role: (r.role_ar as string | null) ?? null,
      days: num(r.days),
      lines: Array.isArray(r.lines)
        ? (r.lines as Record<string, unknown>[]).map((l) => ({
            ruleId: String(l.rule_id ?? ''),
            unitAr: (l.unit_ar as string | null) ?? null,
            unitFr: (l.unit_fr as string | null) ?? null,
            source: String(l.source ?? ''),
            base: num(l.base),
            amount: num(l.amount),
          }))
        : [],
      prime: num(r.prime_millimes),
      jar: num(r.jar_millimes),
      adjustments: byRow.get(r.id as string) ?? [],
      corrections: corrOf.get(r.id as string) ?? [],
      debtIn: num(r.debt_in_millimes),
      away: !!r.away,
      paid: r.paid_on
        ? { on: r.paid_on as string, method: r.paid_method as string, ref: (r.paid_ref as string | null) ?? null, amount: num(r.paid_amount_millimes), by: nameOfUser(r.payer) }
        : null,
    })),
  }
}

/** الصندوق المرحّل للثلاثي هذا: اللي ما تقسمش في كشف الثلاثي اللي قبلو (0 كي ما فمّاش كشف)، وحالة الكشف هذاك */
export async function getJarCarryIn(previousQuarter: string): Promise<{ closed: boolean; state: PreviousState; carry: number }> {
  const { data, error } = await sb().from('prime_statements').select('status, jar_carry_out_millimes').eq('quarter', previousQuarter).maybeSingle()
  if (error) throw error
  const state: PreviousState = !data ? 'none' : data.status === 'approved' ? 'approved' : 'review'
  return { closed: !!data, state, carry: data ? Number(data.jar_carry_out_millimes ?? 0) : 0 }
}

/** الباقي اللي يترحّل من كشف (خصم أكبر من البريم): لكلّ موظّف عندو باقي سالب */
export function debtsOf(st: PrimeStatement | null): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of st?.rows ?? []) {
    const left = statementLeftover(r.prime, r.jar, statementParts(r))
    if (left < 0 && !r.away) out.set(r.staffId, left)
  }
  return out
}

/** التصحيحات اللي تستنّى (بإسم الموظّف)، للثلاثي الماشي ولّا نهار التسكير */
export type PendingCorrection = PrimeCorrection & { staffName: string | null }

const IN_CHUNK = 200
async function validIds(table: 'pack_invoices' | 'client_payments', ids: string[]): Promise<Set<string>> {
  const ok = new Set<string>()
  for (let i = 0; i < ids.length; i += IN_CHUNK) {
    const part = ids.slice(i, i + IN_CHUNK)
    const q = table === 'pack_invoices' ? sb().from(table).select('id').in('id', part).eq('status', 'paid') : sb().from(table).select('id').in('id', part).is('cancelled_at', null)
    const { data, error } = await q
    if (error) throw error
    for (const r of data ?? []) ok.add(r.id as string)
  }
  return ok
}

/**
 * القطعة 3ب: التصحيحات اللي تستنّى على الكشوف المسكّرة قبل الثلاثي هذا (آخر أربعة، عام): الفواتير والدفعات اللي
 * تحسبت وتلغات من بعد (ولّا تفسخت)، واللي تسجّلت متأخّرة بنهار في ثلاثي مسكّر. الحساب في `pendingCorrections`.
 */
export async function getPendingCorrections(quarter: string, rules: readonly PrimeRule[]): Promise<PendingCorrection[]> {
  const { data: sts, error } = await sb().from('prime_statements').select('id, quarter, settings').lt('quarter', quarter).order('quarter', { ascending: false }).limit(4)
  if (error) throw error
  if (!sts?.length) return []
  const ids = sts.map((s) => s.id as string)
  const [rows, items, applied] = await Promise.all([
    sb().from('prime_statement_rows').select('statement_id, staff_id, full_name, role_ar, lines').in('statement_id', ids).limit(5000),
    sb().from('prime_statement_items').select('statement_id, kind, item_id, label, source, staff_id, ht_millimes, amount_millimes').in('statement_id', ids).limit(50000),
    sb().from('prime_corrections').select('origin_statement_id, kind, item_id, label, source, staff_id, ht_millimes, amount_millimes').in('origin_statement_id', ids).limit(20000),
  ])
  for (const r of [rows, items, applied]) if (r.error) throw r.error
  const share = (r: Record<string, unknown>): ItemShare => ({
    kind: r.kind === 'client_payment' ? 'client_payment' : 'pack_invoice',
    itemId: r.item_id as string,
    label: (r.label as string) ?? '',
    source: r.source as ItemShare['source'],
    staffId: (r.staff_id as string | null) ?? null,
    ht: Number(r.ht_millimes ?? 0),
    amount: Number(r.amount_millimes ?? 0),
  })
  const itemsOf = (id: string) => (items.data ?? []).filter((r) => r.statement_id === id).map(share)
  const appliedOf = (id: string) => (applied.data ?? []).filter((r) => r.origin_statement_id === id).map(share)

  // الملغاة: اللي تحسبت (ولّا دخلت تصحيح) وما عادش «خالصة» / ما عادش دفعة ماشية
  const all = [...(items.data ?? []), ...(applied.data ?? [])].map(share)
  const invIds = [...new Set(all.filter((x) => x.kind === 'pack_invoice').map((x) => x.itemId))]
  const payIds = [...new Set(all.filter((x) => x.kind === 'client_payment').map((x) => x.itemId))]
  const [okInv, okPay] = await Promise.all([validIds('pack_invoices', invIds), validIds('client_payments', payIds)])
  const cancelled = new Set<string>()
  for (const id of invIds) if (!okInv.has(id)) cancelled.add(itemKey('pack_invoice', id))
  for (const id of payIds) if (!okPay.has(id)) cancelled.add(itemKey('client_payment', id))

  const names = new Map<string, string>()
  for (const r of rows.data ?? []) names.set(r.staff_id as string, r.full_name as string)
  const out: PendingCorrection[] = []
  for (const st of sts) {
    const id = st.id as string
    const settings = (st.settings as Record<string, unknown> | null) ?? {}
    const from = typeof settings.from === 'string' ? settings.from : null
    const to = typeof settings.to === 'string' ? settings.to : null
    const frozen = itemsOf(id)
    const known = new Set(frozen.map((x) => itemKey(x.kind, x.itemId)))
    // المتأخّرة: خالصة / ماشية بنهار في الثلاثي هذاك، وما تحسبتش نهار التسكير — نعاودو العدّاد كان فمّا برك
    let late: PrimeItem[] = []
    if (from && to) {
      const [li, lp] = await Promise.all([
        sb().from('pack_invoices').select('id').eq('status', 'paid').gte('paid_on', from).lte('paid_on', to).limit(5000),
        sb().from('client_payments').select('id').is('cancelled_at', null).gte('paid_on', from).lte('paid_on', to).limit(5000),
      ])
      if (li.error) throw li.error
      if (lp.error) throw lp.error
      const newer = [...(li.data ?? []).map((r) => itemKey('pack_invoice', r.id as string)), ...(lp.data ?? []).map((r) => itemKey('client_payment', r.id as string))].filter((k) => !known.has(k))
      if (newer.length) {
        const wanted = new Set(newer)
        const recount = await getPrimeQuarter(from, to, st.quarter as string, { withoutFile: false })
        late = recount.items.filter((it) => wanted.has(itemKey(it.kind, it.id)))
        for (const p of recount.people) if (!names.has(p.staffId)) names.set(p.staffId, p.name)
      }
    }
    const frozenRows = (rows.data ?? [])
      .filter((r) => r.statement_id === id)
      .map((r) => ({
        staffId: r.staff_id as string,
        role: (r.role_ar as string | null) ?? null,
        lines: Array.isArray(r.lines) ? (r.lines as Record<string, unknown>[]).map((l) => ({ source: String(l.source ?? ''), base: Number(l.base ?? 0), amount: Number(l.amount ?? 0) })) : [],
      }))
    for (const c of pendingCorrections({ id, quarter: st.quarter as string, rows: frozenRows, items: frozen, applied: appliedOf(id) }, cancelled, late, rules)) {
      out.push({ ...c, staffName: c.staffId ? (names.get(c.staffId) ?? null) : null })
    }
  }
  return out
}

/** المدير العامّ (دور super_admin، حساب فريق ماشي): هو اللي يقبل الكشف */
export async function generalManagerIds(): Promise<string[]> {
  const { data, error } = await sb().from('user_roles').select('user_id, role:roles!inner(code), user:users!user_roles_user_id_fkey!inner(kind, status)').eq('role.code', 'super_admin').limit(50)
  if (error) return []
  return (data ?? [])
    .filter((r) => {
      const u = r.user as unknown as { kind: string; status: string } | null
      return u?.kind === 'staff' && u.status === 'active'
    })
    .map((r) => r.user_id as string)
}
