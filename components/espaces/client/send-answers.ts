import { convertTax } from '@/lib/calc'
import type { ConstructionMethod } from '@/lib/construction'
import { wallsOf, wayBadge } from '@/lib/ds/build-way'
import { formatQuantity } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_KEYS, SANITARY, STANDINGS, TOGGLES, WALLS, wilayaChoices, wilayaPlace } from '@/lib/hasiba'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { simStepsText } from '@/lib/i18n/v4/sim-steps'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, PUBLIC_STAGES, STAGES, STAGE_PARTS, type Part } from '@/lib/simulator'
import type { SimulationRun } from '@/lib/simulator-data'
import { POOL_TEXT, describePool, poolAdd, type PoolChoice } from '@/lib/pool/estimate'

/**
 * «ابعثلنا» shows everything he answered (owner 09/12/2026, point 1: «show EVERYTHING he answered, each answer on
 * its own line … each line gets its own بدّل that changes only that answer, in place … never a restart»).
 *
 * Each line says one answer; its «بدّل» opens a sheet holding that one question, a GET form back to this same send
 * page with every other answer carried as it is (`keep`): the page runs the estimate again from the address, the
 * sheet closes, the new line and the new figures show, and what he typed in the send form stays. Nothing is saved
 * before he sends; the simulator (SimWizard) is never opened again.
 */

export type AnswerOption = { value: string; label: string; hint?: string }
export type AnswerEdit =
  /** one of a list; `drop`: other fields of the address this answer replaces (the place replaces `gov`) */
  | { kind: 'choice'; name: string; options: AnswerOption[]; current: string; drop?: string[] }
  | { kind: 'number'; name: string; current: string; min: number; max: number; unit: string }
  /**
   * one card sets several fields together (the way: a method and its walls, lib/ds/build-way.ts), with all the
   * simulator card's details: its badge, and its lines (the walls, the method, the time, the wall pieces…)
   */
  | { kind: 'pairs'; current: string; options: (AnswerOption & { set: [string, string][]; badge?: string; details: string[] })[] }
  /** the extras: each one on or off */
  | { kind: 'toggles'; options: { name: string; label: string; hint?: string; on: boolean }[] }
  /** a field of the send form itself (the governorate when the calculator did not ask for a place) */
  | { kind: 'sheet'; target: string }
export type SendAnswer = { id: string; label: string; value: string; edit: AnswerEdit | null }
export type SendPart = { id: 'p1' | 'p2' | 'p3'; name: string; amount: number | null; percent: number | null }
export type SendMoney = {
  /** the basis of `low`, `high` and the parts (the simulator's setting) */
  mode: 'ht' | 'ttc'
  low: number
  high: number
  ht: number
  ttc: number
  parts: SendPart[]
  duration: { months: { min: number; max: number }; days?: { min: number; max: number }; semi?: boolean } | null
  quantities: [string, string, string][]
  /** «مسبح (اختياري)» (owner 14/12): already inside low/high/ht/ttc; here the house alone and the pool, on the same basis */
  pool: { house: number; pool: number } | null
}
export type SendAnswers = { keep: [string, string][]; lines: SendAnswer[]; money: SendMoney }

/** the address fields a «بدّل» form sends itself (the rest of `keep` goes with it as it is) */
export function editNames(edit: AnswerEdit): string[] {
  if (edit.kind === 'choice') return [edit.name, ...(edit.drop ?? [])]
  if (edit.kind === 'number') return [edit.name]
  if (edit.kind === 'toggles') return [...edit.options.map((o) => o.name), HASIBA_KEYS.set]
  if (edit.kind === 'pairs') return [...new Set(edit.options.flatMap((o) => o.set.map(([name]) => name)))]
  return []
}

const PART_IDS: Record<Part, 'p1' | 'p2' | 'p3'> = { gros_oeuvre: 'p1', second_oeuvre: 'p2', finitions: 'p3' }

