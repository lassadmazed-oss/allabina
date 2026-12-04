import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * السرعة 11 (04/12/2026، «كمّل شوف شنوّة يثقّل»): قيس بالهاتف (CPU ×4، 4G) على الصفحات العمومية والفضاءات:
 * - الخطوط: 241 كيلو في أوّل زيارة، منها Inter (48 كيلو) يتحمّل مسبّقاً والصفحات العربية ما تستعملوش.
 * - الصفحة الأولى في الهاتف: واجهة الإشهار المخبّية (متاع الحاسوب) تحمّل 2 لـ4 تصاور ما تبانش.
 * - عمود الترشيح مرسوم مرّتين (الحاسوب + الهاتف): «الشركاء» 500 عنصر زايد، الكاتالوج 110 — في tests/catalogue.test.ts.
 */

const read = (p: string) => readFileSync(p, 'utf8')

describe('Inter ما يتحمّلش مسبّقاً', () => {
  const LAYOUT = read('app/[locale]/layout.tsx')

  it('Inter بـpreload: false، والصفحات الفرنسية تطلبو كي تلقاه في الـCSS', () => {
    expect(LAYOUT).toMatch(/const inter = Inter\(\{[^}]*preload: false/)
    expect(read('app/globals.css')).toContain("html[lang='fr']")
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

  it('الصفحة الأولى: كلّ نسخة بالشاشة اللي تبان فيها، نفس حدود الكلاسات (sm = 640)', () => {
    expect(HOME).toContain('<AdShowcase locale={locale} t={t} id="ad-showcase-phone" className="sm:hidden" media="(max-width: 639.98px)" />')
    expect(HOME).toContain('<AdShowcase locale={locale} t={t} className="max-sm:hidden" media="(min-width: 640px)" />')
    expect(read('app/[locale]/publicite/page.tsx')).toContain('<AdShowcase locale={locale} t={t} />')
  })
})
