'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowSwap, PaneHead, PaneTitle, WzCards, WzPills, WzRange, WzSelect, WzToggles, WzTop, type WzOpt } from '@/components/ds/wizard/fields'
import { Ico } from '@/components/ds/parts'
import { amountWords } from '@/lib/amount-words'
import { formatNumber, formatPercent, isolateNumbers } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_KEYS, SANITARY, STANDINGS, TOGGLES, WALLS, computeHasiba, regionOf, type HasibaChoices, type HasibaParams } from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, type HousingType, type Stage } from '@/lib/simulator'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, clotureCost, type WorkKind } from '@/lib/work-kinds'

/**
 * «المعطيات» في المحاكي = simulateur.html + wizard.js متاع التصميم (07/12/2026، «use every design I made exactly»):
 * البطاقة البيضاء بمراحلها (`wz-sub`)، خطوة بخطوة بنفس الخانات، والتقدير الحيني الفحمي (`est`) جنبها، والشريط الصغير
 * (`est-mini`) على التليفون. نفس الحركة: الأرقام تعدّ لين توصل، الخطوة تدخل من جنبها، والمعطيات تتحفظ في المتصفّح
 * (sessionStorage) باش الرجوع ما يضيّعهاش.
 *
 * الحساب موش متاع التصميم (أرقامو أمثلة): «الحاسبة الذكية» (lib/hasiba.ts) بأسوام الإدارة وأداءها، نفس اللي يعاود يحسبو
 * الخادم في «شوف التقدير المفصّل» (?h_… في العنوان). السور: الطول × ثمن المتر من الإدارة. التهيئة: بلا رقم (كلفتها اختياراتو).
 * المحاكي القديم (الحاسبة مسكّرة): نفس البطاقة بخاناتو (النوع، المساحة، الطوابق، الطريقة، المرحلة، الخيارات) بلا رقم حيني.
 *
 * الخانات اللي في التصميم وما يحفظهاش الباكاند ما تبانش (السور: الولاية، العلو، المادّة، الباب؛ المحلّ: الحالة، المستوى، التكييف…).
 */

type HState = HasibaChoices & { type: HousingType; wilaya: string; area: number; floors: number; method: string; stage: Stage }
type BState = { type: HousingType; area: number; floors: number; method: string; stage: Stage; opts: Record<string, string> }

export type SimMethod = { code: string; name: string; summary: string; badge: string | null }
export type SimOption = { code: string; name: string; input: 'count' | 'check'; included: number; max: number }

export type SimWizardProps = {
  locale: Locale
  kind: WorkKind
  /** مسار المحاكي («/ar/simulateur») */
  path: string
  /** «مشروع آخر»: «ابدأ مشروعك» */
  startHref: string
  /** العنوان ما فيهوش معطيات (زائر جديد): نرجعو للي تحفظ في المتصفّح */
  fresh: boolean
  taxMode: 'ht' | 'ttc'
  vatRate: number
  /** الحاسبة الذكية (مفتوحة من الإدارة) */
  hasiba: { params: HasibaParams; governorates: { code: string; name: string }[]; initial: HState } | null
  /** المحاكي القديم (الحاسبة مسكّرة) */
  basic: { options: SimOption[]; initial: BState } | null
  methods: SimMethod[]
  stages: Stage[]
  cloture: { rate: number; initial: number } | null
  amenagement: { initial: { espace: string; surface: number } } | null
  text: {
    h: Dict['hasiba']
    sim: Pick<Dict['sim'], 'taxHt' | 'taxTtc' | 'vatRate' | 'floorGround' | 'floorPlus' | 'stages' | 'stage' | 'step4' | 'includedNote' | 'laborIncluded' | 'summaryTitle' | 'calculate'>
    types: Record<HousingType, string>
    wizard: Dict['journey']['wizard']
    otherProject: string
    sqm: string
    compare: string
    methodTitle: string
    spaces: Record<string, string>
    clotureNoRate: string
    amenagementNote: string
    perMl: string
    mlUnit: string
  }
}

