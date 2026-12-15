// «المنزل الاقتصادي السريع» — catalogue, plans and payment plans (agent 2, 13/12).
import { describe, expect, it } from 'vitest'
import { BUILD_RANGE, DESIGNS, designById, designsForSize, formatBuildRange, isSize } from '@/lib/maison-eco/catalog'
import { isOutdoor, netArea } from '@/lib/maison-eco/plans'
import { CURRENCY_HT, DEFAULT_PLAN_ID, PLANS, PRICE_EXCL_TAG, PRICE_PER_M2, PRICE_TAX_NOTE, formatHT, planById, priceOf, scheduleOf } from '@/lib/maison-eco/pricing'
import { SIZES, STYLE_IDS, type Design, type Room } from '@/lib/maison-eco/types'

const near = (o: { x: number; y: number; len: number; vertical: boolean }, r: Room, pad = 0.35) => {
  const x2 = o.vertical ? o.x : o.x + o.len
  const y2 = o.vertical ? o.y + o.len : o.y
  return o.x <= r.x + r.w + pad && x2 >= r.x - pad && o.y <= r.y + r.h + pad && y2 >= r.y - pad
}

describe('maison-eco catalogue', () => {
  it('has 10–15 designs for every size, one per style', () => {
    for (const size of SIZES) {
      const list = designsForSize(size)
      expect(list.length).toBeGreaterThanOrEqual(10)
      expect(list.length).toBeLessThanOrEqual(15)
      expect(new Set(list.map((d) => d.style)).size).toBe(list.length)
      expect(new Set(list.map((d) => d.name.ar)).size).toBe(list.length)
      expect(new Set(list.map((d) => d.name.fr)).size).toBe(list.length)
    }
    expect(DESIGNS.length).toBe(SIZES.length * STYLE_IDS.length)
  })

  it('ids are unique and found back', () => {
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length)
    for (const d of DESIGNS) expect(designById(d.id)).toBe(d)
    expect(designById('999-nope')).toBeNull()
    expect(isSize('100')).toBe(true)
    expect(isSize(99)).toBe(false)
  })

  it('net room areas add up to 80–92% of the gross size (the rest is walls)', () => {
    for (const d of DESIGNS) {
      const ratio = netArea(d) / d.size
      expect(ratio, d.id).toBeGreaterThanOrEqual(0.8)
      expect(ratio, d.id).toBeLessThanOrEqual(0.92)
    }
  })

  it('rooms are sensible: bedrooms, living, kitchen, bathroom sizes', () => {
    for (const d of DESIGNS) {
      const beds = d.rooms.filter((r) => r.kind === 'chambre' || r.kind === 'suite')
      expect(beds.length, d.id).toBe(d.bedrooms)
      beds.forEach((r) => {
        expect(r.w * r.h, `${d.id} ${r.id}`).toBeGreaterThanOrEqual(7.5)
        expect(Math.min(r.w, r.h), `${d.id} ${r.id}`).toBeGreaterThanOrEqual(2.2)
      })
      const living = d.rooms.filter((r) => r.kind === 'salon' || r.kind === 'sejour')
      expect(living.length, d.id).toBeGreaterThan(0)
      expect(Math.max(...living.map((r) => r.w * r.h)), d.id).toBeGreaterThanOrEqual(16)
      const sdb = d.rooms.filter((r) => r.kind === 'sdb')
      expect(sdb.length, d.id).toBeGreaterThanOrEqual(1)
      expect(d.bathrooms, d.id).toBeGreaterThanOrEqual(1)
      d.rooms.forEach((r) => {
        expect(r.w, `${d.id} ${r.id}`).toBeGreaterThan(0.7)
        expect(r.h, `${d.id} ${r.id}`).toBeGreaterThan(0.7)
        expect(r.x + r.w).toBeLessThanOrEqual(d.footprint.w + 0.02)
        expect(r.y + r.h).toBeLessThanOrEqual(d.footprint.h + 0.02)
      })
    }
  })

  it('size rules: 70 = 2 bedrooms, 100 = 3, 200 = 4, 250 = 5; two levels where planned', () => {
    designsForSize(70).forEach((d) => expect(d.bedrooms).toBe(2))
    designsForSize(100).forEach((d) => expect(d.bedrooms).toBe(3))
    designsForSize(200).forEach((d) => expect(d.bedrooms).toBe(4))
    designsForSize(250).forEach((d) => expect(d.bedrooms).toBe(5))
    DESIGNS.filter((d) => d.style === 'duplex').forEach((d) => expect(d.levels).toBe(2))
    DESIGNS.filter((d) => d.levels === 2).forEach((d) => {
      expect(d.rooms.some((r) => r.level === 1 && r.kind === 'escalier'), d.id).toBe(true)
      expect(d.rooms.some((r) => r.level === 0 && r.kind === 'escalier'), d.id).toBe(true)
    })
    DESIGNS.forEach((d) => {
      expect(d.highlights.length).toBeGreaterThanOrEqual(3)
      expect(d.highlights.length).toBeLessThanOrEqual(4)
      // delivery is a range (owner 14/12): buildDays is its max, the same for every design
      expect(d.buildDays, d.id).toBe(BUILD_RANGE.max)
      expect(d.highlights.some((h) => h.ar.includes('بين 60 و90 يوم') && h.fr.includes('60 à 90 jours')), d.id).toBe(true)
      expect(d.highlights.map((h) => h.ar + h.fr).join(' '), d.id).not.toMatch(/في \d+ يوم|en \d+ jours/)
    })
  })

  it('delivery: between 60 and 90 days, long and short forms', () => {
    expect(BUILD_RANGE).toEqual({ min: 60, max: 90 })
    expect(formatBuildRange('ar')).toBe('بين 60 و90 يوم')
    expect(formatBuildRange('fr')).toBe('60 à 90 jours')
    expect(formatBuildRange('ar', true)).toBe('60 لـ90 يوم')
    expect(formatBuildRange('fr', true)).toBe('60–90 j')
  })

  it('small service rooms are never strips: wc ≥ 0.9 m, entrée ≥ 1.2 m, buanderie ≥ 1.4 m wide (net)', () => {
    const MIN_W: Record<string, number> = { wc: 0.9, entree: 1.2, buanderie: 1.4 }
    for (const d of DESIGNS)
      for (const r of d.rooms) {
        const min = MIN_W[r.kind]
        if (min) expect(Math.min(r.w, r.h), `${d.id} ${r.id} ${r.w}x${r.h}`).toBeGreaterThanOrEqual(min)
      }
  })

  it('duplex 100/110/120: stair inside, every bedroom ≥ 9 m² upstairs, a real living room (≥ 20 m²) downstairs', () => {
    for (const size of [100, 110, 120] as const) {
      const d = designById(`${size}-duplex`)!
      const beds = d.rooms.filter((r) => r.kind === 'chambre' || r.kind === 'suite')
      expect(beds.every((r) => r.level === 1), d.id).toBe(true)
      beds.forEach((r) => expect(r.w * r.h, `${d.id} ${r.id}`).toBeGreaterThanOrEqual(9))
      const living = d.rooms.filter((r) => r.level === 0 && (r.kind === 'salon' || r.kind === 'sejour'))
      expect(Math.max(...living.map((r) => r.w * r.h)), d.id).toBeGreaterThanOrEqual(20)
      // the stair is in the same place on both floors
      const [s0, s1] = [0, 1].map((lv) => d.rooms.find((r) => r.level === lv && r.kind === 'escalier')!)
      expect(Math.abs(s0.x - s1.x) + Math.abs(s0.y + s0.h - (s1.y + s1.h)), d.id).toBeLessThan(0.15)
    }
  })

  it('every plan has murs porteurs, a street door, and doors + windows where people live', () => {
    for (const d of DESIGNS) {
      expect(d.walls.filter((w) => w.loadBearing).length, d.id).toBeGreaterThanOrEqual(4)
      expect(d.walls.some((w) => !w.loadBearing), d.id).toBe(true)
      const street = d.openings.filter((o) => o.kind === 'door' && o.level === 0)
      expect(street.length, d.id).toBeGreaterThan(0)
      const lived = d.rooms.filter((r) => ['chambre', 'suite', 'salon', 'sejour', 'cuisine'].includes(r.kind))
      lived.forEach((r) => {
        const own = d.openings.filter((o) => o.level === r.level && near(o, r))
        expect(own.some((o) => o.kind === 'door'), `${d.id} ${r.id} door`).toBe(true)
        expect(own.some((o) => o.kind === 'window' || o.kind === 'baie'), `${d.id} ${r.id} window`).toBe(true)
      })
    }
  })

  it('outdoor cells are not counted as built area', () => {
    const withCourt = DESIGNS.filter((d: Design) => d.rooms.some((r) => isOutdoor(r.kind)))
    expect(withCourt.length).toBeGreaterThan(0)
    withCourt.forEach((d) => expect(netArea(d)).toBeLessThan(d.size))
  })
})

