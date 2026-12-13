// «المنزل الاقتصادي السريع» — data of the spec tables (agent 2, 14/12). Pure, server-safe.
// DesignFacts.tsx only draws what designFacts() returns: rooms, structure, what the price includes, what stays at the
// client's charge, the phases. Owner 14/12: the house is delivered SEMI-FINISHED («نصف جاهز»): structure + pre-installation
// (conduits, pipes), no finishing; the client does all the finishing.
import { BUILD_RANGE, formatBuildRange } from '@/lib/maison-eco/delivery'
import { isOutdoor, netArea, outdoorArea, roomArea } from '@/lib/maison-eco/plans'
import type { Design, L } from '@/lib/maison-eco/types'
import type { PlanLocale } from './tokens'

export type FactGroupId = 'rooms' | 'structure' | 'included' | 'charge' | 'phases'
export const FACT_GROUPS: FactGroupId[] = ['rooms', 'structure', 'included', 'charge', 'phases']

/** sub = small heading between rows (a floor, the totals); total = the row in ink; ltr = number range;
 * strong = stands out even inside a muted group (logistics). */
export type FactRow = { k: string; v: string; sub?: false; total?: boolean; ltr?: boolean; strong?: boolean } | { sub: true; k: string }
/** muted = drawn in grey (what is NOT in the price). */
export type FactGroup = { id: FactGroupId; title: string; count?: string; muted?: boolean; rows: FactRow[] }

export type FactsDesign = Pick<Design, 'size' | 'levels' | 'rooms' | 'buildDays'>

export const FACT_TITLES: Record<FactGroupId, L> = {
  rooms: { ar: 'البيوت والمساحات', fr: 'Pièces' },
  structure: { ar: 'الهيكل', fr: 'Structure' },
  included: { ar: 'شنوّة داخل في السوم', fr: 'Inclus' },
  charge: { ar: 'على حسابك', fr: 'À votre charge' },
  phases: { ar: 'المراحل', fr: 'Étapes' },
}

export const STRUCTURE: [L, L][] = [
  [{ ar: 'الحيوط الحاملة', fr: 'Murs porteurs' }, { ar: '25 صم', fr: '25 cm' }],
  [{ ar: 'الحيوط الداخلية', fr: 'Cloisons' }, { ar: '10 صم', fr: '10 cm' }],
  [{ ar: 'الدالة', fr: 'Plancher' }, { ar: '16+4 بالهوردي', fr: '16+4 hourdis' }],
  [{ ar: 'الأساسات', fr: 'Fondations' }, { ar: 'سمال وسوباسمون', fr: 'Semelles + soubassement' }],
  [{ ar: 'السطح', fr: 'Toiture' }, { ar: 'مسطّح بعازل الماء', fr: 'Plate, étanchée' }],
  [{ ar: 'علوّ السقف', fr: 'Hauteur sous plafond' }, { ar: '3.00 م', fr: '3,00 m' }],
  [{ ar: 'التسليم', fr: 'Livraison' }, { ar: 'نصف جاهز: هيكل وتمديدات', fr: 'Semi-fini : gros œuvre + gaines' }],
]

// Owner's copy (14/12, «preinstallation, nothing finished»), same words as the configurator's texts.
export const INCLUDED: L[] = [
  { ar: 'البلان والدراسة الهندسية', fr: 'Plans et étude de structure' },
  { ar: 'الأساسات والهيكل بالبيتون المسلّح', fr: 'Fondations et ossature en béton armé' },
  { ar: 'الحيوط الحاملة والحيوط الداخلية بالبريك', fr: 'Murs porteurs et cloisons en brique' },
  { ar: 'الدالة وعزل الماء متاع السطح', fr: 'Dalle et étanchéité de la toiture' },
  { ar: 'تمديدات الكهرباء (الغين والبواطات)', fr: 'Pré-installation électrique (gaines et boîtiers)' },
  { ar: 'تمديدات الماء والصرف', fr: 'Pré-installation eau et évacuations' },
]

/** Not in the price: logistics (owner 14/12, first and highlighted), then the finishing, done by the client. */
export const AT_CHARGE: L[] = [
  { ar: 'مصاريف اللوجستيك والنقل للشانطي', fr: 'Frais de logistique et transport jusqu’au chantier' },
  { ar: 'التلبيس', fr: 'Enduits' },
  { ar: 'الكاريلاج', fr: 'Carrelage' },
  { ar: 'الدهن', fr: 'Peinture' },
  { ar: 'المنيزري (أبواب وشبابك)', fr: 'Menuiseries' },
  { ar: 'الكوجينة وبيت البانو', fr: 'Cuisine et sanitaires' },
  { ar: 'الضوء والبريزات', fr: 'Appareillage électrique' },
]

/** Share of the build time per phase, up to the hand-over of the gros œuvre (no finishing phase). */
export const PHASES: { share: number; name: L }[] = [
  { share: 0.2, name: { ar: 'الأساسات', fr: 'Fondations' } },
  { share: 0.4, name: { ar: 'الهيكل والحيوط', fr: 'Ossature et murs' } },
  { share: 0.2, name: { ar: 'الدالة وعزل الماء', fr: 'Dalle et étanchéité' } },
  { share: 0.15, name: { ar: 'التمديدات المسبقة', fr: 'Pré-installations' } },
  { share: 0.05, name: { ar: 'استلام الهيكل', fr: 'Livraison du gros œuvre' } },
]

/** Day ranges of the phases: contiguous, from day 1 to buildDays (the max of the delivery range, 90). */
export function phaseDays(buildDays: number = BUILD_RANGE.max): { from: number; to: number }[] {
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
  // the delivery is a range (owner 14/12): never «in 90 days»
  phases.push({ k: ar ? 'المدّة الكاملة' : 'Durée totale', v: formatBuildRange(locale), total: true })

  return [
    { id: 'rooms', title: FACT_TITLES.rooms[locale], count: ar ? `${indoor} بلايص` : `${indoor} pièces`, rows: rooms },
    { id: 'structure', title: FACT_TITLES.structure[locale], rows: structure },
    { id: 'included', title: FACT_TITLES.included[locale], rows: INCLUDED.map((it) => ({ k: it[locale], v: '✓' })) },
    {
      id: 'charge',
      title: FACT_TITLES.charge[locale],
      muted: true,
      // the logistics line is the one to notice: drawn in ink, not grey
      rows: AT_CHARGE.map((it, i) => ({ k: it[locale], v: '—', ...(i === 0 ? { strong: true } : {}) })),
    },
    { id: 'phases', title: FACT_TITLES.phases[locale], count: formatBuildRange(locale, true), rows: phases },
  ]
}