/** نماذج ملفّ صاحب المشروع (Projets Types، «الحاسبة الذكية»)، بالحرف — والنوع كيما في التصميم (دار ولّا فيلا) */
const PRESETS: { id: 'eco80' | 'mod120' | 'villa180' | 'lux260'; set: Partial<HState> }[] = [
  { id: 'eco80', set: { type: 'maison', area: 80, floors: 1, walls: 'blocs', foundation: 'semelles', sanitary: 'std', standing: 'eco', flooring: 'gres60', bpe: true, etanch: true, somfy: false, clim: false, solar: false, alu: 'alu40', door: 'std' } },
  { id: 'mod120', set: { type: 'maison', area: 120, floors: 1, walls: 'blocs', foundation: 'semelles', sanitary: 'pro', standing: 'moyen', flooring: 'gres60', bpe: true, etanch: true, somfy: true, clim: true, solar: false, alu: 'alu67', door: 'massif' } },
  { id: 'villa180', set: { type: 'villa', area: 180, floors: 2, walls: 'blocs', foundation: 'semelles', sanitary: 'pro', standing: 'moyen', flooring: 'gres120', bpe: true, etanch: true, somfy: true, clim: true, solar: true, alu: 'alu67', door: 'massif' } },
  { id: 'lux260', set: { type: 'villa', area: 260, floors: 2, walls: 'briques', foundation: 'radier', sanitary: 'pro', standing: 'haut', flooring: 'marbre', bpe: true, etanch: true, somfy: true, clim: true, solar: true, alu: 'prestige', door: 'tunisien' } },
]
/** wizard.js (`link.level`): مستوى التشطيب يختار معاه الأرضيات والنوافذ والأبواب اللي تناسبو، وتنجم تبدّلهم تحت */
const LEVEL_LINK: Record<(typeof STANDINGS)[number], Partial<HState>> = {
  eco: { flooring: 'gres60', alu: 'alu40', door: 'std' },
  moyen: { flooring: 'gres60', alu: 'alu40', door: 'std' },
  haut: { flooring: 'marbre', alu: 'prestige', door: 'tunisien' },
}
const TOGGLE_ICONS: Record<(typeof TOGGLES)[number], string> = { bpe: 'structure', etanch: 'water', somfy: 'electric', clim: 'equipment', solar: 'bulb' }

const group = (n: number) => String(Math.trunc(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
/** المبلغ كيما التصميم: «179 294,118» */
const fmt = (n: number) => {
  const m = Math.round(Math.abs(n) * 1000)
  return `${n < 0 ? '-' : ''}${group(Math.floor(m / 1000))},${String(m % 1000).padStart(3, '0')}`
}

function Dt({ v, locale }: { v: number; locale: Locale }) {
  return (
    <>
      <bdi dir="ltr">{fmt(v)}</bdi> {locale === 'fr' ? 'DT' : 'د.ت'}
    </>
  )
}
const Words = ({ v, locale, dark = true }: { v: number; locale: Locale; dark?: boolean }) => (v > 0 ? <span className={`ds-words${dark ? ' ds-words--dark' : ''}`}>{amountWords(v, locale)}</span> : null)

function useStored<T>(key: string, fresh: boolean, apply: (saved: T) => void) {
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    if (!fresh) return
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) apply(JSON.parse(raw) as T)
    } catch {
      // المتصفّح الخاصّ: بلا ذاكرة، يخدم كيف ما هو
    }
  }, [key, fresh, apply])
}

