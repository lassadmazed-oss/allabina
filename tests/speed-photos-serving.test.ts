import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SITE_PUBLIC_CACHE, cdnCache } from '@/lib/cdn-cache'
import { avifSet } from '@/lib/file-image'

/**
 * «قصص النجاح» (السرعة، المدير 10/12/2026، أولويّة صاحب المشروع: «الصور بطيئة»). القياس على الموقع: 24 صورة في
 * الصفحة، أكبر صورة في أوّل الشاشة (LCP) صورة من الحيط بـfetchpriority low (12.4 ث على تليفون بطيء)، وكلّ رجوع
 * للصفحة يعاود يسأل على الصور الكلّ بعد نهار.
 */
const read = (f: string) => readFileSync(f, 'utf8')
const FILES = read('app/api/files/[kind]/[id]/route.ts')
const LIST = read('app/[locale]/realisations/page.tsx')
const STORY = read('app/[locale]/realisations/[slug]/page.tsx')
const STORAGE = read('lib/storage.ts')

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

describe('S2: AVIF قبل WebP، بنفس الـ<img>', () => {
  it('avifSet: نفس الروابط بـ&f=avif، والباقي كيما هو', () => {
    expect(avifSet('/api/files/site/a?w=640 640w, /api/files/site/a?w=960 960w')).toBe('/api/files/site/a?w=640&f=avif 640w, /api/files/site/a?w=960&f=avif 960w')
    expect(avifSet('/api/files/site/a?w=320')).toBe('/api/files/site/a?w=320&f=avif')
    expect(avifSet('/api/files/site/a?w=320&f=jpg')).toBe('/api/files/site/a?w=320&f=jpg')
    expect(avifSet('/ds/images/px/chantier-1-240.webp')).toBe('/ds/images/px/chantier-1-240.webp')
    expect(avifSet('/api/files/site/a')).toBe('/api/files/site/a')
  })

  it('<picture> بلا صندوق (display: contents)، source AVIF بنفس sizes', () => {
    const pic = read('components/ds/realisations/AvifPicture.tsx')
    expect(pic).toContain("<picture style={{ display: 'contents' }}>")
    expect(pic).toContain('<source type="image/avif" srcSet={avifSet(set)} sizes={sizes} />')
  })

  it('صور القصص الكبار في <AvifPicture>، والـ<img> نفسها ما تبدّلتش (WebP)', () => {
    expect(LIST.match(/<AvifPicture /g)).toHaveLength(4)
    expect(STORY.match(/<AvifPicture /g)).toHaveLength(2)
    expect(LIST).toContain('<AvifPicture set={sizedFile(`/api/files/site/${p.id}`, 320)}>')
    expect(LIST).toContain('<AvifPicture set={`${src(cover.id, 640)} 640w, ${src(cover.id, 960)} 960w, ${src(cover.id, 1280)} 1280w`} sizes="(max-width: 760px) 92vw, (max-width: 1100px) 50vw, 420px">')
    expect(STORY).toContain('<AvifPicture set={sizedFile(`/api/files/site/${p.id}`, 640)}>')
    expect(STORY).toContain('sizes="(max-width: 760px) 62vw, 380px">')
    // قاعدة eslint ديما فوق الـ<img> مباشرة، داخل الـ<picture>
    for (const src of [LIST, STORY]) expect(src).not.toMatch(/<AvifPicture[^>]*>\n\s*<img/)
    // الخانة تبطّل تلمع كي صورتها توصل: أمّ الـ<picture>، موش الـ<picture>
    expect(read('components/ds/realisations/RealisationRuntime.tsx')).toContain("const done = () => (im.closest('picture') ?? im).parentElement?.classList.add('is-loaded')")
  })

  it('المسار: ?f=avif ← image/avif (q50، effort 4)، نسخة تتحفظ كيما WebP', () => {
    expect(FILES).toContain("const want: Want = isImageWidth(width) ? { width, ext: f === 'jpg' ? 'jpg' : f === 'avif' ? 'avif' : 'webp' } : null")
    expect(FILES).toContain("const outMime = want.ext === 'jpg' ? 'image/jpeg' : want.ext === 'avif' ? 'image/avif' : 'image/webp'")
    // التصغير ولّى مصدر وحيد (lib/photo-resize.ts)، يستعملوه الخادم والرفع (U3)
    expect(read('lib/photo-resize.ts')).toContain('await resized.avif({ quality: 50, effort: 4 }).toBuffer()')
    expect(STORAGE).toContain("const VARIANT_EXTS: readonly VariantExt[] = ['webp', 'jpg', 'avif']")
    // سلال التصاور تقبل نسخ AVIF (الرفع نفسو يقعد بلا AVIF: UPLOAD_RULES)، والسلّة القديمة تتوسّع قبل أوّل نسخة
    expect(STORAGE).toContain('const accept: readonly string[] = RESIZED.includes(kind) ? [...UPLOAD_RULES[kind].accept, ...VARIANT_ONLY_MIMES] : UPLOAD_RULES[kind].accept')
    expect(STORAGE).toContain("  if (ext === 'avif') {\n    try {\n      await ensureBucket(kind)")
    expect(read('lib/files.ts')).not.toContain("'image/avif'")
  })
})
