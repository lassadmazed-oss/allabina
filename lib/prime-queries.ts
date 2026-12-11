import 'server-only'
import {
  PRIME_DEFAULTS,
  htFromTtc,
  isFirstYear,
  isPrimeCounter,
  serviceDays,
  tiersOf,
  type PrimeCounter,
  type PrimeRule,
  type PrimeSettings,
  type QuarterPerson,
} from '@/lib/prime'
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

export type PrimeQuarterData = {
  people: (QuarterPerson & { staffId: string; userId: string | null })[]
  totals: { platform_new: number; platform_renewal: number; construction: number }
  /** ناس عندهم فلوس ولّا نشاط في الثلاثي، أمّا ما عندهمش ملفّ موظّف */
  withoutFile: { id: string; name: string }[]
  positions: PrimePositionRole[]
}

/**
 * العدّاد (القطعة 1): يقرا من القاعدة اللي صار في الشبّاك [from, to] ويرجّع لكلّ موظّف فلوسو ونشاطو.
 *  · الباكات: الفواتير «خالصة» (الملغاة لا) HT، للعون المسؤول على الشركة في «الشركاء المحتملون» (owner_id)؛
 *    «العام الأوّل» كي تتخلّص قبل 12 شهر من أوّل فاتورة خالصة متاع الشركة، وإلّا «تجديد»؛
 *  · البناء: دفعات الحريف (موش الملغاة) HT بالـTVA متاع العقد، لأعضاء المشروع، وتتقسم على اللي عندهم نفس الدور فيه؛
 *  · الزيارات: «زيارة» «تلاقينا»، شركة وحدة مرّة في الثلاثي؛ القصص: المقبولة؛ الرابور الأسبوعي: المأكّد.
 * الدور: «دور البريم» متاع المنصب في آخر نهار من الشبّاك. الفريق صغير: نقراو ونربطو في الشفرة.
 */
export async function getPrimeQuarter(from: string, to: string): Promise<PrimeQuarterData> {
  const [files, asg, pos, inv, pays, visits, stories, weeks] = await Promise.all([
    sb().from('staff_files').select('id, user_id, full_name, status, left_on').limit(1000),
    sb().from('staff_assignments').select('staff_id, position_id, starts_on, ends_on').lte('starts_on', to).limit(5000),
    sb().from('staff_positions').select('id, title_ar, title_fr, prime_role, active').order('title_ar').limit(500),
    sb().from('pack_invoices').select('supplier_id, amount_ht, paid_on').eq('status', 'paid').gte('paid_on', from).lte('paid_on', to).limit(5000),
    sb().from('client_payments').select('project_id, amount').is('cancelled_at', null).gte('paid_on', from).lte('paid_on', to).limit(5000),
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
  ])
  for (const r of [files, asg, pos, inv, pays, visits, stories, weeks]) if (r.error) throw r.error

  // الباكات: أوّل فاتورة خالصة لكلّ شركة، والعون المسؤول عليها
  const invoices = (inv.data ?? []).map((r) => ({ supplier: r.supplier_id as string, ht: millimes(r.amount_ht), paidOn: r.paid_on as string }))
  const suppliers = [...new Set(invoices.map((r) => r.supplier))]
  const [firsts, owners] = suppliers.length
    ? await Promise.all([
        sb().from('pack_invoices').select('supplier_id, paid_on').eq('status', 'paid').in('supplier_id', suppliers).order('paid_on').limit(10000),
        sb().from('partner_prospects').select('supplier_id, owner_id, updated_at').in('supplier_id', suppliers).not('owner_id', 'is', null).order('updated_at').limit(5000),
      ])
    : [{ data: [], error: null }, { data: [], error: null }]
  if (firsts.error) throw firsts.error
  if (owners.error) throw owners.error
  const firstPaid = new Map<string, string>()
  for (const r of firsts.data ?? []) if (!firstPaid.has(r.supplier_id as string)) firstPaid.set(r.supplier_id as string, r.paid_on as string)
  const ownerOf = new Map<string, string>()
  for (const r of owners.data ?? []) ownerOf.set(r.supplier_id as string, r.owner_id as string) // الأحدث يغلب

  // البناء: TVA المشروع وأعضاؤه
  const payments = (pays.data ?? []).map((r) => ({ project: r.project_id as string, ttc: millimes(r.amount) }))
  const projectIds = [...new Set(payments.map((p) => p.project))]
  const [projects, members] = projectIds.length
    ? await Promise.all([
        sb().from('projects').select('id, contract_vat_rate').in('id', projectIds).is('deleted_at', null).limit(5000),
        sb().from('project_members').select('project_id, user_id').in('project_id', projectIds).limit(10000),
      ])
    : [{ data: [], error: null }, { data: [], error: null }]
  if (projects.error) throw projects.error
  if (members.error) throw members.error
  const vatOf = new Map((projects.data ?? []).map((p) => [p.id as string, Number(p.contract_vat_rate ?? 19)]))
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
  const people: PrimeQuarterData['people'] = []
  for (const f of files.data ?? []) {
    const list = (periods.get(f.id as string) ?? []).map((p) => ({ ...p, ends_on: p.ends_on ?? ((f.left_on as string | null) || null) }))
    const days = serviceDays(list, from, to)
    if (days <= 0) continue
    const at = list.filter((p) => p.starts_on <= to).sort((x, y) => (x.starts_on < y.starts_on ? 1 : -1))[0]
    const userId = (f.user_id as string | null) ?? null
    if (userId) byUser.set(userId, people.length)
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

  for (const i of invoices) {
    const first = firstPaid.get(i.supplier) ?? i.paidOn
    const k = isFirstYear(i.paidOn, first) ? 'platform_new' : 'platform_renewal'
    totals[k] += i.ht
    credit(ownerOf.get(i.supplier), (p) => add(p, k, i.ht))
  }

  const membersOf = new Map<string, string[]>()
  for (const m of members.data ?? []) membersOf.set(m.project_id as string, [...(membersOf.get(m.project_id as string) ?? []), m.user_id as string])
  for (const [project, ht] of projectHt) {
    totals.construction += ht
    const users = membersOf.get(project) ?? []
    const roleOfUser = (u: string) => {
      const i = byUser.get(u)
      return i === undefined ? undefined : people[i].role
    }
    for (const u of users) {
      const role = roleOfUser(u)
      const same = users.filter((x) => roleOfUser(x) === role).length || 1
      credit(u, (p) => add(p, 'construction', Math.round(ht / same)))
    }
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

  let withoutFile: { id: string; name: string }[] = []
  if (orphans.size) {
    const { data } = await sb().from('users').select('id, full_name').in('id', [...orphans]).limit(500)
    withoutFile = (data ?? []).map((u) => ({ id: u.id as string, name: (u.full_name as string | null) ?? '—' }))
  }
  return { people, totals, withoutFile, positions }
}
