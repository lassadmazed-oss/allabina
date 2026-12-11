'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { SpaceIcon } from '@/components/SpaceIcon'
import { prepareAgentStoryVideoAction, saveAgentStoryVideoAction, uploadAgentStoryPhotosAction } from '@/lib/actions/prospect-stories'
import { fillText, formatNumber } from '@/lib/format'
import { shrinkBatch } from '@/lib/photo-shrink'

/**
 * تصاور وفيديو قصّة النجاح متاع العون (11/12/2026، «يصور ولا يهبط صورة»). أربعة أبواب: «صوّر توّا» (كاميرا التليفون)،
 * «اختار تصاور»، «صوّر فيديو» (كاميرا الفيديو متاع التليفون) و«اختار فيديو». التصاور تتصغّر في المتصفّح وتتبعث رفعة
 * رفعة (سقف الاستضافة 4,5 ميغا)؛ الفيديو يمشي مباشرة للتخزين بعنوان موقّع، والخادم يفحص كلّ ملفّ.
 */

export type StoryUploadLabels = {
  photos: string
  take: string
  takeHint: string
  pick: string
  pickHint: string
  video: string
  record: string
  recordHint: string
  pickVideo: string
  pickVideoHint: string
  chosen: string
  clear: string
  send: string
  preparing: string
  sending: string
  uploading: string
  saving: string
  photosLeft: string
  videoDone: string
}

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

const PER_UPLOAD = 6

export default function StoryUpload({
  locale,
  storyId,
  photosLeft,
  videoAllowed,
  maxVideoBytes,
  labels,
  errors,
}: {
  locale: string
  storyId: string
  photosLeft: number
  videoAllowed: boolean
  maxVideoBytes: number
  labels: StoryUploadLabels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const add = (list: FileList | null) => {
    setError('')
    const picked = [...(list ?? [])].filter((f) => f.type.startsWith('image/') || f.type === '')
    setFiles((now) => [...now, ...picked].slice(0, photosLeft))
  }

  async function sendPhotos() {
    if (files.length === 0 || busy) return
    setError('')
    setBusy(labels.preparing)
    const parts = await shrinkBatch(files.slice(0, PER_UPLOAD))
    if (!parts) {
      setBusy('')
      setError(errors.file_too_big ?? errors.generic)
      return
    }
    let sent = 0
    for (const part of parts) {
      const form = new FormData()
      form.set('locale', locale)
      form.set('story', storyId)
      for (const f of part) form.append('photos', f)
      setBusy(`${labels.sending} ${sent + part.length}/${files.length}`)
      const result = await uploadAgentStoryPhotosAction(form).catch(() => ({ ok: false, error: 'generic' }))
      if (!result.ok) {
        setFiles(files.slice(sent))
        setBusy('')
        setError(errors[result.error ?? 'generic'] ?? errors.generic)
        router.refresh()
        return
      }
      sent += part.length
    }
    setFiles([])
    setBusy('')
    router.refresh()
  }

  async function sendVideo(file: File | undefined) {
    if (!file || busy) return
    setError('')
    if (file.size > maxVideoBytes) {
      setError(errors.video_too_big ?? errors.generic)
      return
    }
    const mime = file.type || 'video/mp4'
    const form = new FormData()
    form.set('locale', locale)
    form.set('story', storyId)
    form.set('mime', mime)
    form.set('size', String(file.size))
    setBusy(labels.uploading)
    const prepared = await prepareAgentStoryVideoAction(form).catch(() => ({ ok: false, error: 'generic' }) as Awaited<ReturnType<typeof prepareAgentStoryVideoAction>>)
    if (!prepared.ok || !prepared.url || !prepared.path) {
      setBusy('')
      setError(errors[prepared.error ?? 'generic'] ?? errors.generic)
      return
    }
    const done = await put(prepared.url, prepared.apikey, file, mime, (p) => setBusy(`${labels.uploading} ${p}%`))
    if (!done) {
      setBusy('')
      setError(errors.generic)
      return
    }
    setBusy(labels.saving)
    const save = new FormData()
    save.set('locale', locale)
    save.set('story', storyId)
    save.set('path', prepared.path)
    const saved = await saveAgentStoryVideoAction(save).catch(() => ({ ok: false, error: 'generic' }))
    setBusy('')
    if (!saved.ok) {
      setError(errors[saved.error ?? 'generic'] ?? errors.generic)
      return
    }
    router.refresh()
  }

  // لغة التصميم: مربّع أبيض بإطار متقطّع، الأيقونة على قرص، ويصفار شويّة عند المرور
  const tile = 'flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-white px-3 py-4 text-center transition hover:border-ink hover:bg-[#fbf5e4]'
  const off = busy !== ''

  return (
    <div className="grid gap-4" id="story-upload">
      {photosLeft > 0 && (
        <div className="grid gap-2">
          <p className="text-sm font-bold text-ink">
            {labels.photos} <span className="font-normal text-muted">· {fillText(labels.photosLeft, { n: formatNumber(photosLeft) })}</span>
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className={tile}>
              <SpaceIcon name="phone" size={30} />
              <span className="font-bold text-ink">{labels.take}</span>
              <span className="text-xs text-muted">{labels.takeHint}</span>
              <input id="story-camera" type="file" data-own-size="" accept="image/*" capture="environment" className="sr-only" disabled={off} onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
            </label>
            <label className={tile}>
              <SpaceIcon name="camera" ai="upload" size={30} />
              <span className="font-bold text-ink">{labels.pick}</span>
              <span className="text-xs text-muted">{labels.pickHint}</span>
              <input id="story-pick" type="file" data-own-size="" accept="image/*" multiple className="sr-only" disabled={off} onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
            </label>
          </div>
          {files.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
              <span>
                <span className="num font-bold">{files.length}</span> {labels.chosen}
              </span>
              <button type="button" onClick={() => setFiles([])} disabled={off} className="cursor-pointer font-semibold text-brand underline underline-offset-4">
                {labels.clear}
              </button>
              <button type="button" id="story-photos-send" onClick={sendPhotos} disabled={off} className="ak-btn ak-btn--primary ak-btn--sm">
                {labels.send}
              </button>
            </div>
          )}
        </div>
      )}

      {videoAllowed && (
        <div className="grid gap-2">
          <p className="text-sm font-bold text-ink">{labels.video}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className={tile}>
              <SpaceIcon name="phone" size={30} />
              <span className="font-bold text-ink">{labels.record}</span>
              <span className="text-xs text-muted">{labels.recordHint}</span>
              <input id="story-record" type="file" data-own-size="" accept="video/*" capture="environment" className="sr-only" disabled={off} onChange={(e) => (sendVideo(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
            <label className={tile}>
              <SpaceIcon name="camera" ai="upload" size={30} />
              <span className="font-bold text-ink">{labels.pickVideo}</span>
              <span className="text-xs text-muted">{labels.pickVideoHint}</span>
              <input id="story-pick-video" type="file" data-own-size="" accept="video/mp4,video/webm,video/quicktime" className="sr-only" disabled={off} onChange={(e) => (sendVideo(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
          </div>
        </div>
      )}

      {busy && (
        <p role="status" className="text-sm font-semibold text-ink-soft">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
    </div>
  )
}
