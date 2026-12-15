import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { imageUrlsIn, sitemapPages } from '../scripts/warm-images.mjs'

const ID = '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b'
const ID2 = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'

describe('تسخين التصاور بعد النشر', () => {
  it('يلقى روابط التصاور بالمقاس في src وsrcSet ومعطيات React، بلا تكرار', () => {
    const html = `
      <img src="/api/files/model/${ID}?w=640" srcSet="/api/files/model/${ID}?w=320 320w, /api/files/model/${ID}?w=640 640w, /api/files/model/${ID}?w=1280 1280w" sizes="100vw">
      <link rel="preload" as="image" href="/api/files/partner/${ID2}?w=160&amp;x=1">
      <script>self.__next_f.push([1,"{\\"src\\":\\"/api/files/model/${ID}?w=640\\"}"])</script>
      <img src="/api/files/ad/${ID2}?w=960">`
    expect(imageUrlsIn(html).sort()).toEqual(
      [
        `/api/files/ad/${ID2}?w=960`,
        `/api/files/model/${ID}?w=1280`,
        `/api/files/model/${ID}?w=320`,
        `/api/files/model/${ID}?w=640`,
        `/api/files/partner/${ID2}?w=160`,
      ].sort(),
    )
  })

  it('ياخو نسخة AVIF (و jpg) كيما يطلبها المتصفّح: &amp; في الـHTML و\\u0026 في معطيات React يرجعو &', () => {
    const html = `
      <picture><source type="image/avif" srcSet="/api/files/site/${ID}?w=320&amp;f=avif 320w, /api/files/site/${ID}?w=640&amp;f=avif 640w">
      <img src="/api/files/site/${ID}?w=320" srcSet="/api/files/site/${ID}?w=320 320w"></picture>
      <script>self.__next_f.push([1,"{\\"set\\":\\"/api/files/site/${ID2}?w=960\\u0026f=avif\\"}"])</script>
      <meta property="og:image" content="/api/files/offer/${ID2}?w=1280&f=jpg">`
    expect(imageUrlsIn(html).sort()).toEqual(
      [
        `/api/files/offer/${ID2}?w=1280&f=jpg`,
        `/api/files/site/${ID2}?w=960&f=avif`,
        `/api/files/site/${ID}?w=320`,
        `/api/files/site/${ID}?w=320&f=avif`,
        `/api/files/site/${ID}?w=640&f=avif`,
      ].sort(),
    )
  })

  it('يخلّي الملفّات بلا مقاس والأنواع الخاصّة (وثائق، ملفّات مطالب)', () => {
    const html = `
      <a href="/api/files/model/${ID}">أصلي</a>
      <a href="/api/files/document/${ID}?w=640">وثيقة</a>
      <a href="/api/files/request/${ID}?w=640">مطلب</a>
      <img src="https://elsewhere.example/api/files/model/x?w=640">`
    expect(imageUrlsIn(html)).toEqual([])
  })

  it('يقرا من الخريطة صفحات نفس الموقع برك', () => {
    const xml = `<urlset>
      <url><loc>https://www.allabina.site/ar</loc></url>
      <url><loc> https://www.allabina.site/ar/modeles </loc></url>
      <url><loc>https://www.allabina.site/ar</loc></url>
      <url><loc>https://other.example/ar</loc></url>
    </urlset>`
    expect(sitemapPages(xml, 'https://www.allabina.site')).toEqual(['https://www.allabina.site/ar', 'https://www.allabina.site/ar/modeles'])
  })

  it('قراية برك: GET بلا كعكات، ورابط التصويرة يتبنى على الموقع موش على حاجة جات من الصفحة', () => {
    const src = readFileSync('scripts/warm-images.mjs', 'utf8')
    expect(src).not.toMatch(/method:\s*['"](POST|PUT|PATCH|DELETE)/)
    expect(src).not.toMatch(/cookie/i)
    expect(src).toContain('get(`${SITE}${path}`)')
    // ما يتخدّمش كي يتستورد (الاختبار) — كان كي يتلنسا بـ node
    expect(src).toContain('import.meta.url === pathToFileURL(process.argv[1]).href')
  })
})
