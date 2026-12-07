'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import Icon from '@/components/Icon'
import { backTarget, isBarePath, localeOf, parentOf, withLocale } from '@/lib/back'
import { installTrail, readTrail } from '@/lib/nav-trail'

// سجلّ الصفحات يُركَّب مع تحميل هذا الملفّ — قبل أوّل انتقال. الملفّ في تخطيط الموقع كلّه (`BareBack`).
installTrail()

/** كم ننتظر الرجوع قبل أن نقول «ما تحرّك شيء»، فنطلع للصفحة الأمّ: الفلاش لا يبقى ميّتاً أبداً */
const STUCK_MS = 900
/** رجوع في الطريق: ضغطة ثانية قبل أن يصل لا تُحسب (وإلّا رجع صفحتين) */
let traversing = false
/** كم ننتظر غلق التبويب قبل أن نقول «المتصفّح ما خلّاش»، فنطلع للصفحة الأمّ */
const CLOSE_MS = 400

/**
 * «كي نحبّ نرجع … ما يرجّعنيش وين كنت» (05/12/2026): تبويب فتحتو صفحة منّا (`rel="opener"`: «سياسة الخصوصية»
 * وسط التسجيل، معاينة الإدارة) وما مشى فيه حتّى خطوة. الفلاش يسكّرو ويرجّعو للتبويب اللي جا منو، بنموذجو
 * كيف ما خلّاه — موش للصفحة الأولى في تبويب جديد.
 */
function openedByUs(): boolean {
  try {
    return window.history.length === 1 && !!window.opener && window.opener.location.origin === window.location.origin
  } catch {
    // التبويب اللي فتحو موش منّا: ما نلمسوهش
    return false
  }
}

/**
 * الفلاش «رجوع» — في كلّ صفحة ما عدا الأولى (24/11/2026، «ديما ثمّ فلاش يرجّعني»).
 *
 * يرجّع للصفحة اللي قبلها بمنطق تطبيق (lib/back.ts): ضغطة واحدة تخرج من الشاشة مهما حُفظ فيها، ولا رجوع
 * إلى صفحة دخول ولا إلى نموذج أُرسل. ومن دخل مباشرة إلى صفحة (رابط في رسالة) يطلع للصفحة الأمّ.
 * وهو رابط حقيقي للصفحة الأمّ: يشتغل قبل أن يجهز السكريبت وبلاه.
 *
 * `signedIn`: صاحب الحساب داخل (الفضاءات دائماً؛ الصفحات العمومية حسب الجلسة).
 * `text`: الكلمة بجانب السهم (الحاسوب). بلاها السهم وحده، والكلمة لقارئ الشاشة.
 * `children`: سهم وكلمة بشكل آخر (صفحات الدخول متاع التصميم، «رجوع للموقع»، 07/12/2026) — نفس الرجوع.
 */
export default function BackArrow({ label, signedIn = false, text = false, className = '', children }: { label: string; signedIn?: boolean; text?: boolean; className?: string; children?: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const parent = parentOf(pathname)
  if (!parent) return null
  const up = parent

  function back(event: React.MouseEvent<HTMLAnchorElement>) {
    // ضغطة «افتح في تبويب جديد»: الرابط العادي للصفحة الأمّ
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (traversing) return

    const trail = readTrail()
    const target = trail ? backTarget(trail.urls, trail.index, signedIn) : null
    const url = trail && target !== null ? trail.urls[target] : null
    const steps = trail && target !== null ? trail.index - target : 0
    // لا «قبلها» نعرفها (دخول مباشر، سجلّ غير مؤكَّد): الصفحة الأمّ تأخذ مكان هذه، فلا يدور الفلاش بينهما
    if (!url || steps < 1 || steps > window.history.length - 1) {
      if (openedByUs()) {
        window.close()
        // المتصفّح ما خلّاش يتسكّر: الصفحة الأمّ كيف قبل
        window.setTimeout(() => {
          if (!window.closed) router.replace(up)
        }, CLOSE_MS)
        return
      }
      router.replace(up)
      return
    }
    // بدّل اللغة في الطريق: الصفحة السابقة بلغته الحالية، لا باللغة التي زارها بها
    const locale = localeOf(pathname)
    if (locale && localeOf(url) !== locale) {
      router.replace(withLocale(url, locale))
      return
    }

    const from = window.location.href
    let leaving = false
    const onLeave = () => {
      leaving = true
    }
    const arrived = () => {
      traversing = false
    }
    traversing = true
    window.addEventListener('pagehide', onLeave, { once: true })
    window.addEventListener('beforeunload', onLeave, { once: true })
    window.addEventListener('popstate', arrived, { once: true })
    window.history.go(-steps)
    window.setTimeout(() => {
      window.removeEventListener('pagehide', onLeave)
      window.removeEventListener('beforeunload', onLeave)
      window.removeEventListener('popstate', arrived)
      traversing = false
      if (!leaving && window.location.href === from) router.replace(up)
    }, STUCK_MS)
  }

  return (
    <Link href={up} replace prefetch={false} onClick={back} data-back aria-label={text ? undefined : label} title={text ? undefined : label} className={className}>
      {children ?? (
        <>
          <Icon name="back" className="size-6 rtl:-scale-x-100" />
          {text && <span>{label}</span>}
        </>
      )}
    </Link>
  )
}

/**
 * صفحات الدخول والتسجيل و«ممنوع» بلا رأس: فلاشها يطفو في أعلاها. يُرسم من تخطيط الموقع كلّه، فلا صفحة
 * منها تُنسى — ومعه يُحمَّل سجلّ الصفحات في كلّ صفحة.
 */
export function BareBack({ label }: { label: string }) {
  const pathname = usePathname()
  if (!isBarePath(pathname)) return null
  return (
    <div className="no-print fixed start-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30">
      <BackArrow label={label} className="grid size-11 place-items-center rounded-full border border-line bg-surface text-brand shadow-sm hover:bg-surface-2" />
    </div>
  )
}
