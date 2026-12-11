'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import {
  PRIME_LIMITS,
  PRIME_SOURCES,
  cleanTiers,
  closeBlock,
  isPayMethod,
  isPrimeCounter,
  itemShares,
  parseDinarMillimes,
  parsePercentBp,
  quarterBoard,
  quarterFromKey,
  quarterWindow,
  shiftQuarter,
  statementParts,
  statementTotal,
  type PrimeSource,
} from '@/lib/prime'
import { debtsOf, generalManagerIds, getJarCarryIn, getPendingCorrections, getPrimeBoard, getPrimeQuarter, getPrimeStatement } from '@/lib/prime-queries'
import { notifyStaffExcept, notifyUser } from '@/lib/notify-user'
import { notifyLateCorrections } from '@/lib/prime-notify'
import { tunisToday } from '@/lib/sites'
import { revalidatePath } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * «قواعد البريم» (11/12/2026، Saif: «كل شيء نخليه بارامترابل من الادمين. نجموا نبدلوا القواعد ونجموا نزيدوا ونجموا
 * ننقصوا»). كلّ فعل لمن عندو staff.manage، وكلّ تبديل يتكتب في السجلّ بقبل وبعد. «ننقصوا» = القاعدة تتنحّى وتقعد في
 * التاريخ (active = false)، باش الحسابات الجاية تعرف شنو كان ماشي.
 */

const PAGE = (locale: string) => `/${locale}/admin/equipe/primes`
const SIM = (locale: string) => `/${locale}/admin/equipe/primes/simulateur`
const QUARTER = (locale: string) => `/${locale}/admin/equipe/primes/trimestre`
const MINE = (locale: string) => `/${locale}/admin/compte/prime`
const KASHF = (locale: string) => `/${locale}/admin/equipe/primes/kashf`

function refresh(locale: string): void {
  revalidatePath(PAGE(locale))
  revalidatePath(SIM(locale))
  revalidatePath(QUARTER(locale))
  revalidatePath(MINE(locale))
  revalidatePath(KASHF(locale))
}

const clip = (v: string | null, max: number): string | null => (v ? v.replace(/\s+/g, ' ').trim().slice(0, max) || null : null)

