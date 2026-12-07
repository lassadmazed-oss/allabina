'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowSwap, WzCards, WzPills, WzRange, WzSelect, WzToggles, type WzOpt } from '@/components/ds/wizard/fields'
import { CALC_AREA, CALC_FLOORS, CALC_MEMORY, CALC_STARTS, LEVEL_LINK, calcQuery, type CalcState } from '@/lib/ds/house-calc'
import { readWizard, writeWizard } from '@/lib/ds/wizard-memory'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_KEYS, SANITARY, STANDINGS, WALLS, type HasibaChoices } from '@/lib/hasiba'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'

/** الكلام من الخادم (القاموس)، كان اللي تحتاجو الحاسبة */
export type CalcWords = {
  typeQ: string
  area: string
  floors: string
  ground: string
  sqm: string
  areaExact: string
  more: string
  moreTitle: string
  moreHint: string
  start: string
  starts: Record<'now' | 'm3' | 'm6' | 'later', string>
  fullSim: string
  calc: string
  types: Record<string, string>
  // «المزيد»: نفس أسامي المحاكي (t.hasiba)
  wilaya: string
  wilayaPick: string
  walls: string
  wallsOpts: Record<string, string>
  foundation: string
  foundationOpts: Record<string, string>
  sanitary: string
  sanitaryOpts: Record<string, string>
  toggles: Record<'bpe' | 'etanch' | 'somfy' | 'clim' | 'solar', string>
  extras: string
  standing: string
  standingOpts: Record<string, string>
  flooring: string
  flooringOpts: Record<string, string>
  alu: string
  aluOpts: Record<string, string>
  door: string
  doorOpts: Record<string, string>
  method: string
  scope: string
  options: string
}

type Opt = { code: string; name: string }

/**
 * «احسب داري» (أمر F): شنوّة تبني، المساحة، الطوابق، و«احسب». الـ13 سؤال الأخرى متاع المحاكي تحت «المزيد»، كلّ واحد بالاختيار
 * الجاهز متاعو. «احسب» يكتب الرابط (lib/ds/house-calc.ts → calcQuery) والتقدير يتحسب في الخادم بنفس حساب المحاكي.
 * الأجوبة تتحفظ في المتصفّح (CALC_MEMORY): الرجوع للحاسبة بلا رابط يلقاها.
 */
