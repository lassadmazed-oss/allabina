'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { freshHref } from '@/lib/fresh-nav'

/** غاب التطبيق (تليفون مسكّر، تطبيق آخر) أقلّ من هذا: ما نسألوش */
const AWAY_MS = 60_000
/** بين سؤالين وهو يخدم (تنقّل، رجوع للنافذة) */
const ASK_EVERY_MS = 60_000

/**
 * كي ترجع للتطبيق، يرجع للنسخة الجديدة (السرعة 6، 03/12/2026 — «مازال رزين ياسر»).
 *
 * سجلّ Vercel: التطبيق اللي يقعد محلول على التليفون يقعد مربوط بالنسخة اللي حلّ منها (حتّى 12 ساعة)، حتّى كي
 * ننشرو نسخة جديدة. النسخة القديمة تبرد (الكرون يسخّن الجديدة برك)، فكلّ ضغطة بعد شويّة غياب تستنّى ثواني —
 * والميزات الجديدة ما تبانش. كي يرجع التطبيق بعد دقيقة غياب ولّا أكثر: نسألو /api/version، وكانت النسخة
 * تبدّلت نعاودو نحلّو نفس الصفحة من النسخة الجديدة (السخونة).
 *
 * وهو يخدم (السرعة 10، 04/12/2026): السجلّ ورّى إلّي 25–40 % من طلبات الفريق تمشي لنسخ تبدّلت (وسط 3 دقايق بعد
 * النشر، وحتّى ساعتين)، خاطر اللي يقعد يضغط ولّا يخلّي النافذة محلولة على الحاسوب ما يغيبش. كلّ تنقّل ولّا رجوع
 * للنافذة (مرّة في الدقيقة على الأكثر) نسألو؛ وكانت تبدّلت، ما نقطعوش عليه الصفحة اللي يقرا فيها: الرابط اللي
 * يضغط عليه من بعد يتحلّ كامل من النسخة الجديدة (lib/fresh-nav.ts) عوض تنقّل داخلي في القديمة.
 *
 * ما نعاودوش نحلّو كان كتبت حاجة في الصفحة هذي (استمارة، نصّ…): ما يضيع حتّى حرف. `build` يجي من الخادم
 * (VERCEL_DEPLOYMENT_ID)؛ فارغ (على الجهاز، نسخة تجربة بلاش) ← ما يعمل شي.
 */
export default function FreshOnResume({ build }: { build: string }) {
  const pathname = usePathname()
  const typed = useRef(false)
  const ask = useRef<((mode: 'reload' | 'mark') => void) | null>(null)

  // صفحة جديدة: اللي كتبتو في الصفحة اللي قبلها تبعث ولّا تخلّى؛ ونسألو كان فاتت دقيقة
  useEffect(() => {
    typed.current = false
    ask.current?.('mark')
  }, [pathname])

  useEffect(() => {
    if (!build) return
    let awaySince = document.visibilityState === 'hidden' ? Date.now() : 0
    let asking = false
    // الصفحة توّا جات من الخادم: النسخة متاعها هي الحيّة
    let lastAsk = Date.now()
    let stale = false

    const onTyping = (event: Event) => {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) typed.current = true
      else if (target instanceof HTMLElement && target.isContentEditable) typed.current = true
    }

    /** reload: رجع بعد غياب ← نفس الصفحة من الجديدة توّا. mark: يخدم ← الضغطة الجاية برك */
    const askVersion = async (mode: 'reload' | 'mark') => {
      if (asking) return
      if (mode === 'reload' && typed.current) return
      // عرفناها من قبل: الرجوع بعد غياب يحلّ الجديدة توّا، وغيرو يستنّى الضغطة
      if (stale) {
        if (mode === 'reload' && document.visibilityState === 'visible') window.location.reload()
        return
      }
      if (mode === 'mark' && Date.now() - lastAsk < ASK_EVERY_MS) return
      asking = true
      lastAsk = Date.now()
      try {
        const response = await fetch('/api/version', { cache: 'no-store' })
        if (!response.ok) return
        const live: unknown = ((await response.json()) as { build?: unknown }).build
        if (typeof live !== 'string' || live === '' || live === build) return
        if (mode === 'reload' && !typed.current && document.visibilityState === 'visible') window.location.reload()
        else stale = true
      } catch {
        // بلا أنترنت ولّا خطأ: نخلّيو الصفحة كيما هي
      } finally {
        asking = false
      }
    }
    ask.current = (mode) => void askVersion(mode)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        awaySince = Date.now()
        return
      }
      if (awaySince && Date.now() - awaySince >= AWAY_MS) void askVersion('reload')
      awaySince = 0
    }
    // آيفون يرجّع الصفحة من الذاكرة (bfcache) كي ترجع لتاب قديم
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void askVersion('reload')
    }
    // الحاسوب: النافذة تقعد ظاهرة ورا نوافذ أخرى (ما فمّاش غياب)، فنسألو كي يرجعلها
    const onFocus = () => void askVersion('mark')
    // قبل Next (التقاط على window): الرابط يتحلّ كامل من النسخة الجديدة
    const onClick = (event: MouseEvent) => {
      if (!stale || typed.current) return
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
      const href = freshHref(event, anchor instanceof HTMLAnchorElement ? anchor : null, window.location)
      if (!href) return
      event.preventDefault()
      event.stopPropagation()
      window.location.assign(href)
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('focus', onFocus)
    window.addEventListener('click', onClick, true)
    document.addEventListener('input', onTyping, true)
    document.addEventListener('change', onTyping, true)
    return () => {
      ask.current = null
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('click', onClick, true)
      document.removeEventListener('input', onTyping, true)
      document.removeEventListener('change', onTyping, true)
    }
  }, [build])

  return null
}