/** زيد قاعدة ولّا بدّلها. نوع الفلوس يتختار مرّة وحدة (عند الزيادة) */
export async function savePrimeRuleAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  if (id && !isUuid(id)) redirect(withFlash(PAGE(locale), 'err', 'generic'))
  const page = PAGE(locale)
  const fail = (code: string): never => redirect(id ? withFlash(`${page}?edit=${id}`, 'err', code) + `#rule-${id}` : withOpen(withFlash(page, 'err', code), 'new-rule'))

  let before: Record<string, unknown> | null = null
  let source: PrimeSource
  if (id) {
    const { data } = await sb()
      .from('prime_rules')
      .select('source, to_jar, role_ar, role_fr, unit_ar, unit_fr, note_ar, note_fr, rate_bp, tiers, amount_millimes, counter, active')
      .eq('id', id)
      .maybeSingle()
    if (!data) return fail('generic')
    before = data
    source = data.source as PrimeSource
  } else {
    const s = str(form, 'source')
    if (!(PRIME_SOURCES as readonly string[]).includes(s)) return fail('generic')
    source = s as PrimeSource
  }

  const toJar = str(form, 'who') === 'jar'
  if (toJar && source === 'activity') return fail('jar_activity')
  const roleAr = toJar ? null : clip(str(form, 'role_ar'), PRIME_LIMITS.role)
  if (!toJar && (!roleAr || roleAr.length < 2)) return fail('role_required')
  const isActivity = source === 'activity'
  const unitAr = isActivity ? clip(str(form, 'unit_ar'), PRIME_LIMITS.unit) : null
  if (isActivity && (!unitAr || unitAr.length < 2)) return fail('unit_required')
  // منين يتحسب: للنشاط برك (يدوي كي ما يجيش)
  const rawCounter = str(form, 'counter') || 'manual'
  if (isActivity && !isPrimeCounter(rawCounter)) return fail('generic')
  const counter = isActivity ? rawCounter : null

  let rate: number | null = null
  let tiers: { from: number; rate: number }[] = []
  let amount: number | null = null
  if (isActivity) {
    amount = parseDinarMillimes(str(form, 'amount'))
    if (amount == null) return fail('amount_invalid')
  } else {
    rate = parsePercentBp(str(form, 'rate'))
    if (rate == null) return fail('rate_invalid')
    const rows = [1, 2, 3, 4].map((i) => ({ from: str(form, `tier_from_${i}`), rate: str(form, `tier_rate_${i}`) }))
    const cleaned = cleanTiers(rows, rate)
    if (typeof cleaned === 'string') return fail(cleaned)
    if (toJar && cleaned.length) return fail('jar_tiers')
    tiers = cleaned
  }

  const row = {
    to_jar: toJar,
    role_ar: roleAr,
    role_fr: toJar ? null : clip(opt(form, 'role_fr'), PRIME_LIMITS.role),
    unit_ar: unitAr,
    unit_fr: isActivity ? clip(opt(form, 'unit_fr'), PRIME_LIMITS.unit) : null,
    note_ar: clip(opt(form, 'note_ar'), PRIME_LIMITS.note),
    note_fr: clip(opt(form, 'note_fr'), PRIME_LIMITS.note),
    rate_bp: rate,
    tiers,
    amount_millimes: amount,
    counter,
    updated_by: actor.userId,
  }

  if (id) {
    const { error } = await sb().from('prime_rules').update(row).eq('id', id)
    if (error) return fail('generic')
    await audit(actor, 'prime.rule_edit', 'prime_rule', id, { before, after: { source, ...row } })
    refresh(locale)
    redirect(withFlash(page, 'ok', 'rule_saved') + `#rule-${id}`)
  }

  // آخر الترتيب في نوع الفلوس متاعها
  const { data: last } = await sb().from('prime_rules').select('sort').eq('source', source).order('sort', { ascending: false }).limit(1).maybeSingle()
  const { data: made, error } = await sb()
    .from('prime_rules')
    .insert({ ...row, source, sort: (Number(last?.sort) || 0) + 10, created_by: actor.userId })
    .select('id')
    .single()
  if (error || !made) return fail('generic')
  await audit(actor, 'prime.rule_add', 'prime_rule', made.id as string, { after: { source, ...row } })
  refresh(locale)
  redirect(withFlash(page, 'ok', 'rule_added') + `#rule-${made.id}`)
}

/** «نحّيها» / «رجّعها» */
export async function setPrimeRuleActiveAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const page = PAGE(locale)
  const id = str(form, 'id')
  if (!isUuid(id)) redirect(withFlash(page, 'err', 'generic'))
  const active = str(form, 'active') === '1'
  const { data, error } = await sb().from('prime_rules').update({ active, updated_by: actor.userId }).eq('id', id).eq('active', !active).select('id').maybeSingle()
  if (error) redirect(withFlash(page, 'err', 'generic'))
  if (data) await audit(actor, active ? 'prime.rule_on' : 'prime.rule_off', 'prime_rule', id, { before: { active: !active }, after: { active } })
  refresh(locale)
  redirect(withFlash(page, 'ok', active ? 'rule_on' : 'rule_off') + (active ? `#rule-${id}` : '#archived'))
}

