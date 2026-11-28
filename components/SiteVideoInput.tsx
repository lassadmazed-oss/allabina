'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { prepareReportVideoAction, saveReportVideoAction } from '@/lib/actions/sites'
import { RECORD_AUDIO_BPS, RECORD_MAX_SECONDS, RECORD_VIDEO_BPS, VIDEO_MAX_BYTES, videoMime } from '@/lib/story-media'
import { SHRINK_ABOVE_BYTES, clock, put, recordType, shrinkVideo } from '@/lib/video-client'

/**
 * فيديو تقرير اليوم (28/11/2026، سيف: «خليه يهز تصاور الكل والفيديوهات الكل ونقص انت في الكبر نتاعهم»).
 *
 * يتصوّر هنا (720p، خمس دقايق على الأكثر) ولّا يتختار من التليفون. الفيديو المختار الكبير يتصغّر هنا قبل ما يطلع
 * (lib/video-client.ts)، ثمّ يطلع مباشرة للتخزين بعنوان موقّع (الاستضافة ما تهزّش فيديو)، والخادم يفحصو قبل ما يتسجّل
 * في تقرير اليوم.
 */

type Labels = {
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
  shrinking: string
  keepOpen: string
  uploading: string
  saving: string
  cameraBlocked: string
  tooBig: string
  tooLong: string
  limit: string
  sizeNote: string
}

type Stage = 'choose' | 'live' | 'recording' | 'ready'

const megabytes = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1).replace('.', ',')

export default function SiteVideoInput({
  locale,
  projectId,
  date,
  donePath,
  labels,
  errors,
}: {
  locale: string
  projectId: string
  date: string
  donePath: string
  labels: Labels
  errors: Record<string, string>
}) {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>('choose')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [seconds, setSeconds] = useState(0)
  const [video, setVideo] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState('')
  const [shrinkingNow, setShrinkingNow] = useState(false)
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
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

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

  const fail = (message: string) => {
    setBusy('')
    setShrinkingNow(false)
    setError(message)
  }

  async function send() {
    if (!video || busy) return
    setError('')
    let body: Blob = video
    // فيديو التليفون الكبير يتصغّر هنا. التصغير يبدا في الضغطة نفسها (الآيفون ما يدوّرش الصوت كان من ضغطة).
    if (video instanceof File && video.size > SHRINK_ABOVE_BYTES) {
      setShrinkingNow(true)
      setBusy(`${labels.shrinking} 0 %`)
      const small = await shrinkVideo(video, (ratio) => setBusy(`${labels.shrinking} ${Math.round(ratio * 100)} %`))
      setShrinkingNow(false)
      if (small === 'too_long') return fail(labels.tooLong)
      if (small && small.size < video.size) body = small
    }
    if (body.size > VIDEO_MAX_BYTES) return fail(labels.tooBig)
    const mime = videoMime(body.type) ?? (body instanceof File && /\.mov$/i.test(body.name) ? 'video/quicktime' : null)
    if (!mime) return fail(errors.video_type ?? errors.generic)

    setBusy(labels.uploading)
    const form = new FormData()
    form.set('locale', locale)
    form.set('project_id', projectId)
    form.set('date', date)
    form.set('mime', mime)
    form.set('size', String(body.size))
    const prepared = await prepareReportVideoAction(form).catch(() => ({ ok: false, error: 'generic' }) as Awaited<ReturnType<typeof prepareReportVideoAction>>)
    if (!prepared.ok || !prepared.url || !prepared.path) return fail(errors[prepared.error ?? 'generic'] ?? errors.generic)
    const sent = await put(prepared.url, prepared.apikey, body, mime, (p) => setBusy(`${labels.uploading} ${p} %`))
    if (!sent) return fail(errors.generic)

    setBusy(labels.saving)
    const save = new FormData()
    save.set('locale', locale)
    save.set('project_id', projectId)
    save.set('date', date)
    save.set('path', prepared.path)
    save.set('caption', caption)
    const saved = await saveReportVideoAction(save).catch(() => ({ ok: false, error: 'generic' }))
    if (!saved.ok) return fail(errors[saved.error ?? 'generic'] ?? errors.generic)
    setBusy('')
    router.replace(donePath)
    router.refresh()
  }

  const tile = 'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line-strong bg-canvas px-4 py-5 text-center transition hover:border-brand'
  const primary = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white transition hover:bg-brand-deep disabled:opacity-50'
  const ghost = 'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-5 text-base font-semibold text-brand transition hover:border-brand disabled:opacity-50'

  return (
    <div className="grid gap-5">
      {stage === 'choose' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <button id="site-video-record" type="button" onClick={() => void openCamera()} className={tile}>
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
              id="site-video-pick"
              type="file"
              data-own-size=""
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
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
                <button id="site-video-start" type="button" onClick={startRecording} className={primary}>
                  ● {labels.start}
                </button>
                <button type="button" onClick={() => void openCamera(facing === 'environment' ? 'user' : 'environment')} className={ghost}>
                  {labels.switchCamera}
                </button>
              </>
            ) : (
              <button id="site-video-stop" type="button" onClick={stopRecording} className={primary}>
                ■ {labels.stop}
              </button>
            )}
          </div>
        </div>
      )}

      {stage === 'ready' && preview && video && (
        <div className="grid gap-3">
          <video id="site-video-preview" src={preview} controls playsInline className="aspect-video w-full rounded-2xl bg-black object-contain" />
          <p className="text-xs text-muted">
            <span className="num">{megabytes(video.size)}</span> {labels.sizeNote}
          </p>
          <input
            id="site-video-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={160}
            placeholder={labels.caption}
            className="min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-faint"
          />
          {shrinkingNow && (
            <p id="site-video-keep-open" role="status" className="rounded-lg border border-gold/40 bg-gold-light/20 px-4 py-2.5 text-sm font-medium text-ink">
              {labels.keepOpen}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button id="site-video-send" type="button" onClick={() => void send()} disabled={busy !== ''} className={primary}>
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
