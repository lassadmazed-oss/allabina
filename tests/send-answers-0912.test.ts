import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { editNames, sendAnswers } from '@/components/espaces/client/send-answers'
import { formatPercent, formatQuantity } from '@/lib/format'
import { HASIBA_DEFAULTS, choicesFromRecord, choicesToQuery, computeHasiba, snapshotOf } from '@/lib/hasiba'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import type { ConstructionMethod } from '@/lib/construction'
import type { SimulationRun } from '@/lib/simulator-data'
import type { Stage } from '@/lib/simulator'

/**
 * «ابعثلنا» shows everything he answered (owner 09/12/2026, point 1): «show EVERYTHING he answered, each answer on its
 * own line … the total HT/TTC, the 3 parts with %, the material quantities, the duration … each line gets its own
 * بدّل that changes only that answer, in place … never a restart … folded so it still fits one screen».
 */
const read = (file: string) => readFileSync(file, 'utf8')
const count = (source: string, needle: string) => source.split(needle).length - 1

const method = (code: string): ConstructionMethod => ({ code, name_ar: code, name_fr: code, summary_ar: '', summary_fr: '', principle_ar: null, principle_fr: null, discount_rate: 0, time_note_ar: null, time_note_fr: null }) as ConstructionMethod
const METHODS = [method('traditionnel'), method('bloc')]
const GOVS = [
  { code: '51', name_ar: 'سوسة', name_fr: 'Sousse' },
  { code: '61', name_ar: 'صفاقس', name_fr: 'Sfax' },
  { code: '82', name_ar: 'مدنين', name_fr: 'Médenine' },
]

/** a run as the smart calculator gives it (lib/simulator-data.ts hasibaRun), for a 160 m² house on two levels */
function runOf(stage: Stage, record: Record<string, string> = {}): Extract<SimulationRun, { ok: true }> {
  const params = HASIBA_DEFAULTS
  const choices = choicesFromRecord({ h_wil: '61', ...record }, params)
  const hInput = { ...choices, area: 160, floors: 2 }
  const computed = computeHasiba(hInput, params, 19, 0)
  return {
    ok: true,
    type: 'maison',
    stage,
    input: { area: 160, floors: 2, choices: {}, stage },
    result: { stage, gros_oeuvre: computed.ht.p1, second_oeuvre: computed.ht.p2, finitions: computed.ht.p3, extras: 0, total: computed.ht.total, low: 1, high: 2, perM2: 0, stages: [], optionLines: [], hasiba: snapshotOf(hInput, computed, params) },
    options: [],
    method: METHODS[0],
    saving: 0,
    hasiba: { choices, query: choicesToQuery(choices), result: computed, params },
  } as Extract<SimulationRun, { ok: true }>
}
const ARGS: Parameters<typeof sendAnswers>[0] = { run: runOf('fini'), t: ar, locale: 'ar', keep: [['travaux', 'construction']], governorates: GOVS, gov: '61', methods: METHODS, tax: { mode: 'ht', vat: 19 }, quantities: [['a', '1', 'u'], ['b', '2', 'u'], ['c', '3', 'u'], ['d', '4', 'u'], ['e', '5', 'u'], ['f', '6', 'u']] }
const answersOf = (stage: Stage, record?: Record<string, string>, t = ar) =>
  sendAnswers({ run: runOf(stage, record), t, locale: t === ar ? 'ar' : 'fr', keep: [['travaux', 'construction']], governorates: GOVS, gov: '61', methods: METHODS, tax: { mode: 'ht', vat: 19 }, quantities: [['a', '1', 'u'], ['b', '2', 'u'], ['c', '3', 'u'], ['d', '4', 'u'], ['e', '5', 'u'], ['f', '6', 'u']] })

