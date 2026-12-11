'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { PRIME_LIMITS, PRIME_SOURCES, cleanTiers, isPrimeCounter, parseDinarMillimes, parsePercentBp, quarterFromKey, type PrimeSource } from '@/lib/prime'
import { notifyUser } from '@/lib/notify-user'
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

function refresh(locale: string): void {
  revalidatePath(PAGE(locale))
  revalidatePath(SIM(locale))
  revalidatePath(QUARTER(locale))
  revalidatePath(MINE(locale))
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
