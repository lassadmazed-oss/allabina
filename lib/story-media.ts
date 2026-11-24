/**
 * قصّة النجاح — التصاور والفيديو (صاحب المشروع، 24/11/2026، بالصوت): «صور القصّة … ما عندوش لا تحمل صور ولا عنده
 * الكاميرا … ينجّم يصوّر فيديو، في لقاء مع مول المحلّ ولّا في لقاء مع الحريف يحكي فيه القصّة متاعو … في كلّ طور …
 * والساتيسفاكسيون متاعو».
 *
 * الفيديو يطلع **مباشرة للتخزين** (سلّة خاصّة) بعنوان رفع موقّع: سقف الطلب على الاستضافة 4,5 ميغا ما يهزّش فيديو.
 * يتصوّر من الصفحة بجودة معقولة (720p، 1,2 ميغابت) باش لقاء بخمس دقايق يدخل في 50 ميغا. دوالّ صافية.
 */

const MIB = 1024 * 1024

/** سقف الفيديو: 50 ميغا (سقف التخزين في أيّ خطّة) */
export const VIDEO_MAX_BYTES = 50 * MIB
/** التسجيل من الصفحة: خمس دقايق على الأكثر، 720p */
export const RECORD_MAX_SECONDS = 300
export const RECORD_VIDEO_BPS = 1_200_000
export const RECORD_AUDIO_BPS = 64_000

export const VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime'] as const
export type VideoMime = (typeof VIDEO_MIMES)[number]

/** «video/webm;codecs=vp8,opus» ← «video/webm»؛ نوع موش فيديو ← null */
export function videoMime(type: string | null | undefined): VideoMime | null {
  const base = (type ?? '').split(';')[0].trim().toLowerCase()
  return (VIDEO_MIMES as readonly string[]).includes(base) ? (base as VideoMime) : null
}

export const videoExtension = (mime: VideoMime): 'mp4' | 'webm' | 'mov' => (mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4')

/** اسم الملفّ في السلّة: معرّف عشوائي وامتداد، لا شيء آخر (ما يجيش من المتصفّح كما هو) */
export const VIDEO_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm|mov)$/
export const isVideoPath = (path: string): boolean => VIDEO_PATH.test(path)

/**
 * النوع الحقيقي من أوّل بايتات الملفّ — موش من اسمو ولا من اللي قالو المتصفّح:
 *   MP4 / MOV: «ftyp» في البايت 4، والعلامة «qt  » = MOV؛ WebM: 1A 45 DF A3.
 */
export function sniffVideo(bytes: Uint8Array): VideoMime | null {
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11])
    return brand === 'qt  ' ? 'video/quicktime' : 'video/mp4'
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm'
  return null
}

/** شكون يحكي في الفيديو: الحريف، مول المحلّ، ولّا فريق اللَّبنة */
export const SPEAKERS = ['client', 'owner', 'team'] as const
export type Speaker = (typeof SPEAKERS)[number]
export const isSpeaker = (v: string): v is Speaker => (SPEAKERS as readonly string[]).includes(v)

/** رضا الحريف: من 1 لـ5 — لفيديو الحريف وحدو. غير هذا: لا شيء */
export function ratingOf(speaker: Speaker, raw: string | null | undefined): number | null {
  if (speaker !== 'client') return null
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null
}

/** «★★★★☆» */
export const stars = (rating: number): string => '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating))

/** معدّل رضا الحرفاء في قصّة (فيديوهات الحريف المختارة)، أو null */
export function averageRating(ratings: (number | null | undefined)[]): number | null {
  const given = ratings.filter((r): r is number => typeof r === 'number' && r >= 1 && r <= 5)
  if (given.length === 0) return null
  return Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10
}
