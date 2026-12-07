import Link from 'next/link'
import ForbiddenActions from '@/components/ds/b6/ForbiddenActions'
import { BareBrand } from '@/components/ds/b6/parts'
import { Ic3d, pick } from '@/components/ds/parts'
import { DoorScreen } from '@/components/ds/v4/kit'
import { getDict, toLocale } from '@/lib/i18n'
import { NOINDEX } from '@/lib/seo'
import '@/styles/ds/style.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'

export const metadata = NOINDEX

/**
 * صفحة المنع: تقول ما وقع وأين يذهب، ولا تكشف ما وراء الباب.
 *
 * V4 (07/12/2026): شاشة «باب» كيما «ما لقيناهاش» (components/ds/v4/kit.tsx): التصويرة على جنب في الحاسوب وفوق في
 * التليفون والدرع عليها، العنوان، سطر، وزرّ واحد — فضاؤه لمن هو داخل، الدخول للزائر — يتختار في المتصفّح
 * (components/ds/b6/ForbiddenActions.tsx)، و«كلّمنا» رابط. ما تقراش الجلسة في الخادم: تتحضّر مرّة. سهم الرجوع يجي من
 * التخطيط (BareBack، صفحة بلا رأس).
 */
export default async function ForbiddenPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const L = pick(locale)

  return (
    <DoorScreen
      id="interdit"
      photo="phase-structure"
      brand={<BareBrand href={`/${locale}`} label={L('اللّبنة — الصفحة الرئيسية', 'Al Labina — accueil')} />}
      chip={
        <>
          <Ic3d name="key" size={28} eager />
          {t.v4public.forbidden.chip}
        </>
      }
      mark={
        <span className="v4-mark-ic">
          <Ic3d name="shield" size={96} eager />
        </span>
      }
      title={t.auth.forbiddenTitle}
      lead={t.auth.forbiddenBody}
      actions={
        <>
          <ForbiddenActions locale={locale} goHome={t.auth.goHome} login={t.common.login} />
          <Link href={`/${locale}/contact`} className="v4-link">
            {t.auth.notFoundContact}
          </Link>
        </>
      }
    />
  )
}
