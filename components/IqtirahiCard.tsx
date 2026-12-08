'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import Icon from '@/components/Icon'
import { Ai } from '@/components/espaces/Ai'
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

  // compact (owner 08/12/2026): the page's title says what this is, so no second title or lede; the stars, the words,
  // the video and the send button in one box; what was sent before folds behind one line with its count
  return (
    <>
      <section id="iqtirahi" className="cx-box cx-vo">
        <form onSubmit={submit} className="cx-vo-form">
          {/* نجوم التقييم (1..5) */}
          <div className="cx-vo-stars">
            <span>{q.starsLabel}</span>
            <div role="radiogroup" aria-label={q.starsLabel}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} / 5`} onClick={() => setRating(n)} className={n <= rating ? 'is-on' : ''}>
                  <Icon name="star" className="size-5" />
                </button>
              ))}
              <b className="num" dir="ltr">
                {rating}/5
              </b>
            </div>
          </div>

          {/* نص الاقتراح أو تجربة الحريف */}
          <label className="es-field">
            <span>{q.messageLabel}</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1200} placeholder={q.messagePlaceholder} className="es-input cx-vo-text" />
          </label>

          {/* تسجيل أو رفع فيديو التجربة مع التصغير التلقائي */}
          <div className="cx-vo-video">
            {recording ? (
              <>
                <video ref={liveRef} muted playsInline className="cx-vo-clip" />
                <div className="cx-vo-row">
                  <span className="num cx-vo-rec">{clock(seconds)}</span>
                  <button type="button" onClick={stopRecording} className="es-btn es-btn-sm es-btn-ink">
                    {q.stopRecord}
                  </button>
                </div>
              </>
            ) : preview ? (
              <>
                <video src={preview} controls playsInline className="cx-vo-clip" />
                <div className="cx-vo-row">
                  <button type="button" onClick={startRecording} className="es-btn es-btn-sm es-btn-line">
                    {q.retakeVideo}
                  </button>
                  <button type="button" onClick={() => attachBlob(null)} className="es-btn es-btn-sm es-btn-line">
                    {q.removeVideo}
                  </button>
                </div>
              </>
            ) : (
              <div className="cx-vo-row">
                <button type="button" onClick={startRecording} disabled={!!busy} className="es-btn es-btn-sm es-btn-ink">
                  {q.recordVideo}
                </button>
                <label className="es-btn es-btn-sm es-btn-line cx-vo-pick">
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
            <small className="cx-vo-hint">{q.autoCompressBadge}</small>
            <label className="cx-vo-ok">
              <input type="checkbox" checked={allowSocial} onChange={(e) => setAllowSocial(e.target.checked)} />
              <span>{q.allowSocial}</span>
            </label>
          </div>

          {error && (
            <p role="alert" className="cx-dnote is-bad">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="cx-dnote cx-vo-done">
              {q.sentOk}
            </p>
          )}

          <button id="iqtirahi-submit" type="submit" disabled={!!busy || recording} className="es-btn es-btn-yellow cx-vo-send">
            {busy || q.submit}
          </button>
        </form>
      </section>

      {history.length > 0 && (
        <details id="iqtirahi-history" className="cx-fold">
          <summary>
            <Ai name="megaphone" size={28} />
            <b>{q.myHistory}</b>
            <span className="cx-fold-n num">{history.length}</span>
          </summary>
          <div className="cx-fold-in">
            <ul className="cx-hist">
              {history.slice(0, 4).map((item) => (
                <li key={item.id}>
                  <b className="num" dir="ltr">
                    {item.rating}/5
                  </b>
                  <span className={`cx-vo-st is-${item.status}`}>{q.status[item.status]}</span>
                  <small>{formatDate(item.created_at)}</small>
                  {item.message && <span>{item.message}</span>}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </>
  )
}
