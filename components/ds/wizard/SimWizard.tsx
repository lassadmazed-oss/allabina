'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CallMe from '@/components/ds/wizard/CallMe'
import { ArrowSwap } from '@/components/ds/wizard/fields'
import { Choices, NumberQ, PickList, Progress, Stepper, type SxOpt } from '@/components/ds/wizard/SimParts'
import { Ic3d, Ico } from '@/components/ds/light'
import { Dt, Words as BaseWords, fmt } from '@/components/ds/wizard/money'
import { amountWords } from '@/lib/amount-words'
import { OFFER_PARAM } from '@/lib/ds/offer'
import { methodOfWalls, paired, wallsOf } from '@/lib/ds/build-way'
import { LEVEL_LINK } from '@/lib/ds/house-calc'
import { simFloors, simHasibaQuery, simLive, type SimHasibaState } from '@/lib/ds/sim-query'
import { forgetWizard, readWizard, writeWizard } from '@/lib/ds/wizard-memory'
import { formatNumber, formatPercent, formatQuantity, isolateNumbers } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, HASIBA_KEYS, SANITARY, STANDINGS, WALLS, blocDays, durationOf, ordinaryMonths, regionOf, type HasibaParams } from '@/lib/hasiba'
import type { Dict, Locale } from '@/lib/i18n'
import { simStepsText } from '@/lib/i18n/v4/sim-steps'
import FacilitePanel from '@/components/FacilitePanel'
import FullCashNote from '@/components/FullCashNote'
import { FACILITE_PARAM, cashTtc, faciliteCash, facilitePlan, faciliteToParam, firstChoice, lowestMonthly, type FaciliteChoice, type FaciliteSettings } from '@/lib/facilite'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, type HousingType, type Stage } from '@/lib/simulator'
import { noteVisit } from '@/lib/visit-client'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, SPACE_KINDS, clotureCost, type WorkKind } from '@/lib/work-kinds'
import { PoolOption } from '@/components/pool/PoolOption'
import { POOL_PARAM, POOL_TEXT, parsePool, poolAdd, poolToParam, poolTotalTag, type PoolChoice } from '@/lib/pool/estimate'

/**
 * «المعطيات» في المحاكي: 9 خطوات (المسبح و«كيفاش تحبّ تخلّص؟» وحدهم من 22/12/2026) (owner 08/12/2026: «a FULL REDESIGN, chopped into many steps, next next next, simple,
 * 3–5 questions, and the simulator starts at 0, cleanly, on the side»، ومن بعد «Yes, 7 steps»):
 *
 *   1 شنوّة تبني، ووين؟ (النوع، الولاية) · 2 قدّاش الكبر؟ (المساحة، الطوابق) · 3 كيفاش تتبنى؟ (الطريقة
 *   وحيوطها: سؤال واحد من 09/12/2026) · 4 الأساسات والخرسانة (الأساسات، الخرسانة الجاهزة) · 5 السباكة والزيادات (الزيادات اختيارية) · 6 التشطيب (المستوى، الأرضيات) · 7 النوافذ، الأبواب، ووين يوصل.
 *   حتّى سؤال من الخمسطاش ما طاح. خطّ رقيق واحد فوق («الخطوة 3 من 7»)، و«التالي» يستنّى أجوبة الخطوة.
 *   · يبدا من الصفر: لا 120 م² ولا نوع ولا طوابق مختارة قبل ما يختار هو. التقدير 0 د.ت («جاوب وتشوف الثمن يكبر») حتّى
 *     يكتب المساحة، ومن بعد يكبر مع كلّ جواب. اللي ما جاوبش عليه يتحسب بالاختيار العادي متاع الإدارة (params.defaults) —
 *     نفس الأجوبة تعطي نفس الرابط ونفس الرقم (tests/sim-steps.test.ts).
 *   · «ابدأ من نموذج»: رابط صغير في الخطوة الأولى، يحلّ النماذج الأربعة في ورقة؛ النموذج يعبّي الأجوبة ويمشي للخطوة الأخيرة.
 *   · «التقدير الحيني»: على جنب في الحاسوب (ثابت)، صغير: المجموع، حروفو في سطر، المتر المربّع، والشريط الرقيق بالأجزاء
 *     الثلاثة؛ الباقي (الأداء، المدى، المدّة، الأجزاء بمبالغها، الموادّ) تحت «التفاصيل». في التليفون شريط عايم تحت (المجموع
 *     والمتر، يعدّ ويتنفّض كي يتبدّل) يحلّ التقدير الكامل؛ في الخطوة الأخيرة التقدير يبان كامل تحت الأسئلة والشريط يتخبّى.
 *
 * الحساب موش في المتصفّح برك: «شوف التقدير المفصّل» يكتب الأجوبة في العنوان والخادم يعاود يحسب. الأجوبة تتحفظ في المتصفّح
 * (lib/ds/wizard-memory.ts، 30 يوم). المحاكي القديم (الحاسبة مسكّرة): نفس الأسئلة متاعو بلا رقم حيني. السور: الطول × ثمن
 * المتر من الإدارة. التهيئة: بلا رقم.
 */

type HState = SimHasibaState
type BState = { type: HousingType; area: number; floors: number; method: string; stage: Stage; opts: Record<string, string> }
type Shop = { espace: string | null; surface: number | null }

