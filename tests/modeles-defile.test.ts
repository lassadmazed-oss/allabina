import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (path: string) => readFileSync(path, 'utf8')
const ROLL = read('components/ModelsRoll.tsx')
const CARD = read('components/ModelCard.tsx')
const HOME = read('app/[locale]/page.tsx')
const GALLERY = read('app/[locale]/modeles/page.tsx')
const QUERIES = read('lib/model-queries.ts')

/**
 * صاحب المشروع (29/11/2026): «نماذج المساكن … نحبهم يقعدوا ديما يمشيوا ويدوروا، وخلّي الخدم ليهم
 * التوالى هما الأولين».
 */
describe('نماذج المساكن تدور، والأحدث في الأوّل', () => {
  it('الزائر يلقى الأحدث نشراً في الأوّل', () => {
    expect(QUERIES).toMatch(/getPublishedModels[\s\S]*?\.order\('published_at', \{ ascending: false, nullsFirst: false \}\)\s*\.order\('sort'\)/)
  })

  it('الشريط يدور بلا انقطاع: نفس دوران واجهة الشركاء، والنسخة الثانية مخفية', () => {
    expect(ROLL).toContain('className="banner-strip models-roll"')
    expect(ROLL).toContain('className="banner-track banner-track--big"')
    expect(ROLL).toContain('Math.max(1, Math.ceil(12 / models.length))')
    expect(ROLL).toContain("aria-hidden={hidden || undefined}")
    expect(ROLL).toContain("{loop.map((m, i) => item(m, `b-${i}`, true))}")
    // النسخة: ما يوصللهاش Tab، وصورتها بلا نصّ بديل
    expect(CARD).toContain('tabIndex={hidden ? -1 : undefined}')
    expect(CARD).toContain("alt={hidden ? '' : title}")
  })

  it('في الصفحة الأولى كلّ النماذج، وفي المعرض آخر عشرة فوق (بلا فرز برك)', () => {
    expect(HOME).toContain('<ModelsRoll models={models} locale={locale} t={t} id="home-models-roll" />')
    expect(HOME).not.toContain('picks')
    expect(GALLERY).toContain('const LATEST = 10')
    expect(GALLERY).toContain('{!band && all.length > 3 && (')
    expect(GALLERY).toContain('<ModelsRoll models={all.slice(0, LATEST)} locale={locale} t={t} id="models-roll" />')
    expect(ar.models.latest).toBe('آخر النماذج')
    expect(fr.models.latest).toBe('Les derniers modèles')
  })
})
