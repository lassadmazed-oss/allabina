import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SITE_PUBLIC_CACHE, cdnCache } from '@/lib/cdn-cache'

/**
 * «قصص النجاح» (السرعة، المدير 10/12/2026، أولويّة صاحب المشروع: «الصور بطيئة»). القياس على الموقع: 24 صورة في
 * الصفحة، أكبر صورة في أوّل الشاشة (LCP) صورة من الحيط بـfetchpriority low (12.4 ث على تليفون بطيء)، وكلّ رجوع
 * للصفحة يعاود يسأل على الصور الكلّ بعد نهار.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const FILES = read('app/api/files/[kind]/[id]/route.ts')

describe('S3: الصورة المنشورة أسبوع في المتصفّح، نهار في الـCDN', () => {
  it('immutable أسبوع للمتصفّح؛ الـCDN يقعد نهار (قصّة تتسكّر تخرج منو كيما قبل)', () => {
    expect(FILES).toContain("published ? SITE_PUBLIC_CACHE : 'private, max-age=86400, immutable'")
    expect(SITE_PUBLIC_CACHE).toMatch(/^public, max-age=604800, immutable, s-maxage=86400,/)
    expect(cdnCache(SITE_PUBLIC_CACHE)).toBe(SITE_PUBLIC_CACHE)
    // الخاصّة (صاحب الحضيرة والفريق) ما تبدّلتش، والفحص قبل القراية كيما هو (tests/tranche2.test.ts)
    expect(FILES.indexOf('if (!published && !viewer) return notFound()')).toBeLessThan(FILES.indexOf("firstRead('site'"))
  })
})
