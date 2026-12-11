'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { PRIME_LIMITS, PRIME_SOURCES, cleanTiers, isPrimeCounter, parseDinarMillimes, parsePercentBp, type PrimeSource } from '@/lib/prime'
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