/** الإعدادات: الربح الخام التقديري، الحدّ الأحمر، الأعباء، هدف الفريق وقسمة الصندوق */
export async function savePrimeSettingsAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const page = PAGE(locale)
  const fail = (): never => redirect(withOpen(withFlash(page, 'err', 'settings_invalid'), 'settings'))

  const marginPlatform = parsePercentBp(str(form, 'margin_platform'))
  const marginConstruction = parsePercentBp(str(form, 'margin_construction'))
  const ceiling = parsePercentBp(str(form, 'ceiling'))
  const charges = parsePercentBp(str(form, 'charges'), { allowZero: true })
  const goal = parseDinarMillimes(str(form, 'jar_goal'), { allowZero: true, max: PRIME_LIMITS.goal })
  const split = str(form, 'jar_split')
  // نهار بداية البريم: قبلو الثلاثي «تجربة»
  const startsOn = str(form, 'starts_on')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn) || startsOn < '2026-01-01' || startsOn > '2100-12-31' || Number.isNaN(Date.parse(`${startsOn}T00:00:00Z`))) return fail()
  if (marginPlatform == null || marginConstruction == null || ceiling == null || charges == null || charges > 5000 || goal == null) return fail()
  if (split !== 'days' && split !== 'equal') return fail()

  const after = {
    margin_platform_bp: marginPlatform,
    margin_construction_bp: marginConstruction,
    ceiling_bp: ceiling,
    charges_bp: charges,
    jar_goal_millimes: goal,
    jar_split: split,
    starts_on: startsOn,
  }
  const { data: before } = await sb()
    .from('prime_settings')
    .select('margin_platform_bp, margin_construction_bp, ceiling_bp, charges_bp, jar_goal_millimes, jar_split, starts_on')
    .maybeSingle()
  const { error } = await sb()
    .from('prime_settings')
    .upsert({ id: true, ...after, updated_by: actor.userId }, { onConflict: 'id' })
  if (error) return fail()
  await audit(actor, 'prime.settings', 'prime_settings', null, { before, after })
  refresh(locale)
  redirect(withFlash(page, 'ok', 'settings_saved'))
}

/**
 * السطور اليدوية (القطعة 2، 11/12/2026): المدير يزيد لموظّف وحدات من قاعدة نشاط «يدوي» (الدراسات) في ثلاثي، بالسبب.
 * القاعدة لازم تكون متاع دور الموظّف في آخر الثلاثي (وإلّا السطر ما يتحسب). الموظّف ياخذ إشعار، والكلّ في السجلّ.
 */
export async function addPrimeLineAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const rawQuarter = str(form, 'quarter')
  const quarter = quarterFromKey(rawQuarter, tunisToday())
  const back = `${QUARTER(locale)}?q=${quarter.key}`
  const fail = (code: string): never => redirect(withOpen(withFlash(back, 'err', code), 'new-line'))
  if (quarter.key !== rawQuarter) return fail('generic')
  if (await getPrimeStatement(quarter.key)) return fail('quarter_closed')

  const staffId = str(form, 'staff_id')
  const ruleId = str(form, 'rule_id')
  if (!isUuid(staffId)) return fail('line_person')
  if (!isUuid(ruleId)) return fail('line_rule')
  const qtyRaw = str(form, 'quantity')
  const quantity = /^[0-9]{1,3}$/.test(qtyRaw) ? Number(qtyRaw) : 0
  if (quantity < 1 || quantity > 999) return fail('line_quantity')
  const note = clip(str(form, 'note'), 300)
  if (!note || note.length < 2) return fail('line_note')
  const projectRaw = str(form, 'project_id')
  if (projectRaw && !isUuid(projectRaw)) return fail('generic')

  const [file, rule, asg, project] = await Promise.all([
    sb().from('staff_files').select('id, user_id, full_name').eq('id', staffId).maybeSingle(),
    sb().from('prime_rules').select('id, source, counter, active, role_ar, unit_ar, unit_fr, amount_millimes').eq('id', ruleId).maybeSingle(),
    sb()
      .from('staff_assignments')
      .select('starts_on, position:staff_positions(prime_role)')
      .eq('staff_id', staffId)
      .lte('starts_on', quarter.to)
      .order('starts_on', { ascending: false })
      .limit(1),
    projectRaw ? sb().from('projects').select('id, ref').eq('id', projectRaw).is('deleted_at', null).maybeSingle() : Promise.resolve({ data: null }),
  ])
  if (!file.data) return fail('line_person')
  const r = rule.data
  if (!r || !r.active || r.source !== 'activity' || r.counter !== 'manual') return fail('line_rule')
  const pos = asg.data?.[0]?.position as unknown as { prime_role: string | null } | null
  const role = (pos?.prime_role ?? '').trim()
  if (!role || role !== r.role_ar) return fail('line_role')
  if (projectRaw && !project.data) return fail('generic')

  const row = { quarter: quarter.key, staff_id: staffId, rule_id: ruleId, quantity, note, project_id: projectRaw || null, created_by: actor.userId }
  const { data: made, error } = await sb().from('prime_lines').insert(row).select('id').single()
  if (error || !made) return fail('generic')
  await audit(actor, 'prime.line_add', 'prime_line', made.id, { after: row })
  if (file.data.user_id) {
    await notifyUser(
      file.data.user_id as string,
      'prime_line_added',
      { unit: r.unit_ar, unit_fr: r.unit_fr, quantity, amount: (quantity * Number(r.amount_millimes ?? 0)) / 1000, quarter: quarter.key, note: note.slice(0, 160) },
      `/admin/compte/prime?q=${quarter.key}#prime-lines`,
    )
  }
  refresh(locale)
  redirect(withFlash(back, 'ok', 'line_added') + '#prime-lines')
}

