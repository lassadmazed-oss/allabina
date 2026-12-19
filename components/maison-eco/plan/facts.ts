// «المنزل الاقتصادي السريع» — data of the spec tables (agent 2, 14/12). Pure, server-safe.
// DesignFacts.tsx only draws what designFacts() returns: rooms, structure, what the price includes, the phases.
// Owner 14/12: the house is delivered SEMI-FINISHED («نصف جاهز»): the shell, the render (التلبيس), pre-installation
// (conduits, boxes, précadres). Nothing else is listed: no «على حسابك» group (owner's correction, 14/12); logistics is
// said only by PRICE_EXCL_TAG + PRICE_TAX_NOTE (pricing.ts).
// SINGLE SOURCE of the package (owner's exact technical scope, 14/12): the configurator imports INCLUDED / includedFor
// from here, there is no second copy. The Tunisian site words stay in AR (clients use them).
import { PHASES, formatBuildRange, phaseDays } from '@/lib/maison-eco/delivery'
import { isOutdoor, netArea, outdoorArea, roomArea } from '@/lib/maison-eco/plans'
import type { Design, L } from '@/lib/maison-eco/types'
import type { PlanLocale } from './tokens'
import { ltr } from '@/lib/format'

/** The block size reads left to right inside Arabic, never «50×20×20» (Saif: never a flipped number on the site). */
const BLOCK_AR = ltr('20×20×50')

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

/** The structure system, owner's words (14/12). The roof row depends on the levels: see structureRows(). */
export const STRUCTURE: [L, L][] = [
  [{ ar: 'المايدة', fr: 'Fondations' }, { ar: 'سمال فيلانت', fr: 'Semelle filante' }],
  [{ ar: 'الساس', fr: 'Soubassement' }, { ar: `بلوك كرو ${BLOCK_AR}`, fr: 'Blocs creux 20×20×50' }],
  [{ ar: 'الهيكل', fr: 'Ossature' }, { ar: 'عرص وحيوط', fr: 'Poteaux + murs' }],
  [{ ar: 'الحيوط الحاملة', fr: 'Murs porteurs' }, { ar: '25 صم', fr: '25 cm' }],
  [{ ar: 'الحيوط الداخلية', fr: 'Cloisons' }, { ar: '10 صم', fr: '10 cm' }],
  [{ ar: 'الصبّة', fr: 'Plancher' }, { ar: 'بوترال وأونتروفو', fr: 'Poutrelles + entrevous' }],
  [{ ar: 'علوّ السقف', fr: 'Hauteur sous plafond' }, { ar: '3.00 م', fr: '3,00 m' }],
  [{ ar: 'التسليم', fr: 'Livraison' }, { ar: 'نصف جاهز: هيكل، ليقة وتمديدات', fr: 'Semi-fini : gros œuvre, enduits + gaines' }],
]
/** Roof row: étanchée, + acrotère on single-storey houses only (owner: «والأكروتير if it's rez-de-chaussée»). */
export const ROOF_ROW = (levels: number): [L, L] => [
  { ar: 'السطح', fr: 'Toiture' },
  levels === 1 ? { ar: 'معزول، بالأكروتير', fr: 'Étanchée + acrotère' } : { ar: 'معزول', fr: 'Étanchée' },
]

/** A line of the package; plainPiedOnly = only for single-storey designs (levels === 1). */
export type ScopeItem = L & { plainPiedOnly?: true }

/**
 * «داخل في السوم / Inclus»: the owner's exact technical scope (14/12, corrected: no plans/study, render included), in
 * his order. Saif 19/12/2026: no footing depth at all («لا نذكروا لا 60 لا 40»), and الليقة IS the render: «نحّي التلبيس،
 * خلّي الليقة… هي الليقة هي التلبيس» — one line, «Enduits» in French; précadres before the boxes, as he listed them.
 */
export const INCLUDED: ScopeItem[] = [
  { ar: 'المايدة: سمال فيلانت', fr: 'Fondations : semelle filante' },
  { ar: `الساس بالبلوك كرو ${BLOCK_AR}`, fr: 'Soubassement en blocs creux 20×20×50' },
  { ar: 'العرص والحيوط', fr: 'Poteaux et murs' },
  { ar: 'الصبّة بالبوترال والأونتروفو', fr: 'Plancher en poutrelles et entrevous' },
  { ar: 'الأكروتير', fr: 'Acrotère', plainPiedOnly: true },
  { ar: 'العزل متاع السطح', fr: 'Étanchéité de la toiture' },
  { ar: 'الليقة', fr: 'Enduits' },
  { ar: 'تمديدات الكهرباء والماء (préinstallation)', fr: 'Pré-installation électricité et fluides' },
  { ar: 'البريكادر متاع الأبواب والشبابك', fr: 'Précadres des portes et fenêtres' },
  { ar: 'الكيسونات', fr: 'Boîtiers électriques (caissons)' },
]

