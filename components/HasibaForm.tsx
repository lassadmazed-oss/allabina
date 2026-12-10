'use client'

import { useMemo, useRef, useState } from 'react'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import '@/styles/v4/sim-legacy.css'
import { formatMoney, formatNumber, formatPercent, formatQuantity, isolateNumbers } from '@/lib/format'
import {
  ALUS,
  DOORS,
  FLOORINGS,
  FOUNDATIONS,
  HASIBA_KEYS,
  SANITARY,
  STANDINGS,
  WALLS,
  computeHasiba,
  regionOf,
  type HasibaChoices,
  type HasibaParams,
} from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, STAGE_PARTS, type HousingType, type Stage } from '@/lib/simulator'

type State = HasibaChoices & { wilaya: string; type: HousingType; area: number; floors: number; method: string; stage: Stage }

/** نماذج ملفّ صاحب المشروع (Projets Types)، بالحرف: المساحة، الطوابق والاختيارات */
const PRESETS: Record<'eco80' | 'mod120' | 'villa180' | 'lux260', Partial<State>> = {
  eco80: { area: 80, floors: 1, walls: 'blocs', foundation: 'semelles', sanitary: 'std', standing: 'eco', flooring: 'gres60', bpe: true, etanch: true, somfy: false, clim: false, solar: false, alu: 'alu40', door: 'std' },
  mod120: { area: 120, floors: 1, walls: 'blocs', foundation: 'semelles', sanitary: 'pro', standing: 'moyen', flooring: 'gres60', bpe: true, etanch: true, somfy: true, clim: true, solar: false, alu: 'alu67', door: 'massif' },
  villa180: { area: 180, floors: 2, walls: 'blocs', foundation: 'semelles', sanitary: 'pro', standing: 'moyen', flooring: 'gres120', bpe: true, etanch: true, somfy: true, clim: true, solar: true, alu: 'alu67', door: 'massif' },
  lux260: { area: 260, floors: 2, walls: 'briques', foundation: 'radier', sanitary: 'pro', standing: 'haut', flooring: 'marbre', bpe: true, etanch: true, somfy: true, clim: true, solar: true, alu: 'prestige', door: 'tunisien' },
}
const PRESET_KEYS = Object.keys(PRESETS) as (keyof typeof PRESETS)[]
const SLIDE = { min: 60, max: 450, step: 5 }
const TYPE_ICONS: Record<HousingType, IconName> = { maison: 'home', villa: 'tree', duplex: 'layers', appartement: 'building', autre: 'more' }

export type HasibaFormText = {
  h: Dict['hasiba']
  types: Record<HousingType, string>
  stages: Record<Stage, { name: string; hint: string }>
  wizard: Dict['journey']['wizard']
  squareMeters: string
  floorGround: string
  floorPlus: string
  taxHt: string
  taxTtc: string
  vatRate: string
  methodTitle: string
  sameCost: string
  faster: string
}

function Tick({ square = false }: { square?: boolean }) {
  return (
    <span className={`sim-tick ${square ? 'sim-tick-square' : ''}`} aria-hidden="true">
      <Icon name="check" className="size-3.5" />
    </span>
  )
}

/**
 * «الحاسبة الذكية» — مقسّمة إلى 4 خطوات مركّزة (المشروع ← الهيكل ← التجهيز ← التشطيب) بدل نموذج طويل واحد،
 * مع تقدير حيّ يتحدّث مع كلّ ضغطة وإبقاء كلّ الحقول داخل GET form.
 */
