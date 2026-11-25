import NotFoundView, { type NotFoundTexts } from '@/components/NotFoundView'
import { getSession, homeOf } from '@/lib/auth'
import { getDict, type Locale } from '@/lib/i18n'

/**
 * كلّ صفحة ما تتلقاش (`notFound()` في أيّ صفحة، ولّا عنوان مكسور عبر `[...introuvable]`) تجي هنا
 * (25/11/2026: إشعار تقرير الورشة كان يحلّ صفحة Next البيضاء بالإنجليزي). من هو داخل يرجع لفضائه.
 */
export default async function NotFound() {
  const session = await getSession()
  const texts = (locale: Locale): NotFoundTexts => {
    const t = getDict(locale)
    return { title: t.auth.notFoundTitle, body: t.auth.notFoundBody, home: session ? t.auth.goHome : t.auth.notFoundHome, contact: t.auth.notFoundContact, back: t.common.back }
  }
  const home = (locale: Locale) => (session ? homeOf(session, locale) : `/${locale}`)
  return <NotFoundView texts={{ ar: texts('ar'), fr: texts('fr') }} homes={{ ar: home('ar'), fr: home('fr') }} signedIn={!!session} />
}
