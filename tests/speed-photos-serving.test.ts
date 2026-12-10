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
const LIST = read('app/[locale]/realisations/page.tsx')

describe('S3: الصورة المنشورة أسبوع في المتصفّح، نهار في الـCDN', () => {
  it('immutable أسبوع للمتصفّح؛ الـCDN يقعد نهار (قصّة تتسكّر تخرج منو كيما قبل)', () => {
    expect(FILES).toContain("published ? SITE_PUBLIC_CACHE : 'private, max-age=86400, immutable'")
    expect(SITE_PUBLIC_CACHE).toMatch(/^public, max-age=604800, immutable, s-maxage=86400,/)
    expect(cdnCache(SITE_PUBLIC_CACHE)).toBe(SITE_PUBLIC_CACHE)
    // الخاصّة (صاحب الحضيرة والفريق) ما تبدّلتش، والفحص قبل القراية كيما هو (tests/tranche2.test.ts)
    expect(FILES.indexOf('if (!published && !viewer) return notFound()')).toBeLessThan(FILES.indexOf("firstRead('site'"))
  })
})

describe('S4: أوّل صور الحيط قبل البقيّة', () => {
  it('أوّل 3 في الصفّ الأوّل fetchpriority high، البقيّة low كيما قبل، والكلّ eager', () => {
    expect(LIST).toContain("fetchPriority={r === 0 && i < 3 ? 'high' : 'low'} loading=\"eager\"")
    expect(LIST).not.toContain('320)} width={320} height={427} alt="" decoding="async" fetchPriority="low"')
    // قاعدة eslint للصورة قدّام الصورة ديما
    expect(LIST).toMatch(/\{\/\* eslint-disable-next-line @next\/next\/no-img-element[^\n]*\n\s*<img src=\{sizedFile\(`\/api\/files\/site\/\$\{p\.id\}`, 320\)\}/)
  })
})