export default function SimWizard(props: SimWizardProps) {
  const { locale, kind, path, startHref, fresh, taxMode, vatRate, hasiba, basic, methods, stages, cloture, amenagement, text } = props
  const { h, sim, wizard } = text
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const router = useRouter()
  const reduce = useRef(false)
  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  // ── الحالة
  const hDefaults = useMemo<HState | null>(() => (hasiba ? { ...hasiba.params.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: methods[0]?.code ?? '', stage: stages[stages.length - 1] } : null), [hasiba, methods, stages])
  const [hs, setHs] = useState<HState | null>(hasiba ? hasiba.initial : null)
  const [bs, setBs] = useState<BState | null>(basic ? basic.initial : null)
  const [len, setLen] = useState(cloture?.initial ?? 100)
  const [shop, setShop] = useState(amenagement?.initial ?? { espace: SPACE_KINDS[0] as string, surface: 100 })
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)
  const estRef = useRef<HTMLElement>(null)
  const KEY = `alb-sim-${kind}`

  // ── الخطوات (كيما KINDS في wizard.js)
  const steps: string[] =
    kind === 'construction' ? (hasiba ? [wizard.stepBase, wizard.stepStructure, wizard.stepEquip, wizard.stepFinish] : [wizard.stepBase, wizard.stepStructure, ...(basic && basic.options.length ? [sim.step4] : [])]) : kind === 'cloture' ? [L('القياس', 'Mesures')] : [wizard.stepSpace, wizard.stepSurface]
  const N = steps.length

  const applySaved = useMemo(
    () => (saved: { hs?: HState; bs?: BState; len?: number; shop?: { espace: string; surface: number }; step?: number }) => {
      if (saved.hs && hasiba) setHs({ ...hasiba.initial, ...saved.hs })
      if (saved.bs && basic) setBs({ ...basic.initial, ...saved.bs })
      if (typeof saved.len === 'number') setLen(saved.len)
      if (saved.shop) setShop(saved.shop)
      if (typeof saved.step === 'number' && saved.step >= 0 && saved.step < N) setStep(saved.step)
    },
    [hasiba, basic, N]
  )
  useStored(KEY, fresh, applySaved)
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ hs, bs, len, shop, step }))
    } catch {
      // بلا ذاكرة
    }
  }, [KEY, hs, bs, len, shop, step])

  // ── الحساب الحيني
  const floorsOf = (s: { type: HousingType; floors: number }) => (s.type === 'duplex' ? Math.max(2, s.floors) : s.floors)
  const r = useMemo(() => (hasiba && hs ? computeHasiba({ ...hs, floors: floorsOf(hs), area: Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) }, hasiba.params, vatRate) : null), [hasiba, hs, vatRate])
  const parts = hs ? (STAGE_PARTS[hs.stage] as readonly string[]) : []
  const pillars = r
    ? ([
        { key: 'p1', part: 'gros_oeuvre', name: h.pillars.p1.title, ht: r.ht.p1, ttc: r.ttc.p1 },
        { key: 'p2', part: 'second_oeuvre', name: h.pillars.p2.title, ht: r.ht.p2, ttc: r.ttc.p2 },
        { key: 'p3', part: 'finitions', name: h.pillars.p3.title, ht: r.ht.p3, ttc: r.ttc.p3 },
      ] as const)
    : []
  const mil = (n: number) => Math.round(n * 1000)
  const sumOf = (pick: 'ht' | 'ttc') => pillars.filter((p) => parts.includes(p.part)).reduce((acc, p) => acc + mil(p[pick]), 0) / 1000
  const main: 'ht' | 'ttc' = taxMode
  const other: 'ht' | 'ttc' = taxMode === 'ttc' ? 'ht' : 'ttc'
  const clotureTotal = cloture ? clotureCost(len, cloture.rate) : null
  const total = r ? sumOf(main) : (clotureTotal ?? 0)
  const totalOther = r ? sumOf(other) : clotureTotal !== null ? (taxMode === 'ttc' ? clotureTotal / (1 + vatRate / 100) : clotureTotal * (1 + vatRate / 100)) : 0
  const margin = hasiba ? Math.round((mil(total) * Math.round(hasiba.params.rangePercent * 100)) / 10000) / 1000 : 0
  const qty = hs ? Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) : len
  const unit = qty > 0 ? Math.round((total / qty) * 1000) / 1000 : 0
  const share = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
  const taxLabel = main === 'ttc' ? sim.taxTtc : sim.taxHt
  const otherLabel = other === 'ttc' ? sim.taxTtc : sim.taxHt
  const vat = `${formatPercent(vatRate)}`.replace(/[⁦⁩]/g, '')
  const hasNumber = !!r || clotureTotal !== null

  // ── العدّ لين يوصل الرقم (countTo في wizard.js)
  const [shown, setShown] = useState(total)
  const [pop, setPop] = useState(0)
  const shownRef = useRef(total)
  useEffect(() => {
    const from = shownRef.current
    const to = total
    if (reduce.current || Math.abs(from - to) < 0.001) {
      shownRef.current = to
      setShown(to)
      return
    }
    setPop((x) => x + 1)
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 700)
      const val = from + (to - from) * (1 - Math.pow(1 - p, 3))
      shownRef.current = val
      setShown(val)
      if (p < 1) raf = requestAnimationFrame(tick)
      else shownRef.current = to
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [total])
  const [live, setLive] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setLive(hasNumber ? `${L('التقدير', 'Estimation')} : ${fmt(total)} ${L('دينار', 'dinars')} ${taxLabel}` : ''), 900)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, hasNumber])

  // ── الشريط الصغير على التليفون: يبان حتّى توصل بطاقة التقدير
  const [mini, setMini] = useState(false)
  useEffect(() => {
    const est = estRef.current
    const wz = document.querySelector('.wz')
    if (!est || !wz || !('IntersectionObserver' in window)) return
    let estSeen = false
    let wzSeen = true
    const sync = () => setMini(wzSeen && !estSeen && window.innerWidth <= 1100)
    const a = new IntersectionObserver(([en]) => {
      estSeen = en.isIntersecting
      sync()
    }, { rootMargin: '0px 0px -30% 0px' })
    const b = new IntersectionObserver(([en]) => {
      wzSeen = en.isIntersecting
      sync()
    })
    a.observe(est)
    b.observe(wz)
    window.addEventListener('resize', sync)
    return () => {
      a.disconnect()
      b.disconnect()
      window.removeEventListener('resize', sync)
    }
  }, [])

  // ── التنقّل بين الخطوات
  const goStep = (i: number) => {
    if (i === step || i < 0 || i >= N) return
    setDir(i > step ? 1 : -1)
    setStep(i)
    const card = cardRef.current
    if (card) {
      const top = card.getBoundingClientRect().top
      if (top < 70) window.scrollTo({ top: window.scrollY + top - 100, behavior: reduce.current ? 'auto' : 'smooth' })
    }
  }

  // ── «شوف التقدير المفصّل»: نفس المعطيات في العنوان، والخادم يعاود يحسب (رقم من المتصفّح ما يتصدّقش)
  const query = (): URLSearchParams => {
    const q = new URLSearchParams({ kind })
    if (kind === 'construction' && hs) {
      q.set('type', hs.type)
      q.set('area', String(hs.area))
      q.set('floors', String(floorsOf(hs)))
      if (hs.method) q.set('method', hs.method)
      q.set('stage', hs.stage)
      q.set(HASIBA_KEYS.set, '1')
      if (hs.wilaya) q.set(HASIBA_KEYS.wilaya, hs.wilaya)
      q.set(HASIBA_KEYS.walls, hs.walls)
      q.set(HASIBA_KEYS.foundation, hs.foundation)
      q.set(HASIBA_KEYS.sanitary, hs.sanitary)
      q.set(HASIBA_KEYS.standing, hs.standing)
      q.set(HASIBA_KEYS.flooring, hs.flooring)
      q.set(HASIBA_KEYS.alu, hs.alu)
      q.set(HASIBA_KEYS.door, hs.door)
      for (const tg of TOGGLES) q.set(HASIBA_KEYS[tg], hs[tg] ? '1' : '0')
    } else if (kind === 'construction' && bs) {
      q.set('type', bs.type)
      q.set('area', String(bs.area))
      q.set('floors', String(floorsOf(bs)))
      if (bs.method) q.set('method', bs.method)
      q.set('stage', bs.stage)
      for (const [k, val] of Object.entries(bs.opts)) if (val) q.set(`opt_${k}`, val)
    } else if (kind === 'cloture') {
      q.set('ml', String(len))
    } else {
      q.set('espace', shop.espace)
      q.set('surface', String(shop.surface))
    }
    return q
  }
  const submit = () => router.push(`${path}?${query().toString()}#resultat`)
  const next = () => (step < N - 1 ? goStep(step + 1) : submit())
  const reset = () => {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      // بلا ذاكرة
    }
    if (hDefaults) setHs(hDefaults)
    if (basic) setBs({ ...basic.initial, type: 'maison', area: 120, floors: 1, opts: {} })
    setLen(100)
    setShop({ espace: SPACE_KINDS[0], surface: 100 })
    setDir(-1)
    setStep(0)
  }

  // ── الخانات
  const floorLabel = (n: number) => (n === 1 ? sim.floorGround : `${sim.floorPlus} ${n - 1}`)
  const floorOpts: WzOpt[] = Array.from({ length: FLOORS_MAX }, (_, i) => ({ v: String(i + 1), t: floorLabel(i + 1) }))
  const typeOpts: WzOpt[] = HOUSING_TYPES.map((x) => ({ v: x, t: text.types[x] }))
  const methodOpts: WzOpt[] = methods.map((m) => ({ v: m.code, t: m.name, s: m.summary || undefined, badge: m.badge ?? undefined }))
  const stageOpts: WzOpt[] = stages.map((x) => ({ v: x, t: sim.stages[x].name }))
  const amt = (n: number, on: boolean) =>
    on ? (
      <>
        <Dt v={n} locale={locale} />
        <small> · {taxLabel}</small>
      </>
    ) : (
      <small>{h.notIncluded}</small>
    )
  const hPillar = (i: 0 | 1 | 2) => {
    const p = pillars[i]
    return p ? amt(p[main], parts.includes(p.part)) : undefined
  }
  const setH = (patch: Partial<HState>) => setHs((prev) => (prev ? { ...prev, ...patch } : prev))
  const presetOn = (set: Partial<HState>) => !!hs && Object.entries(set).every(([k, val]) => (hs as Record<string, unknown>)[k] === val)

  const hPane = () => {
    if (!hs || !hasiba) return null
    const params = hasiba.params
    if (step === 0)
      return (
        <>
          <div className="wz-q">
            <div className="pres-head">
              <span className="wz-label">{h.presetsTitle}</span>
              <span>{isolateNumbers(h.pricesUpdated.replace('{year}', String(params.pricesYear)))}</span>
            </div>
            <div className="pres" role="group" aria-label={h.presetsTitle}>
              {PRESETS.map((p) => {
                const on = presetOn(p.set)
                return (
                  <button key={p.id} type="button" className={`pre${on ? ' is-on' : ''}`} data-preset={p.id} aria-pressed={on} onClick={() => setH(p.set)}>
                    <span className="pre-tag">{h.presets[p.id].tag}</span>
                    <span className="pre-m">
                      <bdi>{p.set.area}</bdi> <small>{text.sqm}</small>
                    </span>
                    <span className="pre-n">{h.presets[p.id].name}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <WzCards id="type" label={h.typeTitle} cols={3} options={typeOpts} value={hs.type} onPick={(x) => setH({ type: x as HousingType })} />
          <WzSelect id="wilaya" name={HASIBA_KEYS.wilaya} label={h.wilaya} value={hs.wilaya} options={hasiba.governorates} placeholder={h.wilayaPick} onChange={(x) => setH({ wilaya: x })} />
          {hs.wilaya && (
            <p className="side-info ds-wz-advice">
              <Ico id="bulb" className="ico" />
              <span>
                <b>{h.advice}</b>
                {locale === 'fr' ? regionOf(params, hs.wilaya).advice_fr : regionOf(params, hs.wilaya).advice_ar}
              </span>
            </p>
          )}
          <WzRange id="area" name="area" label={h.area} min={40} max={600} step={5} value={hs.area} unit={text.sqm} exact={h.areaExact} hardMin={AREA_MIN} hardMax={AREA_MAX} onChange={(x) => setH({ area: x })} />
          <WzPills id="floors" label={h.floors} options={floorOpts} value={String(floorsOf(hs))} onPick={(x) => setH({ floors: Number(x) })} />
        </>
      )
    if (step === 1)
      return (
        <>
          <PaneHead n={1} title={h.pillars.p1.title} amount={hPillar(0)} />
          <WzCards id="walls" name={HASIBA_KEYS.walls} label={h.walls} cols={2} options={WALLS.map((x) => ({ v: x, t: h.wallsOpts[x].name }))} value={hs.walls} onPick={(x) => setH({ walls: x as HState['walls'] })} />
          <WzCards id="found" name={HASIBA_KEYS.foundation} label={h.foundation} cols={2} options={FOUNDATIONS.map((x) => ({ v: x, t: h.foundationOpts[x].name }))} value={hs.foundation} onPick={(x) => setH({ foundation: x as HState['foundation'] })} />
          <WzToggles items={[{ name: HASIBA_KEYS.bpe, t: h.toggles.bpe.name, badge: h.bpe.tag, s: h.toggles.bpe.hint, ico: TOGGLE_ICONS.bpe, on: hs.bpe }]} onToggle={(_, on) => setH({ bpe: on })} sr={L('اختيارات', 'Options')} />
          {methodOpts.length > 0 && (
            <>
              <WzCards id="method" label={text.methodTitle} cols={2} options={methodOpts} value={hs.method} onPick={(x) => setH({ method: x })} />
              <p className="wz-hint ds-wz-link">
                <Link href={`/${locale}/methodes`}>{text.compare}</Link>
              </p>
            </>
          )}
        </>
      )
    if (step === 2)
      return (
        <>
          <PaneHead n={2} title={h.pillars.p2.title} amount={hPillar(1)} />
          <WzCards id="plumb" name={HASIBA_KEYS.sanitary} label={h.sanitary} cols={2} options={SANITARY.map((x) => ({ v: x, t: h.sanitaryOpts[x].name }))} value={hs.sanitary} onPick={(x) => setH({ sanitary: x as HState['sanitary'] })} />
          <WzToggles
            label={L('زيد على مشروعك', 'Ajoutez à votre projet')}
            items={(['etanch', 'somfy', 'clim', 'solar'] as const).map((k) => ({ name: HASIBA_KEYS[k], t: h.toggles[k].name, ico: TOGGLE_ICONS[k], on: hs[k] }))}
            onToggle={(name, on) => {
              const k = (['etanch', 'somfy', 'clim', 'solar'] as const).find((x) => HASIBA_KEYS[x] === name)
              if (k) setH({ [k]: on } as Partial<HState>)
            }}
          />
        </>
      )
    const floorPrice = (x: (typeof FLOORINGS)[number]) => isolateNumbers(`${params.floor[`${x}Min`]} – ${params.floor[`${x}Max`]} ${h.dtPerM2}`)
    return (
      <>
        <PaneHead n={3} title={h.pillars.p3.title} amount={hPillar(2)} />
        <WzCards
          id="level"
          name={HASIBA_KEYS.standing}
          label={h.standing}
          cols={3}
          hint={L('يختار معاه الأرضيات، النوافذ والأبواب اللي تناسبو، وتنجم تبدّلهم تحت.', 'Il choisit avec lui les sols, fenêtres et portes qui vont avec ; vous pouvez les changer plus bas.')}
          options={STANDINGS.map((x) => ({ v: x, t: h.standingOpts[x].name }))}
          value={hs.standing}
          onPick={(x) => setH({ standing: x as HState['standing'], ...LEVEL_LINK[x as HState['standing']] })}
        />
        <WzCards id="floor" name={HASIBA_KEYS.flooring} label={h.flooring} cols={3} options={FLOORINGS.map((x) => ({ v: x, t: h.flooringOpts[x], s: floorPrice(x) }))} value={hs.flooring} onPick={(x) => setH({ flooring: x as HState['flooring'] })} />
        <WzCards id="windows" name={HASIBA_KEYS.alu} label={h.alu} cols={3} options={ALUS.map((x) => ({ v: x, t: h.aluOpts[x] }))} value={hs.alu} onPick={(x) => setH({ alu: x as HState['alu'] })} />
        <WzCards id="doors" name={HASIBA_KEYS.door} label={h.door} cols={3} options={DOORS.map((x) => ({ v: x, t: h.doorOpts[x] }))} value={hs.door} onPick={(x) => setH({ door: x as HState['door'] })} />
        <WzCards id="reach" name="stage" label={h.scope} hint={h.scopeHint} cols={3} options={stageOpts} value={hs.stage} onPick={(x) => setH({ stage: x as Stage })} />
      </>
    )
  }

  const bPane = () => {
    if (!bs || !basic) return null
    const setB = (patch: Partial<BState>) => setBs((prev) => (prev ? { ...prev, ...patch } : prev))
    if (step === 0)
      return (
        <>
          <WzCards id="type" label={h.typeTitle} cols={3} options={typeOpts} value={bs.type} onPick={(x) => setB({ type: x as HousingType })} />
          <WzRange id="area" name="area" label={h.area} min={40} max={600} step={5} value={bs.area} unit={text.sqm} exact={h.areaExact} hardMin={AREA_MIN} hardMax={AREA_MAX} onChange={(x) => setB({ area: x })} />
          <WzPills id="floors" label={h.floors} options={floorOpts} value={String(floorsOf(bs))} onPick={(x) => setB({ floors: Number(x) })} />
        </>
      )
    if (step === 1)
      return (
        <>
          <PaneTitle title={wizard.stepStructure} lead={sim.laborIncluded} />
          {methodOpts.length > 0 && (
            <>
              <WzCards id="method" label={text.methodTitle} cols={2} options={methodOpts} value={bs.method} onPick={(x) => setB({ method: x })} />
              <p className="wz-hint ds-wz-link">
                <Link href={`/${locale}/methodes`}>{text.compare}</Link>
              </p>
            </>
          )}
          <WzCards id="reach" name="stage" label={sim.stage} cols={stageOpts.length > 2 ? 3 : 2} options={stages.map((x) => ({ v: x, t: sim.stages[x].name, s: sim.stages[x].hint }))} value={bs.stage} onPick={(x) => setB({ stage: x as Stage })} />
        </>
      )
    return (
      <>
        <PaneTitle title={sim.step4} />
        <WzToggles
          items={basic.options.filter((o) => o.input !== 'count').map((o) => ({ name: `opt_${o.code}`, t: o.name, on: !!bs.opts[o.code] }))}
          onToggle={(name, on) => setB({ opts: { ...bs.opts, [name.slice(4)]: on ? 'on' : '' } })}
          sr={sim.step4}
        />
        {basic.options
          .filter((o) => o.input === 'count')
          .map((o) => (
            <WzRange key={o.code} id={`opt-${o.code}`} label={o.name} min={0} max={Math.max(o.max, 1)} step={1} value={Number(bs.opts[o.code] ?? o.included)} unit="" exact={`${sim.includedNote} ${o.included}`} onChange={(x) => setB({ opts: { ...bs.opts, [o.code]: String(x) } })} />
          ))}
      </>
    )
  }

  const cPane = () => (
    <>
      <PaneTitle title={L('قياس السور', 'Mesures du mur')} lead={L('الطول الجملي للسور.', 'La longueur totale du mur.')} />
      <WzRange id="len" name="ml" label={L('طول السور', 'Longueur du mur')} min={10} max={500} step={5} value={len} unit={L('م', 'm')} exact={L('ولّا اكتب الطول بالضبط', 'ou tapez la longueur exacte')} hardMin={CLOTURE_LENGTH.min} hardMax={CLOTURE_LENGTH.max} onChange={setLen} />
    </>
  )

  const aPane = () =>
    step === 0 ? (
      <>
        <PaneTitle title={wizard.stepSpace} lead={L('كلّ نشاط عندو شبكاتو وتشطيباتو.', 'Chaque activité a ses réseaux et ses finitions.')} />
        <WzCards id="shop" name="espace" label={L('شنوّة باش يكون المحلّ؟', 'Que sera le local ?')} cols={3} options={SPACE_KINDS.map((x) => ({ v: x, t: text.spaces[x] }))} value={shop.espace} onPick={(x) => setShop((p) => ({ ...p, espace: x }))} />
      </>
    ) : (
      <>
        <PaneTitle title={wizard.stepSurface} lead={L('قدّاش مساحة المحلّ.', 'La surface du local.')} />
        <WzRange id="area" name="surface" label={L('مساحة المحلّ', 'Surface du local')} min={AMENAGEMENT_AREA.min} max={1000} step={5} value={shop.surface} unit={text.sqm} exact={h.areaExact} hardMin={AMENAGEMENT_AREA.min} hardMax={AMENAGEMENT_AREA.max} onChange={(x) => setShop((p) => ({ ...p, surface: x }))} />
      </>
    )

  const pane = kind === 'construction' ? (hasiba ? hPane() : bPane()) : kind === 'cloture' ? cPane() : aPane()
  const last = step === N - 1

  // ── التقدير الحيني (العمود الفحمي)
  const region = hasiba && hs ? regionOf(hasiba.params, hs.wilaya) : null
  const words = hasNumber ? amountWords(total, locale) : ''
  const q = r?.quantities
  const quantities: [string, number, string][] = q && hs
    ? [
        [h.q.concrete, q.concreteM3, h.units.m3],
        [h.q.steel, q.steelTons, h.units.tons],
        [h.q.cement, q.cementBags, h.units.bags],
        [hs.walls === 'blocs' ? h.q.blocs : h.q.briques, q.wallUnits, h.units.pieces],
        [h.q.tiles, q.tilesM2, h.units.m2],
        [h.q.cales, q.cales, h.units.pieces],
      ]
    : []

  return (
    <>
      <div className="wz-grid" data-grid="">
        <div className="wz-main">
          <div className="wz-view" data-view="data">
            <div className="wz-card" ref={cardRef}>
              <WzTop steps={steps} at={step} max={N - 1} onGo={goStep} label={L('مراحل المعطيات', 'Étapes des données')} />
              <form
                className="wz-form"
                data-form=""
                noValidate
                onSubmit={(e) => {
                  e.preventDefault()
                  next()
                }}
              >
                <div key={step} className={`wz-pane${dir ? ` is-enter${dir < 0 ? ' is-back' : ''}` : ''}`}>
                  {pane}
                </div>
              </form>
              <div className="wz-nav" data-nav="">
                {step === 0 ? (
                  <Link className="wz-back" href={startHref}>
                    <Ico id="arrow" className="i" />
                    {text.otherProject}
                  </Link>
                ) : (
                  <button className="wz-back" type="button" data-prev="" onClick={() => goStep(step - 1)}>
                    <Ico id="arrow" className="i" />
                    {wizard.back}
                  </button>
                )}
                <button className={`wz-next${last ? ' wz-next--dark' : ''}`} type="button" data-next="" onClick={next}>
                  {last ? (kind === 'construction' && hasiba ? h.see : sim.calculate) : wizard.next}
                  <ArrowSwap />
                </button>
              </div>
            </div>
          </div>
        </div>

        <aside className="est" id="est" aria-labelledby="est-title" ref={estRef}>
          <div className="est-head">
            <h2 className="est-live" id="est-title">
              <i aria-hidden="true" />
              {hasNumber ? h.live : sim.summaryTitle}
            </h2>
            {region && (
              <span className="est-region">
                <Ico id="pin" />
                <span data-e="region">{locale === 'fr' ? region.label_fr : region.label_ar}</span>
              </span>
            )}
          </div>
          {hasNumber ? (
            <>
              <p className="est-label">
                {h.total} · {taxLabel}
              </p>
              <p className={`est-total${pop ? ' is-pop' : ''}`} key={pop}>
                <bdi className="num" dir="ltr" data-e="total">
                  {fmt(shown)}
                </bdi>
                <small>{L('د.ت', 'DT')}</small>
              </p>
              <p className="est-words" data-e="words">
                {words}
              </p>
              <p className="est-unit" data-e="unit">
                <Dt v={unit} locale={locale} /> {kind === 'cloture' ? L('للمتر الطولي', 'le mètre linéaire') : h.perM2}
              </p>
              <Words v={unit} locale={locale} />
              <ul className="est-facts">
                <li>
                  <Ico id="finance" />
                  <span>
                    {otherLabel} ({sim.vatRate} <bdi dir="ltr">{vat}</bdi>):{' '}
                    <b data-e="ttc">
                      <Dt v={totalOther} locale={locale} />
                    </b>
                    <Words v={totalOther} locale={locale} />
                  </span>
                </li>
                {r && (
                  <>
                    <li>
                      <Ico id="prices" />
                      <span>
                        {h.range}: {h.between}{' '}
                        <b data-e="lo">
                          <Dt v={total - margin} locale={locale} />
                        </b>{' '}
                        {h.and}{' '}
                        <b data-e="hi">
                          <Dt v={total + margin} locale={locale} />
                        </b>
                        <Words v={total - margin} locale={locale} />
                        <Words v={total + margin} locale={locale} />
                      </span>
                    </li>
                    <li>
                      <Ico id="clock" />
                      <span>
                        {h.duration}:{' '}
                        <b data-e="dur">
                          <bdi dir="ltr">
                            {r.months.min} – {r.months.max}
                          </bdi>{' '}
                          {h.months}
                        </b>
                      </span>
                    </li>
                  </>
                )}
              </ul>
              {r && (
                <div className="est-mix">
                  <div className="est-bar" data-e="bar" aria-hidden="true">
                    {pillars.map((p, i) => (
                      <span key={p.key} className={`c-${i + 1}`} style={{ flexGrow: parts.includes(p.part) ? Math.max(0.0001, p[main]) : 0 }} />
                    ))}
                  </div>
                  <ul className="est-lots" data-e="lots">
                    {pillars.map((p, i) => {
                      const on = parts.includes(p.part)
                      return (
                        <li key={p.key}>
                          <i className={`c-${i + 1}`} aria-hidden="true" />
                          <span>
                            {p.name}{' '}
                            {on && (
                              <em>
                                (<bdi dir="ltr">{share(p[main])} %</bdi>)
                              </em>
                            )}
                          </span>
                          <b>{on ? <Dt v={p[main]} locale={locale} /> : h.notIncluded}</b>
                          {on && <Words v={p[main]} locale={locale} />}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              {quantities.length > 0 && (
                <details className="est-qty">
                  <summary>
                    {h.quantities}
                    <Ico id="chev" className="i" />
                  </summary>
                  <ul data-e="qty">
                    {quantities.map(([label, n, u]) => (
                      <li key={label}>
                        {label}
                        <b>
                          <bdi>
                            ≈ {formatNumber(n, Number.isInteger(n) ? 0 : 1)} {u}
                          </bdi>
                        </b>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          ) : (
            // المحلّ (بلا رقم)، السور بلا ثمن منشور، والمحاكي القديم: ملخّص المعطيات والملاحظة، والرقم في الشاشة الجاية
            <>
              <ul className="est-facts">
                {kind === 'construction' && bs && (
                  <>
                    <li>
                      <Ico id="house" />
                      <span>
                        {text.types[bs.type]} · <bdi dir="ltr">{bs.area}</bdi> {text.sqm} · {floorLabel(floorsOf(bs))}
                      </span>
                    </li>
                    {bs.method && (
                      <li>
                        <Ico id="methods" />
                        <span>{methods.find((m) => m.code === bs.method)?.name}</span>
                      </li>
                    )}
                    <li>
                      <Ico id="stages" />
                      <span>{sim.stages[bs.stage].name}</span>
                    </li>
                  </>
                )}
                {kind === 'cloture' && (
                  <li>
                    <Ico id="wall" />
                    <span>
                      <bdi dir="ltr">{len}</bdi> {text.mlUnit}
                    </span>
                  </li>
                )}
                {kind === 'amenagement' && (
                  <li>
                    <Ico id="shop" />
                    <span>
                      {text.spaces[shop.espace]} · <bdi dir="ltr">{shop.surface}</bdi> {text.sqm}
                    </span>
                  </li>
                )}
              </ul>
              {kind !== 'construction' && <p className="est-words">{kind === 'cloture' ? text.clotureNoRate : text.amenagementNote}</p>}
            </>
          )}
          <button className="est-cta" type="button" data-go="estimate" onClick={submit}>
            {kind === 'construction' && hasiba ? h.see : sim.calculate}
            <ArrowSwap />
          </button>
          <p className="est-note">
            {L('تقدير تقريبي حسب أسعار السوق في تونس، يتثبّت بعد الدراسة.', 'Estimation approximative aux prix du marché tunisien, confirmée après étude.')}{' '}
            <button className="wz-reset" type="button" data-reset="" onClick={reset}>
              {L('عاود من الأوّل', 'Recommencer')}
            </button>
          </p>
          <p className="sr-only" aria-live="polite" data-e="live">
            {live}
          </p>
        </aside>
      </div>

      {/* التليفون: المجموع يقعد قدّامك حتّى توصل بطاقة التقدير */}
      {hasNumber && (
        <div className={`est-mini${mini ? ' is-on' : ''}`} aria-hidden={!mini}>
          <span className="est-mini-t">
            <small>
              {h.live} · {taxLabel}
            </small>
            <b>
              <bdi dir="ltr" data-e="mini">
                {fmt(shown)}
              </bdi>{' '}
              {L('د.ت', 'DT')}
            </b>
          </span>
          <a href="#est" tabIndex={mini ? 0 : -1}>
            {L('التفاصيل', 'Détails')}
          </a>
        </div>
      )}
    </>
  )
}
