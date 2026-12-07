import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { stars } from '@/lib/story-media'

/**
 * السرعة 14 (05/12/2026، «كمّل شوف شنوّة يثقّل»):
 * - حروف كيف «→ ← ↗ ✓ ▶ ★» موش في ملفّ الخطّ العربي ولا اللاتيني: المتصفّح يجيب ملفّات Noto أخرى («math» 23 كيلو،
 *   «symbols» 14 كيلو). كلّ صفحة قطعة (157) كانت تجيبهم الزوز عشان سهم «رجوع» فوق، وصفحة الشركة والطريقة واحد.
 *   توّا مرسومين (Icon، DirArrow، Stars) في الصفحات العمومية وفي فضاء الحريف وبداية الشريك.
 * - أيقونة التطبيق 192 (Chrome في التليفون يجيبها في كلّ أوّل زيارة) 19 ← 5.5 كيلو، والـ96 8 ← 2.8.
 */

const read = (p: string) => readFileSync(p, 'utf8')

/** الكود بلا التعاليق: الحروف في التعاليق ما تتعرضش */
const code = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/(^|\s)\/\/ .*$/, ''))
    .join('\n')

/** الحروف اللي ما فيهاش في ملفّات الخطّ المحمّلة (أسهم، رموز، أشكال) */
const ODD = /[←-⇿⌀-➿⤀-⯿℀-↏]/u

const PAGES = [
  'app/[locale]/choix/[ref]/page.tsx',
  'app/[locale]/choix/[ref]/devis/quote-view.tsx',
  'app/[locale]/methodes/[code]/page.tsx',
  'app/[locale]/partenaires/[ref]/page.tsx',
  'app/[locale]/pro/page.tsx',
  'app/[locale]/realisations/[slug]/page.tsx',
  'app/[locale]/citoyen/(espace)/page.tsx',
  'app/[locale]/citoyen/(espace)/demandes/[id]/page.tsx',
  'components/site.tsx',
  // AuthScreen تنحّى (07/12/2026): صفحات الدخول والتسجيل والاسترجاع في إطار التصميم
  'app/[locale]/citoyen/mot-de-passe/page.tsx',
  'components/SignupForm.tsx',
  'components/RequestPathCard.tsx',
  'components/PartnerSteps.tsx',
  'components/CompanyWizard.tsx',
  // برنامج «لبنة بلبنة» (05/12/2026)
  'app/[locale]/brique-par-brique/page.tsx',
  // = brique-par-brique.html متاع التصميم (07/12/2026)
  'components/ds/brique/BriqueProgram.tsx',
  'lib/ds/brique-design.ts',
  'components/LbinaHouse.tsx',
  'components/HomeLbina.tsx',
]

describe('بلا حروف تجيب ملفّ خطّ زايد', () => {
  it.each(PAGES)('%s: السهم والعلامة مرسومين', (file) => {
    const found = [...code(read(file))].filter((ch) => ODD.test(ch))
    expect(found, file).toEqual([])
  })

  it('DirArrow: «رجوع» يتقلب في العربية، «قدّام» العكس', () => {
    const arrow = read('components/DirArrow.tsx')
    expect(arrow).toContain("to === 'back' ? 'rtl:-scale-x-100' : '-scale-x-100 rtl:scale-x-100'")
    expect(arrow).toContain('<Icon name="back"')
    // صفحة القطعة (catalogue.html، 07/12/2026): سهم التصميم المرسوم (svg)، «قبل» مقلوب — والفرنساوي يتقلب في ds-extra.css (قاعدة وحدة للموقع الكلّ)
    const article = read('app/[locale]/choix/[ref]/page.tsx')
    expect(article).toContain('<Ico id="arrow" className="i ds-art-back" /> {k.prev}')
    expect(article).toContain('{k.next} <Ico id="arrow" className="i" />')
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) :not(.arrow-swap) > svg:has(> use[href$='#i-arrow']) { scale: -1 1; }")
    expect(read('styles/ds-extra.css')).toContain("[dir='ltr'] :where(.ds) .arrow-swap { scale: -1 1; }")
  })

  it('الأيقونات الجديدة، والنجوم مرسومة (النصّ «★★★★☆» يقعد للمنشورات)', () => {
    const icon = read('components/Icon.tsx')
    for (const name of ['external', 'play', 'check', 'back']) expect(icon).toContain(`  ${name}: [`)
    expect(read('components/Stars.tsx')).toContain("fill={n <= rating ? 'currentColor' : 'none'}")
    expect(read('app/[locale]/realisations/[slug]/page.tsx')).toContain('<Stars rating={Math.round(satisfaction)} />')
    expect(read('components/site.tsx')).toContain('<Stars rating={rating} />')
    expect(stars(4)).toBe('★★★★☆')
  })
})

describe('أيقونات التطبيق أخفّ، بنفس المقاسات', () => {
  const size = (p: string) => {
    const b = readFileSync(p)
    return [b.readUInt32BE(16), b.readUInt32BE(20)]
  }
  it('192 و96 بـ256 لون، والبقية بلا خسارة', () => {
    expect(statSync('public/icons/labina-192.png').size).toBeLessThan(8 * 1024)
    expect(statSync('app/icon.png').size).toBeLessThan(4 * 1024)
    expect(size('public/icons/labina-192.png')).toEqual([192, 192])
    expect(size('app/icon.png')).toEqual([96, 96])
    expect(size('public/icons/labina-512.png')).toEqual([512, 512])
    expect(size('public/icons/labina-maskable-512.png')).toEqual([512, 512])
    expect(size('app/apple-icon.png')).toEqual([180, 180])
  })
})