/** Saif 16/12/2026: «السقف بالجبس… ماهوش داخل في السوم»: the ceiling is not rendered, it is done in plaster at the finishing. */
export const CEILING_EXCLUDED: [L, L] = [
  { ar: 'السقف بالجبس', fr: 'Plafond en plâtre' },
  { ar: 'موش داخل', fr: 'Non compris' },
]

/** INCLUDED for a design: the acrotère only on single-storey houses. Use this, not INCLUDED, when a design is known. */
export function includedFor(levels: number): L[] {
  return INCLUDED.filter((it) => levels === 1 || !it.plainPiedOnly).map(({ ar, fr }) => ({ ar, fr }))
}


// The phases (names + share of the build time) live in lib/maison-eco/delivery.ts: the payment schedule uses them too.
export { PHASES, phaseDays } from '@/lib/maison-eco/delivery'

const dec = (n: number, locale: PlanLocale) => (locale === 'fr' ? n.toFixed(1).replace('.', ',') : n.toFixed(1))
export const fmtM2 = (n: number, locale: PlanLocale) => `${dec(n, locale)} ${locale === 'ar' ? 'م²' : 'm²'}`

/** The four groups of a design, ready to draw: rooms, structure, included, phases. */
export function designFacts(design: FactsDesign, locale: PlanLocale): FactGroup[] {
  const ar = locale === 'ar'
  const levels: (0 | 1)[] = design.levels === 2 ? [0, 1] : [0]
  const levelName = (l: 0 | 1) => (ar ? (l ? 'الطابق' : 'الطابق الأرضي') : l ? 'Étage' : 'Rez-de-chaussée')
  const indoor = design.rooms.filter((r) => !isOutdoor(r.kind)).length
  const out = outdoorArea(design)
  const days = phaseDays(design.buildDays)
  const day = (n: number) => (ar ? `${n}` : `J${n}`)

  const rooms: FactRow[] = []
  levels.forEach((l) => {
    if (levels.length > 1) rooms.push({ sub: true, k: levelName(l) })
    design.rooms.filter((r) => r.level === l).forEach((r) => rooms.push({ k: r.name[locale], v: fmtM2(roomArea(r), locale) }))
  })
  rooms.push({ sub: true, k: ar ? 'المجموع' : 'Total' })
  rooms.push({ k: ar ? 'المساحة المبنية' : 'Surface bâtie', v: `${design.size} ${ar ? 'م²' : 'm²'}`, total: true })
  rooms.push({ k: ar ? 'المساحة الصافية داخل' : 'Surface habitable', v: fmtM2(netArea(design), locale) })
  if (out > 0) rooms.push({ k: ar ? 'برّا (تراس، صحن)' : 'Extérieur (terrasse, patio)', v: fmtM2(out, locale) })

  const structure: FactRow[] = [...STRUCTURE.slice(0, 6), ROOF_ROW(design.levels), ...STRUCTURE.slice(6)].map(([k, v]) => ({
    k: k[locale],
    v: v[locale],
  }))
  structure.push({
    k: ar ? 'الطوابق' : 'Niveaux',
    v: design.levels === 2 ? (ar ? 'أرضي + طابق' : 'RDC + étage') : ar ? 'أرضي' : 'Plain-pied',
  })

  const phases: FactRow[] = PHASES.map((p, i) => ({
    k: p.name[locale],
    v: days[i].from === days[i].to ? day(days[i].to) : `${day(days[i].from)} – ${day(days[i].to)}`,
    ltr: true,
  }))
  // the delivery is a range (owner 14/12): never «in 90 days»
  phases.push({ k: ar ? 'المدّة الكاملة' : 'Durée totale', v: formatBuildRange(locale), total: true })

  return [
    { id: 'rooms', title: FACT_TITLES.rooms[locale], count: ar ? `${indoor} بلايص` : `${indoor} pièces`, rows: rooms },
    { id: 'structure', title: FACT_TITLES.structure[locale], rows: structure },
    { id: 'included', title: FACT_TITLES.included[locale], rows: [...includedFor(design.levels).map((it) => ({ k: it[locale], v: '✓' })), { k: CEILING_EXCLUDED[0][locale], v: CEILING_EXCLUDED[1][locale] }] },
    { id: 'phases', title: FACT_TITLES.phases[locale], count: formatBuildRange(locale, true), rows: phases },
  ]
}