describe('maison-eco pricing', () => {
  it('price = gross m² × 690', () => {
    expect(PRICE_PER_M2).toBe(690)
    expect(priceOf({ size: 100 })).toBe(69000)
  })

  it('two plans only (owner 14/12): 30 % advance + the rest as the works progress (default), or cash', () => {
    expect(PLANS.map((p) => [p.id, p.kind])).toEqual([
      ['avance-30', 'progress'],
      ['cash', 'cash'],
    ])
    expect(DEFAULT_PLAN_ID).toBe('avance-30')
    const adv = planById('avance-30')
    expect(adv.name).toEqual({
      ar: '30% تسبقة والباقي حسب تقدّم الأشغال',
      fr: '30\u00a0% d’avance, le reste selon l’avancement des travaux',
    })
    expect([adv.upfrontPct, adv.discountPct, adv.badge]).toEqual([0.3, 0, undefined])
    const cash = planById('cash')
    expect([cash.upfrontPct, cash.discountPct, cash.badge?.ar]).toEqual([1, 0.04, 'تربح 4%'])
    // no monthly plan left anywhere; unknown or old ids fall back to the 30 % advance
    PLANS.forEach((p) => expect(Object.keys(p).sort()).toEqual(['discountPct', 'id', 'kind', 'name', 'upfrontPct', ...(p.badge ? ['badge'] : [])].sort()))
    for (const old of ['moitie-12', 'moitie-24', 'tiers-36', 'half-12', 'nope', null, undefined]) expect(planById(old).id).toBe('avance-30')
  })

  it('every design, every plan: upfront + rest = total, whole dinars, nothing monthly', () => {
    for (const d of DESIGNS) {
      for (const plan of PLANS) {
        const s = scheduleOf(d, plan)
        expect(s.upfront + s.rest).toBe(s.total)
        expect([s.upfront, s.rest, s.total].every(Number.isInteger)).toBe(true)
        expect(Object.keys(s).sort()).toEqual(['base', 'discount', 'kind', 'plan', 'rest', 'rows', 'total', 'upfront'])
        const paid = s.rows.reduce((a, r) => a + ('amount' in r ? r.amount : 0), 0)
        expect(paid).toBe(s.total)
        expect(scheduleOf(priceOf(d), plan)).toEqual(s) // a total in dinars works the same
      }
    }
  })

  it('30 % advance: signature 30 %, «الباقي 70%» as the works progress, the phases by name, ending at «الاستلام»', () => {
    const base = priceOf({ size: 100 })
    const s = scheduleOf({ size: 100 }, planById('avance-30'))
    expect(s.kind).toBe('progress')
    expect(s.total).toBe(base)
    expect(s.upfront).toBe(Math.round(base * 0.3))
    expect(s.rest).toBe(base - s.upfront)
    expect(s.rows[0]).toEqual({ kind: 'signature', label: { ar: 'التسبقة 30% عند الإمضاء', fr: 'Avance de 30\u00a0% à la signature' }, amount: s.upfront })
    expect(s.rows[1]).toEqual({
      kind: 'rest',
      label: { ar: 'الباقي 70%', fr: 'Le reste, 70\u00a0%' },
      amount: s.rest,
      when: { ar: 'حسب تقدّم الأشغال', fr: 'selon l’avancement des travaux' },
    })
    const ms = s.rows.slice(2)
    expect(ms.every((r) => r.kind === 'milestone' && !('amount' in r))).toBe(true) // no invented per-phase amounts
    expect(ms.map((r) => r.label.ar)).toEqual(['المايدة والساس', 'العرص والحيوط', 'الصبّة والعزل', 'التمديدات المسبقة', 'التلبيس', 'الاستلام'])
    expect(ms[ms.length - 1].label.fr).toBe('Livraison')
  })

  it('cash: everything at signature, −4 %', () => {
    const base = priceOf({ size: 100 })
    const s = scheduleOf(base, planById('cash'))
    expect(s.kind).toBe('cash')
    expect(s.total).toBe(Math.round(base * 0.96))
    expect(s.discount).toBe(base - s.total)
    expect([s.upfront, s.rest]).toEqual([s.total, 0])
    expect(s.rows).toEqual([{ kind: 'signature', label: { ar: 'الكلّ عند الإمضاء', fr: 'Tout à la signature' }, amount: s.total }])
  })

  it('every price is HT and without logistics (owner 14/12): the note, the tag, the currency and the formatter', () => {
    expect(PRICE_TAX_NOTE).toEqual({
      ar: 'كلّ الأسوام بدون أداءات (HT) وبدون مصاريف اللوجستيك (النقل والتوصيل للشانطي)',
      fr: 'Tous les prix sont hors taxes (HT) et hors frais de logistique (transport et acheminement jusqu’au chantier)',
    })
    expect(PRICE_EXCL_TAG).toEqual({ ar: 'HT · بلا لوجستيك', fr: 'HT · hors logistique' })
    expect(CURRENCY_HT).toEqual({ ar: 'د.ت HT', fr: 'DT HT' })
    expect(formatHT(48300, 'fr')).toBe('48\u202f300 DT HT')
    expect(formatHT(172500.4, 'ar')).toBe('172\u202f500 د.ت HT')
    expect(formatHT(690, 'fr')).toBe('690 DT HT')
  })
})
