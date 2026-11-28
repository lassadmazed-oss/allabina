import { RECORD_AUDIO_BPS, RECORD_VIDEO_BPS, VIDEO_MAX_BYTES } from '@/lib/story-media'

/**
 * الفيديو في المتصفّح (28/11/2026، سيف: «خليه يهز تصاور الكل والفيديوهات الكل ونقص انت في الكبر نتاعهم»):
 * التسجيل من الصفحة، البعث مباشرة للتخزين بعنوان موقّع، وتصغير فيديو التليفون الكبير قبل ما يطلع.
 *
 * التصغير: الفيديو يتعاود يتصوّر في الصفحة (يتقرا، يترسم صغير في canvas، ويتسجّل بـMediaRecorder) — 720p على
 * الأكثر، بسرعة تخلّيه يدخل في 50 ميغا. ياخو قدّ طول الفيديو (دقيقة فيديو = دقيقة)، والصفحة لازم تبقى محلولة.
 * المتصفّح اللي ما يعرفش (موش canvas.captureStream ولا MediaRecorder): الفيديو يطلع كما هو كان تحت 50 ميغا.
 */

const MIB = 1024 * 1024

/** فوق هذا الفيديو المختار من التليفون يتصغّر (الفيديو المتصوّر هنا صغير من الأصل) */
export const SHRINK_ABOVE_BYTES = 20 * MIB
/** أطول ضلع بعد التصغير */
export const SHRINK_MAX_SIDE = 1280
/** تحت هذي السرعة الفيديو ما عادش يتشاف: الفيديو طويل برشا، يتقصّ */
export const SHRINK_MIN_VIDEO_BPS = 400_000

/** النوع اللي يعرف يسجّل بيه المتصفّح: MP4 أوّلاً (يخدم في الآيفون وفي كلّ بلاصة)، ثمّ WebM */
const RECORD_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

export function recordType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  return RECORD_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
}

export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * سرعة الفيديو بعد التصغير، باش يدخل في السقف مع هامش 10 % (الحاويات والصوت):
 * 1,2 ميغابت على الأكثر؛ أقلّ من 400 كيلوبت ← null (الفيديو طويل برشا). دالّة صافية.
 */
export function shrinkBitrate(durationSeconds: number): number | null {
  if (!(durationSeconds > 0) || !Number.isFinite(durationSeconds)) return null
  const budget = Math.floor((VIDEO_MAX_BYTES * 8 * 0.9) / durationSeconds) - RECORD_AUDIO_BPS
  if (budget < SHRINK_MIN_VIDEO_BPS) return null
  return Math.min(RECORD_VIDEO_BPS, budget)
}

/** القياس بعد التصغير: أطول ضلع 1280 على الأكثر، أعداد زوجية (المرمّزات تحبّها هكّا). دالّة صافية. */
export function shrinkSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, SHRINK_MAX_SIDE / Math.max(width, height, 1))
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { width: even(width), height: even(height) }
}

export function canShrinkVideo(): boolean {
  return typeof document !== 'undefined' && !!recordType() && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype
}

/** يبعث الملفّ مباشرة للتخزين بعنوانو الموقّع، مع النسبة */
export function put(url: string, apikey: string | undefined, body: Blob, mime: string, onProgress: (p: number) => void): Promise<boolean> {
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

type AudioContextClass = typeof AudioContext

/**
 * يصغّر فيديو التليفون. **لازم يتنادى من الضغطة نفسها** (قبل أيّ انتظار): الآيفون ما يخلّيش الصوت يدور كان من ضغطة.
 * يرجّع الفيديو الصغير، ولّا 'too_long' (يلزم يتقصّ)، ولّا null (المتصفّح ما يعرفش، ولّا الفيديو ما يتقراش).
 */
export async function shrinkVideo(file: Blob, onProgress: (ratio: number) => void): Promise<Blob | 'too_long' | null> {
  const type = recordType()
  if (!type || !canShrinkVideo()) return null

  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.playsInline = true
  video.preload = 'auto'
  video.src = url

  // الصوت: يتعدّى من الفيديو للتسجيل، وما يطلعش في الكور. يتحضّر في الضغطة نفسها.
  let audio: AudioContext | null = null
  let audioStream: MediaStream | null = null
  try {
    const Ctx = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext) as AudioContextClass | undefined
    if (Ctx) {
      audio = new Ctx()
      const source = audio.createMediaElementSource(video)
      const destination = audio.createMediaStreamDestination()
      source.connect(destination)
      audioStream = destination.stream
      void audio.resume()
    }
  } catch {
    audio = null
    audioStream = null
  }
  // «يفتح» الفيديو في الضغطة (الآيفون)، ثمّ يوقف حتّى يتحضّر التسجيل
  const unlock = video.play().then(
    () => video.pause(),
    () => undefined
  )

  let canvasStream: MediaStream | null = null
  try {
    if (video.readyState < 1) {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve()
        video.onerror = () => reject(new Error('decode'))
      })
    }
    await unlock
    const duration = video.duration
    const bps = shrinkBitrate(duration)
    if (bps === null) return Number.isFinite(duration) && duration > 0 ? 'too_long' : null

    const size = shrinkSize(video.videoWidth, video.videoHeight)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    canvasStream = canvas.captureStream(30)
    for (const track of audioStream?.getAudioTracks() ?? []) canvasStream.addTrack(track)

    const chunks: Blob[] = []
    const recorder = new MediaRecorder(canvasStream, { mimeType: type, videoBitsPerSecond: bps, audioBitsPerSecond: RECORD_AUDIO_BPS })
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve()
    })
    const ended = new Promise<void>((resolve, reject) => {
      video.onended = () => resolve()
      video.onerror = () => reject(new Error('decode'))
    })

    let running = true
    const draw = () => {
      if (!running) return
      ctx.drawImage(video, 0, 0, size.width, size.height)
      onProgress(Math.min(1, video.currentTime / duration))
      requestAnimationFrame(draw)
    }
    video.currentTime = 0
    ctx.drawImage(video, 0, 0, size.width, size.height)
    recorder.start(1000)
    await video.play()
    draw()
    await ended
    running = false
    ctx.drawImage(video, 0, 0, size.width, size.height)
    recorder.stop()
    await stopped
    onProgress(1)
    const blob = new Blob(chunks, { type: (recorder.mimeType || type).split(';')[0] })
    return blob.size > 0 ? blob : null
  } catch {
    return null
  } finally {
    video.pause()
    URL.revokeObjectURL(url)
    canvasStream?.getTracks().forEach((track) => track.stop())
    void audio?.close().catch(() => undefined)
  }
}
