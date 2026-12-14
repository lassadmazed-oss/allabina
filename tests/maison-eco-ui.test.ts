// «المنزل الاقتصادي السريع» / «Maison Éco Rapide» screens (agent 1, 14/12/2026). Owner rules:
// - «all this is HT (hors taxe), highlight it everywhere»: no amount is ever shown without «HT»;
// - logistics is not in the price: main amounts carry «HT · بلا لوجستيك»;
// - delivery is a range «between 60 and 90 days», never «in 60»;
// - payment: 30 % at signature + the rest as the works progress, or all in cash; NO monthly plans (14/12);
// - nothing is listed «at your charge» (14/12): the package is agent 2's list (plan/facts.ts), never copied here;
// - v3 «Showroom»: no text under 14px («SMALL TEXT, not good design at all»).
// (A full render test needs esbuild.jsx='automatic' in vitest.config: the repo keeps jsx 'preserve'. So the screens'
// sources are checked instead: every amount goes through ui/Amount.tsx or a texts.ts sentence built on CURRENCY_HT.)
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { designById, payOf, poolPart, priceOf } from '@/components/maison-eco/ui/data'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { planById } from '@/lib/maison-eco/pricing'
import { poolEstimate, poolFromParam } from '@/lib/pool/estimate'

const UI = 'components/maison-eco/ui'
const read = (f: string) => readFileSync(`${UI}/${f}`, 'utf8')
const screens = readdirSync(UI).filter((f) => f.endsWith('.tsx') && f !== 'Amount.tsx')
const LOCALES = ['ar', 'fr'] as const

describe('Maison Éco: every price is HT', () => {
  it('the currency words all carry HT, and the main-amount chip says logistics is not included', () => {
    for (const locale of LOCALES) {
      const t = TEXTS[locale]
      for (const s of [t.dt, t.perM2, t.barAdvance(30, '20 700'), t.barCash('66 240'), t.exclTag]) {
        expect(s, `${locale}: «${s}»`).toContain('HT')
      }
      expect(t.exclTag).toMatch(locale === 'ar' ? /لوجستيك/ : /logistique/)
      expect(t.taxNote).toContain('HT')
      expect(t.taxNote).toMatch(locale === 'ar' ? /لوجستيك/ : /logistique/)
    }
  })

  it('Amount.tsx: a plain amount uses the HT currency, a main amount adds the «HT · …» chip', () => {
    const src = read('Amount.tsx')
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
        expect(line, `${f}: an amount outside <Amount> / t.barAdvance / t.barCash`).toMatch(/t\.barCash\(money\(|t\.barAdvance\([^,]+, money\(/)
      }
      expect(src, `${f} uses the bare currency`).not.toMatch(/t\.cur\b|t\.curM2\b/)
      expect(src, `${f} writes a currency by hand`).not.toMatch(/['">]\s*(?:د\.ت|DT)\s*['"<]/)
    }
    expect(amounts).toBeGreaterThanOrEqual(8)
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

describe('Maison Éco: the owner’s package and payment (14/12)', () => {
  it('no monthly plan anywhere: no months, monthly amounts or fees are read or written', () => {
    for (const f of [...screens, 'Amount.tsx']) {
      expect(read(f), f).not.toMatch(/\.months\b|\.monthly\b|\.fee\b|feePct|orMonthly|perMonth|unit="month"/)
    }
    for (const locale of LOCALES) expect(JSON.stringify(TEXTS[locale]), locale).not.toMatch(/شهر|mois|mensualit/)
  })

  it('the price bar line is the 30 % advance (or the cash price), with HT', () => {
    expect(TEXTS.ar.barAdvance(30, '20 700')).toBe('تسبقة 30%: 20 700 د.ت HT')
    expect(TEXTS.fr.barAdvance(30, '20 700')).toBe('Avance 30\u00a0% : 20 700 DT HT')
    expect(TEXTS.ar.barCash('66 240')).toBe('كاش: 66 240 د.ت HT')
  })

  it('nothing «at your charge»; the included list is imported from plan/facts.ts, not copied', () => {
    const src = read('MaisonEco.tsx')
    expect(src).not.toMatch(/AT_CHARGE|exclTitle/)
    expect(src).toMatch(/import \{[^}]*\bINCLUDED\b[^}]*\} from '@\/components\/maison-eco\/plan\/facts'/)
    const texts = read('texts.ts')
    expect(texts).not.toMatch(/على حسابك|À votre charge|semelle filante de|المايدة/)
  })

  it('the intro shows the owner’s 4 headline facts', () => {
    expect(TEXTS.ar.introFacts).toEqual(['سمال فيلانت 60 صم', 'بلوك 20×20×50', 'بوترال وأونتروفو', 'تمديدات الكهرباء والماء'])
    expect(TEXTS.fr.introFacts).toEqual(['Semelle filante 60 cm', 'Blocs 20×20×50', 'Poutrelles + entrevous', 'Pré-installation élec. + fluides'])
    expect(read('MaisonEco.tsx')).toMatch(/t\.introFacts\.map/)
  })
})

describe('Maison Éco: optional pool (owner 14/12)', () => {
  const src = read('MaisonEco.tsx')

  it('agent 2’s PoolOption sits on the payment step, and the pool rides in the address (page + client)', () => {
    expect(src).toMatch(/<PoolOption [^>]*value=\{pool\}/)
    expect(src).toMatch(/const KEYS = \[[^\]]*'pool'/)
    expect(readFileSync('app/[locale]/maison-eco/page.tsx', 'utf8')).toMatch(/for \(const key of \[[^\]]*'pool'/)
  })

  it('one pay helper everywhere: payment (cards + total), request, done, price bar', () => {
    expect((src.match(/payOf\(design, pool, (?:plan|p)\)/g) ?? []).length).toBeGreaterThanOrEqual(4)
    expect(src).toMatch(/payOf\(view\.design, view\.pool, plan\)/)
    expect(src).not.toMatch(/scheduleOf\([^)]*pool/)
    expect((src.match(/describePool\(pool, locale\)/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })

  // prices are agent 2's and provisional (POOL_PRICES): computed here, never pinned
  const d = designById('100-patio')!
  const house = priceOf(d)
  const pool = poolFromParam('4x8-p')!

  it('the pool counts for the midpoint of its estimate range', () => {
    const e = poolEstimate(pool)
    expect(poolPart(pool)).toBe(Math.round((e.low + e.high) / 2))
    expect(poolPart(null)).toBe(0)
  })

  it('cash: the −4 % is on the HOUSE only, the pool is added after it (manager 14/12)', () => {
    const cash = payOf(d, pool, planById('cash'))
    const houseCash = Math.round(house * 0.96)
    expect(cash.total).toBe(houseCash + poolPart(pool))
    expect(cash.discount).toBe(house - houseCash)
    expect(cash.upfront).toBe(cash.total)
    expect(cash.rest).toBe(0)
    expect(payOf(d, null, planById('cash')).total).toBe(houseCash)
  })

  it('30 %: the advance and the rest are on house + pool, nothing discounted', () => {
    const adv = payOf(d, pool, planById('avance-30'))
    expect(adv.total).toBe(house + poolPart(pool))
    expect(adv.upfront).toBe(Math.round(adv.total * 0.3))
    expect(adv.upfront + adv.rest).toBe(adv.total)
    expect(adv.discount).toBe(0)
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
