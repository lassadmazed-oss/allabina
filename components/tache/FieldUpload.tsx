'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { SpaceIcon } from '@/components/SpaceIcon'
import { tachePhotoUploadAction, tacheVideoPrepareAction, tacheVideoSaveAction } from '@/lib/actions/taches'
import { shrinkBatch } from '@/lib/photo-shrink'
import { VIDEO_MAX_BYTES, videoMime } from '@/lib/story-media'
import { SHRINK_ABOVE_BYTES, put, shrinkVideo } from '@/lib/video-client'

/**
 * T1 «التصوير الميداني» (07/12/2026): تصاور وفيديوهات بلا عدد، من الكاميرا ولّا من التليفون. كلّ شيء يتصغّر هنا قبل
 * ما يطلع: التصاور رفعة رفعة تحت سقف الاستضافة (4 ميغا)، والفيديو يتصغّر ثمّ يطلع مباشرة للتخزين بعنوان موقّع
 * (نفس استثناء الفيديو). ضغطة وحدة ← المونتاج، قصص النجاح وتقرير الجمعة (الخام متاع الورشة).
 */

type Labels = {
  takePhoto: string
  takePhotoHint: string
  takeVideo: string
  takeVideoHint: string
  pick: string
  pickHint: string
  phase: string
  noPhase: string
  caption: string
  chosen: string
  photos: string
  videos: string
  clear: string
  sizeBefore: string
  send: string
  preparing: string
  sending: string
  shrinkingVideo: string
  uploadingVideo: string
  saving: string
  keepOpen: string
  tooBig: string
  tooLong: string
  mb: string
}

const isVideo = (f: File) => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|3gp)$/i.test(f.name)
const isPhoto = (f: File) => f.type.startsWith('image/') || (f.type === '' && /\.(jpe?g|png|webp|heic)$/i.test(f.name))
const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace('.', ',')

