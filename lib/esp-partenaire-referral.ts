import 'server-only'
import { cookies } from 'next/headers'
import { REFERRAL_COOKIE, isReferralCode } from '@/lib/esp-partenaire'
import { sb } from '@/lib/supabase'

/**
 * شركة جديدة تفتحت (التسجيل ولّا «افتح شركتك»): كان جات من رابط إحالة (P5، الكوكي متاع /pro/parrain/{رمز})،
 * تتسجّل «جات من عند» صاحب الرابط — مرّة وحدة، موش روحها، والكوكي يتنحّى. ما يوقّفش التسجيل كي يفشل.
 */
export async function adoptReferral(supplierId: string): Promise<void> {
  try {
    const jar = await cookies()
    const code = jar.get(REFERRAL_COOKIE)?.value
    if (!code) return
    jar.delete(REFERRAL_COOKIE)
    if (!isReferralCode(code)) return
    const { data: by } = await sb().from('suppliers').select('id').eq('referral_code', code).maybeSingle()
    if (!by || by.id === supplierId) return
    await sb().from('suppliers').update({ referred_by: by.id }).eq('id', supplierId).is('referred_by', null)
  } catch (error) {
    console.error('referral', error instanceof Error ? error.message : error)
  }
}