/** «نحّيه»: السطر ما يتمسحش، يتعلّم منحّى (شكون ووقتاش) ويخرج من الحساب */
export async function removePrimeLineAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  const quarter = quarterFromKey(str(form, 'quarter'), tunisToday())
  const back = `${QUARTER(locale)}?q=${quarter.key}`
  if (!isUuid(id)) redirect(withFlash(back, 'err', 'generic'))
  const { data: before } = await sb().from('prime_lines').select('quarter, staff_id, rule_id, quantity, note, project_id').eq('id', id).is('removed_at', null).maybeSingle()
  if (!before) redirect(withFlash(back, 'err', 'line_gone'))
  if (await getPrimeStatement(before!.quarter as string)) redirect(withFlash(back, 'err', 'quarter_closed'))
  const { data: done } = await sb()
    .from('prime_lines')
    .update({ removed_at: new Date().toISOString(), removed_by: actor.userId })
    .eq('id', id)
    .is('removed_at', null)
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(back, 'err', 'line_gone'))
  await audit(actor, 'prime.line_remove', 'prime_line', id, { before })
  refresh(locale)
  redirect(withFlash(`${QUARTER(locale)}?q=${before!.quarter}`, 'ok', 'line_removed') + '#prime-lines')
}

// ── القطعة 3أ: الكشف (11/12/2026، Saif: «ابنيها بالاقتراحات هذي») ─────────────

const dinars = (m: number) => Math.round(m) / 1000
const kashfOf = (locale: string, key: string) => `${KASHF(locale)}?q=${key}`
const isGm = (roles: readonly string[]) => roles.includes('super_admin')

/**
 * «سكّر الثلاثي»: الأرقام متاع العدّاد تتثبّت في كشف «تحت المراجعة» (سطر لكلّ موظّف، بسطور قواعدو)، والصندوق: يتقسم
 * كي الفريق وصل للهدف، وإلّا يترحّل للثلاثي الجاي. المدير العامّ ياخذ إشعار باش يقبلو.
 */