export default function HouseCalc({
  path,
  simPath,
  initial,
  fresh,
  types,
  words,
  wilayas,
  methods,
  stages,
}: {
  path: string
  /** المحاكي الكامل (?kind=construction): presets وكلّ شيء */
  simPath: string
  initial: CalcState
  /** بلا أجوبة في الرابط: نرجّعو اللي في المتصفّح */
  fresh: boolean
  types: string[]
  words: CalcWords
  wilayas: Opt[]
  methods: Opt[]
  stages: Opt[]
}) {
  const router = useRouter()
  const [s, setS] = useState<CalcState>(initial)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!fresh) return
    const kept = readWizard<CalcState>(CALC_MEMORY)
    if (kept && typeof kept.type === 'string' && Number.isFinite(kept.area) && Number.isFinite(kept.floors)) {
      // «الحاسبة الذكية» تتسكّر ولّا تتحلّ بين زيارتين: اللي في المتصفّح ما يغلبش على الإعداد
      setS({ ...initial, ...kept, h: initial.h && kept.h ? { ...initial.h, ...kept.h } : initial.h })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرّة وحدة، كي تتحلّ
  }, [])

  const set = (patch: Partial<CalcState>) => setS((prev) => ({ ...prev, ...patch }))
  const setH = (patch: Partial<HasibaChoices & { wilaya: string }>) => setS((prev) => (prev.h ? { ...prev, h: { ...prev.h, ...patch } } : prev))
  const query = () => new URLSearchParams(calcQuery(s)).toString()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    writeWizard(CALC_MEMORY, s)
    setBusy(true)
    router.push(`${path}?${query()}`)
  }

  const typeOpts: WzOpt[] = (types.includes(s.type) ? types : [...types, s.type]).map((x) => ({ v: x, t: words.types[x] ?? x }))
  const floorCount = Math.min(FLOORS_MAX, Math.max(CALC_FLOORS, s.floors))
  const floorOpts: WzOpt[] = Array.from({ length: floorCount }, (_, i) => ({ v: String(i + 1), t: i === 0 ? words.ground : `+${i}` }))
  const h = s.h
  const opts = (list: readonly string[], names: Record<string, string>): WzOpt[] => list.map((x) => ({ v: x, t: names[x] ?? x }))

  return (
    <form className="hc-card" onSubmit={submit} aria-busy={busy}>
      <WzPills id="hc-type" name="type" label={words.typeQ} options={typeOpts} value={s.type} onPick={(x) => set({ type: x })} />
      <WzRange
        id="hc-area"
        name="area"
        label={words.area}
        min={CALC_AREA.min}
        max={CALC_AREA.max}
        step={CALC_AREA.step}
        value={s.area}
        unit={words.sqm}
        exact={words.areaExact}
        hardMin={AREA_MIN}
        hardMax={AREA_MAX}
        onChange={(x) => set({ area: x })}
      />
      <WzPills id="hc-floors" name="floors" label={words.floors} options={floorOpts} value={String(s.floors)} onPick={(x) => set({ floors: Number(x) })} />

      {more && (
        <div className="hc-more" id="hc-more">
          <p className="hc-more-t">{words.moreTitle}</p>
          <p className="wz-hint">{words.moreHint}</p>
          {h && (
            <>
              <WzSelect id="hc-wil" name={HASIBA_KEYS.wilaya} label={words.wilaya} value={h.wilaya} options={wilayas} placeholder={words.wilayaPick} onChange={(x) => setH({ wilaya: x })} />
              <WzCards id="hc-walls" name={HASIBA_KEYS.walls} label={words.walls} cols={2} options={opts(WALLS, words.wallsOpts)} value={h.walls} onPick={(x) => setH({ walls: x as typeof h.walls })} />
              <WzCards id="hc-fnd" name={HASIBA_KEYS.foundation} label={words.foundation} cols={2} options={opts(FOUNDATIONS, words.foundationOpts)} value={h.foundation} onPick={(x) => setH({ foundation: x as typeof h.foundation })} />
              <WzCards id="hc-san" name={HASIBA_KEYS.sanitary} label={words.sanitary} cols={2} options={opts(SANITARY, words.sanitaryOpts)} value={h.sanitary} onPick={(x) => setH({ sanitary: x as typeof h.sanitary })} />
              <WzToggles
                label={words.extras}
                sr={words.options}
                items={(['bpe', 'etanch', 'somfy', 'clim', 'solar'] as const).map((k) => ({ name: HASIBA_KEYS[k], t: words.toggles[k], on: h[k] }))}
                onToggle={(name, on) => {
                  const k = (['bpe', 'etanch', 'somfy', 'clim', 'solar'] as const).find((x) => HASIBA_KEYS[x] === name)
                  if (k) setH({ [k]: on } as Partial<HasibaChoices>)
                }}
              />
              <WzCards
                id="hc-std"
                name={HASIBA_KEYS.standing}
                label={words.standing}
                cols={3}
                options={opts(STANDINGS, words.standingOpts)}
                value={h.standing}
                onPick={(x) => setH({ standing: x as typeof h.standing, ...LEVEL_LINK[x as typeof h.standing] })}
              />
              <WzCards id="hc-sol" name={HASIBA_KEYS.flooring} label={words.flooring} cols={3} options={opts(FLOORINGS, words.flooringOpts)} value={h.flooring} onPick={(x) => setH({ flooring: x as typeof h.flooring })} />
              <WzCards id="hc-alu" name={HASIBA_KEYS.alu} label={words.alu} cols={3} options={opts(ALUS, words.aluOpts)} value={h.alu} onPick={(x) => setH({ alu: x as typeof h.alu })} />
              <WzCards id="hc-door" name={HASIBA_KEYS.door} label={words.door} cols={3} options={opts(DOORS, words.doorOpts)} value={h.door} onPick={(x) => setH({ door: x as typeof h.door })} />
            </>
          )}
          {methods.length > 0 && (
            <WzCards id="hc-method" name="method" label={words.method} cols={2} options={methods.map((m) => ({ v: m.code, t: m.name }))} value={s.method} onPick={(x) => set({ method: x })} />
          )}
          {stages.length > 1 && <WzCards id="hc-stage" name="stage" label={words.scope} cols={3} options={stages.map((x) => ({ v: x.code, t: x.name }))} value={s.stage} onPick={(x) => set({ stage: x })} />}
          <WzPills
            id="hc-start"
            name="debut"
            label={words.start}
            options={[...CALC_STARTS.map((x) => ({ v: x, t: words.starts[x] })), { v: '', t: words.starts.later }]}
            value={s.start}
            onPick={(x) => set({ start: x })}
          />
          <p className="wz-hint hc-sim">
            <a href={`${simPath}&${query()}&edit=1`}>{words.fullSim}</a>
          </p>
        </div>
      )}

      <div className="hc-acts">
        <button className="hc-quiet" type="button" aria-expanded={more} aria-controls="hc-more" onClick={() => setMore((x) => !x)}>
          {words.more}
        </button>
        <button className="hc-go" type="submit" disabled={busy}>
          <span>{words.calc}</span>
          <span className="hc-go-ic" aria-hidden="true">
            <ArrowSwap />
          </span>
        </button>
      </div>
    </form>
  )
}
