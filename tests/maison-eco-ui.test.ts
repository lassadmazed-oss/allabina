// «المنزل الاقتصادي السريع» / «Maison Éco Rapide» v4 (Saif 15/12/2026: «redesign it completely to match our website,
// like /modeles; each click shows the details of that house in a separate popup; every picture finished, with the pool
// when the model has one»). The owner's rules (14/12) still hold:
// - «all this is HT (hors taxe), highlight it everywhere»: no amount is ever shown without «HT»;
// - logistics is not in the price: the main amount carries «HT · بلا لوجستيك»;
// - delivery is a range «between 60 and 90 days», never «in 60», and never a dash range that flips in Arabic;
// - payment: 30 % at signature + the rest as the works progress; by instalments too since 22/12/2026 (lib/facilite.ts);
// - nothing is listed «at your charge»: the package is agent 2's list (plan/facts.ts), never copied;
// - no text under 14px in what the page adds to the /modeles design.
// (The repo keeps jsx 'preserve' in vitest, so the screens' sources are checked, not rendered.)
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { houseById, houseCost, payOf, poolPart } from '@/components/maison-eco/ui/data'
import { ECO_RATES as RATES } from './eco-rates'
import { allDesigns, designById } from '@/lib/maison-eco/catalog'
import { TEXTS } from '@/components/maison-eco/ui/texts'
import { RENDERED, STAGED, STAGES, exteriorOf, stagesOf } from '@/lib/maison-eco/images'
import type { StyleId } from '@/lib/maison-eco/types'
import { planById } from '@/lib/maison-eco/pricing'
import { poolEstimate, poolFromParam } from '@/lib/pool/estimate'

const DESIGNS = allDesigns()

const read = (f: string) => readFileSync(f, 'utf8')
const UI = read('components/maison-eco/ui/MaisonEco.tsx')
const PAGE = read('app/[locale]/maison-eco/page.tsx')
const CSS = read('components/maison-eco/ui/maison-eco.css')
const LOCALES = ['ar', 'fr'] as const

