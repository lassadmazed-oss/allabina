import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const DECK_SRC = readFileSync('components/CommercialDeck.tsx', 'utf8')
const PITCH_SRC = readFileSync('components/CommercialPitch.tsx', 'utf8')
const PAGE_SRC = readFileSync('app/[locale]/admin/prospection/presentation/page.tsx', 'utf8')

describe('العرض التقديمي المرئي للكوميرسيال (شاشة بشاشة)', () => {
  it('كلّ صور الشاشات المذكورة موجودة فعلاً في public/pitch/', () => {
    const paths = [...DECK_SRC.matchAll(/image:\s*'(\/pitch\/[^']+)'/g)].map((m) => m[1]!)
    expect(paths.length).toBeGreaterThanOrEqual(16)
    // each shot in both languages: /pitch/<name>.webp (AR) and /pitch/fr/<name>.webp (FR), 1200×750 (manager 10/12)
    for (const rel of new Set(paths.flatMap((p) => [p, p.replace(/^\/pitch\//, '/pitch/fr/')]))) {
      const full = join(process.cwd(), 'public', rel.replace(/^\//, ''))
      expect(existsSync(full), rel).toBe(true)
      expect(statSync(full).size, rel).toBeGreaterThan(5_000)
    }
    expect(DECK_SRC).toContain("src={shotOf(meta.image, locale)}")
    expect(DECK_SRC).toContain("src={shotOf(thumb.image, locale)}")
  })

  it('العروض الثلاثة (المزوّدين · المعماريين · الحريف) متطابقة بالعربية والفرنسية', () => {
    const expected = { supplier: 6, architect: 5, client: 5 } as const
    for (const [key, count] of Object.entries(expected) as [keyof typeof expected, number][]) {
      const a = ar.admin3.commercial.deck.audiences[key]
      const f = fr.admin3.commercial.deck.audiences[key]
      expect(a.slides.length, `ar.${key}`).toBe(count)
      expect(f.slides.length, `fr.${key}`).toBe(count)
      for (let i = 0; i < count; i++) {
        for (const [lang, s] of [['ar', a.slides[i]!], ['fr', f.slides[i]!]] as const) {
          expect(s.title.length, `${lang}.${key}[${i}].title`).toBeGreaterThan(5)
          expect(s.value.length, `${lang}.${key}[${i}].value`).toBeGreaterThan(10)
          expect(s.points.length, `${lang}.${key}[${i}].points`).toBeGreaterThanOrEqual(3)
        }
      }
    }
  })

  it('الصفحة تدعم تبديل الوضع وملء الشاشة والربط بالباقات والإشهار', () => {
    expect(DECK_SRC).toContain('id="commercial-deck"')
    expect(DECK_SRC).toContain('id="deck-fullscreen"')
    expect(DECK_SRC).toContain('onOpenOffers')
    expect(PITCH_SRC).toContain('<CommercialDeck')
    expect(PITCH_SRC).toContain('id="pitch-mode"')
    expect(PAGE_SRC).toContain('initialAudience')
    expect(PAGE_SRC).toContain('initialMode')
  })
})