export type SimMethod = { code: string; name: string; summary: string; badge: string | null; /** «أسرع»: جملة الوقت من القاعدة (time_note)، في بطاقتها */ time?: string | null; /** نسبة نقصان الأشغال الكبرى، بالمئة (البلوك 7) */ rate: number }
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
  /** بصمة أجوبة العنوان، تتحسب في الخادم (lib/ds/wizard-memory.ts wizardSeedOf، بلا SIM_SEED_IGNORE): نفس البصمة = الأجوبة المحفوظة ترجع */
  seed: string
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
  /** «مسبح (اختياري)» (lib/pool/estimate.ts): من العنوان (h_pool) كي يعدّل، ولّا null */
  pool?: PoolChoice | null
  /** جاي من «دار صحيحة» (?offre=bloc، سيف 22/12/2026): البلوك والنصف جاهز وبالتقسيط مختارين من قبل، وينجّم يبدّلهم */
  offer?: Pick<HState, 'method' | 'walls' | 'stage'> | null
  /** «كيفاش تحبّ تخلّص؟» (سيف 22/12/2026): إعداد التقسيط، التسبقة العادية بالمئة، والاختيار من العنوان (h_fac) */
  facilite?: { settings: FaciliteSettings; advance: number; initial: FaciliteChoice | null } | null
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
/** النموذج يجاوب على هالأسئلة (الولاية ووين يوصل البناء: يجاوب عليهم هو). الطريقة تجي من حيوط النموذج (09/12/2026) */
const PRESET_KEYS = ['type', 'area', 'floors', 'walls', 'foundation', 'bpe', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door']
/** الأسئلة اللي العرض متاع «دار صحيحة» يجاوب عليهم */
const OFFER_KEYS = ['method', 'walls', 'stage']
const EXTRAS = ['etanch', 'somfy', 'clim', 'solar'] as const
const TYPE_IC: Record<HousingType, string> = { maison: 'house', villa: 'extension', duplex: 'site-mini', appartement: 'key', autre: 'blueprint' }

/** المبالغ: components/ds/wizard/money.tsx — في الفحمي الحروف فاتحة */
const Words = ({ v, locale }: { v: number; locale: Locale }) => <BaseWords v={v} locale={locale} dark />

/** خطوة: زوز ولّا ثلاثة أسئلة، و«جاوب» كي يجاوب على الأسئلة اللي موش اختيارية. `free`: تتعدّى بلا جواب */
type Step = { id: string; title: string; icon: string; hint?: ReactNode; done: boolean; free?: boolean; body: () => ReactNode; leave?: () => void }

type Pay = 'cash' | 'fac' | null
type Saved = { hs?: HState; bs?: BState; len?: number | null; shop?: Shop; got?: string[]; step?: number; pool?: PoolChoice | null; pay?: Pay; fac?: FaciliteChoice; seed?: string }

export default function SimWizard(props: SimWizardProps) {
  const { locale, kind, path, startHref, fresh, seed, taxMode, vatRate, hasiba, basic, methods, stages, cloture, amenagement, text } = props
  const { h, sim, wizard } = text
  const x = simStepsText(locale)
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const router = useRouter()
  const reduce = useRef(false)
  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }, [])

  // المرحلة تبدا بالأشغال الكبرى (سيف 23/12/2026)، والباقي يختارو هو في آخر الأسئلة
  // ── الأجوبة: القيم (للحساب وللعنوان، بالاختيار العادي في البلاصة اللي ما تجاوبتش) واللي جاوب عليهم (`got`)
  const hDefaults = useMemo<HState | null>(() => (hasiba ? { ...hasiba.params.defaults, type: 'maison', wilaya: '', area: 120, floors: 1, method: methods[0]?.code ?? '', stage: stages[0] } : null), [hasiba, methods, stages])
  const offer = (hasiba && props.offer) || null
  const [hs, setHs] = useState<HState | null>(hasiba ? { ...hasiba.initial, ...offer } : null)
  const [bs, setBs] = useState<BState | null>(basic ? basic.initial : null)
  const [len, setLen] = useState<number | null>(cloture?.initial ?? null)
  const [shop, setShop] = useState<Shop>(amenagement?.initial ?? { espace: null, surface: null })
  const [pool, setPool] = useState<PoolChoice | null>(props.pool ?? null)
  const facSet = kind === 'construction' && hasiba && props.facilite?.settings.enabled ? props.facilite.settings : null
  const [pay, setPay] = useState<Pay>(props.facilite?.initial || (offer && facSet) ? 'fac' : null)
  const [fac, setFac] = useState<FaciliteChoice | null>(props.facilite?.initial ?? (facSet ? firstChoice(facSet) : null))
  const allKeys = hasiba ? ['type', 'wilaya', 'area', 'floors', 'walls', 'foundation', 'bpe', 'method', 'sanitary', 'extras', 'standing', 'flooring', 'alu', 'door', 'stage'] : basic ? ['type', 'area', 'floors', 'method', 'stage', 'opts'] : []
  const [got, setGot] = useState<string[]>(() =>
    kind === 'construction'
      ? fresh
        ? offer
          ? OFFER_KEYS
          : []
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
  const [dir, setDir] = useState(0)
  const [nudge, setNudge] = useState(false)
  const [models, setModels] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [more, setMore] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const modelsRef = useRef<HTMLDivElement>(null)
  // المفتاح متاع الـ8 خطوات (alb-sim-*، المسبح ولّى خطوة وحدو 22/12/2026، والرقم المحفوظ متاع الخطوة تبدّل): خطوة محفوظة من المحاكي القديم (120 م² وكلّ شيء مختار، 14 سؤال) ما ترجعش
  const KEY = `alb-sim-${kind}-8`

  // ── الذاكرة: الزائر يرجع يلقى أجوبتو. العنوان فارغ: ديما. العنوان فيه أجوبة (الحاسبة في الصفحة الأولى، نموذج، «بدّل»):
  // كان هو نفس العنوان اللي كان فيه (اللغة الأخرى ولّا إعادة التحميل، سيف 22/12/2026: «i changed the language i lost all
  // my progress»)، وإلّا أجوبة الرابط هي اللي تبدا (lib/ds/wizard-memory.ts wizardSeed)
  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    // العرض يتحطّ مرّة وحدة: من بعد، إعادة تحميل الصفحة ترجّع اللي بدّلو هو (العرض يجي كان مع عنوان فارغ)
    if (offer) {
      const u = new URL(window.location.href)
      u.searchParams.delete(OFFER_PARAM)
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
    }
    const saved = readWizard<Saved>(KEY)
    if (!saved) return
    if (!fresh && saved.seed !== seed) return
    // مرحلة محفوظة وما اختارهاش هو (كانت «مع التشطيب» وحدها): الأشغال الكبرى
    const chose = Array.isArray(saved.got) && saved.got.includes('stage')
    if (saved.hs && hasiba) setHs({ ...hasiba.initial, ...saved.hs, ...(chose ? null : { stage: hasiba.initial.stage }), ...offer })
    if (saved.bs && basic) setBs({ ...basic.initial, ...saved.bs, ...(chose ? null : { stage: basic.initial.stage }) })
    if (saved.len === null || typeof saved.len === 'number') setLen(saved.len)
    if (saved.shop) setShop(saved.shop)
    if (saved.pool !== undefined) setPool(parsePool(saved.pool))
    if (!(offer && facSet) && (saved.pay === 'cash' || saved.pay === 'fac')) setPay(saved.pay)
    // دفعة ولّا مدّة تنحّات من الإدارة: الاختيار الأوّل يقعد
    if (facSet && saved.fac && facSet.downs.includes(saved.fac.down) && facSet.months.includes(saved.fac.months)) setFac({ down: saved.fac.down, months: saved.fac.months })
    if (Array.isArray(saved.got)) setGot([...new Set([...saved.got.filter((k) => typeof k === 'string'), ...(offer ? OFFER_KEYS : [])])])
    if (!offer && typeof saved.step === 'number' && saved.step >= 0) setStep(saved.step)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرّة وحدة، كي تتحلّ
  }, [])
  useEffect(() => {
    if (restored.current) writeWizard<Saved>(KEY, { hs: hs ?? undefined, bs: bs ?? undefined, len, shop, got, step, pool, pay, fac: fac ?? undefined, seed })
  }, [KEY, seed, hs, bs, len, shop, got, step, pool, pay, fac])

  // ── الحساب الحيني: 0 حتّى يكتب المساحة
  const floorsOf = simFloors
  // نفس الحساب ونفس الرابط اللي يعاود منو الخادم: lib/ds/sim-query.ts (tests/sim-steps.test.ts)
  // نفس حساب الخادم (runSimulation): نسبة الطريقة المختارة على النصف جاهز (البلوك أغلى بـ5 % من 22/12/2026)
  // الطريقة وحيوطها زوج واحد (lib/ds/build-way.ts، owner 09/12/2026): الحساب والرابط بحيوط الطريقة، حتّى قبل ما يجاوب
  // طريقة محفوظة في المتصفّح وتسكّرت من بعد من الإدارة: أوّل المفعّلة (التقليدي)، كيما الخادم (pickMethod)
  const hp = useMemo(() => (hs ? paired(methods.length > 0 && !methods.some((m) => m.code === hs.method) ? { ...hs, method: methods[0].code } : hs) : null), [hs, methods])
  const methodRate = hp ? (methods.find((m) => m.code === hp.method)?.rate ?? 0) : 0
  const r = useMemo(() => (hasiba && hp && got.includes('area') ? simLive(hp, hasiba.params, vatRate, methodRate) : null), [hasiba, hp, got, vatRate, methodRate])
  // المدّة: النصف جاهز بمدّتو (البلوك بالأيّام، والعادي 4 لـ6 أشهر)، نفس اللي تطلع في النتيجة (lib/hasiba.ts)
  const semi = r && hp && hasiba ? ordinaryMonths(hp.walls, hp.stage, r.levels, Number(hp.area) || 0, hasiba.params.durations.longArea) : null
  const dur = r && hp && h ? durationOf({ months: semi ?? r.months, days: blocDays(hp.walls, hp.stage, r.levels), semi: !!semi }, h) : null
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
  const houseTotal = r ? sumOf(main) : (clotureTotal ?? 0)
  const houseOther = r ? sumOf(other) : clotureTotal !== null ? (taxMode === 'ttc' ? clotureTotal / (1 + vatRate / 100) : clotureTotal * (1 + vatRate / 100)) : 0
  // «مسبح (اختياري)» داخل في المجموع، على سطر وحدو (owner 14/12: «the swimming pool is not getting into the calculations»):
  // وسطو في المجموع، وأقلّو وأكثرو في المدى؛ المتر المربّع والنسب للدار برك
  const poolIn = poolAdd(kind === 'construction' && r ? pool : null, main, vatRate)
  const poolOut = poolAdd(kind === 'construction' && r ? pool : null, other, vatRate)
  const total = houseTotal + poolIn.mid
  const totalOther = houseOther + poolOut.mid
  // «بالتقسيط» (lib/facilite.ts، نفس حساب الخادم): الأشغال الكبرى والثانوية برك، بالأداء. التشطيبات والمسبح بالخلاص العادي
  const partOf = (part: string) => (parts.includes(part) ? (pillars.find((p) => p.part === part)?.[main] ?? 0) : 0)
  const ft = FACILITE_TEXTS[locale]
  const facCash = facSet && r ? faciliteCash({ gros_oeuvre: partOf('gros_oeuvre'), second_oeuvre: partOf('second_oeuvre') }, main, vatRate) : 0
  const facPlan = facSet && fac && pay === 'fac' ? facilitePlan(facCash, fac, facSet.yearlyRate) : null
  const facFrom = facSet ? lowestMonthly(facCash, facSet) : null
  const facFinishes = Math.round(cashTtc(partOf('finitions'), main, vatRate))
  const facOthers = Math.round(cashTtc(poolIn.mid, main, vatRate))
  const facRow = (label: string, n: number) => (
    <li>
      <span>
        {label} <small>{ft.ttc}</small>
      </span>
      <b>
        <bdi dir="ltr">{formatNumber(n)}</bdi> <small>{L('د.ت', 'DT')}</small>
      </b>
      <span className="ds-words fac-words">{amountWords(n, locale)}</span>
    </li>
  )
  const margin = hasiba ? Math.round((mil(houseTotal) * Math.round(hasiba.params.rangePercent * 100)) / 10000) / 1000 : 0
  const low = houseTotal - margin + poolIn.low
  const high = houseTotal + margin + poolIn.high
  const qty = hs ? Math.min(Math.max(hs.area, AREA_MIN), AREA_MAX) : (len ?? 0)
  const unit = qty > 0 ? Math.round((houseTotal / qty) * 1000) / 1000 : 0
  const share = (n: number) => (houseTotal > 0 ? Math.round((n / houseTotal) * 100) : 0)
  const taxLabel = main === 'ttc' ? sim.taxTtc : sim.taxHt
  const otherLabel = other === 'ttc' ? sim.taxTtc : sim.taxHt
  const vat = `${formatPercent(vatRate)}`.replace(/[⁦⁩]/g, '')
  const perLabel = kind === 'cloture' ? L('للمتر الطولي', 'le mètre linéaire') : poolIn.mid > 0 ? `${h.perM2} · ${POOL_TEXT.houseOnly[locale]}` : h.perM2
  /** فيه رقم حيني (الحاسبة الذكية، ولّا السور بثمن منشور) — 0 قبل ما يجاوب */
  const live = !!hasiba || (!!cloture && cloture.rate > 0)
  const hasNumber = !!r || clotureTotal !== null

  // ── العدّ لين يوصل الرقم، ونفضة صغيرة كي يتبدّل (بلا حركة كي يطلب المتصفّح أقلّ حركة)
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

  // ── الورقات (التقدير في التليفون، النماذج): تتسكّر بـEscape، والتركيز يمشي ليها
  useEffect(() => {
    if (!sheet && !models) return
    if (sheet) closeRef.current?.focus()
    else modelsRef.current?.querySelector<HTMLButtonElement>('[data-preset]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSheet(false)
        setModels(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, models])

  // ── «شوف التقدير المفصّل»: نفس الأجوبة في العنوان، والخادم يعاود يحسب (رقم من المتصفّح ما يتصدّقش)
  const answers = (): URLSearchParams => {
    if (kind === 'construction' && hp) return simHasibaQuery(hp)
    const q = new URLSearchParams({ kind })
    if (kind === 'construction' && bs) {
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
  // «مسبح (اختياري)»: يمشي مع الأجوبة (h_pool)، والنتيجة تورّيه سطر وحدو، موش داخل في ثمن الدار
  const query = (): URLSearchParams => {
    const q = answers()
    if (kind === 'construction' && pool) q.set(POOL_PARAM, poolToParam(pool))
    if (facSet && pay === 'fac' && fac) q.set(FACILITE_PARAM, faciliteToParam(fac))
    return q
  }
  /** يكفي باش يتحسب: المساحة (الدار)، الطول (السور)، النوع والمساحة (المحلّ) */
  const ready = kind === 'construction' ? has('area') : kind === 'cloture' ? len !== null : !!shop.espace && shop.surface !== null
  const submit = () => router.push(`${path}?${query().toString()}#resultat`)
  /** «شوف التقدير»: كمّل الحساب («الإحصائيات»)، ويمشي للنتيجة */
  const finish = () => {
    noteVisit('sim_done')
    submit()
  }
  const reset = () => {
    forgetWizard(KEY)
    if (hDefaults) setHs(hDefaults)
    if (basic) setBs({ ...basic.initial, type: 'maison', area: 120, floors: 1, opts: {} })
    setLen(null)
    setShop({ espace: null, surface: null })
    setPool(null)
    setPay(null)
    if (facSet) setFac(firstChoice(facSet))
    setGot([])
    setModels(false)
    setSheet(false)
    setMore(false)
    setDir(-1)
    setStep(0)
  }

  // ── الخيارات
  const floorLabel = (n: number) => (n === 1 ? sim.floorGround : `${sim.floorPlus} ${n - 1}`)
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
      <NumberQ id="area" label={x.q.area} describedBy="sim-area-max" min={40} max={600} step={5} value={value} unit={text.sqm} placeholder={x.typeIn} hardMin={AREA_MIN} hardMax={AREA_MAX} onChange={onChange} />
      <p className="sx-hint" id="sim-area-max">
        {x.hint.area} {sim.areaBig} <bdi>{formatQuantity(AREA_MAX)}</bdi> {text.sqm}.
      </p>
    </>
  )
  const floorsQ = (s: { type: HousingType; floors: number }, onChange: (n: number) => void) => (
    <Stepper id="floors" legend={x.q.floors} value={has('floors') ? floorsOf(s) : null} min={has('type') && s.type === 'duplex' ? 2 : 1} max={FLOORS_MAX} label={floorLabel} less={x.floorsLess} more={x.floorsMore} empty={x.floorsPick} onChange={onChange} />
  )
  const methodQ = (value: string | null, onPick: (code: string) => void) => (
    <>
      <Choices id="method" legend={x.q.method} cols={2} dense options={methodOpts} value={value} onPick={onPick} />
      <p className="sx-hint sx-link">
        <Link href={`/${locale}/methodes`}>{text.compare}</Link>
      </p>
    </>
  )
  const stageQ = (value: string | null, onPick: (s: string) => void, legend: string) => <Choices id="reach" name="stage" legend={legend} cols={Math.min(3, stageOpts.length)} dense options={stageOpts} value={value} onPick={onPick} />

  // ── الخطوات، بالترتيب
  const steps: Step[] = []
  let applyPreset: ((set: Partial<HState>) => void) | null = null
  if (kind === 'construction' && hasiba && hs) {
    const params = hasiba.params
    const floorPrice = (f: (typeof FLOORINGS)[number]) => isolateNumbers(`${params.floor[`${f}Min`]} – ${params.floor[`${f}Max`]} ${h.dtPerM2}`)
    const region = hs.wilaya ? regionOf(params, hs.wilaya) : null
    // «كيفاش تتبنى؟» (owner 09/12/2026: «mix them … don't strip the details»): بطاقة لكلّ طريقة بكلّ تفاصيلها — الاسم والنسبة
    // من القاعدة، الحيوط وشرحها، وصف الطريقة، وزيادة الآجور كي الإدارة تحطّها (سطر «قرابة … كعبة للحيوط» تنحّى: سيف 22/12/2026)
    const ways: SxOpt[] = methods.map((m) => {
      const w = wallsOf(m.code)
      const extra = w === 'briques' ? params.go.briques : 0
      return {
        v: m.code,
        t: m.name,
        badge: m.badge ?? undefined,
        s: (
          <>
            {w && (
              <span className="sx-way-l sx-way-wall">
                <b>{h.wallsOpts[w].name}</b> · {h.wallsOpts[w].hint}
              </span>
            )}
            {m.summary && <span className="sx-way-l">{m.summary}</span>}
            {m.time && <span className="sx-way-l">{m.time}</span>}
            {extra > 0 && <span className="sx-way-l">{x.way.extra.replace('{n}', formatQuantity(extra))}</span>}
          </>
        ),
      }
    })
    const pickWay = (m: string) => {
      const w = wallsOf(m)
      if (w) setH({ method: m, walls: w }, 'method', 'walls')
      else setH({ method: m }, 'method')
    }
    applyPreset = (set: Partial<HState>) => {
      // حيوط النموذج تعطي طريقتها (سؤال واحد، 09/12/2026): بلوك ← البناء بالبلوك، آجور ← التقليدي — كي الطريقة مفعّلة
      const way = set.walls ? methodOfWalls(set.walls, methods.map((m) => m.code)) : null
      setHs((prev) => (prev ? { ...prev, ...set, ...(way ? { method: way } : {}) } : prev))
      setGot((prev) => [...new Set([...prev, ...PRESET_KEYS, ...(way ? ['method'] : [])])])
      setModels(false)
      // النموذج يعبّي، ويمشي للخطوة الأخيرة (وين يوصل البناء يختارو هو)
      setDir(1)
      setStep(Math.max(0, steps.findIndex((st) => st.id === 'end')))
    }
    steps.push(
      {
        id: 'project',
        title: x.s.project,
        icon: 'house',
        done: has('type') && has('wilaya') && !!hs.wilaya,
        body: () => (
          <>
            <Choices id="type" legend={x.q.type} cols={5} options={typeOpts} value={has('type') ? hs.type : null} onPick={(t) => setH({ type: t as HousingType }, 'type')} />
            <PickList
              id="wilaya"
              label={x.q.wilaya}
              value={has('wilaya') ? hs.wilaya : ''}
              options={hasiba.governorates}
              placeholder={h.wilayaPick}
              onChange={(w) => {
                if (w) setH({ wilaya: w }, 'wilaya')
                else {
                  setH({ wilaya: '' })
                  unmark('wilaya')
                }
              }}
            />
            {has('wilaya') && region && (
              <p className="sx-advice" title={locale === 'fr' ? region.advice_fr : region.advice_ar}>
                <Ico id="bulb" className="ico" />
                <span>{locale === 'fr' ? region.advice_fr : region.advice_ar}</span>
              </p>
            )}
            <button type="button" className="sx-models-btn" id="sim-presets" aria-haspopup="dialog" aria-expanded={models} aria-controls="sim-presets-list" onClick={() => setModels(true)}>
              <Ico id="star" className="i" />
              {x.fromModel}
            </button>
          </>
        ),
      },
      {
        id: 'size',
        title: x.s.size,
        icon: 'floor',
        done: has('area') && has('floors'),
        body: () => (
          <>
            {areaQ(has('area') ? hs.area : null, (n) => (n === null ? unmark('area') : setH({ area: n }, 'area')))}
            {floorsQ(hs, (f) => setH({ floors: f }, 'floors'))}
          </>
        ),
      },
      {
        // الطريقة وحيوطها سؤال واحد: اختيار واحد يعطي الزوز. ما فمّاش حتّى طريقة مفعّلة: سؤال الحيوط وحدو كيف قبل
        id: 'method',
        title: x.s.method,
        icon: 'bricks',
        hint: sim.laborIncluded,
        done: ways.length === 0 ? has('walls') : ways.length === 1 || has('method'),
        body: () =>
          ways.length > 1 ? (
            <>
              <Choices id="way" name="method" legend={x.q.way} cols={2} options={ways} value={has('method') ? hs.method : null} onPick={pickWay} />
              <p className="sx-hint sx-link">
                <Link href={`/${locale}/methodes`}>{text.compare}</Link>
              </p>
            </>
          ) : ways.length === 1 ? (
            // الطريقة الأخرى مسكّرة من الإدارة (manager 09/12/2026): ما فمّاش سؤال بجواب واحد — المتاحة تبان مختارة، بكلمة
            <div className="sx-q" data-q="way">
              <p className="sx-legend">{x.q.way}</p>
              <div className="sx-opt is-on sx-way-one">
                <span className="sx-opt-t">
                  {ways[0].t}
                  {ways[0].badge && <span className="sx-badge">{ways[0].badge}</span>}
                </span>
                <span className="sx-opt-s">{ways[0].s}</span>
                <span className="sx-tick" aria-hidden="true">
                  <Ico id="check" className="i" />
                </span>
              </div>
              <p className="sx-hint">{x.way.only}</p>
            </div>
          ) : (
            <Choices id="walls" name={HASIBA_KEYS.walls} legend={h.walls} cols={2} dense options={WALLS.map((w) => ({ v: w, t: h.wallsOpts[w].name, s: h.wallsOpts[w].hint }))} value={has('walls') ? hs.walls : null} onPick={(w) => setH({ walls: w as HState['walls'] }, 'walls')} />
          ),
      },
      {
        id: 'build',
        title: x.s.build,
        icon: 'crane',
        done: has('foundation') && has('bpe'),
        body: () => (
          <>
            <Choices id="found" name={HASIBA_KEYS.foundation} legend={h.foundation} cols={3} dense options={FOUNDATIONS.map((f) => ({ v: f, t: x.short.foundation[f], full: `${h.foundationOpts[f].name} · ${h.foundationOpts[f].hint}` }))} value={has('foundation') ? hs.foundation : null} onPick={(f) => setH({ foundation: f as HState['foundation'] }, 'foundation')} />
            <Choices
              id="bpe"
              name={HASIBA_KEYS.bpe}
              legend={x.q.bpe}
              cols={2}
              dense
              options={[
                { v: '1', t: h.yes, s: h.toggles.bpe.hint, badge: h.bpe.tag },
                { v: '0', t: h.no },
              ]}
              value={has('bpe') ? (hs.bpe ? '1' : '0') : null}
              onPick={(b) => setH({ bpe: b === '1' }, 'bpe')}
            />
          </>
        ),
      },
      {
        id: 'equip',
        title: x.s.equip,
        icon: 'bathtub',
        done: has('sanitary'),
        // الزيادات اختيارية: اللي ما علّمش عليها = لا (موش الاختيار العادي)
        leave: () => {
          if (!has('extras')) setH({ etanch: false, somfy: false, clim: false, solar: false }, 'extras')
        },
        body: () => (
          <>
            <Choices id="plumb" name={HASIBA_KEYS.sanitary} legend={x.q.sanitary} cols={2} dense options={SANITARY.map((s) => ({ v: s, t: h.sanitaryOpts[s].name, s: h.sanitaryOpts[s].hint }))} value={has('sanitary') ? hs.sanitary : null} onPick={(s) => setH({ sanitary: s as HState['sanitary'] }, 'sanitary')} />
            <Choices
              id="extras"
              legend={x.q.extras}
              optional={x.optional}
              cols={2}
              options={EXTRAS.map((k) => ({ v: k, t: h.toggles[k].name, s: h.toggles[k].hint }))}
              values={has('extras') ? EXTRAS.filter((k) => hs[k]) : []}
              onPick={(k, on) => setH({ ...(has('extras') ? {} : { etanch: false, somfy: false, clim: false, solar: false }), [k]: on }, 'extras')}
            />
          </>
        ),
      },
      {
        // المسبح سؤال وحدو (سيف 22/12/2026)، اختياري: يتعدّى بلا جواب. تقدير وحدو، يبان سطر وحدو في النتيجة
        id: 'pool',
        title: x.s.pool,
        icon: 'pool',
        hint: x.hint.pool,
        done: true,
        free: true,
        body: () => (
          <div className="sx-q" data-q="pool">
            <PoolOption locale={locale} value={pool} onChange={setPool} />
          </div>
        ),
      },
      {
        id: 'finish',
        title: x.s.finish,
        icon: 'palette',
        hint: x.hint.standing,
        done: has('standing') && has('flooring'),
        body: () => (
          <>
            {/* يختار معاه الأرضيات والنوافذ والأبواب (LEVEL_LINK، نفسها في «احسب داري») — وينجم يبدّلهم */}
            <Choices id="level" name={HASIBA_KEYS.standing} legend={x.q.standing} cols={3} dense options={STANDINGS.map((s) => ({ v: s, t: h.standingOpts[s].name, s: h.standingOpts[s].hint }))} value={has('standing') ? hs.standing : null} onPick={(s) => setH({ standing: s as HState['standing'], ...LEVEL_LINK[s as HState['standing']] }, 'standing', 'flooring', 'alu', 'door')} />
            <Choices id="floor" name={HASIBA_KEYS.flooring} legend={x.q.flooring} cols={3} dense options={FLOORINGS.map((f) => ({ v: f, t: h.flooringOpts[f], s: floorPrice(f) }))} value={has('flooring') ? hs.flooring : null} onPick={(f) => setH({ flooring: f as HState['flooring'] }, 'flooring')} />
          </>
        ),
      },
      {
        id: 'end',
        title: x.s.end,
        icon: 'roadmap',
        done: has('alu') && has('door') && (stages.length <= 1 || has('stage')),
        body: () => (
          <>
            <Choices id="windows" name={HASIBA_KEYS.alu} legend={x.q.alu} cols={3} dense options={ALUS.map((a) => ({ v: a, t: x.short.alu[a], full: h.aluOpts[a] }))} value={has('alu') ? hs.alu : null} onPick={(a) => setH({ alu: a as HState['alu'] }, 'alu')} />
            <Choices id="doors" name={HASIBA_KEYS.door} legend={x.q.door} cols={3} dense options={DOORS.map((d) => ({ v: d, t: x.short.door[d], full: h.doorOpts[d] }))} value={has('door') ? hs.door : null} onPick={(d) => setH({ door: d as HState['door'] }, 'door')} />
            {stages.length > 1 && stageQ(has('stage') ? hs.stage : null, (s) => setH({ stage: s as Stage }, 'stage'), x.q.stage)}
          </>
        ),
      }
    )
    // «كيفاش تحبّ تخلّص؟» سؤال وحدو في الآخر (سيف 22/12/2026: كان مخبّي بعد النتيجة): القسط يتحسب قدّامو
    if (facSet && fac)
      steps.push({
        id: 'pay',
        title: ft.title,
        icon: 'coins',
        done: pay !== null,
        body: () => (
          <>
            <Choices
              id="pay"
              labelledBy={T}
              cols={2}
              options={[
                { v: 'cash', t: ft.cash, s: ft.cashLine(props.facilite?.advance ?? 0) },
                { v: 'fac', t: ft.name, s: ft.nameLine(Math.min(...facSet.months), Math.max(...facSet.months)) },
              ]}
              value={pay}
              onPick={(p) => setPay(p === 'fac' ? 'fac' : 'cash')}
            />
            {pay === 'cash' && <FullCashNote locale={locale} price={facCash} settings={facSet} id="sx-full-cash" />}
            {pay === 'fac' && facCash > 0 && (
              <div className="sx-q" data-q="fac">
                <FacilitePanel
                  locale={locale}
                  cash={facCash}
                  vat={vatRate}
                  settings={facSet}
                  value={fac}
                  onChange={setFac}
                  more={
                    <>
                      {facFinishes > 0 && facRow(ft.finishes, facFinishes)}
                      {facOthers > 0 && facRow(ft.others, facOthers)}
                    </>
                  }
                />
              </div>
            )}
          </>
        ),
      })
  } else if (kind === 'construction' && basic && bs) {
    steps.push(
      { id: 'project', title: x.s.project, icon: 'house', done: has('type'), body: () => <Choices id="type" legend={x.q.type} cols={5} options={typeOpts} value={has('type') ? bs.type : null} onPick={(t) => setB({ type: t as HousingType }, 'type')} /> },
      {
        id: 'size',
        title: x.s.size,
        icon: 'floor',
        done: has('area') && has('floors'),
        body: () => (
          <>
            {areaQ(has('area') ? bs.area : null, (n) => (n === null ? unmark('area') : setB({ area: n }, 'area')))}
            {floorsQ(bs, (f) => setB({ floors: f }, 'floors'))}
          </>
        ),
      },
      {
        id: 'method',
        title: x.s.basicMethod,
        icon: 'trowel',
        hint: sim.laborIncluded,
        // طريقة وحدة (المحاكي بالتقليدي برك، سيف 18/12/2026): ما فمّاش سؤال بجواب واحد
        done: (methodOpts.length <= 1 || has('method')) && has('stage'),
        body: () => (
          <>
            {methodOpts.length > 1 && methodQ(has('method') ? bs.method : null, (m) => setB({ method: m }, 'method'))}
            {stageQ(has('stage') ? bs.stage : null, (s) => setB({ stage: s as Stage }, 'stage'), x.q.stageBasic)}
          </>
        ),
      }
    )
    if (basic.options.length > 0)
      steps.push({
        id: 'options',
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
                <NumberQ
                  key={o.code}
                  id={`opt-${o.code}`}
                  label={
                    <>
                      {o.name} <small>({sim.includedNote} {o.included})</small>
                    </>
                  }
                  min={0}
                  max={Math.max(o.max, 1)}
                  step={1}
                  value={Number(bs.opts[o.code] ?? o.included)}
                  unit=""
                  placeholder={String(o.included)}
                  onChange={(n) => setB({ opts: { ...bs.opts, [o.code]: n === null ? '' : String(n) } }, 'opts')}
                />
              ))}
          </>
        ),
      })
  } else if (kind === 'cloture') {
    steps.push({
      id: 'len',
      title: x.q.length,
      icon: 'wall',
      hint: x.hint.length,
      done: len !== null,
      body: () => <NumberQ id="len" labelledBy={T} min={10} max={500} step={5} value={len} unit={L('م', 'm')} placeholder={x.typeIn} hardMin={CLOTURE_LENGTH.min} hardMax={CLOTURE_LENGTH.max} onChange={setLen} />,
    })
  } else if (kind === 'amenagement') {
    steps.push({
      id: 'shop',
      title: x.s.shop,
      icon: 'shop',
      hint: L('كلّ نشاط عندو شبكاتو وتشطيباتو.', 'Chaque activité a ses réseaux et ses finitions.'),
      done: !!shop.espace && shop.surface !== null,
      body: () => (
        <>
          <Choices id="shop" name="espace" legend={x.q.espace} cols={4} options={SPACE_KINDS.map((s) => ({ v: s, t: text.spaces[s] }))} value={shop.espace} onPick={(s) => setShop((p) => ({ ...p, espace: s }))} />
          <NumberQ id="area" label={x.q.surface} min={AMENAGEMENT_AREA.min} max={1000} step={5} value={shop.surface} unit={text.sqm} placeholder={x.typeIn} hardMin={AMENAGEMENT_AREA.min} hardMax={AMENAGEMENT_AREA.max} onChange={(n) => setShop((p) => ({ ...p, surface: n }))} />
        </>
      ),
    })
  }
  const N = steps.length
  const at = Math.min(step, Math.max(0, N - 1))
  const cur = steps[at]
  const last = at === N - 1
  /** الخطوة الأخيرة: في التليفون التقدير يبان كامل تحتها (النتيجة)، والشريط العايم يتخبّى */
  const final = last

  // «الإحصائيات» (23/12/2026): أنهي سؤال وصلّو، باش نعرفو وين يوقفو الناس
  const curId = cur?.id
  useEffect(() => {
    if (curId) noteVisit('sim_step', `${at + 1}:${curId}`)
  }, [at, curId])

  // ── التنقّل
  const toTop = () => {
    const card = cardRef.current
    if (card) {
      const top = card.getBoundingClientRect().top
      if (top < 70) window.scrollTo({ top: window.scrollY + top - 90, behavior: reduce.current ? 'auto' : 'smooth' })
    }
  }
  const back = () => {
    if (at === 0) return
    setDir(-1)
    setStep(at - 1)
    setNudge(false)
    toTop()
  }
  // الخطوة الجديدة تتقرا (قارئ الشاشة) من عنوانها — كان كي تتبدّل، موش كي تتحلّ الصفحة
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) {
      moved.current = true
      return
    }
    titleRef.current?.focus({ preventScroll: true })
  }, [at])
  useEffect(() => {
    if (final) setSheet(false)
  }, [final])
  const canNext = !!cur && (cur.done || !!cur.free)
  const next = () => {
    if (!cur) return
    if (!canNext) {
      setNudge(true)
      return
    }
    cur.leave?.()
    if (last) {
      finish()
      return
    }
    setDir(1)
    setStep(at + 1)
    setNudge(false)
    toTop()
  }

  // ── التقدير
  const region = hasiba && hs && hs.wilaya ? regionOf(hasiba.params, hs.wilaya) : null
  const words = hasNumber ? amountWords(total, locale) : ''
  const q = r?.quantities
  // الموادّ اللي عندها قيمة برك (موش ستّة سطور فارغين)
  const quantities: [string, number, string][] = (
    q && hp
      ? ([
          [h.q.concrete, q.concreteM3, h.units.m3],
          [h.q.steel, q.steelTons, h.units.tons],
          [h.q.cement, q.cementBags, h.units.bags],
          [hp.walls === 'blocs' ? h.q.blocs : h.q.briques, q.wallUnits, h.units.pieces],
          [h.q.tiles, q.tilesM2, h.units.m2],
          [h.q.cales, q.cales, h.units.pieces],
        ] as [string, number, string][])
      : []
  ).filter(([, n]) => Number.isFinite(n) && n > 0)
  const someLeft = !!hasiba && hasNumber && steps.some((st) => !st.done)
  const brief =
    kind === 'cloture' ? (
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
    ) : null

  return (
    <>
      <div className={`wz-grid sx${sheet ? ' is-sheet' : ''}${final ? ' is-final' : ''}`} data-grid="">
        <div className="wz-main">
          <div className="wz-view" data-view="data">
            <div className="wz-card sx-card" ref={cardRef}>
              {N > 1 && <Progress at={at} total={N} word={x.step} of={x.of} />}
              {offer && at === 0 && <p className="sx-offer">{facSet ? x.offerFac : x.offer}</p>}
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
                    <div className="sx-qs">{cur.body()}</div>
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
                  <button className="wz-back" type="button" data-prev="" onClick={back}>
                    <Ico id="arrow" className="i" />
                    <span className="sx-back-t">{wizard.back}</span>
                  </button>
                )}
                <button className={`wz-next${last ? ' wz-next--dark' : ''}${canNext ? '' : ' is-off'}`} type="button" data-next="" aria-disabled={!canNext} onClick={next}>
                  {last ? (kind === 'construction' && hasiba ? h.see : kind === 'amenagement' ? L('كمّل', 'Continuer') : sim.calculate) : wizard.next}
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
              {region && (
                <span className="sx-est-region" data-e="region">
                  {' · '}
                  {locale === 'fr' ? region.label_fr : region.label_ar}
                </span>
              )}
            </h2>
            <button type="button" className="sx-close" ref={closeRef} aria-label={x.close} onClick={() => setSheet(false)}>
              <Ico id="close" className="i" />
            </button>
          </div>
          <div className="sx-est-body">
            {live ? (
              <div className="sx-sum">
                <p className="est-label">
                  {h.total} · {hs && r ? `${sim.stages[hs.stage].name} · ` : ''}
                  {taxLabel}
                </p>
                <p className={`est-total${pop ? ' is-pop' : ''}`} key={pop}>
                  <bdi className="num" dir="ltr" data-e="total">
                    {fmt(shown)}
                  </bdi>
                  <small>{L('د.ت', 'DT')}</small>
                </p>
                {hasNumber ? (
                  <p className="sx-words" data-e="words">
                    {words}
                  </p>
                ) : (
                  <p className="sx-words sx-zero" data-e="zero">
                    {kind === 'cloture' ? x.zeroCloture : x.zero}
                  </p>
                )}
                {poolIn.mid > 0 && (
                  <p className="sx-unit" data-e="pool">
                    {POOL_TEXT.house[locale]} <b><Dt v={houseTotal} locale={locale} /></b> + {POOL_TEXT.title[locale]} <b><Dt v={poolIn.mid} locale={locale} /></b> · {poolTotalTag(main, locale)}
                  </p>
                )}
                {hasNumber && (
                  <p className="sx-unit" data-e="unit">
                    <b>
                      <Dt v={unit} locale={locale} />
                    </b>{' '}
                    {perLabel}
                  </p>
                )}
                {facFrom !== null && (
                  <p className="sx-unit sx-fac" data-e="fac">
                    {facPlan ? `${ft.name}: ` : `${ft.from} `}
                    <b>
                      <bdi dir="ltr">{formatNumber(facPlan?.monthly ?? facFrom)}</bdi> {L('د.ت', 'DT')} TTC
                    </b>{' '}
                    {facPlan ? ft.monthly : ft.perMonth}
                    <Words v={facPlan?.monthly ?? facFrom} locale={locale} />
                  </p>
                )}
                {r && (
                  <div className="sx-mix">
                    <div className="est-bar" data-e="bar" aria-hidden="true">
                      {/* الأجزاء اللي موش داخلة في المرحلة ما تتحطّش (حتّى خيط فارغ) */}
                      {pillars.map((p, i) => (parts.includes(p.part) ? <span key={p.key} className={`c-${i + 1}`} style={{ flexGrow: Math.max(0.0001, p[main]) }} /> : null))}
                    </div>
                    <ul className="sx-parts" data-e="parts">
                      {pillars.map((p, i) => (
                        <li key={p.key} className={parts.includes(p.part) ? undefined : 'is-off'}>
                          <i className={`c-${i + 1}`} aria-hidden="true" />
                          {x.parts[p.key]} <bdi dir="ltr">{parts.includes(p.part) ? `${share(p[main])} %` : '—'}</bdi>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              // المحلّ (بلا رقم)، السور بلا ثمن منشور، والمحاكي القديم: الأجوبة والملاحظة، والرقم في الشاشة الجاية
              <div className="sx-sum">
                <p className="sx-brief" data-e="brief">
                  {brief}
                </p>
                {kind !== 'construction' && <p className="sx-words">{kind === 'cloture' ? text.clotureNoRate : text.amenagementNote}</p>}
              </div>
            )}
            {/* «كلّموني» (سيف 28/12/2026): في آخر سؤال السوم يبان كامل، وغادي كانو يخرجو */}
            {final && hasNumber && <CallMe locale={locale} query={query().toString()} />}
            {hasNumber && (
              <div className={`sx-more${more ? ' is-open' : ''}`}>
                <button type="button" className="sx-more-btn" aria-expanded={more} aria-controls="sx-more" onClick={() => setMore((o) => !o)}>
                  {x.details}
                  <Ico id="chev" className="i" />
                </button>
                {/* «التفاصيل»: الأداء، المدى، المدّة، الأجزاء بمبالغها وحروفها، والموادّ */}
                <div className="sx-more-body" id="sx-more" data-e="more">
                  <ul className="est-facts">
                    {/* المتر المربّع بحروفو، بعنوانو (موش سطر حروف وحدو تحت الشريط) */}
                    <li>
                      <Ico id="bricks" />
                      <span>
                        {perLabel}:{' '}
                        <b>
                          <Dt v={unit} locale={locale} />
                        </b>
                        <Words v={unit} locale={locale} />
                      </span>
                    </li>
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
                              <Dt v={low} locale={locale} />
                            </b>{' '}
                            {h.and}{' '}
                            <b data-e="hi">
                              <Dt v={high} locale={locale} />
                            </b>
                            <Words v={low} locale={locale} />
                            <Words v={high} locale={locale} />
                          </span>
                        </li>
                        <li>
                          <Ico id="clock" />
                          <span>
                            {h.duration}:{' '}
                            <b data-e="dur">
                              <bdi dir="ltr">
                                {dur?.min} – {dur?.max}
                              </bdi>{' '}
                              {dur?.unit}
                            </b>
                            {/* مدّة الإعدادات للدار كاملة، موش للأشغال الكبرى وحدها */}
                            {hs?.stage === 'gros_oeuvre' && <> ({dur?.note.replace(/\.$/, '')})</>}
                          </span>
                        </li>
                      </>
                    )}
                  </ul>
                  {r && (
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
                  )}
                  {quantities.length > 0 && (
                    <div className="sx-qty">
                      <p className="est-label">{h.quantities}</p>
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
                    </div>
                  )}
                  {someLeft && <p className="est-note sx-standard">{x.standard}</p>}
                </div>
              </div>
            )}
          </div>
          <div className="sx-est-foot">
            <button className="est-cta" type="button" data-go="estimate" disabled={!ready} onClick={finish}>
              {kind === 'construction' && hasiba ? h.see : kind === 'amenagement' ? L('كمّل', 'Continuer') : sim.calculate}
              <ArrowSwap />
            </button>
            <p className="est-note">
              {kind !== 'amenagement' && <>{L('تقدير تقريبي حسب أسعار السوق في تونس، يتثبّت بعد الدراسة.', 'Estimation approximative aux prix du marché tunisien, confirmée après étude.')}{' '}</>}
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

      {/* التليفون: شريط عايم تحت (المجموع والمتر)، ضغطة تطلّع التقدير كامل؛ في الخطوة الأخيرة يتخبّى (التقدير تحت الأسئلة) */}
      {!final && (
        <button type="button" className="sx-bar" data-bar="" aria-controls="est" aria-expanded={sheet} onClick={() => setSheet(true)}>
          <span className="sx-bar-t">
            <small>{live ? `${h.live} · ${hs && r ? `${sim.stages[hs.stage].name} · ` : ''}${taxLabel}` : sim.summaryTitle}</small>
            {live ? (
              <b className={`sx-bar-n${pop ? ' is-pop' : ''}`} key={pop}>
                <bdi dir="ltr" data-e="mini">
                  {fmt(shown)}
                </bdi>{' '}
                {L('د.ت', 'DT')}
              </b>
            ) : (
              <b className="sx-bar-sum" data-e="brief">
                {brief}
              </b>
            )}
            {live && hasNumber && (
              <small className="sx-bar-unit">
                <bdi dir="ltr">{fmt(unit)}</bdi> {L('د.ت', 'DT')} {perLabel}
              </small>
            )}
          </span>
          <span className="sx-bar-open">
            <span className="sr-only">{x.open}</span>
            <Ico id="chev" className="i" />
          </span>
        </button>
      )}
      {sheet && <button type="button" className="sx-scrim" aria-label={x.close} onClick={() => setSheet(false)} />}

      {/* «ابدأ من نموذج»: النماذج الأربعة في ورقة */}
      {models && applyPreset && hasiba && (
        <>
          <button type="button" className="sx-scrim sx-scrim--models" aria-label={x.close} onClick={() => setModels(false)} />
          <div className="sx-models" id="sim-presets-list" role="dialog" aria-modal="true" aria-labelledby="sx-models-t" ref={modelsRef}>
            <div className="sx-models-head">
              <h3 id="sx-models-t">{x.modelsTitle}</h3>
              <button type="button" className="sx-close" aria-label={x.close} onClick={() => setModels(false)}>
                <Ico id="close" className="i" />
              </button>
            </div>
            <p className="sx-hint">
              {x.modelsHint} {isolateNumbers(h.pricesUpdated.replace('{year}', String(hasiba.params.pricesYear)))}
            </p>
            <div className="pres" role="group" aria-label={h.presetsTitle}>
              {PRESETS.map((p) => (
                <button key={p.id} type="button" className="pre" data-preset={p.id} onClick={() => applyPreset?.(p.set)}>
                  <span className="pre-tag">{h.presets[p.id].tag}</span>
                  <span className="pre-m">
                    <bdi>{p.set.area}</bdi> <small>{text.sqm}</small>
                  </span>
                  <span className="pre-n">{h.presets[p.id].name}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  )
}
