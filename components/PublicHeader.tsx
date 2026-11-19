import Link from 'next/link'
import BannerStrip from '@/components/BannerStrip'
import { logoutAction } from '@/lib/actions/auth'
import { homeOf, type Session } from '@/lib/auth'
import { countMyChoices } from '@/lib/board-queries'
import { formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { btnPrimary } from '@/components/ui'

/**
 * رأس الصفحات العمومية (§12.1): العلامة، المحاكي، اللغة الأخرى، والدخول —
 * أو اسم صاحب الحساب ورابط فضائه إن كان داخلاً.
 */
export default async function PublicHeader({
  locale,
  t,
  session,
  path = '',
}: {
  locale: Locale
  t: Dict
  session: Session | null
  /** مسار الصفحة بعد اللغة («/simulateur») — للتبديل إلى اللغة الأخرى */
  path?: string
}) {
  const other = locale === 'ar' ? 'fr' : 'ar'
  // «كلّ ما يختارو يمشيلو للباني نتاعو»: السلّة ظاهرة للحريف في كلّ صفحة، بعدد قطعها
  const basket = session?.kind === 'citizen' && session.citizenId ? await countMyChoices(session.citizenId) : null
  return (
    <>
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4">
        <Link href={`/${locale}`} className="display text-2xl font-extrabold text-brand">
          {t.brand}
        </Link>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link href={`/${locale}/simulateur`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.nav.simulator}
          </Link>
          <Link href={`/${locale}/architectes`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.nav.architects}
          </Link>
          <Link href={`/${locale}/modeles`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.site.models}
          </Link>
          <Link href={`/${locale}/choix`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.choices.nav}
          </Link>
          <Link href={`/${locale}/partenaires`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.partners.nav}
          </Link>
          <Link href={`/${locale}/realisations`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
            {t.nav.stories}
          </Link>
          <Link href={`/${locale}/financement`} className="hidden text-sm font-semibold text-brand underline-offset-4 hover:underline sm:inline">
            {t.nav.financing}
          </Link>
          <Link href={`/${locale}/offres`} className="hidden text-sm font-semibold text-brand underline-offset-4 hover:underline sm:inline">
            {t.site.offers}
          </Link>
          <Link href={`/${locale}/comment-ca-marche`} className="hidden text-sm font-semibold text-brand underline-offset-4 hover:underline sm:inline">
            {t.site.how}
          </Link>
          <Link href={`/${locale}/presentation`} className="hidden text-sm font-semibold text-brand underline-offset-4 hover:underline sm:inline">
            {t.site.about}
          </Link>
          <Link href={`/${other}${path}`} className="text-sm font-medium text-muted hover:text-brand">
            {t.common.otherLang}
          </Link>
          {basket !== null && (
            <Link href={`/${locale}/citoyen/projet`} className="inline-flex items-center gap-1.5 rounded-full border border-gold bg-gold-soft px-3 py-1 text-sm font-bold text-brand-deep">
              {t.nav.basket} <span className="num">{formatNumber(basket)}</span>
            </Link>
          )}
          {session ? (
            <>
              <Link href={homeOf(session, locale)} className={btnPrimary}>
                {session.fullName}
              </Link>
              {/* الخروج من هنا أيضاً: من يريد حساباً آخر لا يبحث عنه داخل فضائه */}
              <form action={logoutAction}>
                <input type="hidden" name="locale" value={locale} />
                <button type="submit" className="cursor-pointer text-sm font-medium text-muted underline-offset-4 hover:text-brand hover:underline">
                  {t.common.logout}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href={`/${locale}/citoyen/inscription`} className="hidden text-sm font-semibold text-brand underline-offset-4 hover:underline sm:inline">
                {t.auth.citizenSignup}
              </Link>
              <Link href={`/${locale}/connexion`} className={btnPrimary}>
                {t.common.login}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
      {/* «بانيير إشهاري، ديما موجود، رولون»: تحت الرأس في كلّ صفحة عمومية. بلا بانيير بعد، الدعوة تظهر في الأولى والدليل والباكات */}
      <BannerStrip locale={locale} t={t} invite={path === '' || path === '/partenaires' || path === '/packs' || path === '/publicite'} />
    </>
  )
}
