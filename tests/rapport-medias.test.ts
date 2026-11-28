import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PHOTOS_PER_REPORT, VIDEOS_PER_REPORT } from '@/lib/sites'
import { VIDEO_MAX_BYTES } from '@/lib/story-media'
import { SHRINK_ABOVE_BYTES, shrinkBitrate, shrinkSize } from '@/lib/video-client'

/**
 * تصاور وفيديوهات تقرير اليوم — سيف، 28/11/2026، على تصويرة من الآيفون (عشرة تصاور وقفت على «الملفّات كبيرة»):
 * «خليه يهز تصاور الكل والفيديوهات الكل ونقص انت في الكبر نتاعهم».
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('التصغير: دوالّ صافية', () => {
  it('سرعة الفيديو باش يدخل في 50 ميغا: 1,2 ميغابت على الأكثر، وطويل برشا ← null', () => {
    expect(shrinkBitrate(60)).toBe(1_200_000)
    // 10 دقايق: (50 ميغا × 8 × 0,9) / 600 − 64 000 (الصوت)
    expect(shrinkBitrate(600)).toBe(565_145)
    // 15 دقيقة: تحت 400 كيلوبت ← يتقصّ
    expect(shrinkBitrate(900)).toBeNull()
    expect(shrinkBitrate(0)).toBeNull()
    expect(shrinkBitrate(Number.NaN)).toBeNull()
    expect(shrinkBitrate(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('القياس: أطول ضلع 1280، أعداد زوجية، والصغير يقعد كيف ما هو', () => {
    expect(shrinkSize(1920, 1080)).toEqual({ width: 1280, height: 720 })
    expect(shrinkSize(3840, 2160)).toEqual({ width: 1280, height: 720 })
    expect(shrinkSize(1080, 1920)).toEqual({ width: 720, height: 1280 })
    expect(shrinkSize(640, 360)).toEqual({ width: 640, height: 360 })
    const odd = shrinkSize(1279, 721)
    expect(odd.width % 2).toBe(0)
    expect(odd.height % 2).toBe(0)
  })

  it('الحدود: 60 صورة و10 فيديوهات في اليوم، والفيديو فوق 20 ميغا يتصغّر', () => {
    expect(PHOTOS_PER_REPORT).toBe(60)
    expect(VIDEOS_PER_REPORT).toBe(10)
    expect(SHRINK_ABOVE_BYTES).toBe(20 * 1024 * 1024)
    expect(SHRINK_ABOVE_BYTES).toBeLessThan(VIDEO_MAX_BYTES)
  })
})

describe('الفيديو في التليفون', () => {
  const client = read('lib/video-client.ts')
  const input = read('components/SiteVideoInput.tsx')

  it('التصغير يبدا في الضغطة نفسها (الآيفون): الصوت والتشغيل قبل أيّ انتظار', () => {
    const fn = client.slice(client.indexOf('export async function shrinkVideo'))
    expect(fn.indexOf('audio = new Ctx()')).toBeLessThan(fn.indexOf('await '))
    expect(fn.indexOf('const unlock = video.play()')).toBeLessThan(fn.indexOf('await '))
    // والخانة: shrinkVideo قبل أيّ انتظار في send
    const send = input.slice(input.indexOf('async function send()'))
    expect(send.indexOf('shrinkVideo(video')).toBeGreaterThan(0)
    expect(send.indexOf('shrinkVideo(video')).toBeLessThan(send.indexOf('await prepareReportVideoAction'))
    expect(send.slice(0, send.indexOf('const small = await shrinkVideo(video')).match(/await /g)).toBeNull()
  })

  it('الصوت ما يطلعش في الكور: يتعدّى للتسجيل وحدو', () => {
    expect(client).toContain('source.connect(destination)')
    expect(client).not.toContain('audio.destination')
  })

  it('ما يتصغّرش يطلع كما هو كان تحت 50 ميغا؛ فوقها: كلمة واضحة', () => {
    expect(input).toContain('if (small && small.size < video.size) body = small')
    expect(input).toContain('if (body.size > VIDEO_MAX_BYTES) return fail(labels.tooBig)')
    expect(input).toContain("if (small === 'too_long') return fail(labels.tooLong)")
  })

  it('الخانة تتصرّف في حجمها وحدها (حارس الأربعة ميغا ما يحبسهاش)، وكلّ فيديو مقبول', () => {
    expect(input).toContain('data-own-size=""')
    expect(input).toContain('accept="video/*"')
  })
})

describe('الخادم والصفحة', () => {
  const sites = read('lib/actions/sites.ts')

  it('المرحلة 1: نفس باب التصاور، النوع والحجم، و10 فيديوهات في اليوم', () => {
    const prepare = sites.slice(sites.indexOf('export async function prepareReportVideoAction'), sites.indexOf('export async function saveReportVideoAction'))
    expect(prepare).toContain("await requireStaff(locale, 'sites.work')")
    expect(prepare).toContain('await gate(session, locale, projectId)')
    expect(prepare).toContain("if (size > VIDEO_MAX_BYTES) return { ok: false, error: 'video_too_big' }")
    expect(prepare).toContain("if ((count ?? 0) >= VIDEOS_PER_REPORT) return { ok: false, error: 'too_many_files' }")
    expect(prepare).toContain('await prepareVideoUpload(mime)')
  })

  it('المرحلة 2: الملفّ يتفحص من بايتاتو، يتسجّل في تقرير اليوم، وأيّ غلطة تفسخو', () => {
    const save = sites.slice(sites.indexOf('export async function saveReportVideoAction'), sites.indexOf('export async function removeSiteMediaAction'))
    expect(save).toContain('await checkUploadedVideo(path)')
    expect(save).toContain('report_id: report.id')
    expect(save).toContain("kind: 'video'")
    expect(save).toContain('await gate(session, locale, projectId)')
    expect(save.split('await removeVideo(path)').length - 1).toBe(4)
  })

  it('شاشة وحدها، والنتيجة ترجع لخطوة الصور؛ الكاميرا مسموحة فيها', () => {
    const page = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/video/page.tsx')
    expect(page).toContain("withFlash(photosStep, 'ok', 'video_added')")
    expect(page).toContain('if (!access) notFound()')
    expect(read('next.config.mjs')).toContain("source: '/:locale/admin/chantiers/:id/rapport/:date/video',")
  })
})

describe('خطوة الصور في تقرير اليوم', () => {
  const page = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')

  it('«زيد فيديو» يفتح شاشتو، والرابط المنشور يقعد تحتو', () => {
    expect(page).toContain('href={`${page}/video`}')
    expect(page).toContain('{t.chantier.addReportVideo}')
    expect(page).toContain('{t.chantier.videoLinkTitle}')
    expect(page.indexOf('report-add-video')).toBeLessThan(page.indexOf('action={addSiteVideoAction}'))
  })

  it('الفيديو المرفوع يتشاف في بلاصتو برابط موقّع (خطوة الصور برك)', () => {
    expect(page).toContain("step === 'photos' ? await videoLinks(media.filter(isVideoFile)")
    expect(page).toContain('src={m.storage_path ? videoSrc.get(m.storage_path) : undefined}')
  })
})
