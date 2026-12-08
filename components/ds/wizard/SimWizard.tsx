'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowSwap } from '@/components/ds/wizard/fields'
import { Choices, NumberQ, PickList, StepBar, type SxOpt } from '@/components/ds/wizard/SimParts'
import { Ic3d, Ico } from '@/components/ds/light'
import { Dt, Words as BaseWords, fmt } from '@/components/ds/wizard/money'
import { amountWords } from '@/lib/amount-words'
import { LEVEL_LINK } from '@/lib/ds/house-calc'
import { forgetWizard, readWizard, writeWizard } from '@/lib/ds/wizard-memory'
import { formatNumber, formatPercent, formatQuantity, isolateNumbers } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_KEYS, SANITARY, STANDINGS, TOGGLES, WALLS, computeHasiba, regionOf, type HasibaChoices, type HasibaParams } from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { simStepsText } from '@/lib/i18n/v4/sim-steps'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, type HousingType, type Stage } from '@/lib/simulator'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, clotureCost, type WorkKind } from '@/lib/work-kinds'

/**
 * «المعطيات» في المحاكي، سؤال بسؤال (owner 08/12/2026، بعد ما حلّ الحاسبة الصغيرة: «I like the simple look, how it's stepped
 * in multiple steps, but where are all the rest of the questions, and where is the simulator on the side»):
 *
 *   · كلّ سؤال متاع المحاكي في شاشة وحدو (زوز كي يمشيو مع بعضهم: الحيوط والأساسات)، ببطاقات كبار تتضغط، والمراحل فوق
 *     (المشروع · الهيكل · التجهيز · التشطيب) تتعبّى سؤال بسؤال، و«التالي» / «رجوع». حتّى سؤال ما طاح.
 *   · يبدا من الصفر: لا 120 م² ولا جواب مختار قبل ما يختار هو. التقدير 0 د.ت حتّى يكتب المساحة، ومن بعد يتبدّل مع كلّ جواب.
 *     السؤال اللي ما جاوبش عليه يتحسب بالاختيار العادي متاع الإدارة (params.defaults) — نفس ما كان المحاكي يحسب، فنفس
 *     الأجوبة تعطي نفس الرقم ونفس الرابط (tests/sim-steps.test.ts).
 *   · «نماذج مشاريع جاهزة» ولّات «ابدأ من نموذج جاهز»: اختيارية، تحت السؤال الأوّل، تعبّي الأجوبة وتمشي للسؤال اللي ما تجاوبش.
 *   · «التقدير الحيني» على جنب في الحاسوب (يقعد ثابت)؛ في التليفون شريط تحت بالمجموع، يتحلّ بضغطة على التفاصيل كاملة.
 *
 * الحساب موش في المتصفّح برك: «شوف التقدير المفصّل» يكتب الأجوبة في العنوان والخادم يعاود يحسب (رقم من المتصفّح ما
 * يتصدّقش). الأجوبة تتحفظ في المتصفّح (lib/ds/wizard-memory.ts، 30 يوم) باش الرجوع ما يضيّعهاش.
 * المحاكي القديم (الحاسبة مسكّرة): نفس الأسئلة متاعو بلا رقم حيني. السور: الطول × ثمن المتر من الإدارة. التهيئة: بلا رقم.
 */

type HState = HasibaChoices & { type: HousingType; wilaya: string; area: number; floors: number; method: string; stage: Stage }
type BState = { type: HousingType; area: number; floors: number; method: string; stage: Stage; opts: Record<string, string> }
type Shop = { espace: string | null; surface: number | null }

export type SimMethod = { code: string; name: string; summary: string; badge: string | null }
export type SimOption = { code: string; name: string; input: 'count' | 'check'; included: number; max: number }