describe('every answer on its own line, each with its own «بدّل»', () => {
  it('kind, place, area, floors, stage, the way (method + walls), foundations, sanitary, finishing level, floors, windows, doors, extras', () => {
    const a = answersOf('fini')
    expect(a.lines.map((l) => l.id)).toEqual(['type', 'place', 'area', 'floors', 'stage', 'way', 'foundation', 'sanitary', 'standing', 'flooring', 'alu', 'door', 'extras'])
    for (const line of a.lines) expect(line.edit, line.id).not.toBeNull()
    expect(a.lines.find((l) => l.id === 'place')?.value).toBe('صفاقس')
    expect(a.lines.find((l) => l.id === 'area')?.value).toBe(`${formatQuantity(160)} ${ar.projects.squareMeters}`)
  })

  it('each «بدّل» sends only its own field; the place replaces the governorate; the extras say «no» for a box left empty', () => {
    const lines = answersOf('fini').lines
    const edit = (id: string) => lines.find((l) => l.id === id)!.edit!
    expect(editNames(edit('floors'))).toEqual(['floors'])
    expect(editNames(edit('way'))).toEqual(['method', 'h_walls'])
    expect(editNames(edit('place'))).toEqual(['h_wil', 'gov'])
    expect(editNames(edit('extras'))).toEqual(['h_bpe', 'h_etan', 'h_somfy', 'h_clim', 'h_solar', 'h_set'])
  })

  it('the way is ONE line since the simulator asks one question (lib/ds/build-way.ts): its «بدّل» sets the method and its walls together', () => {
    // what was worked out, said as it is: the simulator now always sends a matching pair
    const way = answersOf('fini', { h_walls: 'briques' }).lines.find((l) => l.id === 'way')!
    expect(way.label).toBe('الطريقة والحيوط')
    expect(way.value).toBe(`traditionnel · ${ar.hasiba.wallsOpts.briques.name}`)
    const edit = way.edit as Extract<NonNullable<typeof way.edit>, { kind: 'pairs' }>
    expect(edit.kind).toBe('pairs')
    expect(edit.current).toBe('traditionnel')
    expect(edit.options.map((o) => o.set)).toEqual([
      [['method', 'traditionnel'], ['h_walls', 'briques']],
      [['method', 'bloc'], ['h_walls', 'blocs']],
    ])
    expect(edit.options[1].label).toBe(`bloc · ${ar.hasiba.wallsOpts.blocs.name}`)
    // bloc switched off in the admin: one way, said, nothing to change; no method at all: the walls on their own
    const one = sendAnswers({ ...ARGS, methods: [METHODS[0]] }).lines
    expect(one.find((l) => l.id === 'way')?.edit).toBeNull()
    const none = sendAnswers({ ...ARGS, run: { ...runOf('fini'), method: null }, methods: [] }).lines.map((l) => l.id)
    expect(none).toContain('walls')
    expect(none).not.toContain('way')
    // each card its own form: the pair is never split
    const sheet = read('components/espaces/client/SendAnswers.tsx')
    expect(sheet).toContain("if (edit.kind === 'pairs') {")
    expect(sheet).toContain('{o.set.map(([name, value]) => (')
  })

  it('each card says all the simulator card says: the badge, the walls’ hint, the method, its time, the wall pieces for his area', () => {
    // the owner (via the manager, 09/12/2026): «put all the details, don't strip the details» — as in step 3 of /simulateur
    const bloc = { ...method('bloc'), discount_rate: 7, summary_ar: 'جدران ببلوك خرساني معياري', time_note_ar: 'ورشة أقصر' } as ConstructionMethod
    const a = sendAnswers({ ...ARGS, methods: [METHODS[0], bloc] })
    const way = a.lines.find((l) => l.id === 'way')!
    const edit = way.edit as Extract<NonNullable<typeof way.edit>, { kind: 'pairs' }>
    const [trad, block] = edit.options
    // the badge from the method's rate, in the simulator's words (lib/ds/build-way.ts wayBadge); the reference has none
    expect(block.badge).toBe(`${ar.build.cheaper} ${formatPercent(7)} · ${ar.build.faster}`)
    expect(trad.badge).toBeUndefined()
    // the walls' hint, the method, its time, and the pieces for 160 m²
    const per = HASIBA_DEFAULTS.quantities.blocs
    expect(block.details).toEqual([
      ar.hasiba.wallsOpts.blocs.hint,
      'جدران ببلوك خرساني معياري',
      'ورشة أقصر',
      `قرابة ${formatQuantity(Math.round(160 * per))} كعبة للحيوط (${formatQuantity(per)} في المتر المربّع)`,
    ])
    expect(trad.details[0]).toBe(ar.hasiba.wallsOpts.briques.hint)
    expect(trad.details).toContain(`قرابة ${formatQuantity(Math.round(160 * HASIBA_DEFAULTS.quantities.briques))} كعبة للحيوط (${formatQuantity(HASIBA_DEFAULTS.quantities.briques)} في المتر المربّع)`)
    if (HASIBA_DEFAULTS.go.briques > 0) expect(trad.details.at(-1)).toBe(`الآجور يزيد ${formatQuantity(HASIBA_DEFAULTS.go.briques)} د.ت في المتر المربّع على الهيكل`)
    // and in French, the same lines in its words
    const f = sendAnswers({ ...ARGS, t: fr, locale: 'fr', methods: [METHODS[0], { ...bloc, summary_fr: 'Murs en blocs', time_note_fr: 'Chantier plus court' } as ConstructionMethod] })
    const fEdit = f.lines.find((l) => l.id === 'way')!.edit as typeof edit
    expect(fEdit.options[1].badge).toBe(`${fr.build.cheaper} ${formatPercent(7)} · ${fr.build.faster}`)
    expect(fEdit.options[1].details).toContain('Chantier plus court')
    // the sheet draws them
    const sheet = read('components/espaces/client/SendAnswers.tsx')
    expect(sheet).toContain('{o.badge}')
    expect(sheet).toContain('{o.details.map((line) => (')
  })

  it('the extras he took are named; none taken says so', () => {
    const none = answersOf('fini', { h_set: '1' }).lines.find((l) => l.id === 'extras')!
    expect(none.value).toBe(ar.v4espaces.send.noExtras)
    const one = answersOf('fini', { h_set: '1', h_clim: '1' }).lines.find((l) => l.id === 'extras')!
    expect(one.value).toBe(ar.hasiba.toggles.clim.name)
  })
})

