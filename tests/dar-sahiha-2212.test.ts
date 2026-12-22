import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HERO_HOUSE, ecoHero } from '@/components/maison-eco/hero'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { BLOCK_LINE, VS_ROWS, WHY_BLOCK } from '@/lib/block-vs-brick'
import { FACILITE_DEFAULTS, cashTtc, facilitePlan, faciliteFromParam } from '@/lib/facilite'
import { faqItems } from '@/lib/faq'
import { HASIBA_DEFAULTS } from '@/lib/hasiba'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { houseById, houseCost } from '@/lib/maison-eco/houses'
import { ecoRates } from '@/lib/maison-eco/rates'

/**
 * سيف 22/12/2026: «Maison Solide يكتب الفاسيليتي … ابني دارك بالتقسيط تدفع 30 ولا 40%»، و«بلوك راهو أقوى برشا من الياجور …
 * فالوريزي طريقة البني بالبلوك من المنطلق هذاك».
 */
const read = (p: string) => readFileSync(p, 'utf8')
const rates = ecoRates(HASIBA_DEFAULTS, 19, -5)
const base = { rates, vat: 19, facilite: FACILITE_DEFAULTS }

describe('الاسم: «دار صحيحة» / «Maison Solide»', () => {
  it('الاسم الجديد في النصوص الكلّ، والقديم ما بقاش', () => {
    expect([TEXTS.ar.brand, TEXTS.fr.brand]).toEqual(['دار صحيحة', 'Maison Solide'])
    for (const all of [JSON.stringify(TEXTS), JSON.stringify(ar), JSON.stringify(fr), JSON.stringify(faqItems())]) expect(all).not.toMatch(/المنزل السريع|الاقتصادي السريع|Maison Rapide/)
  })
})

describe('الواجهة: «ابني دارك بالتقسيط»', () => {
  it('30 % ولّا 40 % من إعدادات الإدارة، بالعربي والفرنسي', () => {
    const a = ecoHero('ar', base)
    expect(`${a.a} ${a.b}`).toBe('ابني دارك بالتقسيط')
    expect(a.lead).toContain('\u206630\u00a0%\u2069 ولّا \u206640\u00a0%\u2069 في الأوّل، والباقي كلّ شهر، من عام لـ5 سنين')
    expect(ecoHero('fr', base).lead).toMatch(/30.%. ou .40.%. au départ, et le reste chaque mois, sur 1 à 5 ans/)
    expect(ecoHero('ar', { ...base, facilite: { ...FACILITE_DEFAULTS, downs: [35], years: [2] } }).lead).toContain('تدفع \u206635\u00a0%\u2069 في الأوّل، والباقي كلّ شهر، على عامين')
  })

  it('المثال هو بيدو حساب النافذة متاع دار 100 متر، والرابط يفتحها عليه', () => {
    const ex = ecoHero('ar', base).example!
    const cash = Math.round(cashTtc(houseCost(houseById(HERO_HOUSE)!, rates), 'ht', 19))
    expect(ex.monthly).toBe(facilitePlan(cash, { down: 40, years: 5 }, 10)!.monthly)
    expect(ex.monthly).toBe(1306)
    // في الصفحة بيدها النافذة تتحلّ بلا تبديل صفحة، على نفس الاختيار
    expect(ex.fac).toBe('40-5')
    expect(read('app/[locale]/maison-eco/page.tsx')).toContain('<a data-d={HERO_HOUSE} data-fac={hero.example.fac}')
    expect(read('components/maison-eco/ui/MaisonEco.tsx')).toContain("open(a.dataset.d, a, example ? 'price' : 'top')")
    const q = new URLSearchParams(ex.query)
    expect(q.get('d')).toBe(HERO_HOUSE)
    expect(faciliteFromParam(q.get('fac'), FACILITE_DEFAULTS)).toEqual({ down: 40, years: 5 })
  })

  it('التقسيط مسكّر من الإدارة ← الاسم والسرعة، وبلا مثال', () => {
    const off = ecoHero('ar', { ...base, facilite: { ...FACILITE_DEFAULTS, enabled: false } })
    expect(off).toEqual({ a: TEXTS.ar.heroTitleA, b: TEXTS.ar.heroTitleB, lead: TEXTS.ar.heroLead, example: null })
    expect(JSON.stringify(off)).not.toContain('التقسيط')
  })
})

describe('«بلوك ولّا ياجور؟»', () => {
  const all = JSON.stringify([BLOCK_LINE, VS_ROWS, WHY_BLOCK, faqItems().find((i) => i.id === 'bloc-brique')])
  it('التصويرة الصغيرة عندها قياسها (كانت طالعة على عرض الصفحة)', () => {
    expect(read('styles/ds/block-vs-brick.css')).toContain('.bvb-kick img { flex: none; width: 36px; height: 36px; }')
  })
  it('ما نكتبوش حاجة ما تتثبّتش: لا رقم مقاومة، لا عزل، لا «بلا كوفراج»', () => {
    expect(all).not.toMatch(/\bMPa\b|ميغا|B40|B60|عزل|isol|بلا كوفراج|sans coffrage|بلا تكسير/i)
  })
  it('العربي والفرنسي في كلّ سطر، والأرقام بلا شرطة', () => {
    for (const r of VS_ROWS) for (const c of [r.k, r.brick, r.block]) expect([c.ar.length > 3, c.fr.length > 3]).toEqual([true, true])
    expect(all).not.toMatch(/\d[–-]\d/)
    expect(WHY_BLOCK).toHaveLength(4)
  })
  it('الجدول في الزوز صفحات، والنسبة من الإدارة', () => {
    expect(read('app/[locale]/methodes/page.tsx')).toContain("{duo && other?.code === 'bloc' && <BlockVsBrick locale={locale} rate={extraRate(other)} faster={isFaster(other)} />}")
    expect(read('app/[locale]/methodes/[code]/page.tsx')).toContain("{method.code === 'bloc' && <BlockVsBrick locale={locale} rate={extraRate(method)} faster={faster} />}")
    const sizes = [...read('styles/ds/block-vs-brick.css').matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]))
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14)
  })
})
