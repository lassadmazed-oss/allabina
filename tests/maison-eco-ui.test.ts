// «المنزل الاقتصادي السريع» / «Maison Éco Rapide» screens (agent 1, 14/12/2026). Owner rules:
// - «all this is HT (hors taxe), highlight it everywhere»: no amount is ever shown without «HT»;
// - logistics is not in the price: main amounts carry «HT · بلا لوجستيك»;
// - delivery is a range «between 60 and 90 days», never «in 60»;
// - v3 «Showroom»: no text under 14px («SMALL TEXT, not good design at all»).
// (A full render test needs esbuild.jsx='automatic' in vitest.config: the repo keeps jsx 'preserve'. So the screens'
// sources are checked instead: every amount goes through ui/Amount.tsx or a texts.ts sentence built on CURRENCY_HT.)
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TEXTS } from '@/components/maison-eco/ui/texts'

const UI = 'components/maison-eco/ui'
const read = (f: string) => readFileSync(`${UI}/${f}`, 'utf8')
const screens = readdirSync(UI).filter((f) => f.endsWith('.tsx') && f !== 'Amount.tsx')
const LOCALES = ['ar', 'fr'] as const

describe('Maison Éco: every price is HT', () => {
  it('the currency words all carry HT, and the main-amount chip says logistics is not included', () => {
    for (const locale of LOCALES) {
      const t = TEXTS[locale]
      for (const s of [t.dt, t.perMonth, t.perM2, t.orMonthly('2 875', 12), t.saved(`2 760 ${t.dt}`), t.exclTag]) {
        expect(s, `${locale}: «${s}»`).toContain('HT')
      }
      expect(t.exclTag).toMatch(locale === 'ar' ? /لوجستيك/ : /logistique/)
      expect(t.taxNote).toContain('HT')
      expect(t.taxNote).toMatch(locale === 'ar' ? /لوجستيك/ : /logistique/)
    }
  })

  it('Amount.tsx: a plain amount uses the HT currency, a main amount adds the «HT · …» chip', () => {
    const src = read('Amount.tsx')
    expect(src).toMatch(/t\.perMonth/)
    expect(src).toMatch(/t\.perM2/)
    expect(src).toMatch(/: t\.dt/)
    expect(src).toMatch(/main && [\s\S]*t\.exclTag/)
  })

  it('the screens never print an amount by hand: money() only feeds the HT sentences, the bare currency only lives in Amount', () => {
    let amounts = 0
    for (const f of screens) {
      const src = read(f)
      amounts += (src.match(/<Amount\b/g) ?? []).length
      for (const line of src.split('\n')) {
        if (!line.includes('money(') || line.includes('import')) continue
        expect(line, `${f}: an amount outside <Amount> / t.orMonthly / t.saved`).toMatch(/t\.orMonthly\(money\(|t\.saved\(`\$\{money\([^)]*\)\} \$\{t\.dt\}`\)/)
      }
      expect(src, `${f} uses the bare currency`).not.toMatch(/t\.cur\b|t\.curM2\b/)
      expect(src, `${f} writes a currency by hand`).not.toMatch(/['">]\s*(?:د\.ت|DT)\s*['"<]/)
    }
    expect(amounts).toBeGreaterThanOrEqual(12)
  })

  it('the main amounts carry the chip: hero / 690 per m², the price bar, the payment total, the summary, the done screen', () => {
    const src = read('MaisonEco.tsx')
    expect((src.match(/<Amount [^>]*\bmain\b/g) ?? []).length).toBeGreaterThanOrEqual(5)
  })

  it('the meta description says HT and that logistics is not included', () => {
    expect(TEXTS.ar.metaDesc).toContain('HT')
    expect(TEXTS.ar.metaDesc).toContain('لوجستيك')
    expect(TEXTS.fr.metaDesc).toContain('HT')
    expect(TEXTS.fr.metaDesc).toContain('logistique')
  })
})

describe('Maison Éco: delivery is a range', () => {
  it('no «in N days» anywhere in the copy, and the range words are 60–90', () => {
    for (const locale of LOCALES) {
      const t = TEXTS[locale]
      for (const s of [t.deliveredIn, t.range, t.rangeLong]) expect(s).toMatch(/60.{0,4}90/)
      const all = JSON.stringify(t)
      expect(all).not.toMatch(/(?:في|en) \d+ (?:يوم|jours)/)
    }
    for (const f of screens) expect(read(f), f).not.toMatch(/buildDays\)\}|t\.days\(/)
  })
})

describe('Maison Éco v3 «Showroom»: no small text', () => {
  const css = read('maison-eco.css')

  it('every font-size in maison-eco.css is at least 14px', () => {
    const sizes = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]))
    expect(sizes.length).toBeGreaterThan(20)
    expect(sizes.filter((n) => n < 14)).toEqual([])
  })

  it('font sizes are written in px only (so the rule above cannot be dodged with em/rem/%)', () => {
    expect(css).not.toMatch(/font-size:\s*[\d.]+(?:em|rem|%|vw|vh)/)
    expect(css).not.toMatch(/font:\s*[^;i]*\d/)
  })

  it('no inline font size in the screens either', () => {
    for (const f of screens) expect(read(f), f).not.toMatch(/fontSize/)
  })
})