describe('the money: without and with tax, the three parts with their share, the duration, the quantities', () => {
  it('a whole house: three parts whose shares add up to 100, the totals are their sums', () => {
    const { money } = answersOf('fini')
    expect(money.parts.map((p) => p.id)).toEqual(['p1', 'p2', 'p3'])
    expect(money.parts.reduce((sum, p) => sum + (p.percent ?? 0), 0)).toBe(100)
    const snap = runOf('fini').result.hasiba!
    expect(money.ht).toBeCloseTo(snap.ht.p1 + snap.ht.p2 + snap.ht.p3, 2)
    expect(money.ttc).toBeCloseTo(snap.ttc.p1 + snap.ttc.p2 + snap.ttc.p3, 2)
    expect(money.duration?.months).toEqual(snap.months)
    expect(money.quantities).toHaveLength(6)
  })

  it('the structure only: the other two parts «not included», the structure is 100 %', () => {
    const { money } = answersOf('gros_oeuvre')
    expect(money.parts.map((p) => p.amount === null)).toEqual([false, true, true])
    expect(money.parts[0].percent).toBe(100)
    expect(money.ht).toBeCloseTo(runOf('gros_oeuvre').result.hasiba!.ht.p1, 2)
  })

  it('the same in French', () => {
    expect(answersOf('fini', {}, fr).lines.find((l) => l.id === 'place')?.value).toBe('Sfax')
    expect(answersOf('fini', { h_set: '1', h_clim: '1', h_solar: '1' }, fr).lines.find((l) => l.id === 'extras')?.value).toBe(`${fr.hasiba.toggles.clim.name}, ${fr.hasiba.toggles.solar.name}`)
    for (const key of ['answers', 'extras', 'noExtras', 'apply', 'applyNote'] as const) expect(fr.v4espaces.send[key], key).toBeTruthy()
  })
})

describe('«بدّل» stays on the send step: no simulator, no restart, the page where it was', () => {
  const VIEW = read('components/espaces/client/SendAnswers.tsx')
  const SEND = read('components/espaces/client/SendView.tsx')
  const PAGE = read('app/[locale]/client/(espace)/demandes/nouvelle/page.tsx')

  it('a sheet per answer with a GET form to this same page, every other answer carried as it is', () => {
    expect(VIEW).toContain("import Form from 'next/form'")
    expect(VIEW).toContain('<Form action={page} replace scroll={false} data-keep-scroll="true"')
    expect(VIEW).toContain('.filter(([name]) => !mine.includes(name))')
    expect(VIEW).toContain('<input type="hidden" name="h_set" value="1" />')
    expect(VIEW).not.toContain('simulateur')
    // the address he is on, the estimate's own fields over it; never the flash, never «مشروعي»'s ?projet=1
    expect(PAGE).toContain("if (value !== undefined && !['ok', 'err', 'projet'].includes(key)) keep.set(key, value)")
    expect(PAGE).toContain('for (const [key, value] of runFields) keep.set(key, value)')
  })

  it('the page does not jump to the top (components/NavProgress.tsx, opt-in)', () => {
    const nav = read('components/NavProgress.tsx')
    expect(nav).toContain("if (form.dataset.keepScroll === 'true') keepScroll.current = Date.now()")
    expect(nav).toContain('if (!window.location.hash && !keep) {')
  })

  it('in the recap, before the send form; the simulator link only when there are no answers to change here', () => {
    expect(SEND).toContain('{recap.answers && <SendAnswers data={recap.answers} page={page} locale={locale} t={t} />}')
    expect(SEND.indexOf('<SendAnswers ')).toBeLessThan(SEND.indexOf('<form id="nr-house"'))
    expect(SEND).toContain('{recap && !recap.answers && (')
    // a new place brings a new governorate into the send form
    expect(SEND).toContain('<select key={values.gov} id="nr-gov"')
  })

  it('two folds, closed: the step fits one screen; every amount with its words', () => {
    expect(VIEW).toContain('<details id="send-answers" className="cx-ans">')
    expect(VIEW).toContain('<details id="send-money" className="cx-ans">')
    // every amount in the fold with its words; the closed fold repeats the total, written in words inside
    expect(count(VIEW, '<AmountWords ')).toBe(count(VIEW, 'formatMoney(') - 1)
    expect(VIEW).toContain("const total = money.mode === 'ttc' ? money.ttc : money.ht")
  })
})