export async function closePrimeQuarterAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const today = tunisToday()
  const rawQuarter = str(form, 'quarter')
  const quarter = quarterFromKey(rawQuarter, today)
  const back = `${QUARTER(locale)}?q=${quarter.key}`
  const fail = (code: string): never => redirect(withFlash(back, 'err', code))
  if (quarter.key !== rawQuarter) return fail('generic')
  if (await getPrimeStatement(quarter.key)) return fail('already_closed')

  const { rules, settings } = await getPrimeBoard()
  const prevKey = shiftQuarter(quarter, -1).key
  const prev = await getJarCarryIn(prevKey)
  const block = closeBlock(quarter, settings.starts_on, today, prev.state)
  if (block) return fail(`close_${block}`)
  const win = quarterWindow(quarter, settings.starts_on, today)
  if (!win) return fail('close_running')

  const [data, pending, prevSt] = await Promise.all([getPrimeQuarter(win.from, win.to, quarter.key), getPendingCorrections(quarter.key, rules), getPrimeStatement(prevKey)])
  // القطعة 3ب: تصحيحات الكشوف القديمة (الصندوق يمشي للصندوق)، والباقي المرحّل من الكشف اللي قبل
  const jarCorrection = pending.filter((c) => !c.staffId).reduce((s, c) => s + c.amount, 0)
  const debts = debtsOf(prevSt)
  const board = quarterBoard(rules, settings, { people: data.people, totals: data.totals, jarCarryIn: prev.carry, jarCorrection })
  const statement = {
    quarter: quarter.key,
    money: data.totals,
    collected_millimes: board.jar.collected,
    jar_own_millimes: board.jar.own,
    jar_carry_in_millimes: board.jar.carryIn,
    jar_correction_millimes: board.jar.correction,
    jar_released: board.jar.released,
    jar_carry_out_millimes: board.jar.carryOut,
    settings: { ...settings, from: win.from, to: win.to, ratio_bp: board.cost.ratioBp, level: board.cost.level, margin_millimes: board.cost.margin },
    closed_by: actor.userId,
  }
  const rows = board.rows.map((r) => ({
    staff_id: r.person.id,
    full_name: r.person.name,
    role_ar: r.person.role,
    days: r.person.days,
    lines: r.lines.map((l) => ({ rule_id: l.rule.id, unit_ar: l.rule.unit_ar, unit_fr: l.rule.unit_fr, source: l.rule.source, base: l.base, amount: l.amount })),
    prime_millimes: r.total,
    jar_millimes: r.jarShare,
    debt_in_millimes: debts.get(r.person.id) ?? 0,
    away: false,
  }))
  // عندو تصحيح أمّا ما خدمش في الثلاثي هذا: سطر بلا بريم، باش المدير يشوفو (والباقي متاعو ما يترحّلش)
  const present = new Set(rows.map((r) => r.staff_id))
  for (const c of pending) {
    if (!c.staffId || present.has(c.staffId)) continue
    present.add(c.staffId)
    rows.push({ staff_id: c.staffId, full_name: c.staffName ?? '—', role_ar: null, days: 0, lines: [], prime_millimes: 0, jar_millimes: 0, debt_in_millimes: 0, away: true })
  }
  // شنوّة تحسب: كلّ فاتورة ودفعة، لشكون وقدّاش (بنسبة سطورو)، وللصندوق
  const items = itemShares(
    data.items,
    board.rows.map((r) => ({ staffId: r.person.id, lines: r.lines.map((l) => ({ source: l.rule.source, base: l.base, amount: l.amount })) })),
    rules
  ).map((x) => ({ kind: x.kind, item_id: x.itemId, label: x.label.slice(0, 120), source: x.source, staff_id: x.staffId ?? '', ht_millimes: x.ht, amount_millimes: x.amount }))
  const corrections = pending.map((c) => ({
    origin_statement_id: c.originStatementId,
    origin_quarter: c.originQuarter,
    kind: c.kind,
    item_id: c.itemId,
    label: c.label.slice(0, 120),
    source: c.source,
    staff_id: c.staffId ?? '',
    ht_millimes: c.ht,
    reason: c.reason,
    amount_millimes: c.amount,
  }))
  // الكشف، سطورو، اللي تحسب والتصحيحات مع بعضهم في القاعدة (prime_close_statement): الكلّ ولّا حتّى شي
  const { data: made, error } = await sb().rpc('prime_close_statement', { p_statement: statement, p_rows: rows, p_items: items, p_corrections: corrections })
  if (error || !made) return fail(error?.code === '23505' ? 'already_closed' : 'generic')
  const corrOf = (staffId: string) => pending.filter((c) => c.staffId === staffId).map((c) => c.amount)
  const total = rows.reduce((s, r) => s + statementTotal(r.prime_millimes, r.jar_millimes, [...corrOf(r.staff_id), r.debt_in_millimes]), 0)
  await audit(actor, 'prime.close', 'prime_statement', made as string, {
    after: {
      quarter: quarter.key,
      people: rows.length,
      total_millimes: total,
      jar_released: board.jar.released,
      jar_carry_out_millimes: board.jar.carryOut,
      corrections: pending.length,
      jar_correction_millimes: board.jar.correction,
    },
  })
  const link = `/admin/equipe/primes/kashf?q=${quarter.key}`
  for (const id of await generalManagerIds()) {
    if (id !== actor.userId) await notifyUser(id, 'staff.prime_closed', { quarter: quarter.key, total: dinars(total), people: rows.length, by: actor.fullName }, link)
  }
  await notifyLateCorrections(pending)
  refresh(locale)
  redirect(withFlash(kashfOf(locale, quarter.key), 'ok', 'closed'))
}

