import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  RECORD_MAX_SECONDS,
  RECORD_VIDEO_BPS,
  RECORD_AUDIO_BPS,
  SPEAKERS,
  VIDEO_MAX_BYTES,
  averageRating,
  isSpeaker,
  isVideoPath,
  ratingOf,
  sniffVideo,
  stars,
  videoExtension,
  videoMime,
} from '@/lib/story-media'

/**
 * قصّة النجاح — «ما عندوش لا تحمل صور ولا عنده الكاميرا … ينجّم يصوّر فيديو، في لقاء مع مول المحلّ ولّا في لقاء مع
 * الحريف يحكي فيه القصّة متاعو … في كلّ طور … والساتيسفاكسيون متاعو» (صاحب المشروع، 24/11/2026).
 *
 * ما يُحرس: الفيديو يطلع مباشرة للتخزين وما يتسجّل كان بعد ما يتفحص من بايتاتو؛ الرابط الموقّع للمتصفّح استثناء
 * وحيد في lib/site-video.ts، قصير الأجل ولملفّ باسم عشوائي؛ والكاميرا مسموحة في صفحة الفيديو وحدها.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const ACTIONS = read('lib/actions/story-media.ts')
const VIDEO = read('lib/site-video.ts')
const SQL = read('supabase/migrations/20270103090000_histoire_medias.sql')
const CONFIG = read('next.config.mjs')
const bodyOf = (name: string): string => {
  const start = ACTIONS.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = ACTIONS.indexOf('\nexport ', start + 10)
  return ACTIONS.slice(start, next === -1 ? undefined : next)
}

describe('القواعد الصافية', () => {
  it('نوع الفيديو من بايتاتو: MP4، MOV، WebM — وغيرها لا', () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
    const mov = new Uint8Array([0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20])
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0, 0, 0])
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])
    expect(sniffVideo(mp4)).toBe('video/mp4')
    expect(sniffVideo(mov)).toBe('video/quicktime')
    expect(sniffVideo(webm)).toBe('video/webm')
    expect(sniffVideo(jpeg)).toBeNull()
    expect(sniffVideo(new Uint8Array())).toBeNull()
  })

  it('النوع اللي يقولو المتصفّح ينظّف، والامتداد يتبعو، والاسم عشوائي', () => {
    expect(videoMime('video/webm;codecs=vp8,opus')).toBe('video/webm')
    expect(videoMime('VIDEO/MP4')).toBe('video/mp4')
    expect(videoMime('image/jpeg')).toBeNull()
    expect(videoExtension('video/quicktime')).toBe('mov')
    expect(isVideoPath('6f1b3c2a-1d2e-4f5a-8b9c-0d1e2f3a4b5c.mp4')).toBe(true)
    expect(isVideoPath('../x.mp4')).toBe(false)
    expect(isVideoPath('6f1b3c2a-1d2e-4f5a-8b9c-0d1e2f3a4b5c.php')).toBe(false)
  })

  it('خمس دقايق بالجودة المختارة تدخل في السقف', () => {
    expect(VIDEO_MAX_BYTES).toBe(50 * 1024 * 1024)
    expect((RECORD_MAX_SECONDS * (RECORD_VIDEO_BPS + RECORD_AUDIO_BPS)) / 8).toBeLessThan(VIDEO_MAX_BYTES)
  })

  it('رضا الحريف: لفيديو الحريف وحدو، من 1 لـ5', () => {
    expect(SPEAKERS).toEqual(['client', 'owner', 'team'])
    expect(isSpeaker('client') && isSpeaker('owner') && isSpeaker('team')).toBe(true)
    expect(isSpeaker('admin')).toBe(false)
    expect(ratingOf('client', '5')).toBe(5)
    expect(ratingOf('client', '0')).toBeNull()
    expect(ratingOf('client', '6')).toBeNull()
    expect(ratingOf('owner', '5')).toBeNull()
    expect(stars(4)).toBe('★★★★☆')
    expect(averageRating([5, 4, null])).toBe(4.5)
    expect(averageRating([null])).toBeNull()
  })
})

describe('الفيديو: مباشرة للتخزين، ويتفحص قبل ما يتسجّل', () => {
  it('السلّة خاصّة، والرفع لملفّ جديد باسم عشوائي من الخادم', () => {
    expect(VIDEO).toMatch(/^import 'server-only'/m)
    expect(VIDEO).toContain('{ public: false, fileSizeLimit: VIDEO_MAX_BYTES, allowedMimeTypes: [...VIDEO_MIMES] }')
    expect(VIDEO).toContain('const path = `${randomUUID()}.${videoExtension(mime)}`')
    expect(VIDEO).toContain('.createSignedUploadUrl(path)')
    // ما فمّا رابط عمومي، والمشاهدة بأجل قصير
    expect(VIDEO).not.toContain('getPublicUrl')
    expect(VIDEO).toContain('export const VIDEO_URL_SECONDS = 3 * 60 * 60')
  })

  it('قبل ما يتسجّل: موجود، حجمو تحت السقف، وفيديو من بايتاتو — وإلّا يتفسخ', () => {
    const check = VIDEO.slice(VIDEO.indexOf('export async function checkUploadedVideo('), VIDEO.indexOf('export async function removeVideo('))
    expect(check).toContain('if (!isVideoPath(path)) return { ok: false }')
    expect(check).toContain('size > VIDEO_MAX_BYTES')
    expect(check).toContain('sniffVideo(await headBytes(signed.signedUrl, 16))')
    expect(check.match(/await removeVideo\(path\)/g)?.length).toBe(2)
    const save = bodyOf('saveStoryVideoAction')
    expect(save.indexOf('checkUploadedVideo(path)')).toBeLessThan(save.indexOf(".from('site_media')"))
    expect(save).toContain('mime: file.mime,')
    expect(save).toContain('size_bytes: file.size,')
  })

  it('العمليات: من يحضّر القصّة، في حضيرة يدخلها، وقصّة منشورة لمن ينشر', () => {
    for (const name of ['uploadStoryPhotosAction', 'prepareStoryVideoAction', 'saveStoryVideoAction']) {
      const body = bodyOf(name)
      // القصّة مهمّة وحدها (25/11/2026): الهويّة لمن يدخل فضاء الحضائر، والباب storyGate
      expect(body, name).toContain("requireStaff(locale, 'sites.work')")
      expect(body, name).toContain('storyGate(session,')
    }
    const gate = ACTIONS.slice(ACTIONS.indexOf('async function storyGate('), ACTIONS.indexOf('async function phaseOf('))
    expect(gate).toContain('const access = await getStoryAccess(session, projectId)')
    expect(gate).toContain('if (!access?.prepare) return')
    // الخام ما يبدّل حتّى شيء في المنشور (المونتاج، 25/11/2026): اللي يصوّر يبعث في أيّ وقت
    expect(gate).not.toContain('story_published')
    expect(bodyOf('prepareStoryVideoAction')).toContain("if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }")
  })

  it('ما يتزاد يمشي للخام، بمرحلتو — مسؤول النشر يختار (25/11/2026)؛ والفيديو بشكون يحكي ورضاه', () => {
    expect(bodyOf('uploadStoryPhotosAction')).toContain('in_story: false,')
    const save = bodyOf('saveStoryVideoAction')
    expect(save).toContain('in_story: false,')
    expect(save).toContain("const rating = ratingOf(speaker, str(form, 'rating'))")
    expect(save).toContain('isSpeaker(speaker)')
  })

  it('حذف فيديو مرفوع يفسخ ملفّو من سلّتو هو', () => {
    const sites = read('lib/actions/sites.ts')
    expect(sites).toContain("if (media.kind === 'video') await removeVideo(media.storage_path as string)")
  })
})

describe('القاعدة والإعدادات', () => {
  it('الفيديو: رابط ولّا ملفّ (واحد منهم)، والصورة ملفّ؛ رضا لفيديو الحريف وحدو', () => {
    expect(SQL).toContain("(kind = 'video' and (storage_path is not null) <> (video_url is not null))")
    expect(SQL).toContain("'video/mp4', 'video/webm', 'video/quicktime'")
    expect(SQL).toContain("check (rating is null or (rating between 1 and 5 and kind = 'video' and speaker = 'client'))")
    expect(SQL).not.toMatch(/\bpublic\./)
  })

  it('الكاميرا والميكرو في صفحة الفيديو وحدها؛ والمتصفّح يكلّم أصل التخزين وحدو', () => {
    expect(CONFIG).toContain("{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' }")
    expect(CONFIG).toContain("source: '/:locale/admin/chantiers/:id/histoire/video',")
    // وصفحة فيديو تقرير اليوم (28/11/2026): زوز صفحات برك
    expect(CONFIG.match(/camera=\(self\)/g)?.length).toBe(2)
    expect(CONFIG).toContain("source: '/:locale/admin/chantiers/:id/rapport/:date/video',")
    expect(CONFIG).toContain("`connect-src 'self'${storageOrigin}")
    expect(CONFIG).toContain("`media-src 'self' blob:${storageOrigin}`")
  })

  it('كلّ بوطون شاشتو: «زيد تصاور» و«زيد فيديو» من صفحة القصّة، والنتيجة ترجع فوق', () => {
    const story = read('app/[locale]/admin/chantiers/[id]/histoire/page.tsx')
    expect(story).toContain('href={`${site}/histoire/photos`}')
    expect(story).toContain('href={`${site}/histoire/video`}')
    expect(read('app/[locale]/admin/chantiers/[id]/histoire/photos/page.tsx')).toContain('?ok=story_photos_added')
    expect(read('app/[locale]/admin/chantiers/[id]/histoire/video/page.tsx')).toContain('?ok=story_video_added')
    // الكاميرا: صورة تتحلّ بكاميرا التليفون، وفيديو يتسجّل في الصفحة
    expect(read('components/StoryPhotoInput.tsx')).toContain('capture="environment"')
    expect(read('components/StoryVideoInput.tsx')).toContain('navigator.mediaDevices.getUserMedia(')
  })

  it('الصفحة العمومية: الفيديو في نهارو، وشكون يحكي، ورضا الحريف', () => {
    const page = read('app/[locale]/realisations/[slug]/page.tsx')
    expect(page).toContain('const links = await videoLinks(fileVideos.map((v) => v.storage_path as string))')
    // التصميم (07/12/2026): الفيديو المرفوع في نهار القصّة (موش في مرحلتو)، بشكون يحكي ونجومو بلغة التصميم
    expect(page).toContain("const own = talks.filter((vd) => vd.taken_on.slice(0, 10) === d.iso)")
    expect(page).toContain('<video src={links.get(vd.storage_path as string)} controls playsInline preload="metadata" />')
    expect(page).toContain('{vd.speaker && <span className="rz-tag">{t.chantier.speakers[vd.speaker]}</span>}')
    expect(page).toContain('<Stars rating={vd.rating} />')
    expect(page).toContain("averageRating(fileVideos.filter((v) => v.speaker === 'client').map((v) => v.rating))")
  })

  it('كلّ نصّ بالعربية والفرنسية', () => {
    const keys = ['storyAddPhotos', 'storyAddVideo', 'storyPhotosTitle', 'storyVideoTitle', 'takePhoto', 'recordHere', 'pickVideo', 'speakerLabel', 'satisfaction', 'cameraBlocked', 'sendToStory'] as const
    for (const dict of [ar, fr]) {
      for (const key of keys) expect(dict.chantier[key], key).toBeTruthy()
      for (const s of SPEAKERS) expect(dict.chantier.speakers[s], s).toBeTruthy()
      for (const e of ['video_type', 'video_too_big', 'speaker_required'] as const) expect(dict.err[e], e).toBeTruthy()
      expect(dict.stories.satisfaction).toBeTruthy()
    }
  })
})
