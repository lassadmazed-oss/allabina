import NotFoundV4View, { type NotFoundV4Texts } from '@/components/ds/v4/NotFoundV4View'
import { getDict, type Locale } from '@/lib/i18n'

/**
 * كلّ صفحة ما تتلقاش (`notFound()` في أيّ صفحة، ولّا عنوان مكسور عبر `[...introuvable]`) تجي هنا
 * (25/11/2026: إشعار تقرير الورشة كان يحلّ صفحة Next البيضاء بالإنجليزي). من هو داخل يرجع لفضائه.
 *
 * بلا جلسة في الخادم (04/12/2026، «سرعة الصفحات العمومية»): Next يرسم هذه الحدود مع كلّ صفحة تحت [locale]،
 * فكي كانت تقرا الجلسة الصفحات الكلّ ترجع تترسم في كلّ طلب وما تتخبّاش. الحساب يتعرف في المتصفّح.
 *
 * V4 (07/12/2026): شاشة «باب» بالتصويرة والأبواب الأربعة (components/ds/v4/NotFoundV4.tsx).
 */
export default function NotFound() {
  const texts = (locale: Locale): NotFoundV4Texts => {
    const t = getDict(locale)
    return {
      title: t.auth.notFoundTitle,
      body: t.auth.notFoundBody,
      home: t.auth.notFoundHome,
      goHome: t.auth.goHome,
      contact: t.auth.notFoundContact,
      back: t.common.back,
      chip: t.v4public.notFound.chip,
      doors: t.v4public.doors,
    }
  }
  return <NotFoundV4View texts={{ ar: texts('ar'), fr: texts('fr') }} />
}
