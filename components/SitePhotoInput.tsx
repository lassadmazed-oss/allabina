'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { uploadSitePhotosAction } from '@/lib/actions/sites'
import { shrinkBatch } from '@/lib/photo-shrink'

/**
 * صور الحضيرة من الهاتف.
 *
 * صورة الهاتف خمسة ميغا وأكثر، وسقف الطلب على الاستضافة 4,5 ميغا: الصورة تُصغَّر هنا
 * (أطول ضلع 1600 نقطة، JPEG) قبل أن تُبعث، وتُبعث الصور رفعةً رفعةً. الخادم يفحص كلّ
 * واحدة من جديد (النوع من بايتاتها، الحجم): التصغير راحة، لا حراسة.
 */

type Labels = { pick: string; caption: string; send: string; preparing: string; sending: string; chosen: string }

export default function SitePhotoInput({
  locale,
  projectId,
  date,
  perUpload,
  donePath,
  labels,
  errors,
}: {
  locale: string
  projectId: string
  date: string
  perUpload: number
  /** الصفحة التي تُفتح بعد آخر رفعة */
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (files.length === 0 || busy) return
    const caption = String(new FormData(event.currentTarget).get('caption') ?? '')
    setError('')
    for (let i = 0; i < files.length; i += perUpload) {
      setBusy(labels.preparing)
      const batch = files.slice(i, i + perUpload)
      const parts = await shrinkBatch(batch)
      if (!parts) {
        setBusy('')
        setError(errors.file_too_big ?? errors.generic)
        return
      }

      for (const part of parts) {
        const form = new FormData()
        form.set('locale', locale)
        form.set('project_id', projectId)
        form.set('date', date)
        form.set('caption', caption)
        for (const f of part) form.append('photos', f)
        setBusy(labels.sending)
        const result = await uploadSitePhotosAction(form).catch(() => ({ ok: false, error: 'generic' }))
        if (!result.ok) {
          setBusy('')
          setError(errors[result.error ?? 'generic'] ?? errors.generic)
          router.refresh()
          return
        }
      }
    }
    setFiles([])
    setBusy('')
    router.replace(donePath)
    router.refresh()
  }

  return (
    <form onSubmit={send} className="grid gap-3">
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong bg-canvas px-4 py-5 text-center transition hover:border-brand">
        <span className="display text-base font-bold text-brand">{labels.pick}</span>
        {files.length > 0 && (
          <span className="text-sm text-ink-soft">
            <span className="num font-bold">{files.length}</span> {labels.chosen}
          </span>
        )}
        <input
          id="site-photos"
          type="file"
          data-own-size=""
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            setError('')
            setFiles([...(e.target.files ?? [])])
          }}
        />
      </label>
      <input id="site-photos-caption" name="caption" maxLength={160} placeholder={labels.caption} className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-brand focus:outline-none" />
      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={files.length === 0 || busy !== ''}
        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-4 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50"
      >
        {busy || labels.send}
      </button>
    </form>
  )
}
