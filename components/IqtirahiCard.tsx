'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'
import { Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { prepareIqtirahiVideoAction, submitIqtirahiAction } from '@/lib/actions/iqtirahi'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { CitizenFeedbackRow } from '@/lib/iqtirahi-queries'
import { RECORD_AUDIO_BPS, RECORD_MAX_SECONDS, RECORD_VIDEO_BPS, VIDEO_MAX_BYTES, videoMime } from '@/lib/story-media'
import { canShrinkVideo, clock, put, recordType, shrinkVideo } from '@/lib/video-client'

/** فيديوهات شهادات الحرفاء تُصغَّر تلقائياً فوق 8 ميغا باش تبقى المنصّة خفيفة وسريعة دائماً */
const CLIENT_VIDEO_SHRINK_ABOVE = 8 * 1024 * 1024

export default function IqtirahiCard({
  locale,
  t,
  history,
}: {
  locale: Locale
  t: Dict
  history: readonly CitizenFeedbackRow[]
}) {
  const router = useRouter()
  const q = t.iqtirahi
  const [rating, setRating] = useState(5)
  const [message, setMessage] = useState('')
  const [allowSocial, setAllowSocial] = useState(true)
  const [video, setVideo] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const liveRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop())
    streamRef.current = null
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    setRecording(false)
  }

  useEffect(() => () => stopCamera(), [])
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  const attachBlob = (blob: Blob | null) => {
    if (preview) URL.revokeObjectURL(preview)
    setVideo(blob)
    setPreview(blob ? URL.createObjectURL(blob) : '')
  }

  const startRecording = async () => {
    setError('')
    setDone(false)
    const mime = recordType()
    if (!mime || !navigator.mediaDevices?.getUserMedia) {
      setError(q.cameraBlocked)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      })
      streamRef.current = stream
      if (liveRef.current) {
        liveRef.current.srcObject = stream
        void liveRef.current.play()
      }
      const chunks: BlobPart[] = []
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: RECORD_VIDEO_BPS, audioBitsPerSecond: RECORD_AUDIO_BPS })
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || mime })
        stopCamera()
        if (blob.size > 0) attachBlob(blob)
      }
      recorderRef.current = rec
      rec.start(1000)
      setSeconds(0)
      setRecording(true)
      const cap = Math.min(RECORD_MAX_SECONDS, 180)
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= cap) {
            rec.stop()
            return cap
          }
          return s + 1
        })
      }, 1000)
    } catch {
      stopCamera()
      setError(q.cameraBlocked)
    }
  }

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop()
    } else {
      stopCamera()
    }
  }

  const pickVideoFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setDone(false)
    let chosen: Blob = file
    if (file.size > CLIENT_VIDEO_SHRINK_ABOVE && canShrinkVideo()) {
      setBusy(`${q.shrinking} 0%`)
      const shrunk = await shrinkVideo(file, (ratio) => {
        setBusy(`${q.shrinking} ${Math.round(ratio * 100)}%`)
      })
      setBusy('')
      if (shrunk === 'too_long') {
        setError(q.tooLong)
        return
      }
      if (shrunk && shrunk.size < file.size) chosen = shrunk
    }
    if (chosen.size > VIDEO_MAX_BYTES) {
      setError(q.tooBig)
      return
    }
    attachBlob(chosen)
  }

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    setError('')
    setDone(false)

    let uploadedPath = ''
    if (video) {
      let body: Blob = video
      if (body.size > CLIENT_VIDEO_SHRINK_ABOVE && canShrinkVideo()) {
        setBusy(`${q.shrinking} 0%`)
        const shrunk = await shrinkVideo(body, (ratio) => setBusy(`${q.shrinking} ${Math.round(ratio * 100)}%`))
        if (shrunk === 'too_long') {
          setBusy('')
          setError(q.tooLong)
          return
        }
        if (shrunk && shrunk.size < body.size) body = shrunk
      }
      const mime = videoMime(body.type || 'video/mp4')
      if (!mime) {
        setBusy('')
        setError(t.err.video_type)
        return
      }
      if (body.size > VIDEO_MAX_BYTES) {
        setBusy('')
        setError(q.tooBig)
        return
      }
      setBusy(q.uploading)
      const prepForm = new FormData()
      prepForm.set('locale', locale)
      prepForm.set('mime', mime)
      prepForm.set('size', String(body.size))
      const prep = await prepareIqtirahiVideoAction(prepForm).catch(() => ({ ok: false as const, error: 'generic' }))
      if (!prep.ok || !prep.url || !prep.path) {
        setBusy('')
        setError((t.err as Record<string, string>)[prep.error ?? 'generic'] ?? t.err.generic)
        return
      }
      const uploaded = await put(prep.url, prep.apikey, body, mime, (pct) => setBusy(`${q.uploading} ${pct}%`))
      if (!uploaded) {
        setBusy('')
        setError(t.err.generic)
        return
      }
      uploadedPath = prep.path
    }

    setBusy(q.saving)
    const form = new FormData()
    form.set('locale', locale)
    form.set('rating', String(rating))
    form.set('message', message)
    form.set('allow_social', allowSocial ? '1' : '0')
    if (uploadedPath) form.set('video_path', uploadedPath)

    const res = await submitIqtirahiAction(form).catch(() => ({ ok: false, error: 'generic' }))
    setBusy('')
    if (!res.ok) {
      setError((t.err as Record<string, string>)[res.error ?? 'generic'] ?? t.err.generic)
      return
    }
    setMessage('')
    attachBlob(null)
    setDone(true)
    router.refresh()
  }

  return (
    <section id="iqtirahi" className="mb-6 rounded-3xl border border-gold-light bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold">
              <Icon name="star" className="size-5" />
            </span>
            <h2 className="display text-lg font-extrabold text-ink sm:text-xl">{q.title}</h2>
          </div>
          <p className="mt-1.5 text-sm leading-6 text-ink-soft">{q.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-ok/25 bg-ok-soft px-3 py-1 text-xs font-bold text-ok">
          <Icon name="check" className="size-3.5" />
          {q.autoCompressBadge}
        </span>
      </div>

      <form onSubmit={submit} className="mt-5 grid gap-4">
        {/* نجوم التقييم (1..5) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3">
          <span className="text-sm font-bold text-ink">{q.starsLabel}</span>
          <div className="flex items-center gap-1" role="radiogroup" aria-label={q.starsLabel}>
            {[1, 2, 3, 4, 5].map((n) => {
              const on = n <= rating
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} / 5`}
                  onClick={() => setRating(n)}
                  className={`grid size-10 cursor-pointer place-items-center rounded-xl transition ${
                    on ? 'bg-gold-soft text-gold' : 'text-line-strong hover:text-gold'
                  }`}
                >
                  <Icon name="star" className="size-5" />
                </button>
              )
            })}
            <span className="num ms-2 text-sm font-extrabold text-brand">{rating} / 5</span>
          </div>
        </div>

        {/* نص الاقتراح أو تجربة الحريف */}
        <label className="grid gap-1.5 text-sm font-bold text-ink">
          {q.messageLabel}
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            maxLength={1200}
            placeholder={q.messagePlaceholder}
            className="ui-input min-h-24 resize-y"
          />
        </label>

        {/* تسجيل أو رفع فيديو التجربة مع التصغير التلقائي */}
        <div className="grid gap-3 rounded-2xl border border-line bg-ground p-4">
          {recording ? (
            <div className="grid gap-3">
              <video ref={liveRef} muted playsInline className="aspect-video w-full max-w-md rounded-xl bg-brand object-cover" />
              <div className="flex flex-wrap items-center gap-3">
                <span className="num rounded-full bg-bad px-3 py-1 text-xs font-bold text-white">{clock(seconds)}</span>
                <button type="button" onClick={stopRecording} className={`${btnPrimary} ${btnSmall}`}>
                  {q.stopRecord}
                </button>
              </div>
            </div>
          ) : preview ? (
            <div className="grid gap-3">
              <video src={preview} controls playsInline className="aspect-video w-full max-w-md rounded-xl bg-brand" />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={startRecording} className={`${btnGhost} ${btnSmall}`}>
                  {q.retakeVideo}
                </button>
                <button type="button" onClick={() => attachBlob(null)} className={`${btnGhost} ${btnSmall}`}>
                  {q.removeVideo}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" onClick={startRecording} disabled={!!busy} className={`${btnPrimary} ${btnSmall} gap-1.5`}>
                <Icon name="camera" className="size-4" />
                {q.recordVideo}
              </button>
              <label className={`${btnGhost} ${btnSmall} cursor-pointer gap-1.5`}>
                <Icon name="play" className="size-4" />
                <span>{q.pickVideo}</span>
                <input
                  type="file"
                  data-own-size=""
                  accept="video/*"
                  className="sr-only"
                  disabled={!!busy}
                  onChange={(e) => void pickVideoFile(e.target.files?.[0])}
                />
              </label>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-ink-soft">
            <input type="checkbox" checked={allowSocial} onChange={(e) => setAllowSocial(e.target.checked)} className="size-4 shrink-0 accent-brand" />
            <span>{q.allowSocial}</span>
          </label>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-2.5 text-sm font-semibold text-bad">
            {error}
          </p>
        )}
        {done && (
          <p role="status" className="rounded-xl border border-ok/25 bg-ok-soft px-4 py-2.5 text-sm font-semibold text-ok">
            {q.sentOk}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button id="iqtirahi-submit" type="submit" disabled={!!busy || recording} className={`${btnGold} min-h-12 gap-2 px-6 text-sm disabled:opacity-50`}>
            <Icon name="check" className="size-4" />
            {busy || q.submit}
          </button>
        </div>
      </form>

      {history.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-xs font-bold text-muted">{q.myHistory}</p>
          <ul className="mt-2 grid gap-2">
            {history.slice(0, 4).map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="num font-extrabold text-gold">{item.rating}/5</span>
                  {item.message && <span className="ms-2 text-ink">{item.message}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <Pill tone={item.status === 'published' ? 'green' : item.status === 'montage' ? 'gold' : 'gray'}>
                    {q.status[item.status]}
                  </Pill>
                  <span className="text-xs text-muted">{formatDate(item.created_at)}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
