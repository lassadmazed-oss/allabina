'use client'

import { useEffect } from 'react'

/**
 * حارس حجم الملفّات قبل البعث (مراجعة 21/11/2026): الاستضافة تقبل في الطلب الواحد حوالي 4,5 ميغا،
 * والملفّ الأكبر كان يطيح بلا كلمة تفهم. هنا: كي يختار أيّ واحد ملفّاً، نحسب ملفّات نفس الاستمارة،
 * وإن فاتت الحدّ المتصفّح نفسه يمنع البعث ويقول السبب على الخانة.
 * مركَّب مرّة واحدة في الصفحة، ويخدم على كلّ استمارة فيها ملفّ.
 */
export const UPLOAD_FORM_MAX_BYTES = 4 * 1024 * 1024

/**
 * خانة تصغّر ولّا ترفع وحدها (صور الحضيرة والقصّة والبون، فيديوهات القصّة): الحارس ما يحسبهاش (28/11/2026).
 * كان يجمع حجم الصور قبل ما تتصغّر (عشرة صور آيفون فوق الأربعة ميغا)، يعلّم الخانة غالطة، والمتصفّح يمنع
 * الزرّ — فالتصغير والرفع ما يبداوش أصلاً، وتطلع «الملفّات كبيرة» على صور كانت باش تتصغّر.
 */
export const OWN_SIZE_ATTRIBUTE = 'data-own-size'

export default function UploadLimit({ message }: { message: string }) {
  useEffect(() => {
    const check = (event: Event) => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || input.type !== 'file') return
      if (input.hasAttribute(OWN_SIZE_ATTRIBUTE)) {
        input.setCustomValidity('')
        return
      }
      const scope: ParentNode = input.form ?? document
      const inputs = [...scope.querySelectorAll<HTMLInputElement>('input[type="file"]')].filter((el) => !el.hasAttribute(OWN_SIZE_ATTRIBUTE))
      const total = inputs.reduce((sum, el) => sum + [...(el.files ?? [])].reduce((s, f) => s + f.size, 0), 0)
      for (const el of inputs) el.setCustomValidity('')
      if (total > UPLOAD_FORM_MAX_BYTES) {
        input.setCustomValidity(message)
        input.reportValidity()
      }
    }
    document.addEventListener('change', check, true)
    return () => document.removeEventListener('change', check, true)
  }, [message])
  return null
}
