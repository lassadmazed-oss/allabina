'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { prepareStoryVideoAction, saveStoryVideoAction } from '@/lib/actions/story-media'
import { RECORD_AUDIO_BPS, RECORD_MAX_SECONDS, RECORD_VIDEO_BPS, VIDEO_MAX_BYTES, videoMime, type Speaker } from '@/lib/story-media'

/**
 * فيديو لقصّة النجاح — «ينجّم يصوّر فيديو، في لقاء مع مول المحلّ ولّا في لقاء مع الحريف يحكي فيه القصّة متاعو … في كلّ
 * طور … والساتيسفاكسيون متاعو» (صاحب المشروع، 24/11/2026).
 *
 * شكون يحكي، الطور، ورضا الحريف (كي يحكي الحريف)، ثمّ الفيديو: يتصوّر هنا (720p، خمس دقايق على الأكثر — باش يدخل في
 * 50 ميغا) ولّا يتختار من التليفون. يطلع مباشرة للتخزين بعنوان موقّع (الاستضافة ما تهزّش فيديو)، والخادم يفحصو قبل
 * ما يتسجّل.
 */

type Labels = {
  speaker: string
  speakers: Record<Speaker, string>
  phase: string
  noPhase: string
  rating: string
  ratingHint: string
  caption: string
  record: string
  recordHint: string
  pick: string
  pickHint: string
  start: string
  stop: string
  switchCamera: string
  retake: string
  send: string
  uploading: string
  saving: string
  cameraBlocked: string
  tooBig: string
  limit: string
}

type Stage = 'choose' | 'live' | 'recording' | 'ready'

/** النوع اللي يعرف يسجّل بيه المتصفّح: MP4 أوّلاً (يخدم في الآيفون وفي كلّ بلاصة)، ثمّ WebM */
const RECORD_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

function recordType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return RECORD_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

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

