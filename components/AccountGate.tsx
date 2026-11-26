import Link from 'next/link'
import { BrandLogo, BrandMark } from '@/components/Brand'
import { devLoginAction, logoutAction } from '@/lib/actions/auth'
import { homeOf, spaceHref, spacesOf, type Session } from '@/lib/auth'
import { DEV_ACCOUNTS } from '@/lib/dev-login'
import { citizenNext } from '@/lib/form'
import type { Dict, Locale } from '@/lib/i18n'
import { Banner, btnGhost, btnPrimary, btnSmall } from '@/components/ui'

/**
 * صفحات الدخول والتسجيل لمن هو داخلٌ أصلاً.
 *
 * كانت ترسله إلى فضائه بلا كلمة: من دخل بحساب مزوّد ثمّ أراد حساب الإدارة أو
 * حساب مواطن يضغط «دخول» فيجد نفسه في فضاء المزوّد، ولا يفهم لماذا. الآن تقول
 * له بأيّ حساب هو داخل، وتعرض عليه فضاءه أو الخروج ليدخل بغيره.
 */
export function AlreadyIn({
  locale,
  t,
  session,
  back,
  next,
  children,
}: {
  locale: Locale
  t: Dict
  session: Session
  /** الصفحة التي يعود إليها بعد الخروج: connexion · citoyen/inscription · fournisseur/inscription */
  back: string
  /** الشاشة التي كان يقصدها: تبقى معه بعد الخروج (logoutAction يفحصها) */
  next?: string
  children?: React.ReactNode
}) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href={`/${locale}`} className="mx-auto block w-fit">
          <BrandLogo alt={t.brand} className="h-16 w-auto sm:h-20" />
        </Link>
        <div className="mt-6 rounded-2xl border border-line bg-surface p-6">
          <h1 className="display text-xl font-bold text-brand">{t.auth.alreadyTitle}</h1>
          <p className="mt-3 rounded-lg bg-canvas px-3 py-2">
            <span className="block font-semibold text-ink">{session.fullName}</span>
            <span className="block text-xs text-muted">{t.auth.kinds[session.kind]}</span>
          </p>
          {/* جاء من زرّ يطلب حساب حريف («ابعث مطلبك توّا») وهو داخل بحساب آخر: نقول له علاش، وشنوّة يعمل */}
          <p id="already-body" className="mt-3 text-sm leading-7 text-muted">
            {next && !session.citizenId ? t.auth.alreadyClient : t.auth.alreadyBody}
          </p>
          <div className="mt-5 grid gap-2">
            {/* الحساب الواحد (الدفعة الثانية): ما عندوش فضاء حريف وجاء يقصد شاشة حريف؟ يتحلّ في نفس الحساب */}
            {next && !session.citizenId && (
              <Link id="already-open-client" href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(citizenNext(next, locale))}`} className={btnPrimary}>
                {t.auth.openClient}
              </Link>
            )}
            {/* الحساب الواحد (26/11/2026): عندو أكثر من فضاء؟ كلّ فضاء بزرّو */}
            {spacesOf(session).length > 1 ? (
              spacesOf(session).map((space, i) => (
                <Link key={space} href={spaceHref(space, locale)} className={i === 0 && !(next && !session.citizenId) ? btnPrimary : btnGhost}>
                  {t.spaces[space]}
                </Link>
              ))
            ) : (
              <Link href={homeOf(session, locale)} className={next && !session.citizenId ? btnGhost : btnPrimary}>
                {t.auth.goHome}
              </Link>
            )}
            <form action={logoutAction} className="grid">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="back" value={back} />
              {next && <input type="hidden" name="next" value={next} />}
              <button type="submit" className={btnGhost}>
                {t.auth.switchAccount}
              </button>
            </form>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

/**
 * دخول سريع بحسابات التجربة. لا يُعرض إلّا إذا قالت الصفحة إنّنا على جهاز
 * التطوير (devLoginEnabled)، والعملية تعيد الفحص نفسه على الخادم.
 */
export function DevLogin({ locale, t, missing }: { locale: Locale; t: Dict; missing?: boolean }) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-gold bg-surface p-4">
      <h2 className="text-sm font-bold text-brand">{t.auth.devTitle}</h2>
      <p className="mt-1 text-xs text-muted">{t.auth.devLede}</p>
      {missing && (
        <div className="mt-3">
          <Banner tone="warn">{t.auth.devMissing}</Banner>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {DEV_ACCOUNTS.map((account) => (
          <form key={account.id} action={devLoginAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="account" value={account.id} />
            <button type="submit" className={`${account.id === 'direction' ? btnPrimary : btnGhost} ${btnSmall}`}>
              {locale === 'ar' ? account.ar : account.fr}
            </button>
          </form>
        ))}
      </div>
    </div>
  )
}