/** الكشف وسطر الموظّف فيه، من معرّف السطر */
async function statementOfRow(rowId: string) {
  const { data } = await sb()
    .from('prime_statement_rows')
    .select('id, staff_id, full_name, prime_millimes, jar_millimes, paid_on, statement:prime_statements!inner(id, quarter, status)')
    .eq('id', rowId)
    .maybeSingle()
  if (!data) return null
  const st = data.statement as unknown as { id: string; quarter: string; status: string }
  return { row: data, statement: st }
}

/** «زيد ولّا نقّص» (تحت المراجعة برك): مبلغ بالسبب لموظّف. المبلغ النهائي ما يهبطش تحت الصفر (statementTotal) */
export async function addPrimeAdjustmentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const rowId = str(form, 'row_id')
  const quarter = quarterFromKey(str(form, 'quarter'), tunisToday())
  const back = kashfOf(locale, quarter.key)
  const fail = (code: string): never => redirect(withOpen(withFlash(back, 'err', code), 'adjust'))
  if (!isUuid(rowId)) return fail('adjust_person')
  const sign = str(form, 'sign')
  if (sign !== 'plus' && sign !== 'minus') return fail('adjust_sign')
  const amount = parseDinarMillimes(str(form, 'amount'), { max: 100_000_000 })
  if (amount == null || amount <= 0) return fail('adjust_amount')
  const note = clip(str(form, 'note'), 300)
  if (!note || note.length < 2) return fail('adjust_note')

  const found = await statementOfRow(rowId)
  if (!found || found.statement.quarter !== quarter.key) return fail('adjust_person')
  if (found.statement.status !== 'review') return fail('statement_locked')
  const after = { row_id: rowId, amount_millimes: sign === 'minus' ? -amount : amount, note, created_by: actor.userId }
  const { data: made, error } = await sb().from('prime_adjustments').insert(after).select('id').single()
  // P0001: الكشف تقبل في نفس اللحظة (prime_statement_guard)
  if (error || !made) return fail(error?.code === 'P0001' ? 'statement_locked' : 'generic')
  await audit(actor, 'prime.adjust_add', 'prime_adjustment', made.id, { after: { ...after, quarter: quarter.key, staff: found.row.full_name } })
  refresh(locale)
  redirect(withFlash(back, 'ok', 'adjusted') + `#row-${rowId}`)
}