export default function StoryVideoInput({
  locale,
  projectId,
  phases,
  defaultPhase,
  donePath,
  labels,
  errors,
}: {
  locale: string
  projectId: string
  phases: { code: string; name: string }[]
  defaultPhase: string
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [speaker, setSpeaker] = useState<Speaker | ''>('')
  const [rating, setRating] = useState(0)
  const [stage, setStage] = useState<Stage>('choose')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [seconds, setSeconds] = useState(0)
  const [video, setVideo] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const live = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopCamera = () => {
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (timer.current) clearInterval(timer.current)
    timer.current = null
  }
  useEffect(() => () => stopCamera(), [])
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview)
  }, [preview])

  const choose = (blob: Blob) => {
    if (preview) URL.revokeObjectURL(preview)
    setVideo(blob)
    setPreview(URL.createObjectURL(blob))
    setStage('ready')
  }

  async function openCamera(side: 'environment' | 'user' = facing) {
    setError('')
    stopCamera()
    try {
      if (!navigator.mediaDevices?.getUserMedia || !recordType()) throw new Error('unsupported')
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: side, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 } },
        audio: true,
      })
      stream.current = s
      setFacing(side)
      setStage('live')
      requestAnimationFrame(() => {
        if (live.current) {
          live.current.srcObject = s
          void live.current.play().catch(() => undefined)
        }
      })
    } catch {
      stopCamera()
      setStage('choose')
      setError(labels.cameraBlocked)
    }
  }

  function startRecording() {
    const s = stream.current
    const type = recordType()
    if (!s || !type) return
    const chunks: Blob[] = []
    const rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: RECORD_VIDEO_BPS, audioBitsPerSecond: RECORD_AUDIO_BPS })
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    rec.onstop = () => {
      stopCamera()
      choose(new Blob(chunks, { type: (rec.mimeType || type).split(';')[0] }))
    }
    recorder.current = rec
    rec.start(1000)
    setSeconds(0)
    setStage('recording')
    timer.current = setInterval(() => {
      setSeconds((n) => {
        // خمس دقايق: يوقف وحدو (باش يدخل في السقف)
        if (n + 1 >= RECORD_MAX_SECONDS && recorder.current?.state === 'recording') recorder.current.stop()
        return n + 1
      })
    }, 1000)
  }

  function stopRecording() {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  async function send() {
    if (!video || busy) return
    if (!speaker) {
      setError(errors.speaker_required ?? errors.generic)
      return
    }
    const mime = videoMime(video.type) ?? (video instanceof File && /\.mov$/i.test(video.name) ? 'video/quicktime' : null)
    if (!mime) {
      setError(errors.video_type ?? errors.generic)
      return
    }
    if (video.size > VIDEO_MAX_BYTES) {
      setError(labels.tooBig)
      return
    }
    setError('')
    setBusy(labels.uploading)
    const form = new FormData()
    form.set('locale', locale)
    form.set('project_id', projectId)
    form.set('mime', mime)
    form.set('size', String(video.size))
    const prepared = await prepareStoryVideoAction(form).catch(() => ({ ok: false, error: 'generic' }) as Awaited<ReturnType<typeof prepareStoryVideoAction>>)
    if (!prepared.ok || !prepared.url || !prepared.path) {
      setBusy('')
      setError(errors[prepared.error ?? 'generic'] ?? errors.generic)
      return
    }
    const sent = await put(prepared.url, prepared.apikey, video, mime, (p) => setBusy(`${labels.uploading} ${p} %`))
    if (!sent) {
      setBusy('')
      setError(errors.generic)
      return
    }

    setBusy(labels.saving)
    const meta = document.getElementById('story-video-meta') as HTMLFormElement | null
    const data = meta ? new FormData(meta) : new FormData()
    const save = new FormData()
    save.set('locale', locale)
    save.set('project_id', projectId)
    save.set('path', prepared.path)
    save.set('speaker', speaker)
    save.set('rating', speaker === 'client' && rating > 0 ? String(rating) : '')
    save.set('phase', String(data.get('phase') ?? ''))
    save.set('caption', String(data.get('caption') ?? ''))
    const saved = await saveStoryVideoAction(save).catch(() => ({ ok: false, error: 'generic' }))
    if (!saved.ok) {
      setBusy('')
      setError(errors[saved.error ?? 'generic'] ?? errors.generic)
      return
    }
    setBusy('')
    router.replace(donePath)
    router.refresh()
  }

  const card = (on: boolean) =>
    `flex min-h-14 cursor-pointer items-center justify-center rounded-xl border-2 px-3 text-center text-base font-bold transition ${on ? 'border-gold-light bg-gold-light/30 text-brand' : 'border-line-strong bg-surface text-ink-soft hover:border-brand'}`
  const tile = 'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong bg-canvas px-4 py-5 text-center transition hover:border-brand'
  const primary = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50'
  const ghost = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-5 text-base font-semibold text-brand transition hover:border-brand disabled:opacity-50'

  return (
    <div className="grid gap-5">
      <form id="story-video-meta" onSubmit={(e) => e.preventDefault()} className="grid gap-4">
        {/* ── شكون يحكي؟ ── */}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">{labels.speaker}</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(labels.speakers) as Speaker[]).map((s) => (
              <label key={s} className={card(speaker === s)}>
                <input type="radio" name="speaker" value={s} checked={speaker === s} onChange={() => setSpeaker(s)} className="sr-only" />
                {labels.speakers[s]}
              </label>
            ))}
          </div>
        </fieldset>

        {/* ── رضا الحريف ── */}
        {speaker === 'client' && (
          <fieldset id="story-video-rating">
            <legend className="mb-1 text-sm font-semibold text-ink-soft">{labels.rating}</legend>
            <p className="mb-2 text-xs text-muted">{labels.ratingHint}</p>
            <div className="flex gap-1" dir="ltr">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n}/5`}
                  aria-pressed={rating >= n}
                  onClick={() => setRating(n === rating ? 0 : n)}
                  className={`grid size-12 cursor-pointer place-items-center rounded-lg text-3xl leading-none transition ${rating >= n ? 'text-gold' : 'text-line-strong hover:text-gold/60'}`}
                >
                  ★
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="grid gap-1 text-sm font-semibold text-ink-soft">
          {labels.phase}
          <select id="story-video-phase" name="phase" defaultValue={defaultPhase} className="min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-base text-ink">
            <option value="">{labels.noPhase}</option>
            {phases.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <input id="story-video-caption" name="caption" maxLength={160} placeholder={labels.caption} className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint" />
      </form>

      {/* ── الفيديو ── */}
      {stage === 'choose' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <button id="story-video-record" type="button" onClick={() => void openCamera()} className={tile}>
            <span aria-hidden="true" className="text-3xl">
              🎥
            </span>
            <span className="display text-lg font-bold text-brand">{labels.record}</span>
            <span className="text-xs text-muted">{labels.recordHint}</span>
          </button>
          <label className={tile}>
            <span aria-hidden="true" className="text-3xl">
              📁
            </span>
            <span className="display text-lg font-bold text-brand">{labels.pick}</span>
            <span className="text-xs text-muted">{labels.pickHint}</span>
            <input
              id="story-video-pick"
              type="file"
              data-own-size=""
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                if (file.size > VIDEO_MAX_BYTES) {
                  setError(labels.tooBig)
                  return
                }
                setError('')
                choose(file)
              }}
            />
          </label>
        </div>
      )}

      {(stage === 'live' || stage === 'recording') && (
        <div className="grid gap-3">
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <video ref={live} muted playsInline autoPlay className="aspect-video w-full object-cover" />
            {stage === 'recording' && (
              <span className="num absolute start-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-sm font-bold text-white">
                <span aria-hidden="true" className="size-2.5 animate-pulse rounded-full bg-red-500" />
                {clock(seconds)} / {clock(RECORD_MAX_SECONDS)}
              </span>
            )}
          </div>
          <p className="text-xs text-muted">{labels.limit}</p>
          <div className="flex flex-wrap gap-2">
            {stage === 'live' ? (
              <>
                <button id="story-video-start" type="button" onClick={startRecording} className={primary}>
                  ● {labels.start}
                </button>
                <button type="button" onClick={() => void openCamera(facing === 'environment' ? 'user' : 'environment')} className={ghost}>
                  {labels.switchCamera}
                </button>
              </>
            ) : (
              <button id="story-video-stop" type="button" onClick={stopRecording} className={primary}>
                ■ {labels.stop}
              </button>
            )}
          </div>
        </div>
      )}

      {stage === 'ready' && preview && (
        <div className="grid gap-3">
          <video id="story-video-preview" src={preview} controls playsInline className="aspect-video w-full rounded-2xl bg-black object-contain" />
          <div className="flex flex-wrap gap-2">
            <button id="story-video-send" type="button" onClick={() => void send()} disabled={busy !== ''} className={primary}>
              {busy || labels.send}
            </button>
            <button
              type="button"
              disabled={busy !== ''}
              onClick={() => {
                setVideo(null)
                setStage('choose')
              }}
              className={ghost}
            >
              {labels.retake}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-medium text-bad">
          {error}
        </p>
      )}
    </div>
  )
}