describe('Maison Éco v4: the /modeles design', () => {
  it('the page wears the site: header, the /modeles styles and hero, a public section with the footer', () => {
    expect(PAGE).toContain('<PublicHeader locale={locale} t={t} path="/maison-eco" overlay solid />')
    expect(PAGE).toContain("import '@/styles/ds/modeles.css'")
    expect(PAGE).toContain('className="ds ds-c-modeles ds-c-picker ds-c-mx"')
    expect(PAGE).toContain('className="md-hero"')
    expect(read('lib/public-paths.ts')).toContain("'maison-eco',")
  })

  it('the houses are /modeles cards; a click opens the house in the /modeles popup', () => {
    expect(UI).toContain('className="md-grid"')
    expect(UI).toContain('className="md-card is-new"')
    expect(UI).toContain('data-d={h.id}')
    expect(UI).toContain("closest?.('[data-d]')")
    expect(UI).toContain('role="dialog" aria-modal="true" aria-labelledby="mx-pop-title"')
    expect(UI).toContain('className="md-pop-track"')
    expect(UI).toContain('className="mx-rail" ref={tabsRef} role="tablist"')
  })

  // Saif 15/12/2026: «the house should show the unfinished first, then at the end of the list the final»
  it('the popup goes from the unfinished house to the finished one; the drawings and the model sit in the panel', () => {
    // 17/12/2026: every house carries its steps, its outside pictures and its rooms (lib/maison-eco/houses.ts)
    expect(UI).toMatch(/\.\.\.h\.steps\.map[\s\S]*\.\.\.h\.outside\.map[\s\S]*\.\.\.h\.inside\.map/)
    expect(read('lib/maison-eco/houses.ts')).toContain(".filter((s) => s.stage !== 'maquette')")
    expect(UI).toContain('<Drawings key={h.id} h={h} locale={locale} t={t} />')
    expect(UI).toContain("const tabs: Drawing[] = model ? ['plan', 'walls', 'cut', 'maquette'] : ['plan', 'walls', 'cut']")
    // the card shows the block walls first
    expect(read('lib/maison-eco/houses.ts')).toContain("cover: steps.find((s) => s.stage === 'bloc')?.img ?? galleryOf(d)[0],")
    expect(UI).toContain('const ext = h.cover')
    // the bar under the pictures: the name of the picture in words, then the small pictures in two groups
    expect(UI).toContain('{building ? t.groupBuild : t.groupFinal}')
    expect(UI).not.toContain('className="mx-cap"')
    expect(UI).toContain('go(extIndex(h))')
    expect(UI).toContain('<FloorPlan ')
    expect(UI).toContain('<SectionCut ')
    expect(UI).toContain('<DesignFacts design={h.design} locale={locale}')
  })

  it('the request goes from the popup itself (no step screens left)', () => {
    expect(UI).toContain('<form className="mx-send" onSubmit={submit} noValidate>')
    expect(UI).not.toMatch(/step === 'designs'|function go\(|me2-/)
    for (const gone of ['Stage.tsx', 'Photo.tsx', 'Amount.tsx']) expect(existsSync(`components/maison-eco/ui/${gone}`)).toBe(false)
  })

  it('old links still open the house (the admin’s «افتح الدار في الصفحة» → its price)', () => {
    expect(UI).toContain("p.get('d')")
    expect(UI).toContain("step === 'plan' || step === 'send' || step === 'done' || p.get('choix') === '1' ? 'price' : 'top'")
  })
})

describe('Maison Éco: pictures (Saif 15/12: «no unfinished house pictures, the pool in it»)', () => {
  it('no picture of the shell any more', () => {
    expect(read('lib/maison-eco/images.ts')).not.toMatch(/SHELL|ext\/shell|int\/shell/)
    expect(existsSync('public/maison-eco/ext/shell.webp')).toBe(false)
    expect(existsSync('public/maison-eco/int/shell.webp')).toBe(false)
  })

  it('every house has its façade in three widths: its look’s new render (with and without the pool) once approved', () => {
    for (const d of DESIGNS) {
      for (const pool of [false, true]) {
        const img = exteriorOf(d.style, d.levels, pool)
        const look = `${d.style}-${d.levels}`
        expect(img.src).toBe(RENDERED.has(look) ? `/maison-eco/ext/${look}${pool ? '-pool' : ''}-960.webp` : `/maison-eco/ext/${d.style}-960.webp`)
        for (const src of img.srcSet.split(', ').map((x) => x.split(' ')[0])) expect(existsSync(`public${src}`), `${d.id} ${pool} ${src}`).toBe(true)
      }
    }
  })

  it('the pool switch changes the façade (once the look’s renders are in)', () => {
    for (const look of RENDERED) {
      const [style, lv] = look.split('-') as [StyleId, string]
      expect(exteriorOf(style, Number(lv) as 1 | 2, true).src).toContain(`${look}-pool`)
      expect(exteriorOf(style, Number(lv) as 1 | 2).src).not.toContain('pool')
    }
    expect(UI).toContain('slidesOf(cur.h)')
  })

  it('the step pictures (Saif 15/12): in the build order, each one says what it shows, the acrotère says «delivered here»', () => {
    // Saif 16/12/2026: the foundations (fouille, semelle, soubassement, dallage) come before the block walls
    expect([...STAGES]).toEqual(['maquette', 'fouille', 'semelle', 'soubassement', 'dallage', 'bloc', 'dalle', 'reseaux', 'enduit-ext', 'enduit-int', 'acrotere'])
    for (const look of STAGED) {
      for (const st of STAGES) for (const w of ['', '-480', '-960']) expect(existsSync(`public/maison-eco/stages/${look}/${st}${w}.webp`), `${look} ${st}${w}`).toBe(true)
    }
    for (const d of DESIGNS) {
      const steps = stagesOf(d.style, d.levels)
      expect(steps?.map((x) => x.stage) ?? null).toEqual(STAGED.has(`${d.style}-${d.levels}`) ? [...STAGES] : null)
    }
    for (const locale of LOCALES) for (const st of STAGES) expect(TEXTS[locale].stageCap[st]).toMatch(/^(صورة توضيحية|Illustration) · /)
    expect(UI).toContain("{now.stage === cur.h.delivered && <em className=\"mx-here\">{t.deliveredHere}</em>}")
  })

  it('the finished pictures say they are an illustration, the rooms that the finishes are not included', () => {
    expect(UI).toContain("{now.stage ? t.stageCap[now.stage] : now.out ? t.afterFinish : t.ideas}")
    expect(TEXTS.ar.afterFinish).toContain('صورة توضيحية')
    expect(TEXTS.ar.ideas).toContain('موش داخلة في السوم')
  })
})

describe('Maison Éco: the houses carry historical Tunisian places (Saif 15/12)', () => {
  it('84 unique place names, no more «دار …» / «Maison …» made-up names', () => {
    expect(new Set(DESIGNS.map((d) => d.name.ar)).size).toBe(DESIGNS.length)
    expect(new Set(DESIGNS.map((d) => d.name.fr)).size).toBe(DESIGNS.length)
    for (const d of DESIGNS) {
      expect(d.name.ar, d.id).not.toMatch(/^(دار|كوب|دوبلكس|فيلا|بيتون|منزل) /)
      expect(d.name.fr, d.id).not.toMatch(/^(Maison|Cube|Duplex|Villa|Béton|Pierre|Grand|Grande|Palais|Manoir|Menzel) /)
    }
    expect(designById('100-medina')!.name).toEqual({ ar: 'باب البحر', fr: 'Bab Bhar' })
    expect(designById('250-pierre')!.name).toEqual({ ar: 'قرطاج', fr: 'Carthage' })
  })
})

describe('Maison Éco: every price is HT', () => {
  it('the currency words all carry HT, and the main-amount chip says logistics is not included', () => {
    for (const locale of LOCALES) {
      const t = TEXTS[locale]
      expect(t.dt).toContain('HT')
      expect(t.perM2).toContain('HT')
      expect(t.exclTag).toMatch(/HT · (?:بلا لوجستيك|hors logistique)/)
      expect(t.taxNote).toContain('HT')
    }
  })

  it('every amount goes through Money (HT), the total carries the logistics chip, every amount has its words', () => {
    expect(UI).toContain('<small>{main ? t.cur : t.dt}</small>')
    expect(UI).toContain('<Money n={pay.total} t={t} main />')
    // each Money in the popup and on the cards is followed by its words (the site rule, 21/11/2026)
    const amounts = (UI.match(/<Money n=\{(?!pay\.discount)/g) ?? []).length
    const wordsLines = (UI.match(/className="ds-words[^"]*">\{words\(/g) ?? []).length
    expect(wordsLines).toBe(amounts)
    expect(UI).not.toMatch(/\{money\([^)]*\)\}\s*<\/b>/)
  })

  it('the meta description says HT and that logistics is not included', () => {
    expect(TEXTS.ar.metaDesc).toMatch(/HT.*بلا لوجستيك/)
    expect(TEXTS.fr.metaDesc).toMatch(/HT.*hors logistique/)
  })
})

describe('Maison Éco: the owner’s package and payment (14/12)', () => {
  // «NO monthly plans» (14/12) until Saif asked for the instalments (22/12/2026): the ordinary payment stays the first one
  it('the ordinary payment is the one shown first; the instalments are a choice, with the shared panel and taxes said', () => {
    expect(UI).toContain('const [fac, setFac] = useState<FaciliteChoice | null>(null)')
    expect(UI).toContain('<FacilitePanel locale={locale} cash={cash} vat={vat} settings={facilite} value={fac} onChange={setFac} tone="dark" />')
    expect(UI).toContain("const cash = Math.round(cashTtc(pay.total, 'ht', vat))")
    expect(UI).toContain('{fac ? ft.ecoTax : t.taxNote}')
    expect(UI).toContain('<small className="mx-plan-words">{words(monthlyFrom)}</small>')
  })

  it('nothing «at your charge»; the included list is imported from plan/facts.ts, not copied', () => {
    for (const src of [UI, PAGE, JSON.stringify(TEXTS)]) expect(src).not.toMatch(/على حسابك|à votre charge|à la charge/)
    expect(PAGE).toContain('includedFor(1).map(')
  })

  it('custom work is discussed on its own (owner 13/12)', () => {
    expect(TEXTS.ar.ctaLine).toContain('نحكيو فيه وحدو')
    expect(TEXTS.ar.ctaLine).toContain('السوم يتحسب من جديد')
  })
})

describe('Maison Éco: optional pool (owner 14/12)', () => {
  it('agent 2’s PoolOption sits in the popup, and the pool rides in the address', () => {
    expect(UI).toMatch(/<PoolOption\s+locale=\{locale\}\s+value=\{pool\}/)
    expect(UI).toContain("u.searchParams.set('pool', poolToParam(open.pool))")
    expect(UI).toContain("const fromLink = poolFromParam(raw)")
    // 17/12/2026: a house drawn with a pool opens with it; pool=0 keeps it removed
    expect(UI).toContain("raw === '0' ? null : fromLink ? asShell(fromLink) : undefined")
    expect(UI).toContain("else if (open.h.pool) u.searchParams.set('pool', '0')")
  })

  it('one pay helper: the popup and the request use payOf(design, pool, plan)', () => {
    expect(UI).toContain('const pay = payOf(h, pool, plan, rates)')
    expect(UI).toContain('total: payOf(cur.h, pool, plan, rates).total')
    expect(UI).not.toMatch(/scheduleOf\(/)
  })

  // prices are agent 2's and provisional (POOL_PRICES): computed here, never pinned
  const d = houseById('tabarka-220')!
  const house = houseCost(d, RATES)
  const pool = poolFromParam('4x8-p')!

  it('the pool counts for its concrete structure only: 1 250 HT per m² of water (Saif 16/12)', () => {
    expect(poolPart(pool)).toBe(1250 * 32)
    expect(poolPart(null)).toBe(0)
    expect(poolPart(pool)).toBeLessThan(poolEstimate(pool).low) // the full pool (finish, equipment) is another calculation
  })

  it('no cash −4 % any more (Saif 16/12/2026): one plan, said not chosen, and an old cash link pays the full price', () => {
    expect(payOf(d, pool, planById('cash'), RATES)).toEqual(payOf(d, pool, planById('avance-30'), RATES))
    expect(UI).toContain('<p className="mx-plan-one">{plan.name[locale]}</p>')
    expect(UI).not.toContain('t.cashRow')
    expect(UI).not.toContain('t.saved')
    expect(JSON.stringify(TEXTS)).not.toMatch(/4\s?%|كاش|Comptant/)
  })

  it('30 %: the advance and the rest are on house + pool, nothing discounted', () => {
    const adv = payOf(d, pool, planById('avance-30'), RATES)
    expect(adv.total).toBe(house + poolPart(pool))
    expect(adv.upfront).toBe(Math.round(adv.total * 0.3))
    expect(adv.upfront + adv.rest).toBe(adv.total)
    expect(adv.discount).toBe(0)
  })
})

// Saif 17/12/2026 (the models by plot size): plain-pied 60 days, one floor 90, two floors / villas / palaces 120 to 180;
// the page's top says the whole span, a word between the two numbers, never a dash that flips in Arabic.
describe('Maison Éco: delivery by kind of house, never a flipped range', () => {
  it('each kind its delivery; the page top says 60 to 90 (Saif 22/12/2026: «ديما ما بين 60 و90 يوم»)', () => {
    const days = Object.fromEntries(['bab-souika-80', 'dougga-160', 'utique-270', 'tabarka-220', 'ksar-el-ouard-900'].map((id) => [id, houseById(id)!.days]))
    expect(days).toEqual({
      'bab-souika-80': { min: 60, max: 60 },
      'dougga-160': { min: 90, max: 90 },
      'utique-270': { min: 120, max: 180 },
      'tabarka-220': { min: 120, max: 180 },
      'ksar-el-ouard-900': { min: 120, max: 180 },
    })
    for (const locale of LOCALES) {
      const t = TEXTS[locale]
      expect(t.range).toMatch(/60.{0,4}90/)
      // 60 to 90 is for plain-pied and one floor: the line under it says so, the bigger ones say 120 to 180 on their card
      expect(t.factDays).toBe(locale === 'fr' ? 'plain-pied ou un étage' : 'للأرضي واللي بطابق')
    }
  })

  it('Arabic never shows a dash range: a word between the numbers everywhere («60 لـ90 يوم»)', () => {
    expect(TEXTS.ar.range).toBe('60 لـ90 يوم')
    expect(JSON.stringify(TEXTS.ar)).not.toMatch(/\d–\d/)
    expect(UI).toContain('<b>{formatDays(h.days, locale, true)}</b>')
    expect(UI).not.toMatch(/BUILD_RANGE\.min\}–/)
  })
})

describe('Maison Éco: no small text in what the page adds', () => {
  it('every font-size in maison-eco.css is at least 14px', () => {
    const sizes = [...CSS.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1]))
    expect(sizes.length).toBeGreaterThan(20)
    expect(sizes.filter((n) => n < 14)).toEqual([])
  })

  it('font sizes are written in px only (so the rule above cannot be dodged with em/rem/%)', () => {
    expect(CSS).not.toMatch(/font-size:\s*[\d.]+(?:em|rem|%|vw|vh)/)
    expect(CSS).not.toMatch(/font:\s*[^;i]*\d/)
  })

  it('no inline font size in the screens either', () => {
    for (const src of [UI, PAGE]) expect(src).not.toMatch(/fontSize/)
  })
})
