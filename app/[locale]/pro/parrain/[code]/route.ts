import { NextResponse } from 'next/server'
import { REFERRAL_COOKIE, REFERRAL_DAYS, isReferralCode } from '@/lib/esp-partenaire'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * الرابط الشخصي للإحالة (P5، 07/12/2026): `/{locale}/pro/parrain/{رمز}` يحطّ الرمز في كوكي (60 يوم) ويوصّل لصفحة
 * «افتح شركتك» (/pro). الشركة اللي تفتح حسابها بعدها تتسجّل «جات من عند فلان» (lib/esp-partenaire-referral.ts).
 * رمز غالط ولّا شريك موش مفعّل: نفس الوصول، بلا كوكي. ما فمّا حتّى وعد ولا مقابل.
 */
export async function GET(request: Request, { params }: { params: Promise<{ locale: string; code: string }> }) {
  const { locale: raw, code: rawCode } = await params
  const locale = toLocale(raw)
  // نفس الموقع اللي جا منّو (المحلّي، المعاينة، ولّا الحقيقي)
  const response = NextResponse.redirect(new URL(`/${locale}/pro`, request.url))
  const code = rawCode.toLowerCase()
  if (isReferralCode(code)) {
    const { data } = await sb().from('suppliers').select('id').eq('referral_code', code).eq('status', 'active').maybeSingle()
    if (data) response.cookies.set(REFERRAL_COOKIE, code, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: REFERRAL_DAYS * 86_400 })
  }
  return response
}
