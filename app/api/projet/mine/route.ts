import { getSession } from '@/lib/auth'
import { myPicks } from '@/lib/board-queries'
import { readBasket } from '@/lib/visitor-basket'

export const dynamic = 'force-dynamic'

/**
 * شنوّة اختار صاحب الجلسة (الصفحات العمومية المخبّية، المرحلة 2، 04/12/2026): صفحة القطعة وصفحة الشريك تتبعث
 * جاهزة كيف الزائر، وcomponents/PublicPicks.tsx يطلب هذا باش «زيد لمشروعي» يولّي «في مشروعي» واختيار المعماري يبان.
 *
 * الحريف: قطع لوحته ومعماريه. الزائر: قطع سلّته (الكعكة). حساب آخر (فريق، شركة): ما يختارش، فلا شيء.
 * ما يتخبّاش (private, no-store).
 */
export async function GET(): Promise<Response> {
  const session = await getSession()
  const picks = session?.citizenId ? await myPicks(session.citizenId) : { articles: session ? [] : await readBasket(), architect: null }
  return Response.json(picks, { headers: { 'Cache-Control': 'private, no-store' } })
}