export default function HasibaForm({
  locale,
  action,
  params,
  vatRate,
  taxMode,
  initial,
  governorates,
  methods,
  stages,
  text,
}: {
  locale: Locale
  action: string
  params: HasibaParams
  vatRate: number
  taxMode: 'ht' | 'ttc'
  initial: State
  governorates: { code: string; name: string }[]
  methods: { code: string; name: string; summary: string; badge: 'same' | 'same_faster' | null; cheaper: string | null }[]
  stages: Stage[]
  text: HasibaFormText
}) {
  const { h, wizard } = text
  const [s, setS] = useState<State>(initial)
  const [areaText, setAreaText] = useState(String(initial.area))
  const [preset, setPreset] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const topRef = useRef<HTMLDivElement>(null)

  const stepTabs = [
    { id: 'base', label: wizard.stepBase },
    { id: 'p1', label: wizard.stepStructure },
    { id: 'p2', label: wizard.stepEquip },
    { id: 'p3', label: wizard.stepFinish },
  ] as const

  const goTo = (next: number) => {
    const clamped = Math.max(0, Math.min(stepTabs.length - 1, next))
    setStep(clamped)
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' })
  }

  const set = (patch: Partial<State>) => {
    setPreset(null)
    setS((prev) => ({ ...prev, ...patch }))
  }
  const applyPreset = (key: keyof typeof PRESETS) => {
    const p = PRESETS[key]
    setS((prev) => ({ ...prev, ...p, type: prev.type === 'appartement' || prev.type === 'autre' ? 'maison' : prev.type }))
    setAreaText(String(p.area))
    setPreset(key)
  }

  const floors = s.type === 'duplex' ? Math.max(2, s.floors) : s.floors
  const areaOk = s.area >= AREA_MIN && s.area <= AREA_MAX
  const r = useMemo(() => computeHasiba({ ...s, floors, area: areaOk ? s.area : AREA_MIN }, params, vatRate), [s, floors, areaOk, params, vatRate])
  const region = regionOf(params, s.wilaya)
  const shown = taxMode === 'ttc' ? r.ttc : r.ht
  const other = taxMode === 'ttc' ? r.ht : r.ttc
  const parts = STAGE_PARTS[s.stage] as readonly string[]
  const pillars = [
    { key: 'p1', part: 'gros_oeuvre', amount: shown.p1, otherAmount: other.p1 },
    { key: 'p2', part: 'second_oeuvre', amount: shown.p2, otherAmount: other.p2 },
    { key: 'p3', part: 'finitions', amount: shown.p3, otherAmount: other.p3 },
  ] as const
  const mil = (n: number) => Math.round(n * 1000)
  const sum = (key: 'amount' | 'otherAmount') => pillars.filter((p) => parts.includes(p.part)).reduce((acc, p) => acc + mil(p[key]), 0) / 1000
  const total = sum('amount')
  const totalOther = sum('otherAmount')
  const marginMil = Math.round((mil(total) * Math.round(params.rangePercent * 100)) / 10000)
  const low = (mil(total) - marginMil) / 1000
  const high = (mil(total) + marginMil) / 1000
  const perM2 = areaOk ? Math.round((total / s.area) * 1000) / 1000 : 0
  const share = (amount: number) => (total > 0 ? (amount / total) * 100 : 0)
  const taxLabel = taxMode === 'ttc' ? text.taxTtc : text.taxHt
  const otherLabel = taxMode === 'ttc' ? text.taxHt : text.taxTtc
  const floorLabel = (n: number) => (n === 1 ? text.floorGround : `${text.floorPlus} ${n - 1}`)

  const radio = <T extends string>(name: string, value: T, current: T, onPick: () => void, body: React.ReactNode, cls = 'sim-choice sim-choice-card') => (
    <label key={value} className={`${cls}${current === value ? ' sim-choice-on' : ''}`}>
      <input type="radio" name={name} value={value} checked={current === value} onChange={onPick} className="sr-only" />
      {body}
      <Tick />
    </label>
  )
  const toggle = (key: 'bpe' | 'etanch' | 'somfy' | 'clim' | 'solar', icon: IconName, tag?: string) => (
    <label key={key} className={`sim-choice sim-choice-card${s[key] ? ' sim-choice-on' : ''}`}>
      <input type="checkbox" name={HASIBA_KEYS[key]} value="1" checked={s[key]} onChange={(e) => set({ [key]: e.target.checked } as Partial<State>)} className="sr-only" />
      <Icon name={icon} className="sim-choice-icon size-5 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block">
          {h.toggles[key].name}
          {tag && <span className="ms-2 rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-bold text-ink">{tag}</span>}
        </span>
      </span>
      <Tick square />
    </label>
  )
  const floorPrice = (x: (typeof FLOORINGS)[number]) =>
    `${isolateNumbers(`${formatQuantity(params.floor[`${x}Min`])} – ${formatQuantity(params.floor[`${x}Max`])}`)} ${h.dtPerM2}`
  const named = (name: string, sub?: string) => (
    <span className="min-w-0 flex-1">
      <span className="block">{name}</span>
      {sub && <span className="mt-0.5 block text-xs font-normal text-muted">{sub}</span>}
    </span>
  )
  const pillarHead = (n: 1 | 2 | 3, key: 'p1' | 'p2' | 'p3') => {
    const p = pillars[n - 1]
    const on = parts.includes(p.part)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="display flex items-center gap-2.5 text-lg font-extrabold text-ink">
          <span className="sim-step-num num">{String(n + 1).padStart(2, '0')}</span>
          <span>{h.pillars[key].title}</span>
        </h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${on ? 'bg-gold-soft text-ink' : 'bg-surface-2 text-muted'}`}>
          {on ? <span className="num">{formatMoney(p.amount, locale)}</span> : h.notIncluded}
        </span>
      </div>
    )
  }

  const pct = Math.round(((step + 1) / stepTabs.length) * 100)

  return (
    <form method="get" action={action} id="sim-form-el" className="grid gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
      <input type="hidden" name="kind" value="construction" />
      <input type="hidden" name={HASIBA_KEYS.set} value="1" />

      <div ref={topRef} className="grid gap-4 lg:col-span-7">
        {/* شريط التقدير المصغّر على الهاتف باش المستخدم يشوف الرقم يتبدّل في كلّ خطوة */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-white lg:hidden">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-white/70">
              {h.total} · {taxLabel}
            </p>
            <p className="display num truncate text-xl font-extrabold text-gold-light">{formatMoney(total, locale)}</p>
          </div>
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white/90">
            <span className="num">{formatQuantity(s.area)}</span> {text.squareMeters}
          </span>
        </div>

        {/* غلاف المعالج ذو 4 خطوات */}
        <div className="wiz-shell rounded-3xl border border-line bg-surface p-4 shadow-[var(--shadow-sm)] sm:p-6">
          {/* شريط التنقّل بين الخطوات */}
          <div className="mb-5">
            <div className="flex items-center justify-between gap-2">
              <ol className="flex flex-wrap items-center gap-1.5">
                {stepTabs.map((tab, i) => {
                  const done = i < step
                  const active = i === step
                  return (
                    <li key={tab.id}>
                      <button
                        type="button"
                        onClick={() => goTo(i)}
                        aria-current={active ? 'step' : undefined}
                        className={`wiz-pill ${active ? 'wiz-pill-on' : done ? 'wiz-pill-done' : ''}`}
                      >
                        <span className="wiz-pill-dot num">
                          {done ? <Icon name="check" className="size-3" /> : formatQuantity(i + 1)}
                        </span>
                        <span className={active ? 'inline' : 'hidden sm:inline'}>{tab.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
              <span className="num shrink-0 text-xs font-bold text-muted" dir="ltr">
                {step + 1} / {stepTabs.length}
              </span>
            </div>
            <div className="wiz-track mt-3" aria-hidden="true">
              <div className="wiz-bar" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* ── الخطوة 1: الأساس (أمثلة سريعة + النوع + الولاية + المساحة + الطوابق) ── */}
          <div hidden={step !== 0} className={step === 0 ? 'wiz-pane grid gap-5' : undefined}>
            <div id="sim-presets" className="grid gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-muted">{h.presetsTitle}</p>
                <span id="sim-prices-year" className="rounded-full border border-line bg-ground px-2.5 py-0.5 text-[11px] font-semibold text-ink-soft">
                  {isolateNumbers(h.pricesUpdated.replace('{year}', String(params.pricesYear)))}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PRESET_KEYS.map((key) => (
                  <button key={key} id={`preset-${key}`} type="button" onClick={() => applyPreset(key)} aria-pressed={preset === key} className="sim-example text-start" aria-current={preset === key ? 'true' : undefined}>
                    <span className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-muted">{h.presets[key].tag}</span>
                      <span className="sim-example-area">
                        <span className="num">{formatQuantity(PRESETS[key].area ?? 0)}</span> {text.squareMeters}
                      </span>
                    </span>
                    <span className="mt-1.5 block text-sm font-bold text-ink">{h.presets[key].name}</span>
                  </button>
                ))}
              </div>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.typeTitle}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(Object.keys(text.types) as HousingType[]).map((x) =>
                  radio('type', x, s.type, () => set({ type: x }), (
                    <>
                      <Icon name={TYPE_ICONS[x]} className="sim-choice-icon size-5" />
                      <span>{text.types[x]}</span>
                    </>
                  ), 'sim-choice sim-choice-tile')
                )}
              </div>
            </fieldset>

            <div>
              <label htmlFor="h-wil" className="mb-1.5 block text-sm font-bold text-ink">
                {h.wilaya}
              </label>
              <select id="h-wil" name={HASIBA_KEYS.wilaya} value={s.wilaya} onChange={(e) => set({ wilaya: e.target.value })} className="ui-input">
                <option value="">{h.wilayaPick}</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.name}
                  </option>
                ))}
              </select>
              {s.wilaya && (
                <p id="h-advice" className="mt-2 flex items-start gap-2 rounded-xl bg-gold-soft px-3 py-2 text-xs leading-5 text-ink">
                  <Icon name="bulb" className="mt-0.5 size-4 shrink-0" />
                  <span>{locale === 'fr' ? region.advice_fr : region.advice_ar}</span>
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-ground p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="h-area" className="text-sm font-bold text-ink">
                  {h.area}
                </label>
                <span className="rounded-full bg-ink px-3 py-1 text-base font-extrabold text-gold-light">
                  <span className="num">{formatQuantity(s.area)}</span> {text.squareMeters}
                </span>
              </div>
              <input
                type="range"
                min={SLIDE.min}
                max={SLIDE.max}
                step={SLIDE.step}
                value={Math.min(Math.max(s.area, SLIDE.min), SLIDE.max)}
                onChange={(e) => {
                  set({ area: Number(e.target.value) })
                  setAreaText(e.target.value)
                }}
                aria-label={h.area}
                className="w-full accent-[var(--color-ink)]"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-xs text-muted">{h.areaExact}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    id="h-area"
                    name="area"
                    type="number"
                    dir="ltr"
                    inputMode="decimal"
                    min={AREA_MIN}
                    max={AREA_MAX}
                    step="any"
                    required
                    value={areaText}
                    onChange={(e) => {
                      setAreaText(e.target.value)
                      const n = Number(e.target.value.replace(',', '.'))
                      if (Number.isFinite(n) && n > 0) set({ area: n })
                    }}
                    className="ui-input num w-24 py-1.5"
                  />
                  <span className="text-xs font-semibold text-muted">{text.squareMeters}</span>
                </div>
              </div>
            </div>

            <fieldset id="sim-floors">
              <legend className="mb-2 text-sm font-bold text-ink">{h.floors}</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) =>
                  radio('floors', String(n), String(s.floors), () => set({ floors: n }), <span className="num">{floorLabel(n)}</span>, `sim-choice sim-choice-chip ${n === 1 ? 'col-span-2 sm:col-span-1' : ''}`)
                )}
              </div>
            </fieldset>
          </div>

          {/* ── الخطوة 2: الهيكل وطريقة البناء ── */}
          <section id="pillar-p1" hidden={step !== 1} className={step === 1 ? 'wiz-pane grid gap-5' : undefined}>
            {pillarHead(1, 'p1')}
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.walls}</legend>
              <div className="grid gap-2 sm:grid-cols-2">{WALLS.map((x) => radio(HASIBA_KEYS.walls, x, s.walls, () => set({ walls: x }), named(h.wallsOpts[x].name)))}</div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.foundation}</legend>
              <div className="grid gap-2 sm:grid-cols-2">{FOUNDATIONS.map((x) => radio(HASIBA_KEYS.foundation, x, s.foundation, () => set({ foundation: x }), named(h.foundationOpts[x].name)))}</div>
            </fieldset>
            {toggle('bpe', 'mixer', h.bpe.tag)}
            {methods.length > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm font-bold text-ink">{text.methodTitle}</legend>
                <div id="sim-methods" className="grid gap-2 sm:grid-cols-2">
                  {methods.map((x) =>
                    radio('method', x.code, s.method, () => set({ method: x.code }), (
                      <span className="min-w-0 flex-1">
                        <span className="block">{x.name}</span>
                        {x.cheaper ? (
                          <span className="mt-1 inline-block rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-bold text-ink">{x.cheaper}</span>
                        ) : (
                          x.badge && (
                            <span className="mt-1 inline-block rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-bold text-ink">
                              {text.sameCost}
                              {x.badge === 'same_faster' && ` · ${text.faster}`}
                            </span>
                          )
                        )}
                      </span>
                    ))
                  )}
                </div>
              </fieldset>
            )}
          </section>

          {/* ── الخطوة 3: التجهيز والشبكات ── */}
          <section id="pillar-p2" hidden={step !== 2} className={step === 2 ? 'wiz-pane grid gap-5' : undefined}>
            {pillarHead(2, 'p2')}
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.sanitary}</legend>
              <div className="grid gap-2 sm:grid-cols-2">{SANITARY.map((x) => radio(HASIBA_KEYS.sanitary, x, s.sanitary, () => set({ sanitary: x }), named(h.sanitaryOpts[x].name)))}</div>
            </fieldset>
            <div className="grid gap-2 sm:grid-cols-2">
              {toggle('etanch', 'roof')}
              {toggle('somfy', 'bulb')}
              {toggle('clim', 'snow')}
              {toggle('solar', 'sun')}
            </div>
          </section>

          {/* ── الخطوة 4: التشطيب والمرحلة ── */}
          <section id="pillar-p3" hidden={step !== 3} className={step === 3 ? 'wiz-pane grid gap-5' : undefined}>
            {pillarHead(3, 'p3')}
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.standing}</legend>
              <div className="grid gap-2 sm:grid-cols-3">{STANDINGS.map((x) => radio(HASIBA_KEYS.standing, x, s.standing, () => set({ standing: x }), named(h.standingOpts[x].name)))}</div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.flooring}</legend>
              <div className="grid gap-2 sm:grid-cols-3">{FLOORINGS.map((x) => radio(HASIBA_KEYS.flooring, x, s.flooring, () => set({ flooring: x }), named(h.flooringOpts[x], floorPrice(x))))}</div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.alu}</legend>
              <div className="grid gap-2 sm:grid-cols-3">{ALUS.map((x) => radio(HASIBA_KEYS.alu, x, s.alu, () => set({ alu: x }), named(h.aluOpts[x])))}</div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.door}</legend>
              <div className="grid gap-2 sm:grid-cols-3">{DOORS.map((x) => radio(HASIBA_KEYS.door, x, s.door, () => set({ door: x }), named(h.doorOpts[x])))}</div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold text-ink">{h.scope}</legend>
              <div className="grid gap-2 sm:grid-cols-3">{stages.map((x) => radio('stage', x, s.stage, () => set({ stage: x }), named(text.stages[x].name)))}</div>
            </fieldset>
          </section>

          {/* أزرار السابق / التالي */}
          <div className="mt-6 flex items-center justify-between gap-2.5 border-t border-line pt-4">
            {step > 0 ? (
              <button type="button" onClick={() => goTo(step - 1)} className={`${btnGhost} min-h-12 gap-1.5 px-4`}>
                <Icon name="back" className="size-4 rtl:-scale-x-100" />
                {wizard.back}
              </button>
            ) : (
              <span />
            )}
            {step < stepTabs.length - 1 ? (
              <button
                key="hasiba-next"
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  goTo(step + 1)
                }}
                className={`${btnPrimary} min-h-12 gap-1.5 px-6`}
              >
                {wizard.next}
                <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
              </button>
            ) : (
              <button key="hasiba-submit" type="submit" disabled={!areaOk} className={`${btnGold} min-h-12 gap-1.5 px-6 text-base disabled:opacity-60`}>
                {h.see}
                <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── التقدير الحيني: فحمي، لاصق جنب الخطوات على الحاسوب ── */}
      <aside id="sim-summary" className="sim-dark rounded-3xl p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="sim-dark-eyebrow">{h.live}</p>
          <span id="h-region" className="sim-dark-badge">
            {locale === 'fr' ? region.label_fr : region.label_ar}
          </span>
        </div>
        <p className="mt-4 text-xs font-semibold text-muted">
          {h.total} · {taxLabel}
        </p>
        <p id="h-total" className="display mt-1 text-3xl font-extrabold sm:text-4xl">
          <span className="num">{formatMoney(total, locale)}</span>
        </p>
        <AmountWords amount={total} locale={locale} className="mt-1 text-sm" />
        <p className="mt-2 text-xs text-muted">
          <span className="num font-semibold text-ink">{formatMoney(perM2, locale)}</span> {h.perM2}
        </p>
        <div className="sim-dark-box mt-3 grid gap-1 rounded-xl px-3 py-2 text-xs">
          <p>
            {otherLabel} ({text.vatRate} <span className="num">{formatPercent(vatRate)}</span>): <span id="h-total-other" className="num font-bold text-ink">{formatMoney(totalOther, locale)}</span>
          </p>
          <p className="mt-1">
            {h.range}: {h.between} <span className="num font-bold text-ink">{formatMoney(low, locale)}</span> {h.and} <span className="num font-bold text-ink">{formatMoney(high, locale)}</span>
          </p>
          <p className="mt-1">
            {h.duration}:{' '}
            <span className="font-bold text-ink">
              <span dir="ltr" className="num">
                {r.months.min} – {r.months.max}
              </span>{' '}
              {h.months}
            </span>
          </p>
        </div>

        <div id="sim-split" className="mt-5">
          <div className="sim-split-bar" aria-hidden="true">
            {pillars
              .filter((p) => parts.includes(p.part))
              .map((p) => (
                <span key={p.key} className={`sim-part-${p.part}`} style={{ width: `${share(p.amount)}%` }} />
              ))}
          </div>
          <ul className="mt-3 grid gap-2 text-sm">
            {pillars.map((p) => {
              const on = parts.includes(p.part)
              return (
                <li key={p.key} id={`h-${p.key}`} className={on ? '' : 'opacity-50'}>
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <span className={`sim-swatch sim-part-${p.part}`} aria-hidden="true" />
                      {h.pillars[p.key].title}
                      {on && <span className="num text-xs text-muted">({formatPercent(Math.round(share(p.amount)))})</span>}
                    </span>
                    <span className="num font-bold">{on ? formatMoney(p.amount, locale) : h.notIncluded}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <details id="h-quantities" className="sim-dark-box mt-4 rounded-xl px-3 py-2">
          <summary className="cursor-pointer text-xs font-bold">{h.quantities}</summary>
          <dl className="mt-2 grid gap-1 text-xs">
            {(
              [
                [h.q.cement, r.quantities.cementBags, h.units.bags],
                [h.q.steel, r.quantities.steelTons, h.units.tons],
                [h.q.concrete, r.quantities.concreteM3, h.units.m3],
                [s.walls === 'blocs' ? h.q.blocs : h.q.briques, r.quantities.wallUnits, h.units.pieces],
                [h.q.tiles, r.quantities.tilesM2, h.units.m2],
                [h.q.cales, r.quantities.cales, h.units.pieces],
              ] as const
            ).map(([label, value, unit]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt>{label}</dt>
                <dd className="font-bold text-ink">
                  <span className="num">{formatNumber(value, Number.isInteger(value) ? 0 : 1)}</span> {unit}
                </dd>
              </div>
            ))}
          </dl>
        </details>

        <button id="h-see" type="submit" disabled={!areaOk} className={`${btnGold} mt-5 min-h-13 w-full gap-2 text-base disabled:opacity-60`}>
          {h.see}
          <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
        </button>
      </aside>
    </form>
  )
}