export function sendAnswers({
  run,
  t,
  locale,
  keep,
  governorates,
  gov,
  methods,
  tax,
  quantities,
  pool = null,
}: {
  run: Extract<SimulationRun, { ok: true }>
  t: Dict
  locale: Locale
  /** the send page's address as it is now (with the estimate's own fields), without the flash */
  keep: [string, string][]
  governorates: readonly { code: string; name_ar: string; name_fr: string }[]
  /** the governorate the send form carries */
  gov: string
  methods: readonly ConstructionMethod[]
  tax: { mode: 'ht' | 'ttc'; vat: number }
  /** the calculator's material quantities as rows (hasibaQuantityRows, components/HasibaResult.tsx) */
  quantities: [string, string, string][]
  /** the optional pool (h_pool), added into the money on its own line */
  pool?: PoolChoice | null
}): SendAnswers {
  const h = t.hasiba
  const s = t.v4espaces.send
  const m2 = t.projects.squareMeters
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const snap = run.result.hasiba ?? null
  const c = run.hasiba?.choices ?? null
  const lines: SendAnswer[] = []
  const choice = (id: string, label: string, name: string, current: string, options: AnswerOption[]): SendAnswer => ({
    id,
    label,
    value: options.find((o) => o.value === current)?.label ?? current,
    edit: { kind: 'choice', name, options, current },
  })

  lines.push(choice('type', t.sim.step1, 'type', run.type, HOUSING_TYPES.map((x) => ({ value: x, label: t.requests.types[x] }))))

  // the place: the calculator's (it changes the price), or the governorate the form carries
  const wilaya = c?.wilaya || ''
  const placeName = wilaya ? wilayaPlace(governorates, wilaya) : null
  const govName = governorates.find((g) => g.code === gov) ?? null
  if (run.hasiba) {
    const current = wilaya || gov
    if (current) {
      lines.push({
        id: 'place',
        label: h.wilaya,
        value: nameOf(locale, placeName ?? govName),
        edit: { kind: 'choice', name: HASIBA_KEYS.wilaya, current, drop: ['gov'], options: wilayaChoices(governorates).map((g) => ({ value: g.code, label: nameOf(locale, g) })) },
      })
    }
  } else if (govName) {
    lines.push({ id: 'place', label: t.requests.governorate, value: nameOf(locale, govName), edit: { kind: 'sheet', target: 'nr-house-known' } })
  }

  lines.push({ id: 'area', label: h.area, value: `${formatQuantity(run.input.area)} ${m2}`, edit: { kind: 'number', name: 'area', current: String(run.input.area), min: AREA_MIN, max: AREA_MAX, unit: m2 } })
  lines.push(choice('floors', h.floors, 'floors', String(run.input.floors), Array.from({ length: FLOORS_MAX }, (_, i) => ({ value: String(i + 1), label: floorLabel(i + 1) }))))
  const stages = run.hasiba ? STAGES : PUBLIC_STAGES
  lines.push(choice('stage', t.sim.stage, 'stage', run.stage, stages.map((x) => ({ value: x, label: t.sim.stages[x].name, hint: t.sim.stages[x].hint }))))
  // «الطريقة والحيوط», one question in the simulator since 09/12/2026 (lib/ds/build-way.ts): one line, and its «بدّل»
  // sets the method and its walls together (each card its own form: the pair never splits)
  const way = c ? methods.filter((m) => wallsOf(m.code) !== null) : []
  if (c && way.length > 0) {
    // each card says what the simulator's card says (manager 09/12/2026, the owner: «put all the details, don't strip
    // the details»): the badge from the method's rate, the walls and their hint, the method's summary, its time note,
    // the wall pieces for HIS area and, on brick, what brick adds — the simulator's own words (sim-steps)
    const x = simStepsText(locale)
    const params = run.hasiba?.params ?? null
    const options = way.map((m) => {
      const w = wallsOf(m.code) ?? c.walls
      const per = params ? params.quantities[w] : 0
      const extra = params && w === 'briques' ? params.go.briques : 0
      return {
        value: m.code,
        label: `${nameOf(locale, m)} · ${h.wallsOpts[w].name}`,
        badge: wayBadge(m, t.build) ?? undefined,
        details: [
          h.wallsOpts[w].hint,
          (locale === 'fr' ? m.summary_fr : m.summary_ar) || '',
          (locale === 'fr' ? m.time_note_fr : m.time_note_ar) || '',
          per > 0 ? x.way.count.replace('{n}', formatQuantity(Math.round(run.input.area * per))).replace('{m}', formatQuantity(per)) : '',
          extra > 0 ? x.way.extra.replace('{n}', formatQuantity(extra)) : '',
        ].filter(Boolean),
        set: [
          ['method', m.code],
          [HASIBA_KEYS.walls, w],
        ] as [string, string][],
      }
    })
    const shown = run.method ?? way[0]
    lines.push({
      id: 'way',
      label: simStepsText(locale).q.way,
      value: `${nameOf(locale, shown)} · ${h.wallsOpts[c.walls].name}`,
      edit: options.length > 1 ? { kind: 'pairs', current: run.method?.code ?? '', options } : null,
    })
  } else if (methods.length > 1 || run.method) {
    const current = run.method?.code ?? methods[0]?.code ?? ''
    const options = methods.map((m) => ({ value: m.code, label: nameOf(locale, m), hint: locale === 'fr' ? m.summary_fr : m.summary_ar }))
    if (options.length > 1) lines.push(choice('method', t.build.label, 'method', current, options))
    else if (run.method) lines.push({ id: 'method', label: t.build.label, value: nameOf(locale, run.method), edit: null })
  }

  if (c) {
    const named = <K extends string>(list: readonly K[], opts: Record<K, { name: string; hint: string }>) => list.map((x) => ({ value: x, label: opts[x].name, hint: opts[x].hint }))
    const plain = <K extends string>(list: readonly K[], opts: Record<K, string>) => list.map((x) => ({ value: x, label: opts[x] }))
    // no method that gives its walls (none set up in the admin): the walls on their own, as the simulator asks them
    if (way.length === 0) lines.push(choice('walls', h.walls, HASIBA_KEYS.walls, c.walls, named(WALLS, h.wallsOpts)))
    lines.push(choice('foundation', h.foundation, HASIBA_KEYS.foundation, c.foundation, named(FOUNDATIONS, h.foundationOpts)))
    lines.push(choice('sanitary', h.sanitary, HASIBA_KEYS.sanitary, c.sanitary, named(SANITARY, h.sanitaryOpts)))
    lines.push(choice('standing', h.standing, HASIBA_KEYS.standing, c.standing, named(STANDINGS, h.standingOpts)))
    lines.push(choice('flooring', h.flooring, HASIBA_KEYS.flooring, c.flooring, plain(FLOORINGS, h.flooringOpts)))
    lines.push(choice('alu', h.alu, HASIBA_KEYS.alu, c.alu, plain(ALUS, h.aluOpts)))
    lines.push(choice('door', h.door, HASIBA_KEYS.door, c.door, plain(DOORS, h.doorOpts)))
    const extras = TOGGLES.map((x) => ({ name: HASIBA_KEYS[x], label: h.toggles[x].name, hint: h.toggles[x].hint, on: c[x] }))
    const on = extras.filter((x) => x.on).map((x) => x.label)
    lines.push({ id: 'extras', label: s.extras, value: on.length > 0 ? on.join(locale === 'fr' ? ', ' : '، ') : s.noExtras, edit: { kind: 'toggles', options: extras } })
  } else {
    // the old simulator's options (before the smart calculator): said, changed in the simulator
    for (const option of run.options) {
      const n = run.input.choices[option.code] ?? 0
      if (n > 0) lines.push({ id: `opt-${option.code}`, label: nameOf(locale, option), value: option.input === 'toggle' ? h.yes : formatQuantity(n), edit: null })
    }
  }

  // the money: his stage's parts, the total without and with tax, the share of each part
  const included = STAGE_PARTS[run.stage] as readonly Part[]
  const partAmount = (part: Part): number | null => {
    if (!included.includes(part)) return null
    if (snap) return tax.mode === 'ttc' ? snap.ttc[PART_IDS[part]] : snap.ht[PART_IDS[part]]
    return run.result[part]
  }
  const amounts = (['gros_oeuvre', 'second_oeuvre', 'finitions'] as const).map((part) => ({ part, amount: partAmount(part) }))
  const total = amounts.reduce((sum, a) => sum + (a.amount ?? 0), 0)
  // whole percents that add up to 100 (the last part counted completes it, as in the calculator's file)
  const lastIn = amounts.map((a) => a.amount !== null).lastIndexOf(true)
  let given = 0
  const parts: SendPart[] = amounts.map((a, i) => {
    const percent = a.amount === null || total <= 0 ? null : i === lastIn ? Math.max(0, 100 - given) : Math.round((a.amount / total) * 100)
    if (percent !== null && i !== lastIn) given += percent
    const pillar = h.pillars[PART_IDS[a.part]]
    return { id: PART_IDS[a.part], name: pillar.title, amount: a.amount, percent }
  })
  const sum = (amountsOf: { p1: number; p2: number; p3: number }) => included.reduce((acc, part) => acc + amountsOf[PART_IDS[part]], 0)
  const ht = snap ? sum(snap.ht) : tax.mode === 'ht' ? total : convertTax(total, 'TTC', 'HT', tax.vat)
  const ttc = snap ? sum(snap.ttc) : tax.mode === 'ttc' ? total : convertTax(total, 'HT', 'TTC', tax.vat)
  // «بالتقسيط» (22/12/2026): the way he pays, said before he sends (both prices are saved with the estimate)
  if (run.result.facilite) lines.push({ id: 'facilite', label: FACILITE_TEXTS[locale].title, value: FACILITE_TEXTS[locale].summary(run.result.facilite), edit: null })
  // the pool: its own answer line, its middle in the totals, its min/max in the range (the parts' shares stay the house's)
  if (pool) lines.push({ id: 'pool', label: POOL_TEXT.title[locale], value: describePool(pool, locale), edit: null })
  const poolIn = poolAdd(pool, tax.mode, tax.vat)
  const poolHt = poolAdd(pool, 'ht', tax.vat)
  const poolTtc = poolAdd(pool, 'ttc', tax.vat)

  return {
    keep,
    lines,
    money: {
      mode: tax.mode,
      low: run.result.low + poolIn.low,
      high: run.result.high + poolIn.high,
      ht: Math.round((ht + poolHt.mid) * 1000) / 1000,
      ttc: Math.round((ttc + poolTtc.mid) * 1000) / 1000,
      parts,
      duration: snap ? { months: snap.months, days: snap.days, semi: snap.semi } : null,
      quantities: snap ? quantities : [],
      pool: pool ? { house: Math.round(total * 1000) / 1000, pool: poolIn.mid } : null,
    },
  }
}