/** «نحّيها»: الزيادة ولّا الخصم يتعلّم منحّى (ما يتمسحش) — تحت المراجعة برك */
export async function removePrimeAdjustmentAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const id = str(form, 'id')
  const quarter = quarterFromKey(str(form, 'quarter'), tunisToday())
  const back = kashfOf(locale, quarter.key)
  if (!isUuid(id)) redirect(withFlash(back, 'err', 'generic'))
  const { data: before } = await sb().from('prime_adjustments').select('row_id, amount_millimes, note').eq('id', id).is('removed_at', null).maybeSingle()
  if (!before) redirect(withFlash(back, 'err', 'adjust_gone'))
  const found = await statementOfRow(before!.row_id as string)
  if (!found || found.statement.status !== 'review') redirect(withFlash(back, 'err', 'statement_locked'))
  const { data: done, error: removeError } = await sb()
    .from('prime_adjustments')
    .update({ removed_at: new Date().toISOString(), removed_by: actor.userId })
    .eq('id', id)
    .is('removed_at', null)
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(back, 'err', removeError?.code === 'P0001' ? 'statement_locked' : 'adjust_gone'))
  await audit(actor, 'prime.adjust_remove', 'prime_adjustment', id, { before })
  refresh(locale)
  redirect(withFlash(kashfOf(locale, found!.statement.quarter), 'ok', 'adjust_removed') + `#row-${before!.row_id}`)
}

/**
 * «اقبل الكشف» (المدير العامّ برك): الكشف يتقفل (ما عادش زيادة ولا خصم)، المالية ياخذو إشعار باش يخلّصو، وكلّ موظّف
 * عندو مبلغ ياخذ إشعار بقدّاش.
 */
export async function approvePrimeStatementAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const quarter = quarterFromKey(str(form, 'quarter'), tunisToday())
  const back = kashfOf(locale, quarter.key)
  if (!isGm(actor.roles)) redirect(withFlash(back, 'err', 'only_gm'))
  const st = await getPrimeStatement(quarter.key)
  if (!st) redirect(withFlash(back, 'err', 'no_statement'))
  const { data: done } = await sb()
    .from('prime_statements')
    .update({ status: 'approved', approved_at: new Date().toISOString(), approved_by: actor.userId })
    .eq('id', st!.id)
    .eq('status', 'review')
    .select('id')
    .maybeSingle()
  if (!done) redirect(withFlash(back, 'err', 'statement_locked'))
  const totals = st!.rows.map((r) => ({ r, total: statementTotal(r.prime, r.jar, statementParts(r)) }))
  const sum = totals.reduce((s, x) => s + x.total, 0)
  await audit(actor, 'prime.approve', 'prime_statement', st!.id, { after: { quarter: quarter.key, total_millimes: sum } })
  const link = `/admin/equipe/primes/kashf?q=${quarter.key}`
  await notifyStaffExcept('expenses.pay', 'staff.prime_approved', { quarter: quarter.key, total: dinars(sum), people: totals.filter((x) => x.total > 0).length }, link, actor.userId)
  const files = totals.filter((x) => x.total > 0).map((x) => x.r.staffId)
  if (files.length) {
    const { data: users } = await sb().from('staff_files').select('id, user_id').in('id', files)
    const userOf = new Map((users ?? []).map((u) => [u.id as string, (u.user_id as string | null) ?? null]))
    for (const x of totals) {
      const uid = userOf.get(x.r.staffId)
      if (uid && x.total > 0) await notifyUser(uid, 'prime_approved', { quarter: quarter.key, amount: dinars(x.total) }, `/admin/compte/prime?q=${quarter.key}`)
    }
  }
  refresh(locale)
  redirect(withFlash(back, 'ok', 'approved'))
}

