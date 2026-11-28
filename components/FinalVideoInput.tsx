'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { prepareFinalVideoAction, saveFinalVideoAction } from '@/lib/actions/montage'
import { VIDEO_MAX_BYTES, videoMime } from '@/lib/story-media'

/**
 * الفيديو النهائي بعد المونتاج (25/11/2026): ملفّ يجي من برنامج المونتاج (CapCut ولّا غيرو). يطلع مباشرة للتخزين
 * بعنوان موقّع (حدّ Vercel 4.5 ميغا على الطلب)، ثمّ الخادم يفحصو ويسجّلو — نفس طريق فيديو القصّة.
 */

type Labels = { pick: string; caption: string; send: string; uploading: string; saving: string; tooBig: string }

/** يبعث الملفّ مباشرة للتخزين بعنوانو الموقّع، مع النسبة */
function put(url: string, apikey: string | undefined, body: Blob, mime: string, onProgress: (p: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('content-type', mime)
    xhr.setRequestHeader('x-upsert', 'false')
    if (apikey) xhr.setRequestHeader('apikey', apikey)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300)
    xhr.onerror = () => resolve(false)
    xhr.send(body)
  })
}

export default function FinalVideoInput({
  locale,
  projectId,
  labels,
  errors,
  donePath,
}: {
  locale: string
  projectId: string
  labels: Labels
  errors: Record<string, string>
  donePath: string
}) {
  const router = useRouter()
  const [file, setFile] = useState<File | null>(null)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function send() {
    if (!file || busy) return
    const mime = videoMime(file.type) ?? (/\.mov$/i.test(file.name) ? 'video/quicktime' : null)
    if (!mime) {
      setError(errors.video_type ?? errors.generic)
      return
    }
    if (file.size > VIDEO_MAX_BYTES) {
      setError(labels.tooBig)
      return
    }
    setError('')
    setBusy(labels.uploading)
    const form = new FormData()
    form.set('locale', locale)
    form.set('project_id', projectId)
    form.set('mime', mime)
    form.set('size', String(file.size))
    const prepared = await prepareFinalVideoAction(form).catch(() => ({ ok: false, error: 'generic' }) as Awaited<ReturnType<typeof prepareFinalVideoAction>>)
    if (!prepared.ok || !prepared.url || !prepared.path) {
      setBusy('')
      setError(errors[prepared.error ?? 'generic'] ?? errors.generic)
      return
    }
    const sent = await put(prepared.url, prepared.apikey, file, mime, (p) => setBusy(`${labels.uploading} ${p} %`))
    if (!sent) {
      setBusy('')
      setError(errors.generic)
      return
    }
    setBusy(labels.saving)
    const save = new FormData()
    save.set('locale', locale)
    save.set('project_id', projectId)
    save.set('path', prepared.path)
    save.set('caption', caption)
    const saved = await saveFinalVideoAction(save).catch(() => ({ ok: false, error: 'generic' }))
    if (!saved.ok) {
      setBusy('')
      setError(errors[saved.error ?? 'generic'] ?? errors.generic)
      return
    }
    setBusy('')
    setFile(null)
    setCaption('')
    router.replace(donePath)
    router.refresh()
  }

  return (
    <div id="final-video" className="grid gap-3">
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong bg-canvas px-4 py-5 text-center transition hover:border-brand">
        <span aria-hidden="true" className="text-3xl">
          🎬
        </span>
        <span className="display text-base font-bold text-brand">{file ? file.name : labels.pick}</span>
        <input
          id="final-video-file"
          type="file"
          data-own-size=""
          accept="video/mp4,video/webm,video/quicktime,.mov"
          className="sr-only"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null)
            setError('')
          }}
        />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-xs font-semibold text-ink-soft">{labels.caption}</span>
        <textarea
          id="final-video-caption"
          rows={3}
          maxLength={2000}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-7 text-ink focus:border-brand focus:outline-none"
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm font-semibold text-bad">
          {error}
        </p>
      )}
      <div>
        <button
          id="final-video-send"
          type="button"
          onClick={send}
          disabled={!file || Boolean(busy)}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50"
        >
          {busy || labels.send}
        </button>
      </div>
    </div>
  )
}
