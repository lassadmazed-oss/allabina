import Link from 'next/link'
import ForbiddenActions from '@/components/ds/b6/ForbiddenActions'
import { BareBrand } from '@/components/ds/b6/parts'
import { Ic3d, pick } from '@/components/ds/parts'
import { getDict, toLocale } from '@/lib/i18n'
import { NOINDEX } from '@/lib/seo'
import '@/styles/ds/style.css'
import '@/styles/ds-b6.css'

export const metadata = NOINDEX

/**
 * صفحة المنع: تقول ما وقع وأين يذهب، ولا تكشف ما وراء الباب.
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026)، كيما «ما لقيناهاش»: الأرضية الدافية بالشمس والنقاط، العلامة فوق،
 * الدرع في لوحة بيضاء، والأزرار الكبسولة. ما تقراش الجلسة في الخادم: تتحضّر مرّة، والزرّ (فضاؤه ولّا الدخول) يتختار
 * في المتصفّح (components/ds/b6/ForbiddenActions.tsx). سهم الرجوع يجي من التخطيط (BareBack، صفحة بلا رأس).
 */
export default async function ForbiddenPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)

  return (
    <div className="ds">
      <div id="interdit" className="b6-bare">
        <span className="pt-sun" aria-hidden="true"></span>
        <span className="pt-dotgrid" aria-hidden="true"></span>
        <div className="container b6-bare-top">
          <BareBrand href={`/${locale}`} label={L('اللّبنة — الصفحة الرئيسية', 'Al Labina — accueil')} />
        </div>
        <main className="container b6-bare-in">
          <span className="b6-tile" aria-hidden="true">
            <Ic3d name="shield" size={100} eager />
          </span>
          <p className="pt-chip b6-chip-top">
            <Ic3d name="key" size={36} eager />
            {L('باب مسكّر', 'Accès réservé')}
          </p>
          <h1>{t.auth.forbiddenTitle}</h1>
          <p className="b6-lead">{t.auth.forbiddenBody}</p>
          <div className="b6-acts">
            <ForbiddenActions locale={locale} goHome={t.auth.goHome} login={t.common.login} />
            <Link href={`/${locale}/contact`} className="btn btn-outline-dark btn-lg">
              {t.auth.notFoundContact}
            </Link>
          </div>
        </main>
      </div>
    </div>
  )
}
