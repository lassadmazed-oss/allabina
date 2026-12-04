import Link from 'next/link'
import { getSession, homeOf } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { btnPrimary } from '@/components/ui'
import { NOINDEX } from '@/lib/seo'

export const metadata = NOINDEX

/** صفحة المنع: تقول ما وقع وأين يذهب، ولا تكشف ما وراء الباب */
export default async function ForbiddenPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await getSession()

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="max-w-md rounded-2xl border border-line bg-surface p-6 text-center">
        <h1 className="display text-xl font-bold text-brand">{t.auth.forbiddenTitle}</h1>
        <p className="mt-2 text-sm text-muted">{t.auth.forbiddenBody}</p>
        <Link href={session ? homeOf(session, locale) : `/${locale}/connexion`} className={`${btnPrimary} mt-5`}>
          {session ? t.auth.goHome : t.common.login}
        </Link>
      </div>
    </div>
  )
}
