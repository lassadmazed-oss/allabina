import Link from 'next/link'
import AuthRuntime from '@/components/ds/auth/AuthRuntime'
import AuthShell from '@/components/ds/auth/AuthShell'
import { Ic3d } from '@/components/ds/parts'
import { logoutAction } from '@/lib/actions/auth'
import { homeOf, spaceHref, spacesOf, type Session, type SpaceKey } from '@/lib/auth'
import { phoneOfAlias } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import type { Dict, Locale } from '@/lib/i18n'
import { getUnreadBySpace } from '@/lib/notification-queries'
import '@/styles/v4/auth-spaces.css'

/** «فضاءاتك» (صاحب المشروع، 09/12/2026): كلّ فضاء بإيكونتو الثلاثية (الطقم المصنوع بالـAI) */
const SPACE_ICONS: Record<SpaceKey, string> = { client: 'house', company: 'shop', admin: 'team' }

/**
 * «أنت داخل بهذا الحساب» (components/AccountGate.tsx، AlreadyIn) في إطار connexion.html: ما فماش منها في التصميم،
 * فتتعمل بقطعو — العنوان، الحساب في سطر، والفضاءات (كروت كي يكونو زوز ولّا أكثر، «افتح فضاء الحريف»، «بدّل الحساب»).
 * نفس الكلام ونفس الروابط ونفس الخروج (logoutAction بالصفحة اللي يرجعلها والوجهة). الكروت (صاحب المشروع، 09/12/2026،
 * «I want a better option than this»): الشكل في styles/v4/auth-spaces.css.
 */
export default async function AlreadyInDs({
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
  // what is new in each space (the same counts as the space switchers' data-space-unread)
  const unread = spaces.length > 1 ? await getUnreadBySpace(session.userId, spaces) : {}
  // who: the name, and how he signs in (his phone when the login is a phone, else his e-mail)
  const phone = phoneOfAlias(session.email)
  const contact = phone ? phone.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3') : session.email
  const hints = t.v4public.login.spaceHints
  return (
    <AuthShell locale={locale} flow="login" after={children}>
      <section className="ax-view ax-spaces-v" data-view="already" data-root aria-labelledby="v-already-h">
        <h1 className="ax-h" id="v-already-h" tabIndex={-1}>
          {choose ? t.spaces.title : t.auth.alreadyTitle}
        </h1>
        {/* جاء من زرّ يطلب حساب حريف وهو داخل بحساب آخر: نقول له علاش، وشنوّة يعمل */}
        <p id="already-body" className="ax-sub">
          {client ? t.auth.alreadyClient : choose ? t.v4public.login.chooseSub : t.auth.alreadyBody}
        </p>
        {/* «فضاءاتك» (صاحب المشروع، 09/12/2026): الحساب في سطر واحد — الحرف الأوّل، الاسم، والتليفون ولّا الإيميل */}
        <p className="ax-me" id="already-who">
          <span className="ax-me-av" aria-hidden="true">
            {Array.from(session.fullName.trim())[0] ?? '·'}
          </span>
          <span className="ax-me-t">
            <b>{session.fullName}</b>
            {contact && (
              <small className="num" dir="ltr">
                {contact}
              </small>
            )}
          </span>
        </p>
        {client && (
          <div className="ax-acts">
            <Link id="already-open-client" className="ax-btn" href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(citizenNext(next ?? '', locale))}`}>
              <span className="ax-btn-t">{t.auth.openClient}</span>
            </Link>
          </div>
        )}
        {spaces.length > 1 ? (
          // every space a card, two a row (phone and wide screen): the whole card is the link
          <ul className="ax-spaces" id="already-spaces">
            {spaces.map((space) => (
              <li key={space}>
                <Link href={spaceHref(space, locale)} className="ax-space" data-space={space} aria-label={unread[space] ? `${t.spaces[space]} · ${t.notify.unread} ${unread[space]}` : undefined}>
                  <span className="ax-space-ic" aria-hidden="true">
                    <Ic3d name={SPACE_ICONS[space]} size={56} eager />
                  </span>
                  <b>{t.spaces[space]}</b>
                  <small>{hints[space]}</small>
                  {unread[space] ? (
                    <em className="ax-space-n num" data-space-unread={space} aria-hidden="true">
                      {unread[space]}
                    </em>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="ax-acts">
            <Link href={homeOf(session, locale)} className={client ? 'ax-ghost' : 'ax-btn'}>
              {client ? t.auth.goHome : <span className="ax-btn-t">{t.auth.goHome}</span>}
            </Link>
          </div>
        )}
        {/* «اخرج وادخل بحساب آخر»: سطر هادي تحت، موش زرّ ثالث */}
        <form action={logoutAction} className="ax-switch">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="back" value={back} />
          {next && <input type="hidden" name="next" value={next} />}
          <button type="submit" className="ax-switch-b">
            {t.auth.switchAccount}
          </button>
        </form>
      </section>
      <AuthRuntime fr={locale === 'fr'} />
    </AuthShell>
  )
}
