import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * السرعة 11 (04/12/2026، «كمّل شوف شنوّة يثقّل»): قيس بالهاتف (CPU ×4، 4G) على الصفحات العمومية والفضاءات:
 * - الخطوط: 241 كيلو في أوّل زيارة، منها Inter (48 كيلو) يتحمّل مسبّقاً والصفحات العربية ما تستعملوش.
 * - الصفحة الأولى في الهاتف: واجهة الإشهار المخبّية (متاع الحاسوب) تحمّل 2 لـ4 تصاور ما تبانش.
 * - عمود الترشيح مرسوم مرّتين (الحاسوب + الهاتف): «الشركاء» 500 عنصر زايد، الكاتالوج 110 — في tests/catalogue.test.ts.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('الخطوط: ما يتحمّل كان اللي يتستعمل', () => {
  const LAYOUT = read('app/[locale]/layout.tsx')

  // 04/12: Inter كان يتحمّل مسبّقاً في كلّ صفحة (48 كيلو) والصفحات العربية ما تستعملوش ← preload: false.
  // 06/12 الصباح: Cairo وحدو. 06/12 («الصفحات اللي صمّمتها استعملهم كيما هوما»): خطوط التصميم، Readex Pro للعناوين
  // وIBM Plex Sans Arabic للنصّ — زوز خطوط برك، من موقعنا (next/font)، والتحميل المسبّق للمجموعة العربية برك.
  it('زوز خطوط برك (Readex Pro + IBM Plex Sans Arabic)، وما فمّاش خطّ ثالث يتحمّل', () => {
    expect(LAYOUT).toContain("import { IBM_Plex_Sans_Arabic, Readex_Pro } from 'next/font/google'")
    expect(LAYOUT).toMatch(/const readex = Readex_Pro\(\{\s*subsets: \['arabic'\],\s*variable: '--font-readex',\s*display: 'swap',\s*weight: 'variable',\s*\}\)/)
    // speed 10/12/2026 (page-weight #2): Plex 400 preloaded with Readex; Plex 500/600 the same family, not preloaded
    expect(LAYOUT).toMatch(/const plex = IBM_Plex_Sans_Arabic\(\{\s*subsets: \['arabic'\],\s*variable: '--font-plex',\s*display: 'swap',\s*weight: \['400'\],\s*\}\)/)
    expect(LAYOUT).toMatch(/const plexStrong = IBM_Plex_Sans_Arabic\(\{\s*subsets: \['arabic'\],\s*variable: '--font-plex-strong',\s*display: 'swap',\s*weight: \['500', '600'\],\s*preload: false,\s*\}\)/)
    expect(LAYOUT).toContain('className={`${readex.variable} ${plex.variable} ${plexStrong.variable}`}')
    // خطّين برك: ما فمّاش استدعاء خطّ ثالث (Cairo، Inter، Noto…) — Plex مقسوم على زوز تصريحات لنفس العائلة
    expect(LAYOUT.match(/^const \w+ = [A-Z]\w*\(\{$/gm)).toEqual(['const readex = Readex_Pro({', 'const plex = IBM_Plex_Sans_Arabic({', 'const plexStrong = IBM_Plex_Sans_Arabic({'])
    expect(LAYOUT).not.toMatch(/Cairo\(|Inter\(|Noto_Sans_Arabic\(/)
    const css = read('app/globals.css')
    expect(css).not.toMatch(/--font-inter|--font-noto|--font-cairo/)
    expect(css).toContain('--font-body: var(--font-plex), Tahoma,')
    expect(css).toContain('--font-display: var(--font-readex), var(--font-plex), Tahoma,')
    const ds = read('styles/ds/style.css')
    expect(ds).toContain('--font-head: var(--font-readex), var(--font-plex), system-ui, sans-serif;')
    expect(ds).toContain('--font-body: var(--font-plex), system-ui, sans-serif;')
    // ولا CSS متاع Google خارج /presentations (التصميم كان يجيبهم من fonts.googleapis.com)
    for (const f of ['app/[locale]/layout.tsx', 'app/globals.css', 'styles/ds/style.css', 'styles/ds-extra.css']) {
      expect(read(f), f).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/)
    }
    // الفرنسية بنفس الخطّ: السطر برك أضيق
    expect(css).toContain("html[lang='fr'] body {\n  line-height: 1.52;\n}")
  })
})

describe('واجهة الإشهار: النسخة المخبّية ما تحمّلش صورها', () => {
  const ADS = read('components/AdShowcase.tsx')
  const HOME = read('app/[locale]/page.tsx')

  it('بـmedia: الصورة في <source>، والـ<img> صورة فارغة مكتوبة في الصفحة', () => {
    expect(ADS).toContain('<source media={media} srcSet={img.srcSet ?? img.src} sizes={img.sizes} />')
    expect(ADS).toContain('<img src={BLANK_GIF} alt={alt} loading="lazy" className={cls} />')
    expect(ADS).toMatch(/const BLANK_GIF = 'data:image\/gif;base64,/)
    // بلا media (صفحة «الإشهار»: نسخة وحدة) الصورة كيما كانت
    expect(ADS).toContain('if (!media) return <img {...img} alt={alt} loading="lazy" className={cls} />')
  })

  // الصفحة الأولى = تصميمو (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): ما فيهاش واجهة الإشهار الدوّارة،
  // إعلان «الواجهة» الأوّل برك في بطاقة صغيرة (160 px، lazy) — ما عادش فمّا نسخة مخبّية تحمّل تصاور
  it('الصفحة الأولى بلا AdShowcase، وإعلانها صورة وحدة صغيرة lazy؛ «أعلن معنا» تقعد بنسخة وحدة', () => {
    expect(HOME).not.toContain('AdShowcase')
    const BOTTOM = read('components/ds/home/HomeBottom.tsx')
    expect(BOTTOM).not.toContain('AdShowcase')
    expect(BOTTOM).toContain('<img className="ds-ad-img" src={sizedFile(`/api/files/ad/${ad.id}`, 160)} alt="" loading="lazy" decoding="async" />')
    // «أعلن معنا» = تصميمو (07/12/2026): شريط واحد بالإعلانات (lib/ds/runtime.ts ينسخو)، والتصاور lazy إلّا الأولى في الواجهة
    const pub = read('app/[locale]/publicite/page.tsx')
    expect(pub.split('data-loop=').length - 1).toBe(1)
    expect(pub).toContain("loading={i === 0 ? 'eager' : 'lazy'}")
    expect(pub).not.toContain('AdShowcase')
  })
})