/** «رجّعو للمراجعة» (المدير العامّ): كان حتّى حدّ ما تخلّص */
export async function reopenPrimeStatementAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'staff.manage')
  const quarter = quarterFromKey(str(form, 'quarter'), tunisToday())
  const back = kashfOf(locale, quarter.key)
  if (!isGm(actor.roles)) redirect(withFlash(back, 'err', 'only_gm'))
  const st = await getPrimeStatement(quarter.key)
  if (!st || st.status !== 'approved') redirect(withFlash(back, 'err', 'statement_locked'))
  if (st!.rows.some((r) => r.paid)) redirect(withFlash(back, 'err', 'reopen_paid'))
  // القطعة 3ب: الثلاثي الجاي تسكّر وخذا الباقي المرحّل من هذا — ما عادش يتبدّل
  if (await getPrimeStatement(shiftQuarter(quarter, 1).key)) redirect(withFlash(back, 'err', 'reopen_next_closed'))
  const { data: done, error: reopenError } = await sb()
    .from('prime_statements')
    .update({ status: 'review', approved_at: null, approved_by: null })
    .eq('id', st!.id)
    .eq('status', 'approved')
    .select('id')
    .maybeSingle()
  // P0001: حدّ تخلّص في نفس اللحظة (prime_statement_guard)
  if (!done) redirect(withFlash(back, 'err', reopenError?.code === 'P0001' ? 'reopen_paid' : 'statement_locked'))
  await audit(actor, 'prime.reopen', 'prime_statement', st!.id, { before: { status: 'approved', approved_at: st!.approvedAt } })
  refresh(locale)
  redirect(withFlash(back, 'ok', 'reopened'))
}

/** «خلّص» (حقّ الخلاص في المصاريف): بعد القبول، لكلّ موظّف النهار والطريقة والمرجع — والمبلغ يتثبّت */
export async function payPrimeRowAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'expenses.pay')
  const today = tunisToday()
  const rowId = str(form, 'row_id')
  const quarter = quarterFromKey(str(form, 'quarter'), today)
  const back = kashfOf(locale, quarter.key)
  const fail = (code: string): never => redirect(withOpen(withFlash(back, 'err', code), `pay-${rowId}`))
  if (!isUuid(rowId)) redirect(withFlash(back, 'err', 'generic'))
  const paidOn = str(form, 'paid_on')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(`${paidOn}T00:00:00Z`)) || paidOn > today || paidOn <= quarter.to) return fail('pay_date')
  const method = str(form, 'method')
  if (!isPayMethod(method)) return fail('pay_method')
  const ref = clip(opt(form, 'ref'), 80)
  if (method !== 'cash' && !ref) return fail('pay_ref')

  const st = await getPrimeStatement(quarter.key)
  const row = st?.rows.find((r) => r.id === rowId)
  if (!st || !row) redirect(withFlash(back, 'err', 'generic'))
  if (st!.status !== 'approved') return fail('pay_not_approved')
  if (row!.paid) redirect(withFlash(back, 'err', 'already_paid'))
  const amount = statementTotal(row!.prime, row!.jar, statementParts(row!))
  if (amount <= 0) redirect(withFlash(back, 'err', 'nothing_to_pay'))

  const after = { paid_on: paidOn, paid_method: method, paid_ref: ref, paid_amount_millimes: amount, paid_at: new Date().toISOString(), paid_by: actor.userId }
  const { data: done, error: payError } = await sb().from('prime_statement_rows').update(after).eq('id', rowId).is('paid_on', null).select('id').maybeSingle()
  // P0001: الكشف رجع للمراجعة في نفس اللحظة (prime_statement_guard)
  if (!done) redirect(withFlash(back, 'err', payError?.code === 'P0001' ? 'pay_not_approved' : 'already_paid'))
  await audit(actor, 'prime.pay', 'prime_statement_row', rowId, { after: { ...after, quarter: quarter.key, staff: row!.name } })
  const { data: file } = await sb().from('staff_files').select('user_id').eq('id', row!.staffId).maybeSingle()
  if (file?.user_id) await notifyUser(file.user_id as string, 'prime_paid', { quarter: quarter.key, amount: dinars(amount), method }, `/admin/compte/prime?q=${quarter.key}`)
  refresh(locale)
  redirect(withFlash(back, 'ok', 'paid') + `#row-${rowId}`)
}