export type SimWizardProps = {
  locale: Locale
  kind: WorkKind
  /** مسار المحاكي («/ar/simulateur») */
  path: string
  /** «مشروع آخر»: «ابدأ مشروعك» */
  startHref: string
  /** العنوان ما فيهوش أجوبة (زائر جديد): يبدا من الصفر، ولّا يلقى اللي تحفظ في المتصفّح */
  fresh: boolean
  taxMode: 'ht' | 'ttc'
  vatRate: number
  /** الحاسبة الذكية (مفتوحة من الإدارة) */
  hasiba: { params: HasibaParams; governorates: { code: string; name: string }[]; initial: HState } | null
  /** المحاكي القديم (الحاسبة مسكّرة) */
  basic: { options: SimOption[]; initial: BState } | null
  methods: SimMethod[]
  stages: Stage[]
  /** `initial`: الطول من العنوان، ولّا null (ما كتبش) */
  cloture: { rate: number; initial: number | null } | null
  amenagement: { initial: Shop } | null
  text: {
    h: Dict['hasiba']
    sim: Pick<Dict['sim'], 'taxHt' | 'taxTtc' | 'vatRate' | 'floorGround' | 'floorPlus' | 'stages' | 'stage' | 'step4' | 'includedNote' | 'laborIncluded' | 'summaryTitle' | 'calculate' | 'areaBig'>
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
/** النموذج يجاوب على هالأسئلة (الولاية، الطريقة ووين يوصل البناء: يجاوب عليهم هو) */
const PRESET_KEYS = ['type', 'area', 'floors', 'walls', 'foundation', 'bpe', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door']
const EXTRAS = ['etanch', 'somfy', 'clim', 'solar'] as const
const TYPE_IC: Record<HousingType, string> = { maison: 'house', villa: 'extension', duplex: 'site-mini', appartement: 'key', autre: 'blueprint' }

/** المبالغ: components/ds/wizard/money.tsx — في الفحمي الحروف فاتحة */
const Words = ({ v, locale }: { v: number; locale: Locale }) => <BaseWords v={v} locale={locale} dark />

/** خطوة: سؤال (ولّا زوز)، مرحلتو، وجاوب ولّا لا. `free`: يتعدّى بلا جواب (الإضافات: «ولّا فوت») */
type Step = { id: string; g: number; title: string; icon: string; hint?: ReactNode; done: boolean; free?: boolean; body: () => ReactNode; leave?: () => void }

type Saved = { hs?: HState; bs?: BState; len?: number | null; shop?: Shop; got?: string[]; step?: number; reach?: number }

export default function SimWizard(props: SimWizardProps) {
  const { locale, kind, path, startHref, fresh, taxMode, vatRate, hasiba, basic, methods, stages, cloture, amenagement, text } = props
  const { h, sim, wizard } = text
  const x = simStepsText(locale)
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const router = useRouter()
  const reduce = useRef(false)
  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  // ── الأجوبة: القيم (للحساب وللعنوان، بالاختيار العادي في البلاصة اللي ما تجاوبتش) واللي جاوب عليهم (`got`)
  const hDefaults = useMemo<HState | null>(() => (hasiba ? { ...hasiba.params.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: methods[0]?.code ?? '', stage: stages[stages.length - 1] } : null), [hasiba, methods, stages])
  const [hs, setHs] = useState<HState | null>(hasiba ? hasiba.initial : null)
  const [bs, setBs] = useState<BState | null>(basic ? basic.initial : null)
  const [len, setLen] = useState<number | null>(cloture?.initial ?? null)
  const [shop, setShop] = useState<Shop>(amenagement?.initial ?? { espace: null, surface: null })
  const allKeys = hasiba ? ['type', 'wilaya', 'area', 'floors', 'walls', 'foundation', 'bpe', 'method', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door', 'stage'] : basic ? ['type', 'area', 'floors', 'method', 'stage', 'opts'] : []
  const [got, setGot] = useState<string[]>(() =>
    kind === 'construction'
      ? fresh
        ? []
        : allKeys.filter((k) => k !== 'wilaya' || !!hasiba?.initial.wilaya)
      : kind === 'cloture'
        ? cloture?.initial != null
          ? ['len']
          : []
        : [...(amenagement?.initial.espace ? ['espace'] : []), ...(amenagement?.initial.surface != null ? ['surface'] : [])]
  )
  const has = (k: string) => got.includes(k)
  const mark = (...keys: string[]) => setGot((prev) => (keys.every((k) => prev.includes(k)) ? prev : [...prev, ...keys.filter((k) => !prev.includes(k))]))
  const unmark = (k: string) => setGot((prev) => prev.filter((y) => y !== k))
  const [step, setStep] = useState(0)
  const [reach, setReach] = useState(fresh ? 0 : 99)
  const [dir, setDir] = useState(0)
  const [nudge, setNudge] = useState(false)
  const [presetsOpen, setPresetsOpen] = useState(false)
  const [sheet, setSheet] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  // مفتاح جديد (08/12/2026): أجوبة المحاكي القديم (120 م² وكلّ شيء مختار) ما ترجعش كأنّها أجوبتو
  const KEY = `alb-sim2-${kind}`

  // ── الذاكرة: الزائر يرجع يلقى أجوبتو (كان العنوان فارغ)
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    if (!fresh) return
    const saved = readWizard<Saved>(KEY)
    if (!saved) return
    if (saved.hs && hasiba) setHs({ ...hasiba.initial, ...saved.hs })
    if (saved.bs && basic) setBs({ ...basic.initial, ...saved.bs })
    if (saved.len === null || typeof saved.len === 'number') setLen(saved.len)
    if (saved.shop) setShop(saved.shop)
    if (Array.isArray(saved.got)) setGot(saved.got.filter((k) => typeof k === 'string'))
    if (typeof saved.reach === 'number') setReach(saved.reach)
    if (typeof saved.step === 'number' && saved.step >= 0) setStep(saved.step)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرّة وحدة، كي تتحلّ
  }, [])
  useEffect(() => {
    if (restored.current) writeWizard<Saved>(KEY, { hs: hs ?? undefined, bs: bs ?? undefined, len, shop, got, step, reach })
  }, [KEY, hs, bs, len, shop, got, step, reach])

  // ── الحساب الحيني: 0 حتّى يكتب المساحة
  const floorsOf = (s: { type: HousingType; floors: number }) => (s.type === 'duplex' ? Math.max(2, s.floors) : s.floors)
  const r = useMemo(() => (hasiba && hs && got.includes('area') ? computeHasiba({ ...hs, floors: floorsOf(hs), area: Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) }, hasiba.params, vatRate) : null), [hasiba, hs, got, vatRate])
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
  const clotureTotal = cloture && len !== null ? clotureCost(len, cloture.rate) : null
  const total = r ? sumOf(main) : (clotureTotal ?? 0)
  const totalOther = r ? sumOf(other) : clotureTotal !== null ? (taxMode === 'ttc' ? clotureTotal / (1 + vatRate / 100) : clotureTotal * (1 + vatRate / 100)) : 0
  const margin = hasiba ? Math.round((mil(total) * Math.round(hasiba.params.rangePercent * 100)) / 10000) / 1000 : 0
  const qty = hs ? Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) : (len ?? 0)
  const unit = qty > 0 ? Math.round((total / qty) * 1000) / 1000 : 0
  const share = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
  const taxLabel = main === 'ttc' ? sim.taxTtc : sim.taxHt
  const otherLabel = other === 'ttc' ? sim.taxTtc : sim.taxHt
  const vat = `${formatPercent(vatRate)}`.replace(/[⁦⁩]/g, '')
  /** فيه رقم حيني (الحاسبة الذكية، ولّا السور بثمن منشور) — 0 قبل ما يجاوب */
  const live = !!hasiba || (!!cloture && cloture.rate > 0)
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
    setPop((n) => n + 1)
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
  const [liveText, setLiveText] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setLiveText(hasNumber ? `${L('التقدير', 'Estimation')} : ${fmt(total)} ${L('دينار', 'dinars')} ${taxLabel}` : ''), 900)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, hasNumber])

  // ── التفاصيل في التليفون: تتسكّر بـEscape، والتركيز يمشي لـ«سكّر»
  useEffect(() => {
    if (!sheet) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheet(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet])

  // ── «شوف التقدير المفصّل»: نفس الأجوبة في العنوان، والخادم يعاود يحسب (رقم من المتصفّح ما يتصدّقش)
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
      q.set('ml', String(len ?? ''))
    } else {
      q.set('espace', shop.espace ?? '')
      q.set('surface', String(shop.surface ?? ''))
    }
    return q
  }
  /** يكفي باش يتحسب: المساحة (الدار)، الطول (السور)، النوع والمساحة (المحلّ) */
  const ready = kind === 'construction' ? has('area') : kind === 'cloture' ? len !== null : !!shop.espace && shop.surface !== null
  const submit = () => router.push(`${path}?${query().toString()}#resultat`)
  const reset = () => {
    forgetWizard(KEY)
    if (hDefaults) setHs(hDefaults)
    if (basic) setBs({ ...basic.initial, type: 'maison', area: 120, floors: 1, opts: {} })
    setLen(null)
    setShop({ espace: null, surface: null })
    setGot([])
    setReach(0)
    setPresetsOpen(false)
    setDir(-1)
    setStep(0)
  }

  // ── الخيارات
  const floorLabel = (n: number) => (n === 1 ? sim.floorGround : `${sim.floorPlus} ${n - 1}`)
  // كيما الحاسبة الصغيرة: «أرضي»، «+1»… (الكبسولة صغيرة)، والاسم الكامل لقارئ الشاشة
  const floorOpts: SxOpt[] = Array.from({ length: FLOORS_MAX }, (_, i) => ({
    v: String(i + 1),
    t: (
      <>
        <span aria-hidden="true">{i === 0 ? x.ground : <bdi dir="ltr">+{i}</bdi>}</span>
        <span className="sr-only">{floorLabel(i + 1)}</span>
      </>
    ),
  }))
  const typeOpts: SxOpt[] = HOUSING_TYPES.map((t) => ({ v: t, t: text.types[t], ic: TYPE_IC[t] }))
  const methodOpts: SxOpt[] = methods.map((m) => ({ v: m.code, t: m.name, s: m.summary || undefined, badge: m.badge ?? undefined }))
  const stageOpts: SxOpt[] = stages.map((s) => ({ v: s, t: sim.stages[s].name, s: sim.stages[s].hint }))
  const setH = (patch: Partial<HState>, ...keys: string[]) => {
    setHs((prev) => (prev ? { ...prev, ...patch } : prev))
    mark(...keys)
  }
  const setB = (patch: Partial<BState>, ...keys: string[]) => {
    setBs((prev) => (prev ? { ...prev, ...patch } : prev))
    mark(...keys)
  }
  const T = 'sx-q-title'
  const areaQ = (value: number | null, onChange: (n: number | null) => void) => (
    <>
      <NumberQ id="area" labelledBy={T} describedBy="sim-area-max" min={40} max={600} step={5} value={value} unit={text.sqm} placeholder={x.typeIn} hardMin={AREA_MIN} hardMax={AREA_MAX} onChange={onChange} />
      <p className="sx-hint" id="sim-area-max">
        {x.hint.area} {sim.areaBig} <bdi>{formatQuantity(AREA_MAX)}</bdi> {text.sqm}.
      </p>
    </>
  )
  const methodQ = (value: string | null, onPick: (code: string) => void) => (
    <>
      <Choices id="method" labelledBy={T} cols={2} options={methodOpts} value={value} onPick={onPick} />
      <p className="sx-hint sx-link">
        <Link href={`/${locale}/methodes`}>{text.compare}</Link>
      </p>
    </>
  )

  // ── الأسئلة، بالترتيب
  const steps: Step[] = []
  let groupNames: string[] = []
  if (kind === 'construction' && hasiba && hs) {
    const params = hasiba.params
    const floorPrice = (f: (typeof FLOORINGS)[number]) => isolateNumbers(`${params.floor[`${f}Min`]} – ${params.floor[`${f}Max`]} ${h.dtPerM2}`)
    const region = hs.wilaya ? regionOf(params, hs.wilaya) : null
    groupNames = [wizard.stepBase, wizard.stepStructure, wizard.stepEquip, wizard.stepFinish]
    const applyPreset = (set: Partial<HState>) => {
      setHs((prev) => (prev ? { ...prev, ...set } : prev))
      const now = [...new Set([...got, ...PRESET_KEYS])]
      setGot(now)
      setPresetsOpen(false)
      // للسؤال اللي ما تجاوبش (الولاية في الأوّل)
      const order = ['type', 'wilaya', 'area', 'floors', 'build', 'bpe', 'method', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door', 'stage']
      const need: Record<string, string[]> = { build: ['walls', 'foundation'] }
      const firstOpen = steps.findIndex((s) => order.includes(s.id) && !(need[s.id] ?? [s.id]).every((k) => now.includes(k) && (k !== 'wilaya' || !!hs.wilaya)))
      const to = firstOpen < 0 ? steps.length - 1 : firstOpen
      setReach((n) => Math.max(n, to))
      setDir(1)
      setStep(to)
    }
    steps.push(
      {
        id: 'type',
        g: 0,
        title: x.q.type,
        icon: 'house',
        done: has('type'),
        body: () => (
          <>
            <Choices id="type" labelledBy={T} cols={5} options={typeOpts} value={has('type') ? hs.type : null} onPick={(t) => setH({ type: t as HousingType }, 'type')} />
            <div className={`sx-presets${presetsOpen ? ' is-open' : ''}`}>
              <button type="button" className="sx-presets-btn" id="sim-presets" aria-expanded={presetsOpen} aria-controls="sim-presets-list" onClick={() => setPresetsOpen((o) => !o)}>
                <Ico id="star" className="i" />
                {x.presets}
                <Ico id="chev" className="i sx-chev" />
              </button>
              {presetsOpen && (
                <div id="sim-presets-list" className="sx-presets-list">
                  <p className="sx-hint">
                    {x.presetsHint} {isolateNumbers(h.pricesUpdated.replace('{year}', String(params.pricesYear)))}
                  </p>
                  <div className="pres" role="group" aria-label={h.presetsTitle}>
                    {PRESETS.map((p) => (
                      <button key={p.id} type="button" className="pre" data-preset={p.id} onClick={() => applyPreset(p.set)}>
                        <span className="pre-tag">{h.presets[p.id].tag}</span>
                        <span className="pre-m">
                          <bdi>{p.set.area}</bdi> <small>{text.sqm}</small>
                        </span>
                        <span className="pre-n">{h.presets[p.id].name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        ),
      },
      {
        id: 'wilaya',
        g: 0,
        title: x.q.wilaya,
        icon: 'pin',
        done: has('wilaya') && !!hs.wilaya,
        body: () => (
          <>
            <PickList id="wilaya" labelledBy={T} value={has('wilaya') ? hs.wilaya : ''} options={hasiba.governorates} placeholder={h.wilayaPick} onChange={(w) => {
                if (w) setH({ wilaya: w }, 'wilaya')
                else {
                  setH({ wilaya: '' })
                  unmark('wilaya')
                }
              }} />
            {has('wilaya') && region && (
              <p className="side-info ds-wz-advice sx-advice">
                <Ico id="bulb" className="ico" />
                <span>
                  <b>{h.advice}</b>
                  {locale === 'fr' ? region.advice_fr : region.advice_ar}
                </span>
              </p>
            )}
          </>
        ),
      },
      { id: 'area', g: 0, title: x.q.area, icon: 'floor', done: has('area'), body: () => areaQ(has('area') ? hs.area : null, (n) => (n === null ? unmark('area') : setH({ area: n }, 'area'))) },
      { id: 'floors', g: 0, title: x.q.floors, icon: 'crane', done: has('floors'), body: () => <Choices id="floors" labelledBy={T} cols={5} size="sm" options={floorOpts} value={has('floors') ? String(floorsOf(hs)) : null} onPick={(f) => setH({ floors: Number(f) }, 'floors')} /> },
      {
        id: 'build',
        g: 1,
        title: x.q.build,
        icon: 'bricks',
        done: has('walls') && has('foundation'),
        body: () => (
          <>
            <Choices id="walls" name={HASIBA_KEYS.walls} legend={h.walls} cols={2} options={WALLS.map((w) => ({ v: w, t: h.wallsOpts[w].name, s: h.wallsOpts[w].hint }))} value={has('walls') ? hs.walls : null} onPick={(w) => setH({ walls: w as HState['walls'] }, 'walls')} />
            <Choices id="found" name={HASIBA_KEYS.foundation} legend={h.foundation} cols={2} options={FOUNDATIONS.map((f) => ({ v: f, t: h.foundationOpts[f].name, s: h.foundationOpts[f].hint }))} value={has('foundation') ? hs.foundation : null} onPick={(f) => setH({ foundation: f as HState['foundation'] }, 'foundation')} />
          </>
        ),
      },
      {
        id: 'bpe',
        g: 1,
        title: x.q.bpe,
        icon: 'crane',
        hint: h.toggles.bpe.hint,
        done: has('bpe'),
        body: () => (
          <Choices
            id="bpe"
            name={HASIBA_KEYS.bpe}
            labelledBy={T}
            cols={2}
            options={[
              { v: '1', t: h.yes, s: h.bpe.name, badge: h.bpe.tag },
              { v: '0', t: h.no },
            ]}
            value={has('bpe') ? (hs.bpe ? '1' : '0') : null}
            onPick={(b) => setH({ bpe: b === '1' }, 'bpe')}
          />
        ),
      }
    )
    if (methodOpts.length > 0) steps.push({ id: 'method', g: 1, title: x.q.method, icon: 'trowel', hint: sim.laborIncluded, done: has('method'), body: () => methodQ(has('method') ? hs.method : null, (m) => setH({ method: m }, 'method')) })
    steps.push(
      { id: 'sanitary', g: 2, title: x.q.sanitary, icon: 'bathtub', done: has('sanitary'), body: () => <Choices id="plumb" name={HASIBA_KEYS.sanitary} labelledBy={T} cols={2} options={SANITARY.map((s) => ({ v: s, t: h.sanitaryOpts[s].name, s: h.sanitaryOpts[s].hint }))} value={has('sanitary') ? hs.sanitary : null} onPick={(s) => setH({ sanitary: s as HState['sanitary'] }, 'sanitary')} /> },
      {
        id: 'extras',
        g: 2,
        title: x.q.extras,
        icon: 'toolbox',
        hint: x.hint.extras,
        done: has('extras'),
        free: true,
        // «ولّا فوت»: اللي ما علّمش عليه = لا (موش الاختيار العادي)
        leave: () => {
          if (!has('extras')) setH({ etanch: false, somfy: false, clim: false, solar: false }, 'extras')
        },
        body: () => (
          <Choices
            id="extras"
            labelledBy={T}
            cols={2}
            options={EXTRAS.map((k) => ({ v: k, t: h.toggles[k].name, s: h.toggles[k].hint }))}
            values={has('extras') ? EXTRAS.filter((k) => hs[k]) : []}
            onPick={(k, on) => setH({ ...(has('extras') ? {} : { etanch: false, somfy: false, clim: false, solar: false }), [k]: on }, 'extras')}
          />
        ),
      },
      {
        id: 'standing',
        g: 3,
        title: x.q.standing,
        icon: 'palette',
        hint: x.hint.standing,
        done: has('standing'),
        // يختار معاه الأرضيات والنوافذ والأبواب (LEVEL_LINK، نفسها في «احسب داري») — وينجم يبدّلهم في الأسئلة الجاية
        body: () => <Choices id="level" name={HASIBA_KEYS.standing} labelledBy={T} cols={3} options={STANDINGS.map((s) => ({ v: s, t: h.standingOpts[s].name, s: h.standingOpts[s].hint }))} value={has('standing') ? hs.standing : null} onPick={(s) => setH({ standing: s as HState['standing'], ...LEVEL_LINK[s as HState['standing']] }, 'standing', 'flooring', 'alu', 'door')} />,
      },
      { id: 'flooring', g: 3, title: x.q.flooring, icon: 'floor', hint: h.flooring, done: has('flooring'), body: () => <Choices id="floor" name={HASIBA_KEYS.flooring} labelledBy={T} cols={3} options={FLOORINGS.map((f) => ({ v: f, t: h.flooringOpts[f], s: floorPrice(f) }))} value={has('flooring') ? hs.flooring : null} onPick={(f) => setH({ flooring: f as HState['flooring'] }, 'flooring')} /> },
      { id: 'alu', g: 3, title: x.q.alu, icon: 'extension', done: has('alu'), body: () => <Choices id="windows" name={HASIBA_KEYS.alu} labelledBy={T} cols={3} options={ALUS.map((a) => ({ v: a, t: h.aluOpts[a] }))} value={has('alu') ? hs.alu : null} onPick={(a) => setH({ alu: a as HState['alu'] }, 'alu')} /> },
      { id: 'door', g: 3, title: x.q.door, icon: 'door', hint: h.door, done: has('door'), body: () => <Choices id="doors" name={HASIBA_KEYS.door} labelledBy={T} cols={3} options={DOORS.map((d) => ({ v: d, t: h.doorOpts[d] }))} value={has('door') ? hs.door : null} onPick={(d) => setH({ door: d as HState['door'] }, 'door')} /> }
    )
    if (stages.length > 1) steps.push({ id: 'stage', g: 3, title: x.q.stage, icon: 'roadmap', hint: h.scopeHint, done: has('stage'), body: () => <Choices id="reach" name="stage" labelledBy={T} cols={3} options={stageOpts} value={has('stage') ? hs.stage : null} onPick={(s) => setH({ stage: s as Stage }, 'stage')} /> })
  } else if (kind === 'construction' && basic && bs) {
    groupNames = [wizard.stepBase, wizard.stepStructure, sim.step4]
    steps.push(
      { id: 'type', g: 0, title: x.q.type, icon: 'house', done: has('type'), body: () => <Choices id="type" labelledBy={T} cols={5} options={typeOpts} value={has('type') ? bs.type : null} onPick={(t) => setB({ type: t as HousingType }, 'type')} /> },
      { id: 'area', g: 0, title: x.q.area, icon: 'floor', done: has('area'), body: () => areaQ(has('area') ? bs.area : null, (n) => (n === null ? unmark('area') : setB({ area: n }, 'area'))) },
      { id: 'floors', g: 0, title: x.q.floors, icon: 'crane', done: has('floors'), body: () => <Choices id="floors" labelledBy={T} cols={5} size="sm" options={floorOpts} value={has('floors') ? String(floorsOf(bs)) : null} onPick={(f) => setB({ floors: Number(f) }, 'floors')} /> }
    )
    if (methodOpts.length > 0) steps.push({ id: 'method', g: 1, title: x.q.method, icon: 'trowel', hint: sim.laborIncluded, done: has('method'), body: () => methodQ(has('method') ? bs.method : null, (m) => setB({ method: m }, 'method')) })
    steps.push({ id: 'stage', g: 1, title: x.q.stageBasic, icon: 'roadmap', done: has('stage'), body: () => <Choices id="reach" name="stage" labelledBy={T} cols={stageOpts.length > 2 ? 3 : 2} options={stageOpts} value={has('stage') ? bs.stage : null} onPick={(s) => setB({ stage: s as Stage }, 'stage')} /> })
    if (basic.options.length > 0)
      steps.push({
        id: 'options',
        g: 2,
        title: x.q.options,
        icon: 'toolbox',
        done: true,
        free: true,
        body: () => (
          <>
            <Choices id="opts" labelledBy={T} cols={2} options={basic.options.filter((o) => o.input !== 'count').map((o) => ({ v: o.code, t: o.name }))} values={basic.options.filter((o) => o.input !== 'count' && !!bs.opts[o.code]).map((o) => o.code)} onPick={(code, on) => setB({ opts: { ...bs.opts, [code]: on ? 'on' : '' } }, 'opts')} />
            {basic.options
              .filter((o) => o.input === 'count')
              .map((o) => (
                <div key={o.code} className="sx-count">
                  <p className="sx-legend" id={`opt-${o.code}-t`}>
                    {o.name} <small>({sim.includedNote} {o.included})</small>
                  </p>
                  <NumberQ id={`opt-${o.code}`} labelledBy={`opt-${o.code}-t`} min={0} max={Math.max(o.max, 1)} step={1} value={Number(bs.opts[o.code] ?? o.included)} unit="" placeholder={String(o.included)} onChange={(n) => setB({ opts: { ...bs.opts, [o.code]: n === null ? '' : String(n) } }, 'opts')} />
                </div>
              ))}
          </>
        ),
      })
  } else if (kind === 'cloture') {
    groupNames = [L('القياس', 'Mesures')]
    steps.push({
      id: 'len',
      g: 0,
      title: x.q.length,
      icon: 'wall',
      hint: x.hint.length,
      done: len !== null,
      body: () => <NumberQ id="len" labelledBy={T} min={10} max={500} step={5} value={len} unit={L('م', 'm')} placeholder={x.typeIn} hardMin={CLOTURE_LENGTH.min} hardMax={CLOTURE_LENGTH.max} onChange={setLen} />,
    })
  } else if (kind === 'amenagement') {
    groupNames = [wizard.stepSpace, wizard.stepSurface]
    steps.push(
      { id: 'espace', g: 0, title: x.q.espace, icon: 'shop', hint: L('كلّ نشاط عندو شبكاتو وتشطيباتو.', 'Chaque activité a ses réseaux et ses finitions.'), done: !!shop.espace, body: () => <Choices id="shop" name="espace" labelledBy={T} cols={3} options={SPACE_KINDS.map((s) => ({ v: s, t: text.spaces[s] }))} value={shop.espace} onPick={(s) => setShop((p) => ({ ...p, espace: s }))} /> },
      { id: 'surface', g: 1, title: x.q.surface, icon: 'floor', done: shop.surface !== null, body: () => <NumberQ id="area" labelledBy={T} min={AMENAGEMENT_AREA.min} max={1000} step={5} value={shop.surface} unit={text.sqm} placeholder={x.typeIn} hardMin={AMENAGEMENT_AREA.min} hardMax={AMENAGEMENT_AREA.max} onChange={(n) => setShop((p) => ({ ...p, surface: n }))} /> }
    )
  }
  const N = steps.length
  const at = Math.min(step, Math.max(0, N - 1))
  const cur = steps[at]
  const last = at === N - 1
  const groups = groupNames.map((label, g) => ({ label, first: steps.findIndex((s) => s.g === g), count: steps.filter((s) => s.g === g).length })).filter((g) => g.count > 0)

  // ── التنقّل بين الأسئلة
  const goStep = (i: number) => {
    if (i === at || i < 0 || i >= N || i > reach) return
    setDir(i > at ? 1 : -1)
    setStep(i)
    setNudge(false)
    const card = cardRef.current
    if (card) {
      const top = card.getBoundingClientRect().top
      if (top < 70) window.scrollTo({ top: window.scrollY + top - 90, behavior: reduce.current ? 'auto' : 'smooth' })
    }
  }
  // السؤال الجديد يتقرا (قارئ الشاشة) من عنوانو — كان كي يتبدّل، موش كي تتحلّ الصفحة
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    titleRef.current?.focus({ preventScroll: true })
  }, [at])
  const canNext = !!cur && (cur.done || !!cur.free)
  const next = () => {
    if (!cur) return
    if (!canNext) {
      setNudge(true)
      return
    }
    cur.leave?.()
    if (last) {
      submit()
      return
    }
    setReach((n) => Math.max(n, at + 1))
    setDir(1)
    setStep(at + 1)
    setNudge(false)
    const card = cardRef.current
    if (card) {
      const top = card.getBoundingClientRect().top
      if (top < 70) window.scrollTo({ top: window.scrollY + top - 90, behavior: reduce.current ? 'auto' : 'smooth' })
    }
  }

  // ── التقدير (العمود الفحمي في الحاسوب، الورقة اللي تطلع من تحت في التليفون)
  const region = hasiba && hs && hs.wilaya ? regionOf(hasiba.params, hs.wilaya) : null
  const words = hasNumber ? amountWords(total, locale) : ''
  const q = r?.quantities
  const quantities: [string, number, string][] =
    q && hs
      ? [
          [h.q.concrete, q.concreteM3, h.units.m3],
          [h.q.steel, q.steelTons, h.units.tons],
          [h.q.cement, q.cementBags, h.units.bags],
          [hs.walls === 'blocs' ? h.q.blocs : h.q.briques, q.wallUnits, h.units.pieces],
          [h.q.tiles, q.tilesM2, h.units.m2],
          [h.q.cales, q.cales, h.units.pieces],
        ]
      : []
  const someLeft = !!hasiba && hasNumber && steps.some((st) => !st.done)

  return (
    <>
      <div className={`wz-grid sx${sheet ? ' is-sheet' : ''}`} data-grid="">
        <div className="wz-main">
          <div className="wz-view" data-view="data">
            <div className="wz-card sx-card" ref={cardRef}>
              {groups.length > 0 && <StepBar groups={groups} at={at} total={N} reach={reach} onGo={goStep} label={x.groups} word={x.progress} />}
              <form
                className="wz-form"
                data-form=""
                noValidate
                onSubmit={(e) => {
                  e.preventDefault()
                  next()
                }}
              >
                {cur && (
                  <div key={cur.id} className={`sx-pane${dir ? ` is-enter${dir < 0 ? ' is-back' : ''}` : ''}`} data-step={cur.id}>
                    <div className="sx-head">
                      <span className="sx-head-ic" aria-hidden="true">
                        <Ic3d name={cur.icon} size={44} eager />
                      </span>
                      <div>
                        <h2 id={T} ref={titleRef} tabIndex={-1}>
                          {cur.title}
                        </h2>
                        {cur.hint && <p className="sx-sub">{cur.hint}</p>}
                      </div>
                    </div>
                    {cur.body()}
                  </div>
                )}
                <button type="submit" hidden tabIndex={-1} />
              </form>
              <p className="sx-nudge" role="status">
                {nudge && !canNext ? x.answerFirst : ''}
              </p>
              <div className="wz-nav sx-nav" data-nav="">
                {at === 0 ? (
                  <Link className="wz-back" href={startHref}>
                    <Ico id="arrow" className="i" />
                    <span className="sx-back-t">{text.otherProject}</span>
                  </Link>
                ) : (
                  <button className="wz-back" type="button" data-prev="" onClick={() => goStep(at - 1)}>
                    <Ico id="arrow" className="i" />
                    <span className="sx-back-t">{wizard.back}</span>
                  </button>
                )}
                <button className={`wz-next${last ? ' wz-next--dark' : ''}${canNext ? '' : ' is-off'}`} type="button" data-next="" aria-disabled={!canNext} onClick={next}>
                  {last ? (kind === 'construction' && hasiba ? h.see : sim.calculate) : wizard.next}
                  <ArrowSwap />
                </button>
              </div>
            </div>
          </div>
        </div>

        <aside className="est sx-est" id="est" aria-labelledby="est-title">
          <div className="est-head">
            <h2 className="est-live" id="est-title">
              <i aria-hidden="true" />
              {live ? h.live : sim.summaryTitle}
            </h2>
            {region && (
              <span className="est-region">
                <Ico id="pin" />
                <span data-e="region">{locale === 'fr' ? region.label_fr : region.label_ar}</span>
              </span>
            )}
            <button type="button" className="sx-close" ref={closeRef} aria-label={x.close} onClick={() => setSheet(false)}>
              <Ico id="close" className="i" />
            </button>
          </div>
          <div className="sx-est-body">
            {live ? (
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
                {hasNumber ? (
                  <p className="est-words" data-e="words">
                    {words}
                  </p>
                ) : (
                  <p className="est-words sx-zero" data-e="zero">
                    {kind === 'cloture' ? x.zeroCloture : x.zero}
                  </p>
                )}
              </>
            ) : null}
            {hasNumber ? (
              <>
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
                {someLeft && <p className="est-note sx-standard">{x.standard}</p>}
              </>
            ) : (
              !live && (
                // المحلّ (بلا رقم)، السور بلا ثمن منشور، والمحاكي القديم: ملخّص الأجوبة والملاحظة، والرقم في الشاشة الجاية
                <>
                  <ul className="est-facts">
                    {kind === 'construction' && bs && (
                      <>
                        <li>
                          <Ico id="house" />
                          <span>
                            {has('type') ? text.types[bs.type] : '—'} · <bdi dir="ltr">{has('area') ? bs.area : '—'}</bdi> {text.sqm} · {has('floors') ? floorLabel(floorsOf(bs)) : '—'}
                          </span>
                        </li>
                        {has('method') && bs.method && (
                          <li>
                            <Ico id="methods" />
                            <span>{methods.find((m) => m.code === bs.method)?.name}</span>
                          </li>
                        )}
                        {has('stage') && (
                          <li>
                            <Ico id="stages" />
                            <span>{sim.stages[bs.stage].name}</span>
                          </li>
                        )}
                      </>
                    )}
                    {kind === 'cloture' && (
                      <li>
                        <Ico id="wall" />
                        <span>
                          <bdi dir="ltr">{len ?? '—'}</bdi> {text.mlUnit}
                        </span>
                      </li>
                    )}
                    {kind === 'amenagement' && (
                      <li>
                        <Ico id="shop" />
                        <span>
                          {shop.espace ? text.spaces[shop.espace] : '—'} · <bdi dir="ltr">{shop.surface ?? '—'}</bdi> {text.sqm}
                        </span>
                      </li>
                    )}
                  </ul>
                  {kind !== 'construction' && <p className="est-words">{kind === 'cloture' ? text.clotureNoRate : text.amenagementNote}</p>}
                </>
              )
            )}
          </div>
          <div className="sx-est-foot">
            <button className="est-cta" type="button" data-go="estimate" disabled={!ready} onClick={submit}>
              {kind === 'construction' && hasiba ? h.see : sim.calculate}
              <ArrowSwap />
            </button>
            <p className="est-note">
              {L('تقدير تقريبي حسب أسعار السوق في تونس، يتثبّت بعد الدراسة.', 'Estimation approximative aux prix du marché tunisien, confirmée après étude.')}{' '}
              <button className="wz-reset" type="button" data-reset="" onClick={reset}>
                {x.restart}
              </button>
            </p>
          </div>
          <p className="sr-only" aria-live="polite" data-e="live">
            {liveText}
          </p>
        </aside>
      </div>

      {/* التليفون: المجموع ديما تحت؛ ضغطة تطلّع التفاصيل كاملة */}
      <div className="sx-bar" data-bar="">
        <span className="sx-bar-t">
          <small>{live ? `${h.live} · ${taxLabel}` : sim.summaryTitle}</small>
          {live ? (
            <b>
              <bdi dir="ltr" data-e="mini">
                {fmt(shown)}
              </bdi>{' '}
              {L('د.ت', 'DT')}
            </b>
          ) : (
            // بلا رقم (المحلّ، السور بلا ثمن منشور، المحاكي القديم): أجوبتو في سطر، موش شريط فارغ
            <b className="sx-bar-sum" data-e="brief">
              {kind === 'cloture' ? (
                <>
                  <bdi dir="ltr">{len ?? '—'}</bdi> {text.mlUnit}
                </>
              ) : kind === 'amenagement' ? (
                <>
                  {shop.espace ? text.spaces[shop.espace] : '—'} · <bdi dir="ltr">{shop.surface ?? '—'}</bdi> {text.sqm}
                </>
              ) : bs ? (
                <>
                  {has('type') ? text.types[bs.type] : '—'} · <bdi dir="ltr">{has('area') ? bs.area : '—'}</bdi> {text.sqm}
                </>
              ) : null}
            </b>
          )}
        </span>
        <button type="button" className="sx-bar-open" aria-controls="est" aria-expanded={sheet} onClick={() => setSheet(true)}>
          {x.details}
          <Ico id="chev" className="i" />
        </button>
      </div>
      {sheet && <button type="button" className="sx-scrim" aria-label={x.close} onClick={() => setSheet(false)} />}
    </>
  )
}
