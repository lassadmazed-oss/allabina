import Link from 'next/link'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import { SiteArt } from '@/components/ds/auth/AuthArt'
import { Ic3d } from '@/components/ds/parts'
import { logoutAction } from '@/lib/actions/auth'
import { homeOf, spaceHref, spacesOf, type Session } from '@/lib/auth'
import { citizenNext } from '@/lib/form'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * «أنت داخل بهذا الحساب» (components/AccountGate.tsx، AlreadyIn) في إطار connexion.html: ما فماش منها في التصميم،
 * فتتعمل بقطعو — الشارة، العنوان، الحساب في كارت، والأزرار (الفضاء، «افتح فضاء الحريف»، «بدّل الحساب»). نفس
 * الكلام ونفس الروابط ونفس الخروج (logoutAction بالصفحة اللي يرجعلها والوجهة).
 */
export default function AlreadyInDs({
  locale,
  t,
  session,
  back,
  next,
  choose = false,
  children,
}: {
  locale: Locale
  t: Dict
  session: Session
  /** الصفحة التي يعود إليها بعد الخروج: connexion · citoyen/inscription · fournisseur/inscription */
  back: string
  /** الشاشة التي كان يقصدها: تبقى معه بعد الخروج (logoutAction يفحصها) */
  next?: string
  /** «فضاءاتك» بعد الدخول (./connexion/espaces): نفس القائمة، بعنوانها هي، بلا «إنت داخل أصلاً» */
  choose?: boolean
  children?: React.ReactNode
}) {
  const client = !!(next && !session.citizenId)
  const spaces = spacesOf(session)
  return (
    <AuthShell locale={locale} flow="login" art={<SiteArt locale={locale} />}>
      <section className="ax-view" data-view="already" data-root aria-labelledby="v-already-h">
        <span className="ax-badge-ic" aria-hidden="true">
          <Ic3d name="key" size={64} eager />
        </span>
        <h1 className="ax-h" id="v-already-h" tabIndex={-1}>
          {choose ? t.spaces.title : t.auth.alreadyTitle}
        </h1>
        <p className="ax-who">
          <b>{session.fullName}</b>
          <small>{t.auth.kinds[session.kind]}</small>
        </p>
        {/* جاء من زرّ يطلب حساب حريف وهو داخل بحساب آخر: نقول له علاش، وشنوّة يعمل */}
        <p id="already-body" className="ax-sub">
          {client ? t.auth.alreadyClient : choose ? t.v4public.login.chooseSub : t.auth.alreadyBody}
        </p>
        <div className="ax-acts">
          {client && (
            <Link id="already-open-client" className="ax-btn" href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(citizenNext(next ?? '', locale))}`}>
              <span className="ax-btn-t">{t.auth.openClient}</span>
            </Link>
          )}
          {spaces.length > 1 ? (
            spaces.map((space, i) => (
              <Link key={space} href={spaceHref(space, locale)} className={i === 0 && !client ? 'ax-btn' : 'ax-ghost'}>
                {i === 0 && !client ? <span className="ax-btn-t">{t.spaces[space]}</span> : t.spaces[space]}
              </Link>
            ))
          ) : (
            <Link href={homeOf(session, locale)} className={client ? 'ax-ghost' : 'ax-btn'}>
              {client ? t.auth.goHome : <span className="ax-btn-t">{t.auth.goHome}</span>}
            </Link>
          )}
          <form action={logoutAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={back} />
            {next && <input type="hidden" name="next" value={next} />}
            <button type="submit" className="ax-ghost">
              {t.auth.switchAccount}
            </button>
          </form>
        </div>
        {children}
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
