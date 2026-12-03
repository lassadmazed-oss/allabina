'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

/** غاب التطبيق (تليفون مسكّر، تطبيق آخر) أقلّ من هذا: ما نسألوش */
const AWAY_MS = 60_000

/**
 * كي ترجع للتطبيق، يرجع للنسخة الجديدة (السرعة 6، 03/12/2026 — «مازال رزين ياسر»).
 *
 * سجلّ Vercel: التطبيق اللي يقعد محلول على التليفون يقعد مربوط بالنسخة اللي حلّ منها (حتّى 12 ساعة)، حتّى كي
 * ننشرو نسخة جديدة. النسخة القديمة تبرد (الكرون يسخّن الجديدة برك)، فكلّ ضغطة بعد شويّة غياب تستنّى ثواني —
 * والميزات الجديدة ما تبانش. كي يرجع التطبيق بعد دقيقة غياب ولّا أكثر: نسألو /api/version، وكانت النسخة
 * تبدّلت نعاودو نحلّو نفس الصفحة من النسخة الجديدة (السخونة).
 *
 * ما نعاودوش نحلّو كان كتبت حاجة في الصفحة هذي (استمارة، نصّ…): ما يضيع حتّى حرف. `build` يجي من الخادم
 * (VERCEL_DEPLOYMENT_ID)؛ فارغ (على الجهاز، نسخة تجربة بلاش) ← ما يعمل شي.
 */
export default function FreshOnResume({ build }: { build: string }) {
  const pathname = usePathname()
  const typed = useRef(false)

  // صفحة جديدة: اللي كتبتو في الصفحة اللي قبلها تبعث ولّا تخلّى
  useEffect(() => {
    typed.current = false
  }, [pathname])

  useEffect(() => {
    if (!build) return
    let awaySince = document.visibilityState === 'hidden' ? Date.now() : 0
    let asking = false

    const onTyping = (event: Event) => {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) typed.current = true
      else if (target instanceof HTMLElement && target.isContentEditable) typed.current = true
    }

    const ask = async () => {
      if (asking || typed.current) return
      asking = true
      try {
        const response = await fetch('/api/version', { cache: 'no-store' })
        if (!response.ok) return
        const live: unknown = ((await response.json()) as { build?: unknown }).build
        if (typeof live === 'string' && live !== '' && live !== build && !typed.current && document.visibilityState === 'visible') window.location.reload()
      } catch {
        // بلا أنترنت ولّا خطأ: نخلّيو الصفحة كيما هي
      } finally {
        asking = false
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        awaySince = Date.now()
        return
      }
      if (awaySince && Date.now() - awaySince >= AWAY_MS) void ask()
      awaySince = 0
    }
    // آيفون يرجّع الصفحة من الذاكرة (bfcache) كي ترجع لتاب قديم
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void ask()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onPageShow)
    document.addEventListener('input', onTyping, true)
    document.addEventListener('change', onTyping, true)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
      document.removeEventListener('input', onTyping, true)
      document.removeEventListener('change', onTyping, true)
    }
  }, [build])

  return null
}