export default function FieldUpload({
  locale,
  projectId,
  phases,
  defaultPhase,
  perUpload,
  donePath,
  labels,
  errors,
}: {
  locale: string
  projectId: string
  phases: { code: string; name: string }[]
  defaultPhase: string
  perUpload: number
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState('')
  const [shrinking, setShrinking] = useState(false)
  const [error, setError] = useState('')

  const add = (list: FileList | null) => {
    setError('')
    setFiles((now) => [...now, ...[...(list ?? [])].filter((f) => isPhoto(f) || isVideo(f))])
  }
  const photos = files.filter((f) => !isVideo(f))
  const videos = files.filter(isVideo)
  const before = files.reduce((s, f) => s + f.size, 0)

  const fail = (message: string, left: File[]) => {
    setFiles(left)
    setBusy('')
    setShrinking(false)
    setError(message)
    router.refresh()
  }

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (files.length === 0 || busy) return
    const data = new FormData(event.currentTarget)
    const phase = String(data.get('phase') ?? '')
    const caption = String(data.get('caption') ?? '')
    setError('')
    let after = 0

    // ── التصاور: تتصغّر وتطلع رفعة رفعة
    for (let i = 0; i < photos.length; i += perUpload) {
      setBusy(`${labels.preparing} ${Math.min(i + perUpload, photos.length)}/${photos.length}`)
      const parts = await shrinkBatch(photos.slice(i, i + perUpload))
      if (!parts) return fail(errors.file_too_big ?? errors.generic, [...photos.slice(i), ...videos])
      let sent = 0
      for (const part of parts) {
        const form = new FormData()
        form.set('locale', locale)
        form.set('project_id', projectId)
        form.set('phase', phase)
        form.set('caption', caption)
        for (const f of part) form.append('photos', f)
        setBusy(`${labels.sending} ${Math.min(i + sent + part.length, photos.length)}/${photos.length}`)
        const result = await tachePhotoUploadAction(form).catch(() => ({ ok: false, error: 'generic' }))
        if (!result.ok) return fail(errors[result.error ?? 'generic'] ?? errors.generic, [...photos.slice(i + sent), ...videos])
        after += part.reduce((s, f) => s + f.size, 0)
        sent += part.length
      }
    }

    // ── الفيديوهات: واحد واحد، يتصغّر ثمّ يطلع مباشرة للتخزين
    for (let v = 0; v < videos.length; v++) {
      const video = videos[v]!
      const left = videos.slice(v)
      const tag = videos.length > 1 ? ` ${v + 1}/${videos.length}` : ''
      let body: Blob = video
      if (video.size > SHRINK_ABOVE_BYTES) {
        setShrinking(true)
        setBusy(`${labels.shrinkingVideo}${tag} 0 %`)
        const small = await shrinkVideo(video, (ratio) => setBusy(`${labels.shrinkingVideo}${tag} ${Math.round(ratio * 100)} %`))
        setShrinking(false)
        if (small === 'too_long') return fail(labels.tooLong, left)
        if (small && small.size < video.size) body = small
      }
      if (body.size > VIDEO_MAX_BYTES) return fail(labels.tooBig, left)
      const mime = videoMime(body.type) ?? (/\.mov$/i.test(video.name) ? 'video/quicktime' : null)
      if (!mime) return fail(errors.video_type ?? errors.generic, left)

      setBusy(`${labels.uploadingVideo}${tag}`)
      const form = new FormData()
      form.set('locale', locale)
      form.set('project_id', projectId)
      form.set('mime', mime)
      form.set('size', String(body.size))
      const prepared = await tacheVideoPrepareAction(form).catch(() => ({ ok: false, error: 'generic' }) as Awaited<ReturnType<typeof tacheVideoPrepareAction>>)
      if (!prepared.ok || !prepared.url || !prepared.path) return fail(errors[prepared.error ?? 'generic'] ?? errors.generic, left)
      const up = await put(prepared.url, prepared.apikey, body, mime, (p) => setBusy(`${labels.uploadingVideo}${tag} ${p} %`))
      if (!up) return fail(errors.generic, left)

      setBusy(labels.saving)
      const save = new FormData()
      save.set('locale', locale)
      save.set('project_id', projectId)
      save.set('phase', phase)
      save.set('caption', caption)
      save.set('path', prepared.path)
      const saved = await tacheVideoSaveAction(save).catch(() => ({ ok: false, error: 'generic' }))
      if (!saved.ok) return fail(errors[saved.error ?? 'generic'] ?? errors.generic, left)
      after += body.size
    }

    setFiles([])
    setBusy('')
    // النتيجة فوق: قدّاش بعث، والحجم قبل وبعد الضغط
    const q = new URLSearchParams({ ok: 'media_sent', n: String(photos.length), v: String(videos.length), avant: (before / 1048576).toFixed(1), apres: (after / 1048576).toFixed(1) })
    router.replace(`${donePath}${donePath.includes('?') ? '&' : '?'}${q.toString()}`)
    router.refresh()
  }

  // compact (09/12/2026): the three ways side by side on a phone too — the icon and the name; the hint from 640px
  const tile =
    'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-white px-2 py-3 text-center transition hover:border-ink hover:bg-[#fbf5e4] sm:rounded-[22px] sm:px-4'

  return (
    <form id="tache-photo-form" onSubmit={send} className="grid gap-3 sm:gap-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <label className={`${tile} border-gold-light bg-gold-soft`}>
          <span className="grid size-11 place-items-center rounded-full sm:size-12 bg-gold-light">
            <SpaceIcon name="camera" size={30} />
          </span>
          <span className="display text-sm leading-snug font-bold text-ink sm:text-lg">{labels.takePhoto}</span>
          <span className="text-xs text-muted max-sm:hidden">{labels.takePhotoHint}</span>
          <input
            id="tache-photo-camera"
            type="file"
            data-own-size=""
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        <label className={tile}>
          <span className="grid size-11 place-items-center rounded-full sm:size-12 bg-ground">
            <SpaceIcon name="phone" size={30} />
          </span>
          <span className="display text-sm leading-snug font-bold text-ink sm:text-lg">{labels.takeVideo}</span>
          <span className="text-xs text-muted max-sm:hidden">{labels.takeVideoHint}</span>
          <input
            id="tache-photo-video"
            type="file"
            data-own-size=""
            accept="video/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        <label className={tile}>
          <span className="grid size-11 place-items-center rounded-full sm:size-12 bg-ground">
            <SpaceIcon name="camera" ai="upload" size={30} />
          </span>
          <span className="display text-sm leading-snug font-bold text-ink sm:text-lg">{labels.pick}</span>
          <span className="text-xs text-muted max-sm:hidden">{labels.pickHint}</span>
          <input
            id="tache-photo-pick"
            type="file"
            data-own-size=""
            accept="image/*,video/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      </div>

      {files.length > 0 && (
        <div id="tache-photo-chosen" className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-line bg-surface px-4 py-3">
          <p className="text-sm font-semibold text-ink">
            {labels.chosen}: <span className="num">{photos.length}</span> {labels.photos}
            {videos.length > 0 && (
              <>
                {' · '}
                <span className="num">{videos.length}</span> {labels.videos}
              </>
            )}
            <span className="ms-2 text-xs font-normal text-muted">
              {labels.sizeBefore} <span className="num">{mb(before)}</span> {labels.mb}
            </span>
          </p>
          <button type="button" disabled={busy !== ''} onClick={() => setFiles([])} className="cursor-pointer text-xs font-semibold text-bad underline underline-offset-4 disabled:opacity-50">
            {labels.clear}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 items-end gap-3">
        <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
          {labels.phase}
          <select id="tache-photo-phase" name="phase" defaultValue={defaultPhase} className="ui-input">
            <option value="">{labels.noPhase}</option>
            {phases.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
          {labels.caption}
          <input id="tache-photo-caption" name="caption" maxLength={160} className="ui-input" />
        </label>
      </div>

      {shrinking && (
        <p role="status" className="rounded-[14px] border border-gold/40 bg-gold-soft px-4 py-2.5 text-sm font-medium text-ink">
          {labels.keepOpen}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-[14px] border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}

      <button
        id="tache-photo-send"
        type="submit"
        disabled={files.length === 0 || busy !== ''}
        className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gold-light px-5 font-display text-base font-medium text-ink transition hover:bg-[#ffd54a] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy || labels.send}
      </button>
    </form>
  )
}
