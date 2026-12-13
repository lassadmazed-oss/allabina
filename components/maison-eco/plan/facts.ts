// «المنزل الاقتصادي السريع» — data of the spec tables (agent 2, 14/12). Pure, server-safe.
// DesignFacts.tsx only draws what designFacts() returns: rooms, structure, what the price includes, the phases.
import { isOutdoor, netArea, outdoorArea, roomArea } from '@/lib/maison-eco/plans'
import type { Design, L } from '@/lib/maison-eco/types'
import type { PlanLocale } from './tokens'

export type FactGroupId = 'rooms' | 'structure' | 'included' | 'phases'
export const FACT_GROUPS: FactGroupId[] = ['rooms', 'structure', 'included', 'phases']

/** sub = small heading between rows (a floor, the totals); total = the row in ink; ltr = number range. */
export type FactRow = { k: string; v: string; sub?: false; total?: boolean; ltr?: boolean } | { sub: true; k: string }
export type FactGroup = { id: FactGroupId; title: string; count?: string; rows: FactRow[] }

export type FactsDesign = Pick<Design, 'size' | 'levels' | 'rooms' | 'buildDays'>

export const FACT_TITLES: Record<FactGroupId, L> = {
  rooms: { ar: 'البيوت والمساحات', fr: 'Pièces' },
  structure: { ar: 'الهيكل', fr: 'Structure' },
  included: { ar: 'شنوّة داخل في السوم', fr: 'Inclus' },
  phases: { ar: 'المراحل', fr: 'Étapes' },
}

export const STRUCTURE: [L, L][] = [
  [{ ar: 'الحيوط الحاملة', fr: 'Murs porteurs' }, { ar: '25 صم', fr: '25 cm' }],
  [{ ar: 'الحيوط الداخلية', fr: 'Cloisons' }, { ar: '10 صم', fr: '10 cm' }],
  [{ ar: 'الدالة', fr: 'Plancher' }, { ar: '16+4 بالهوردي', fr: '16+4 hourdis' }],
  [{ ar: 'الأساسات', fr: 'Fondations' }, { ar: 'سمال وسوباسمون', fr: 'Semelles + soubassement' }],
  [{ ar: 'السطح', fr: 'Toiture' }, { ar: 'مسطّح، معزول وإيتانشيتي', fr: 'Plate, isolée, étanchée' }],
  [{ ar: 'علوّ السقف', fr: 'Hauteur sous plafond' }, { ar: '3.00 م', fr: '3,00 m' }],
]

// Same wording as the configurator's texts (components/maison-eco/ui/texts.ts) so both say the same thing.
export const INCLUDED: L[] = [
  { ar: 'الأساسات والهيكل بالبيتون المسلّح', fr: 'Fondations et structure en béton armé' },
  { ar: 'الحيوط والتلبيس من داخل ومن برّا', fr: 'Murs et enduits intérieurs et extérieurs' },
  { ar: 'الكهرباء والماء والصرف كاملين', fr: 'Électricité, plomberie et évacuation complètes' },
  { ar: 'الكاريلاج، الدهن والمنيزري', fr: 'Carrelage, peinture et menuiseries' },
  { ar: 'الكوجينة وبيت البانو مجهّزين', fr: 'Cuisine et salle de bain équipées' },
  { ar: 'العزل والإيتانشيتي متاع السطح', fr: 'Isolation et étanchéité de la toiture' },
]

/** Share of the build time per phase (same split as the configurator's timeline). */
export const PHASES: { share: number; name: L }[] = [
  { share: 0.15, name: { ar: 'الأساسات', fr: 'Fondations' } },
  { share: 0.35, name: { ar: 'الهيكل والحيوط', fr: 'Gros œuvre' } },
  { share: 0.15, name: { ar: 'السطح والعزل', fr: 'Toiture et isolation' } },
  { share: 0.3, name: { ar: 'التشطيبات', fr: 'Finitions' } },
  { share: 0.05, name: { ar: 'المفاتيح في يدك', fr: 'Remise des clés' } },
]

/** Day ranges of the phases: contiguous, from day 1 to buildDays. */
export function phaseDays(buildDays: number): { from: number; to: number }[] {
  let day = 0
  return PHASES.map((p, i) => {
    const from = day + 1
    day = i === PHASES.length - 1 ? buildDays : Math.max(from, Math.round(day + p.share * buildDays))
    return { from, to: day }
  })
}

const dec = (n: number, locale: PlanLocale) => (locale === 'fr' ? n.toFixed(1).replace('.', ',') : n.toFixed(1))
export const fmtM2 = (n: number, locale: PlanLocale) => `${dec(n, locale)} ${locale === 'ar' ? 'م²' : 'm²'}`

/** The four groups of a design, ready to draw. */
export function designFacts(design: FactsDesign, locale: PlanLocale): FactGroup[] {
  const ar = locale === 'ar'
  const levels: (0 | 1)[] = design.levels === 2 ? [0, 1] : [0]
  const levelName = (l: 0 | 1) => (ar ? (l ? 'الطابق' : 'الطابق الأرضي') : l ? 'Étage' : 'Rez-de-chaussée')
  const indoor = design.rooms.filter((r) => !isOutdoor(r.kind)).length
  const out = outdoorArea(design)
  const days = phaseDays(design.buildDays)
  const day = (n: number) => (ar ? `${n}` : `J${n}`)
  const daysTxt = ar ? `${design.buildDays} يوم` : `${design.buildDays} jours`

  const rooms: FactRow[] = []
  levels.forEach((l) => {
    if (levels.length > 1) rooms.push({ sub: true, k: levelName(l) })
    design.rooms.filter((r) => r.level === l).forEach((r) => rooms.push({ k: r.name[locale], v: fmtM2(roomArea(r), locale) }))
  })
  rooms.push({ sub: true, k: ar ? 'المجموع' : 'Total' })
  rooms.push({ k: ar ? 'المساحة المبنية' : 'Surface bâtie', v: `${design.size} ${ar ? 'م²' : 'm²'}`, total: true })
  rooms.push({ k: ar ? 'المساحة الصافية داخل' : 'Surface habitable', v: fmtM2(netArea(design), locale) })
  if (out > 0) rooms.push({ k: ar ? 'برّا (تراس، صحن)' : 'Extérieur (terrasse, patio)', v: fmtM2(out, locale) })

  const structure: FactRow[] = STRUCTURE.map(([k, v]) => ({ k: k[locale], v: v[locale] }))
  structure.push({
    k: ar ? 'الطوابق' : 'Niveaux',
    v: design.levels === 2 ? (ar ? 'أرضي + طابق' : 'RDC + étage') : ar ? 'أرضي' : 'Plain-pied',
  })

  const phases: FactRow[] = PHASES.map((p, i) => ({
    k: p.name[locale],
    v: days[i].from === days[i].to ? day(days[i].to) : `${day(days[i].from)} – ${day(days[i].to)}`,
    ltr: true,
  }))
  phases.push({ k: ar ? 'المدّة الكاملة' : 'Durée totale', v: daysTxt, total: true })

  return [
    { id: 'rooms', title: FACT_TITLES.rooms[locale], count: ar ? `${indoor} بلايص` : `${indoor} pièces`, rows: rooms },
    { id: 'structure', title: FACT_TITLES.structure[locale], rows: structure },
    { id: 'included', title: FACT_TITLES.included[locale], rows: INCLUDED.map((it) => ({ k: it[locale], v: '✓' })) },
    { id: 'phases', title: FACT_TITLES.phases[locale], count: daysTxt, rows: phases },
  ]
}
