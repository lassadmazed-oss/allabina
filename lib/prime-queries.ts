import 'server-only'
import { PRIME_DEFAULTS, tiersOf, type PrimeRule, type PrimeSettings } from '@/lib/prime'
import { sb } from '@/lib/supabase'

/** «قواعد البريم» — القواعد الكلّ (الماشية والمنحّية) والإعدادات (سطر واحد). القواعد قلال: نقراوهم الكلّ. */
export async function getPrimeBoard(): Promise<{ rules: PrimeRule[]; settings: PrimeSettings }> {
  const [r, s] = await Promise.all([
    sb()
      .from('prime_rules')
      .select('id, source, to_jar, role_ar, role_fr, unit_ar, unit_fr, note_ar, note_fr, rate_bp, tiers, amount_millimes, active, sort')
      .order('sort')
      .order('created_at'),
    sb()
      .from('prime_settings')
      .select('margin_platform_bp, margin_construction_bp, ceiling_bp, charges_bp, jar_goal_millimes, jar_split')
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
      }
    : PRIME_DEFAULTS
  return { rules, settings }
}
