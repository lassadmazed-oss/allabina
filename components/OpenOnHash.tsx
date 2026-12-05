'use client'

import { useEffect } from 'react'

/**
 * نافذة «اطلب أن يتّصلوا بك» في صفحة الشركة («شركاء اللّبنة»، 05/12/2026) هي `popover`: تتحلّ بالزرّ بلا
 * جافاسكريبت. هذا يحلّها زادة كي العنوان فيه `#contact` — الروابط من صفحات أخرى («استشر المعماري» على تصميم، البنوك،
 * الكاتالوج) والرجوع بعد الإرسال (`?ok=…#contact`): رسالة النجاح ولّا الغلطة تبان داخلها.
 *
 * متصفّح قديم بلا popover: العنصر يبان في بلاصتو في الصفحة، والرابط `#contact` ينزل ليه — ما نعملو شيء.
 */
export default function OpenOnHash({ id }: { id: string }) {
  useEffect(() => {
    const el = document.getElementById(id)
    if (!el || typeof el.showPopover !== 'function') return
    const open = () => {
      try {
        if (!el.matches(':popover-open')) el.showPopover()
      } catch {
        // مسكّرة ولّا مخبّية: ما فمّا شيء نعملوه
      }
    }
    const fromHash = () => {
      if (window.location.hash === `#${id}`) open()
    }
    // رابط «#contact» في نفس الصفحة (حتّى كي العنوان فيه #contact من قبل)
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null
      if (a && a.getAttribute('href') === `#${id}`) {
        e.preventDefault()
        open()
      }
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('hashchange', fromHash)
      document.removeEventListener('click', onClick)
    }
  }, [id])
  return null
}
