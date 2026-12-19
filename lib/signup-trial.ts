import { audit } from '@/lib/audit'
import type { Session } from '@/lib/auth'
import { getPackSettings } from '@/lib/partner-queries'
import { trialEligible, trialPackFor } from '@/lib/partners'
import { sb } from '@/lib/supabase'

/**
 * «جرّب 3 شهور ببلاش» (Saif 19/12/2026: «the only thing we need to hit is approve»): the sign-up's trial card is a trial
 * request on the new company, the same one «انشر صفحتي بالتجربة» writes — the trade's trial pack (an architect's is
 * essai-archi), no invoice, no price e-mail. The team's bell rings from the database (suppliers_notify_trg), and the
 * partner file's main button «وافق وابدا التجربة» opens the account and starts it (startTrialAction).
 * Nothing happens for a bank, a closed trial (0 months) or a missing trial pack: the company stays a plain sign-up.
 */
export async function requestSignupTrial(supplierId: string, trade: string, actor: Pick<Session, 'userId' | 'fullName'>): Promise<boolean> {
  const settings = await getPackSettings()
  if (!trialEligible(trade, [], settings.trial_months)) return false
  const code = trialPackFor(trade)
  const { data: pack } = await sb().from('packs').select('code').eq('code', code).eq('is_trial', true).maybeSingle()
  if (!pack) return false
  const { error } = await sb()
    .from('suppliers')
    .update({ requested_pack: code, requested_period: 'month', requested_payment: null, pack_requested_at: new Date().toISOString() })
    .eq('id', supplierId)
  if (error) {
    console.error('signup trial', error.message)
    return false
  }
  await audit(actor, 'pack.request', 'supplier', supplierId, { after: { pack: code, trial: true, by: 'signup' } })
  return true
}
