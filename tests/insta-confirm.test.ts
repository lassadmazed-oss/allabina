import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { metaErrorText } from '@/lib/meta-core'
import { IG_GAP_MINUTES, captionKey, instagramErrorKind, instagramSlotAt, instagramSlotFree, matchInstagramPost } from '@/lib/social'

/**
 * إنستغرام (Saif، 18/12/2026: «the instagram dont post»): المنشورات طالعة في الحساب، أما إنستغرام رجّع غلطة وقت
 * النشر والموقع سجّل «فشل». توّا: الكود الفرعي يتحفظ، السبب بالعربي، الموقع يفتّش في الحساب بعد الغلطة، زرّ
 * «ثبّت في إنستغرام» للقدم، ونصف ساعة بين منشور والآخر.
 */
const read = (p: string) => readFileSync(p, 'utf8')

describe('غلطة Meta بالكود', () => {
  it('الكود والكود الفرعي قبل النصّ', () => {
    expect(metaErrorText({ message: 'Application request limit reached', code: 4, error_subcode: 2207051 }, 400)).toBe('4/2207051 · Application request limit reached')
    expect(metaErrorText({ message: 'Invalid OAuth access token', code: 190 }, 400)).toBe('190 · Invalid OAuth access token')
    expect(metaErrorText(null, 502)).toBe('HTTP 502')
    expect(metaErrorText({ message: 'boom' }, 500)).toBe('boom')
  })

  it('السبب اللي نعرفوه', () => {
    expect(instagramErrorKind('4/2207051 · Application request limit reached')).toBe('spam')
    expect(instagramErrorKind('Application request limit reached')).toBe('spam')
    expect(instagramErrorKind('9/2207042 · The user has reached the limit')).toBe('daily')
    expect(instagramErrorKind('190 · Error validating access token: Session has expired')).toBe('token')
    expect(instagramErrorKind('instagram still processing')).toBe('processing')
    expect(instagramErrorKind('partner not visible on the site')).toBeNull()
    expect(instagramErrorKind(null)).toBeNull()
  })
})

describe('نلقاو المنشور في إنستغرام بنصّو', () => {
  const body = '🏡 نموذج مسكن: فيلا بطابق، خمس غرف ومرآب\n280 م² · 5 غرف · 2 طوابق\nالأرضي: صالون واسع، قاعة أكل لثمانية'
  const at = new Date('2026-12-14T13:25:00Z')
  const media = [
    { id: '1', caption: 'منشور آخر تماماً ما عندو حتّى علاقة بالموضوع هذا', timestamp: '2026-12-14T13:24:30+0000', permalink: 'https://www.instagram.com/p/A/' },
    { id: '2', caption: body.replace(/\n/g, '\n\n'), timestamp: '2026-12-14T13:24:50+0000', permalink: 'https://www.instagram.com/p/B/' },
  ]

  it('نفس النصّ، الفراغات والأسطر ما تهمّش', () => {
    expect(captionKey('أ  ب\nج')).toBe(captionKey('أب ج'))
    expect(matchInstagramPost(body, media, { from: at, to: new Date(at.getTime() + 60_000) })?.id).toBe('2')
  })

  it('القالب تبدّل في الآخر: العنوان يكفي كان منشور واحد في الوقت', () => {
    const changed = body.slice(0, 70) + ' نصّ تبدّل من بعد'
    expect(matchInstagramPost(changed, media, { from: at, to: new Date(at.getTime() + 60_000) })?.id).toBe('2')
    const twins = [...media, { id: '3', caption: body + ' (نسخة)', timestamp: '2026-12-14T13:25:10+0000', permalink: 'https://www.instagram.com/p/C/' }]
    expect(matchInstagramPost(changed, twins, { from: at, to: new Date(at.getTime() + 60_000) })).toBeNull()
  })

  it('برّا الوقت ولّا مأخوذ ولّا نصّ قصير: لا', () => {
    expect(matchInstagramPost(body, media, { from: new Date('2026-12-15T00:00:00Z'), to: new Date('2026-12-15T01:00:00Z') })).toBeNull()
    expect(matchInstagramPost(body, media, { from: at, to: new Date(at.getTime() + 60_000) }, new Set(['2']))).toBeNull()
    expect(matchInstagramPost('قصير', media, { from: at, to: at })).toBeNull()
  })
})

describe('نصف ساعة بين منشور إنستغرام والآخر', () => {
  it('الدور', () => {
    expect(IG_GAP_MINUTES).toBe(30)
    expect(instagramSlotFree(null)).toBe(true)
    const last = '2026-12-18T10:00:00Z'
    expect(instagramSlotAt(last)?.toISOString()).toBe('2026-12-18T10:30:00.000Z')
    expect(instagramSlotFree(last, new Date('2026-12-18T10:29:00Z'))).toBe(false)
    expect(instagramSlotFree(last, new Date('2026-12-18T10:30:00Z'))).toBe(true)
  })
})

describe('الكود موصول', () => {
  const publish = read('lib/social-publish.ts')
  const action = read('lib/actions/social.ts')
  const page = read('app/[locale]/admin/publications/page.tsx')

  it('بعد غلطة النشر نفتّشو في الحساب، والدور قبل الحاوية', () => {
    expect(publish).toContain('confirmInstagram(outcome, body, startedAt)')
    expect(publish).toContain('confirmInstagram(await finishInstagram(container.data.id, 6, 5000), body, startedAt)')
    expect(publish.match(/if \(!\(await instagramFree\(\)\)\) return \{ status: 'pending', error: IG_WAIT \}/g)?.length).toBe(2)
    expect(publish).toContain(".is('external_id', null)")
  })

  it('«ثبّت في إنستغرام»: مسؤول النشر برك، وكلّ منشور مرّة', () => {
    expect(action).toMatch(/export async function confirmInstagramAction[\s\S]*requireStaff\(locale, 'media\.publish'\)/)
    expect(action).toContain('taken.add(found.id)')
    expect(action).toContain(".eq('status', 'failed')")
    expect(page).toContain('action={confirmInstagramAction}')
    expect(page).toContain('s.igErrors[kind]')
    expect(page).toContain("r?.error === 'instagram_wait'")
  })

  it('النصوص بالعربي والفرنسي', () => {
    for (const f of ['lib/i18n/ar.ts', 'lib/i18n/fr.ts']) {
      const t = read(f)
      for (const k of ['igQueued:', 'igConfirm:', 'igErrors:', 'ig_confirmed:', 'ig_confirm_none:', 'ig_confirm_failed:', "'social.instagram_confirm':"]) expect(t).toContain(k)
    }
    expect(read('lib/i18n/ar.ts')).toContain("igConfirm: 'ثبّت في إنستغرام'")
  })
})
