import 'server-only'
import { homeOf, spacesOf, type Session } from '@/lib/auth'
import { countMyChoices } from '@/lib/board-queries'
import type { Locale } from '@/lib/i18n'
import { readBasket } from '@/lib/visitor-basket'

/**
 * اللي يلزم الرأس العمومي من الحساب (الصفحات العمومية المخبّية، 04/12/2026): الاسم وفضاؤه، والسلّة وعددها. نفس
 * الحساب اللي كان في components/PublicHeader.tsx: الصفحة اللي تعرف الجلسة تحسبو في الخادم، والصفحة المخبّية
 * تطلبو من /api/session في المتصفّح.
 */
export type HeaderAccount = {
  /** null: ما دخلش */
  user: {
    fullName: string
    home: string
    /** عندو ملفّ حريف */ citizen: boolean
    /** عندو شركة (فضاء الشريك) */ supplier: boolean
    /** إيميلو الحقيقي (حسابات التليفون عندها إيميل داخلي .invalid ما يتعطاش)، للنماذج في الصفحات المخبّية */
    email: string | null
  } | null
  /** «كلّ ما يختارو يمشيلو للباني نتاعو»: عدد قطع سلّتو، ولّا null كي ما يلزمش يبان */
  basket: number | null
  basketHref: string
}

export async function readHeaderAccount(session: Session | null, locale: Locale): Promise<HeaderAccount> {
  // الزائر كذلك (23/11/2026، الاختيار بلا حساب): بانيه في متصفّحه، ويظهر متى اختار قطعة
  const visitorBasket = session ? 0 : (await readBasket()).length
  const basket = session?.citizenId ? await countMyChoices(session.citizenId) : visitorBasket > 0 ? visitorBasket : null
  return {
    user: session
      ? {
          fullName: session.fullName,
          // «فضاءاتك» (المدير، 08/12): حساب عندو أكثر من فضاء يختار وين يدخل — «فضائي» في الرأس، «ممنوع»، «ما لقيناهاش»
          home: spacesOf(session).length > 1 ? `/${locale}/connexion/espaces` : homeOf(session, locale),
          citizen: !!session.citizenId,
          supplier: !!session.supplierId,
          email: session.citizenId && session.email && !session.email.endsWith('.invalid') ? session.email : null,
        }
      : null,
    basket,
    basketHref: session ? '/citoyen/projet' : '/projet',
  }
}
