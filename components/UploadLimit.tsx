'use client'

import { useEffect } from 'react'
import { shrink } from '@/lib/photo-shrink'

/**
 * حارس حجم الملفّات وتصغير الصور تلقائياً قبل البعث:
 * - كلّ صورة يختارها أو يصوّرها المستخدم في أيّ استمارة (مزوّد، معماري، حريف، إدارة) تُصغَّر تلقائياً في المتصفّح
 *   (أطول ضلع 1600px، ثمّ 1280px إن بقيت كبيرة) باش المنصّة تبقى خفيفة وسريعة ولا تضيع الصور فوق سقف الاستضافة.
 * - الخانات التي تدير تصغيرها/رفعها بنفسها تحمل `data-own-size` وتبقى كما هي.
 */
export const UPLOAD_FORM_MAX_BYTES = 4 * 1024 * 1024

/**
 * خانة تصغّر ولّا ترفع وحدها (صور الحضيرة والقصّة والبون، فيديوهات القصّة): الحارس ما يحسبهاش (28/11/2026).
 */
export const OWN_SIZE_ATTRIBUTE = 'data-own-size'

const SHRINK_THRESHOLD_BYTES = 320 * 1024
const SHRINK_SECOND_PASS_BYTES = 850 * 1024

function isShrinkableImage(file: File): boolean {
  if (!file.type.startsWith('image/')) return false
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return false
  return file.size > SHRINK_THRESHOLD_BYTES
}

async function compressImageFile(file: File): Promise<File> {
  let out = await shrink(file, 1600, 0.8)
  if (out.size > SHRINK_SECOND_PASS_BYTES) {
    out = await shrink(file, 1280, 0.72)
  }
  if (out.size >= file.size) return file
  const stem = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return new File([out], `${stem}.jpg`, { type: out.type || 'image/jpeg', lastModified: file.lastModified })
}

export default function UploadLimit({ message }: { message: string }) {
  useEffect(() => {
    const check = async (event: Event) => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || input.type !== 'file') return
      if (input.hasAttribute(OWN_SIZE_ATTRIBUTE)) {
        input.setCustomValidity('')
        return
      }

      const raw = [...(input.files ?? [])]
      if (raw.some(isShrinkableImage) && typeof DataTransfer !== 'undefined') {
        try {
          const shrunk = await Promise.all(raw.map((f) => (isShrinkableImage(f) ? compressImageFile(f) : Promise.resolve(f))))
          const dt = new DataTransfer()
          for (const f of shrunk) dt.items.add(f)
          input.files = dt.files
        } catch {
          // لو تعذّر التصغير في متصفّح قديم نكمّل بفحص الحجم العادي
        }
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
