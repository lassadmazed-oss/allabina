'use client'

import Link from 'next/link'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useHeaderAccount } from '@/components/HeaderAccount'
import { ArrowSwap, ExactInput, PaneTitle, WzCards, WzPills, WzRange, WzSelect, WzText, WzToggles, WzTop, type WzOpt } from '@/components/ds/wizard/fields'
import { WzHero, type WzStep } from '@/components/ds/wizard/WzHero'
import { Ic3d, Ico, v } from '@/components/ds/light'
import { amountWords } from '@/lib/amount-words'
import type { Locale } from '@/lib/i18n'
import type { PlanWorkKind } from '@/lib/work-kinds'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import { planWantedStart } from '@/lib/ds/plan-start'
import { forgetWizard, PLAN_SEED_IGNORE, readWizard, wizardSeed, writeWizard } from '@/lib/ds/wizard-memory'
import { PoolOption } from '@/components/pool/PoolOption'
import { describePool, parsePool, type PoolChoice } from '@/lib/pool/estimate'

/**
 * «ديفي على البلان» = devis.html + wizard.js (MODE 'devis') متاع التصميم (07/12/2026) كيما هو: مراحل الطلب فوق، البطاقة البيضاء
 * بمراحلها الأربعة (الموقع، القياس، الميزانية، البلان) بنفس الأسئلة لكلّ نوع (DEVIS)، «مشروعك» يتعبّى جنبها، ثمّ «ملخّص مشروعك».
 * نفس الحركة: الخطوة تدخل من جنبها، الولاية لازمة قبل ما نكمّلو، والمعطيات تتحفظ في المتصفّح (lib/ds/wizard-memory.ts: 30 يوم، حتّى كي تتسكّر الصفحة).
 *
 * الباكاند: «ابعثلنا» = نموذج الطلب في فضاء الحريف (/client/demandes/nouvelle) معبّي: الولاية، المدينة، المساحة، الطوابق،
 * الميزانية (كي يكتبها بالضبط)، البلان؛ والأجوبة اللي ما عندهاش خانة في الطلب (الشقق، تحت الأرض، الهيكل، التمويل، وقتاش يبدا،
 * الرخصة…) تتكتب في «الوصف» (?note=) — الإدارة تقراها في الدوسي. الزائر يعمل حسابو قبل (/client/entrer). البلان يتحطّ في
 * النموذج (الرفع يحتاج حساب)، و«ابعث مشروعك» بالاسم والتليفون متاع التصميم = الحساب نفسو.
 */

export type PlanInitial = { gov: string; city: string; surface: number | null; floors: number | null; budget: number | null; plan: '' | 'oui' | 'non' }

type Val = string | number | boolean | string[]
type Tx = [string, string]
type Opt = { v: string; t: Tx; s?: Tx }
type MF =
  | { id: string; type: 'range'; label: Tx; min: number; max: number; step: number; unit: Tx; plural?: Tx; exact?: boolean }
  | { id: string; type: 'pills'; label: Tx; options: Opt[] }
  | { id: string; type: 'cards'; label: Tx; cols: number; multi?: boolean; hint?: Tx; options: Opt[] }
  | { id: string; type: 'toggles'; label: Tx | null; items: { id: string; t: Tx; s?: Tx; ico: string }[] }
type Kind = { defaults: Record<string, Val>; area: string; levels?: string; measure: MF[] }

const M2: Tx = ['م²', 'm²']
const ADD: Tx = ['زيد على مشروعك', 'Ajoutez à votre projet']
/** القياس متاع كلّ نوع (DEVIS في wizard.js) — `area` = المساحة اللي تمشي للطلب، `levels` = الطوابق */
const DEVIS: Record<PlanWorkKind, Kind> = {
  immeuble: {
    defaults: { land: 400, levels: '3', units: 8, basement: '0', shops: false, lift: true },
    area: 'land',
    levels: 'levels',
    measure: [
      { id: 'land', type: 'range', label: ['مساحة الأرض', 'Surface du terrain'], min: 150, max: 5000, step: 10, unit: M2, exact: true },
      { id: 'levels', type: 'pills', label: ['عدد الطوابق', 'Nombre d’étages'], options: Array.from({ length: 8 }, (_, i) => ({ v: String(i + 1), t: [`أرضي + ${i + 1}`, `R + ${i + 1}`] as Tx })) },
      { id: 'units', type: 'range', label: ['عدد الشقق (تقريباً)', 'Nombre de logements (environ)'], min: 2, max: 80, step: 1, unit: ['شقّة', 'logement'], plural: ['شقق', 'logements'] },
      { id: 'basement', type: 'pills', label: ['طوابق تحت الأرض', 'Sous-sols'], options: [{ v: '0', t: ['بلا', 'Aucun'] }, { v: '1', t: ['طابق واحد', 'Un niveau'] }, { v: '2', t: ['زوز طوابق', 'Deux niveaux'] }] },
      { id: 'adds', type: 'toggles', label: ADD, items: [{ id: 'shops', t: ['محلّات في الطابق الأرضي', 'Commerces au rez-de-chaussée'], ico: 'shop' }, { id: 'lift', t: ['مصعد', 'Ascenseur'], ico: 'apartment' }] },
    ],
  },
  usine: {
    defaults: { land: 2000, covered: 1200, height: '8', frame: 'steel', offices: true, crane: false, dock: false },
    area: 'covered',
    measure: [
      { id: 'land', type: 'range', label: ['مساحة الأرض', 'Surface du terrain'], min: 500, max: 50000, step: 50, unit: M2, exact: true },
      { id: 'covered', type: 'range', label: ['المساحة المغطّاة', 'Surface couverte'], min: 200, max: 30000, step: 50, unit: M2, exact: true },
      { id: 'height', type: 'pills', label: ['العلو تحت السقف', 'Hauteur sous plafond'], options: [{ v: '6', t: ['6 م', '6 m'] }, { v: '8', t: ['8 م', '8 m'] }, { v: '10', t: ['10 م', '10 m'] }, { v: '12', t: ['12 م ولّا أكثر', '12 m ou plus'] }] },
      {
        id: 'frame',
        type: 'cards',
        label: ['نوع الهيكل', 'Type de structure'],
        cols: 3,
        options: [
          { v: 'steel', t: ['هيكل حديدي', 'Charpente métallique'], s: ['أسرع وأخفّ، للمساحات الكبيرة', 'Plus rapide et plus légère, pour les grandes surfaces'] },
          { v: 'concrete', t: ['خرسانة مسلّحة', 'Béton armé'], s: ['متين ويقاوم الحريق', 'Solide et résistant au feu'] },
          { v: 'precast', t: ['مسبق الصنع', 'Préfabriqué'], s: ['آجال قصيرة على الحضيرة', 'Délais courts sur le chantier'] },
        ],
      },
      { id: 'adds', type: 'toggles', label: ADD, items: [{ id: 'offices', t: ['مكاتب إدارية', 'Bureaux administratifs'], ico: 'laptop' }, { id: 'crane', t: ['رافعة جسرية (Pont roulant)', 'Pont roulant'], ico: 'crane' }, { id: 'dock', t: ['رصيف تحميل للشاحنات', 'Quai de chargement'], ico: 'equipment' }] },
    ],
  },
  extension: {
    defaults: { ext: 'up', area: 60, age: 'lt10', oldplan: false },
    area: 'area',
    measure: [
      { id: 'ext', type: 'cards', label: ['نوع التوسعة', 'Type d’extension'], cols: 3, options: [{ v: 'up', t: ['طابق فوق الدار', 'Un étage au-dessus'], s: ['نطلعو للفوق على البناء الموجود', 'On monte sur le bâtiment existant'] }, { v: 'side', t: ['بيوت جنب الدار', 'Des pièces à côté'], s: ['نوسّعو في الأرض اللي دايرة بالدار', 'On s’étend sur le terrain autour'] }, { v: 'both', t: ['الزوز', 'Les deux'] }] },
      { id: 'area', type: 'range', label: ['المساحة اللي تحبّ تزيدها', 'Surface à ajouter'], min: 10, max: 400, step: 5, unit: M2, exact: true },
      { id: 'age', type: 'pills', label: ['عمر البناء الموجود', 'Âge du bâtiment existant'], options: [{ v: 'lt10', t: ['أقل من 10 سنين', 'Moins de 10 ans'] }, { v: 'mid', t: ['10 – 30 سنة', '10 – 30 ans'] }, { v: 'gt30', t: ['أكثر من 30 سنة', 'Plus de 30 ans'] }] },
      { id: 'adds', type: 'toggles', label: null, items: [{ id: 'oldplan', t: ['عندي بلان الدار الموجودة', 'J’ai le plan de la maison existante'], s: ['يعاوننا نعرفو إذا الأساسات تهزّ طابق آخر.', 'Il nous aide à savoir si les fondations portent un étage de plus.'], ico: 'blueprint' }] },
    ],
  },
  existant: {
    defaults: { goal: 'finish', state: 'gros', area: 150, works: ['tiles', 'paint'] },
    area: 'area',
    measure: [
      { id: 'goal', type: 'cards', label: ['شنوّة تحبّ تعمل؟', 'Que voulez-vous faire ?'], cols: 3, options: [{ v: 'finish', t: ['نكمّل بناء ما كملش', 'Achever un bâtiment inachevé'] }, { v: 'renov', t: ['نجدّد بناء قديم', 'Rénover un bâtiment ancien'] }, { v: 'both', t: ['الزوز', 'Les deux'] }] },
      {
        id: 'state',
        type: 'cards',
        label: ['وين وصل البناء؟', 'Où en est le bâtiment ?'],
        cols: 3,
        options: [
          { v: 'gros', t: ['الأشغال الكبرى كاملة', 'Gros œuvre terminé'], s: ['الهيكل والحيوط واقفين', 'Structure et murs debout'] },
          { v: 'semi', t: ['نصف جاهز', 'À moitié prêt'], s: ['فيه شبكات وتلبيس', 'Réseaux et enduits faits'] },
          { v: 'old', t: ['قديم ومسكون', 'Ancien et habité'], s: ['يحتاج تجديد', 'À rénover'] },
        ],
      },
      { id: 'area', type: 'range', label: ['المساحة', 'Surface'], min: 20, max: 1500, step: 5, unit: M2, exact: true },
      {
        id: 'works',
        type: 'cards',
        multi: true,
        label: ['الأشغال المطلوبة', 'Travaux demandés'],
        hint: ['اختار كلّ ما تحتاج.', 'Choisissez tout ce qu’il vous faut.'],
        cols: 4,
        options: [
          { v: 'elec', t: ['الكهرباء', 'Électricité'] },
          { v: 'plumb', t: ['السباكة', 'Plomberie'] },
          { v: 'water', t: ['العزل المائي', 'Étanchéité'] },
          { v: 'tiles', t: ['الجليز والأرضيات', 'Carrelage et sols'] },
          { v: 'paint', t: ['الدهن', 'Peinture'] },
          { v: 'wood', t: ['النجارة والأبواب', 'Menuiserie et portes'] },
          { v: 'alu', t: ['الألومنيوم والشبابيك', 'Aluminium et fenêtres'] },
          { v: 'facade', t: ['الواجهة', 'Façade'] },
        ],
      },
    ],
  },
}

/** الميزانية، التمويل، وقتاش تبدا، البلان والرخصة (devisSteps) */
const BUDGETS: (Opt & { lo: number; hi: number })[] = [
  { v: 'lt100', t: ['أقل من 100 ألف د.ت', 'Moins de 100 000 DT'], lo: 0, hi: 100000 },
  { v: 'b250', t: ['100 – 250 ألف د.ت', '100 000 – 250 000 DT'], lo: 100000, hi: 250000 },
  { v: 'b500', t: ['250 – 500 ألف د.ت', '250 000 – 500 000 DT'], lo: 250000, hi: 500000 },
  { v: 'b1m', t: ['500 ألف – مليون د.ت', '500 000 DT – 1 million'], lo: 500000, hi: 1000000 },
  { v: 'gt1m', t: ['أكثر من مليون د.ت', 'Plus d’un million DT'], lo: 1000000, hi: Infinity },
  { v: 'unk', t: ['مازلت ما نعرفش', 'Je ne sais pas encore'], lo: -1, hi: -1 },
]
const rangeOf = (n: number) => BUDGETS.find((b) => n >= b.lo && n < b.hi)?.v ?? 'gt1m'
const FUND: Opt[] = [{ v: 'self', t: ['تمويل ذاتي', 'Fonds propres'] }, { v: 'bank', t: ['قرض بنكي', 'Prêt bancaire'] }, { v: 'mix', t: ['الزوز', 'Les deux'] }]
const START: Opt[] = [{ v: 'now', t: ['في أقرب وقت', 'Au plus vite'] }, { v: 'm3', t: ['خلال 3 شهور', 'Sous 3 mois'] }, { v: 'm6', t: ['خلال 6 شهور', 'Sous 6 mois'] }, { v: 'later', t: ['مازلت نخمّم', 'J’y réfléchis encore'] }]
const PLAN: Opt[] = [
  { v: 'yes', t: ['إي، عندي بلان', 'Oui, j’ai un plan'], s: ['تبعثهولنا في الخطوة الأخيرة', 'Vous l’envoyez à la dernière étape'] },
  { v: 'sketch', t: ['عندي رسم أوّلي', 'J’ai une esquisse'], s: ['كروكي ولّا فكرة مرسومة', 'Un croquis ou une idée dessinée'] },
  { v: 'no', t: ['لا، نحتاج معماري', 'Non, il me faut un architecte'], s: ['نعرّفوك بمعماري من اللَّبنة', 'Nous vous présentons un architecte d’AL LABINA'] },
]
const PERMIT: Opt[] = [{ v: 'ok', t: ['عندي رخصة', 'J’ai le permis'] }, { v: 'wip', t: ['في الطريق', 'En cours'] }, { v: 'no', t: ['مازال', 'Pas encore'] }]

type S = { gov: string; city: string; m: Record<string, Val>; budget: string; exact: number | null; fund: string; start: string; plan: string; permit: string; pool: PoolChoice | null }
/** «نحبّ مسبح» (lib/pool/estimate.ts) في «القياس»، للدار والعمارة، موش للمصنع */
const POOL_KINDS: PlanWorkKind[] = ['immeuble', 'extension', 'existant']

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')

export default function PlanWizard({
  locale,
  kind,
  name,
  icon,
  path,
  governorates,
  initial,
  fresh,
  seed,
  recap,
  phone,
}: {
  locale: Locale
  kind: PlanWorkKind
  name: string
  icon: string
  /** «/ar/commencer» */
  path: string
  governorates: { code: string; name: string }[]
  initial: PlanInitial
  /** العنوان بلا معطيات: نرجعو للي تحفظ في المتصفّح */
  fresh: boolean
  /** بصمة أجوبة العنوان، تتحسب في الخادم (lib/ds/wizard-memory.ts wizardSeedOf، بلا PLAN_SEED_IGNORE): نفس البصمة = الأجوبة المحفوظة ترجع */
  seed: string
  /** ?etape=recap بولاية */
  recap: boolean
  phone: { href: string; label: string }
}) {
  const fr = locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const X = (t: Tx) => (fr ? t[1] : t[0])
  const KEY = `alb-devis-${kind}`
  const K = DEVIS[kind]
  // البداية: افتراضات التصميم، فوقها اللي جاء في العنوان (الروابط القديمة)
  const start = (x: PlanInitial): S => {
    const m: Record<string, Val> = { ...K.defaults }
    if (x.surface !== null) m[K.area] = Math.round(x.surface)
    if (K.levels && x.floors !== null) m[K.levels] = String(clamp(x.floors - 1, 1, 8))
    return {
      gov: x.gov,
      city: x.city,
      m,
      budget: x.budget !== null ? rangeOf(x.budget) : '',
      exact: x.budget !== null && x.budget > 0 ? x.budget : null,
      fund: 'self',
      start: 'm3',
      plan: x.plan === 'non' ? 'no' : 'yes',
      permit: 'wip',
      pool: null,
    }
  }
  const [s, setS] = useState<S>(() => start(initial))
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(0)
  const [done, setDone] = useState<number[]>(() => (recap ? [0, 1, 2, 3] : []))
  const [view, setView] = useState<'data' | 'recap'>(recap ? 'recap' : 'data')
  const [bad, setBad] = useState(false)
  const [enter, setEnter] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)
  const wzRef = useRef<HTMLElement>(null)
  const reduce = useRef(false)
  const user = useHeaderAccount()?.user
  const citizen = !!user?.citizen

  // بصمة العنوان (lib/ds/wizard-memory.ts wizardSeed): العنوان فيه أجوبة ونفس العنوان اللي كان فيه (اللغة الأخرى ولّا
  // إعادة التحميل، سيف 22/12/2026) = الأجوبة المحفوظة ترجع؛ عنوان بأجوبة أخرى = أجوبتو هي اللي تبدا.
  // «الملخّص» يبدّل العنوان (writeUrl)، والبصمة المحفوظة تتبعو (here). الرجوع للذاكرة مرّة وحدة (restored): React في
  // التطوير يعاود الـ effects، والكتابة الأولى (القيم الأولى) ما لازمهاش تمسح اللي باش يرجع
  const here = useRef(seed)
  const restored = useRef(false)
  useEffect(() => {
    reduce.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (restored.current) return
    restored.current = true
    try {
      // تقعد كي تتسكّر الصفحة (lib/ds/wizard-memory.ts)
      const saved = readWizard<{ s?: Partial<S>; step?: number; done?: number[]; seed?: string }>(KEY)
      if (!saved) return
      if (!fresh && saved.seed !== seed) return
      if (saved.s && typeof saved.s === 'object') {
        const base = start(initial)
        setS({ ...base, ...saved.s, m: { ...base.m, ...(saved.s.m ?? {}) }, pool: parsePool(saved.s.pool) })
      }
      if (typeof saved.step === 'number' && saved.step >= 0 && saved.step < 4) setStep(saved.step)
      if (Array.isArray(saved.done)) setDone(saved.done.filter((n) => n >= 0 && n < 4))
    } catch {
      // المتصفّح الخاصّ: بلا ذاكرة
    }
    // مرّة وحدة كي تتحلّ الصفحة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (restored.current) writeWizard(KEY, { s, step, done, seed: here.current })
  }, [KEY, s, step, done, view])

  const set = (patch: Partial<S>) => {
    setS((p) => ({ ...p, ...patch }))
    if (bad && patch.gov) setBad(false)
  }
  const setM = (id: string, val: Val) => setS((p) => ({ ...p, m: { ...p.m, [id]: val } }))

  // ── الأسماء متاع الأجوبة (show() في wizard.js)
  const none = L('ما اخترتش', 'Non choisi')
  const unitOf = (f: Extract<MF, { type: 'range' }>, n: number) => X(f.plural && n % 100 >= 2 && n % 100 <= 10 ? f.plural : f.unit)
  const optT = (list: Opt[], val: Val) => {
    const o = list.find((x) => x.v === String(val))
    return o ? X(o.t) : none
  }
  const show = (f: MF): string => {
    const val = s.m[f.id]
    if (f.type === 'range') return `${group(Number(val))} ${unitOf(f, Number(val))}`
    if (f.type === 'toggles') return f.items.filter((it) => s.m[it.id]).map((it) => X(it.t)).join(L('، ', ', ')) || L('بلا', 'Aucun')
    if (f.type === 'cards' && f.multi) return ((val as string[]) ?? []).map((x) => { const o = f.options.find((y) => y.v === x); return o ? X(o.t) : '' }).filter(Boolean).join(L('، ', ', ')) || none
    return optT(f.options, val)
  }
  const govName = governorates.find((g) => g.code === s.gov)?.name ?? ''
  const dt = L('د.ت', 'DT')
  const budgetShow = s.exact !== null ? `${group(s.exact)} ${dt}` : optT(BUDGETS, s.budget)
  const stepNames = [L('الموقع', 'Le lieu'), L('القياس', 'Les mesures'), L('الميزانية', 'Le budget'), L('البلان', 'Le plan')]
  const rows: [string, string][][] = [
    [
      [L('الولاية', 'Gouvernorat'), govName || none],
      [L('المدينة', 'La ville'), s.city.trim() || L('ما كتبتش', 'Non renseignée')],
    ],
    [...K.measure.map((f): [string, string] => [f.label ? X(f.label) : L('زيد', 'En plus'), show(f)]), ...(s.pool ? [[L('المسبح', 'La piscine'), describePool(s.pool, locale)] as [string, string]] : [])],
    [
      [L('قدّاش الميزانية اللي عندك؟', 'Quel est votre budget ?'), budgetShow],
      [L('التمويل', 'Le financement'), optT(FUND, s.fund)],
      [L('وقتاش تحبّ تبدا؟', 'Quand voulez-vous commencer ?'), optT(START, s.start)],
    ],
    [
      [L('عندك بلان؟', 'Avez-vous un plan ?'), optT(PLAN, s.plan)],
      [L('رخصة البناء', 'Le permis de construire'), optT(PERMIT, s.permit)],
    ],
  ]
  const line = (i: number) => (i === 0 ? (govName ? `${govName}${s.city.trim() ? `${L('، ', ', ')}${s.city.trim()}` : ''}` : '—') : rows[i].slice(0, 2).map((r) => r[1]).join(' · '))
  const pct = Math.round((done.length / 4) * 100)

  // ── الطلب: الخانات اللي عندها بلاصة تمشي وحدها، والباقي في «الوصف»
  const carry = () => {
    const q = new URLSearchParams()
    if (s.gov) q.set('gov', s.gov)
    if (s.city.trim()) q.set('ville', s.city.trim())
    q.set('surface', String(s.m[K.area]))
    if (K.levels) q.set('etages', String(Number(s.m[K.levels]) + 1))
    if (s.exact !== null) q.set('budget', String(s.exact))
    q.set('plan', s.plan === 'no' ? 'non' : 'oui')
    // «وقتاش تحبّ تبدا؟» ← الشهر في خانة «ابعثلنا» (lib/ds/plan-start.ts)؛ «مازلت نخمّم» = بلا تاريخ
    const month = planWantedStart(s.start)
    if (month) q.set('wanted_start', month)
    return q
  }
  const note = () => [`${L('ديفي على البلان', 'Devis sur plan')} · ${name}`, ...rows.slice(1).flat().map(([a, b]) => `${a.replace(/\s*[؟?]\s*$/, '')}: ${b}`)].join('\n').slice(0, 1000)
  const writeUrl = (to: 'data' | 'recap') => {
    const q = new URLSearchParams({ type: kind })
    if (to === 'recap') {
      for (const [k, val] of carry()) q.set(k, val)
      q.set('etape', 'recap')
    }
    window.history.replaceState(window.history.state, '', `${path}?${q.toString()}`)
    here.current = wizardSeed(q.toString(), PLAN_SEED_IGNORE)
  }
  // «مشروعك» و«مشروع آخر»: البداية ديما، موش «كمّل مشروعك» («المسار المسكّر»، lib/ds/journey-resume.ts)
  const startNew = `${path}?${NEW_PROJECT_QUERY}`
  const target = `/${locale}/client/demandes/nouvelle?${new URLSearchParams([['travaux', kind], ...carry(), ['note', note()]]).toString()}`
  const sendHref = citizen ? target : `/${locale}/client/entrer?next=${encodeURIComponent(target)}`
  const loginHref = `/${locale}/connexion?next=${encodeURIComponent(target)}`

  const scrollTop = () => {
    const box = wzRef.current?.querySelector('.container')
    if (!box) return
    const top = box.getBoundingClientRect().top
    if (top < 70 || top > window.innerHeight * 0.55) window.scrollTo({ top: window.scrollY + top - 100, behavior: reduce.current ? 'auto' : 'smooth' })
  }
  const goStep = (i: number) => {
    if (i === step || i < 0 || i > 3) return
    setDir(i > step ? 1 : -1)
    setStep(i)
    const card = cardRef.current
    if (card) {
      const top = card.getBoundingClientRect().top
      if (top < 70) window.scrollTo({ top: window.scrollY + top - 100, behavior: reduce.current ? 'auto' : 'smooth' })
    }
  }
  const go = (to: 'data' | 'recap') => {
    if (to === view) return
    setView(to)
    setEnter((n) => n + 1)
    writeUrl(to)
    requestAnimationFrame(scrollTop)
  }
  const next = () => {
    if (step === 0 && !s.gov) {
      setBad(true)
      document.getElementById('q-wilaya')?.focus()
      return
    }
    setDone((d) => (d.includes(step) ? d : [...d, step]))
    if (step < 3) goStep(step + 1)
    else go('recap')
  }
  const reset = () => {
    forgetWizard(KEY)
    setS(start({ gov: '', city: '', surface: null, floors: null, budget: null, plan: '' }))
    setDone([])
    setBad(false)
    setDir(-1)
    setStep(0)
    go('data')
  }

  // ── الخانات (R.* في wizard.js)
  const sr = L('اختيارات', 'Choix')
  const opts = (list: Opt[]): WzOpt[] => list.map((x) => ({ v: x.v, t: X(x.t), s: x.s ? X(x.s) : undefined }))
  const field = (f: MF): ReactNode => {
    if (f.type === 'range') {
      return <WzRange key={f.id} id={f.id} label={X(f.label)} min={f.min} max={f.max} step={f.step} value={Number(s.m[f.id])} unit={X(f.unit)} unitOf={(x) => unitOf(f, x)} exact={f.exact ? L('ولّا اكتب المساحة بالضبط', 'ou tapez la surface exacte') : undefined} hardMin={1} hardMax={100000} onChange={(x) => setM(f.id, x)} />
    }
    if (f.type === 'pills') return <WzPills key={f.id} id={f.id} label={X(f.label)} options={opts(f.options)} value={String(s.m[f.id])} onPick={(x) => setM(f.id, x)} sr={sr} />
    if (f.type === 'cards') {
      const list = (s.m[f.id] as string[]) ?? []
      return <WzCards key={f.id} id={f.id} label={X(f.label)} hint={f.hint ? X(f.hint) : undefined} cols={f.cols} multi={f.multi} options={opts(f.options)} value={f.multi ? list : String(s.m[f.id])} onPick={(x, on) => setM(f.id, f.multi ? (on ? [...list, x] : list.filter((y) => y !== x)) : x)} sr={sr} />
    }
    return <WzToggles key={f.id} label={f.label ? X(f.label) : undefined} items={f.items.map((it) => ({ name: it.id, t: X(it.t), s: it.s ? X(it.s) : undefined, ico: it.ico, on: !!s.m[it.id] }))} onToggle={(nm, on) => setM(nm, on)} sr={sr} />
  }
  const panes = [
    <>
      <PaneTitle title={L('وين المشروع؟', 'Où est le projet ?')} lead={kind === 'existant' || kind === 'extension' ? L('الولاية والمدينة وين موجود البناء.', 'Le gouvernorat et la ville où se trouve le bâtiment.') : L('الولاية والمدينة اللي باش نبنيو فيها.', 'Le gouvernorat et la ville où nous allons construire.')} />
      <WzSelect id="wilaya" name="gov" label={L('الولاية', 'Gouvernorat')} value={s.gov} options={governorates} placeholder={L('اختار الولاية', 'Choisissez le gouvernorat')} required bad={bad} err={L('اختار الولاية باش نكمّلو', 'Choisissez le gouvernorat pour continuer')} onChange={(x) => set({ gov: x })} />
      <WzText id="city" name="ville" label={L('المدينة', 'La ville')} optional={L('اختياري', 'facultatif')} value={s.city} placeholder={L('مثلاً: ساقية الزيت', 'Par exemple : Sakiet Ezzit')} onChange={(x) => set({ city: x })} />
    </>,
    <>
      <PaneTitle title={L('القياس', 'Les mesures')} lead={L('أرقام تقريبية تكفي، نثبّتوها مع بعضنا بعد.', 'Des chiffres approximatifs suffisent : nous les confirmerons ensemble.')} />
      {K.measure.map(field)}
      {POOL_KINDS.includes(kind) && (
        <div className="wz-q" data-q="pool">
          <span className="wz-label">
            {L('مسبح', 'Piscine')} <span className="wz-opt-note">({L('اختياري', 'facultatif')})</span>
          </span>
          <PoolOption locale={locale} value={s.pool} onChange={(pool) => set({ pool })} />
        </div>
      )}
    </>,
    <>
      <PaneTitle title={L('الميزانية', 'Le budget')} lead={L('باش نقترحولك الأشغال اللي تنجم تعملها توّا وشنوّة تكمّل بعد. الكلفة والآجال يتثبّتو بعد الدراسة.', 'Pour vous proposer les travaux possibles maintenant et ce qui viendra ensuite. Coût et délais sont confirmés après l’étude.')} />
      <WzCards id="budget" label={L('قدّاش الميزانية اللي عندك؟', 'Quel est votre budget ?')} cols={3} options={opts(BUDGETS)} value={s.budget} onPick={(x) => set({ budget: x, exact: s.exact !== null && rangeOf(s.exact) === x ? s.exact : null })} sr={sr} />
      {/* زايد على التصميم: الطلب يحفظ الميزانية بالرقم، كيما كان النموذج قبل */}
      <div className="wz-q" data-q="budget-exact">
        <div className="rng-exact">
          <label htmlFor="qx-budget">{L('ولّا اكتب الميزانية بالضبط', 'ou tapez le montant exact')}</label>
          <span className="num-in">
            <ExactInput id="qx-budget" min={1} max={1_000_000_000} step={1000} value={s.exact} onLive={(n) => set({ exact: n, budget: rangeOf(n) })} onCommit={(n) => set(n === null ? { exact: null } : { exact: n, budget: rangeOf(n) })} />
            <span>{dt}</span>
          </span>
        </div>
        {s.exact !== null && <span className="ds-words">{amountWords(s.exact, locale)}</span>}
      </div>
      <WzPills id="fund" label={L('التمويل', 'Le financement')} options={opts(FUND)} value={s.fund} onPick={(x) => set({ fund: x })} sr={sr} />
      <WzPills id="start" label={L('وقتاش تحبّ تبدا؟', 'Quand voulez-vous commencer ?')} options={opts(START)} value={s.start} onPick={(x) => set({ start: x })} sr={sr} />
    </>,
    <>
      <PaneTitle title={L('البلان', 'Le plan')} lead={L('تبعثلنا البلان، ولا تختار معماري من اللَّبنة يعملّك البلان والتصوّر.', 'Vous nous envoyez le plan, ou vous choisissez un architecte d’AL LABINA pour le plan et la conception.')} />
      <WzCards id="plan" label={L('عندك بلان؟', 'Avez-vous un plan ?')} cols={3} options={opts(PLAN)} value={s.plan} onPick={(x) => set({ plan: x })} sr={sr} />
      {s.plan !== 'no' ? (
        <div className="wz-q" data-q="files">
          <span className="wz-label">
            {L('ابعثلنا البلان', 'Envoyez-nous le plan')} <span className="wz-opt-note">({L('اختياري', 'facultatif')})</span>
          </span>
          {/* الرفع يحتاج حساب: البلان يتحطّ في نموذج الطلب («ابعثلنا»)، موش هنا */}
          <div className="drop" style={{ cursor: 'default' }}>
            <Ic3d name="upload" size={60} className="ic3d drop-ic" />
            <span className="drop-t">
              {L('تحطّ البلان في الخطوة الأخيرة «ابعثلنا»', 'Vous joindrez le plan à la dernière étape « Envoyez-nous »')}
              <small>
                <bdi dir="ltr">PDF</bdi>
                {L('، ', ', ')}
                <bdi dir="ltr">DWG</bdi>
                {L('، ', ', ')}
                <bdi dir="ltr">JPG</bdi> {L('ولّا', 'ou')} <bdi dir="ltr">PNG</bdi>
              </small>
            </span>
          </div>
        </div>
      ) : (
        <div className="wz-q" data-q="archi">
          <p className="side-info">
            <Ic3d name="blueprint" size={48} />
            <span>
              <b>{L('نعرّفوك بمعماري', 'Nous vous présentons un architecte')}</b>
              {L('تختار معماري من اللَّبنة يعملّك البلان والتصوّر، ونكمّلو الطلب مع بعضنا.', 'Vous choisissez un architecte d’AL LABINA pour le plan et la conception, et nous complétons la demande ensemble.')}{' '}
              <Link className="fin-link" href={`/${locale}/architectes`}>
                {L('شوف المعماريين', 'Voir les architectes')} <Ico id="arrow" className="i" />
              </Link>
            </span>
          </p>
        </div>
      )}
      <WzPills id="permit" label={L('رخصة البناء', 'Le permis de construire')} options={opts(PERMIT)} value={s.permit} onPick={(x) => set({ permit: x })} sr={sr} />
    </>,
  ]

  const heroSteps: WzStep[] = [
    { key: 'project', label: L('مشروعك', 'Votre projet'), state: 'done', href: startNew },
    { key: 'data', label: L('المعطيات', 'Les données'), state: view === 'data' ? 'on' : 'done', onClick: () => go('data') },
    { key: 'recap', label: L('الملخّص', 'Le récapitulatif'), state: view === 'recap' ? 'on' : 'todo', onClick: done.length === 4 ? () => go('recap') : null },
    { key: 'send', label: L('ابعثلنا', 'Envoyez-nous'), state: 'todo', href: view === 'recap' ? sendHref : null },
  ]

  return (
    <>
      <WzHero steps={heroSteps} stepsLabel={L('مراحل الطّلب', 'Les étapes de la demande')} chipIcon="blueprint" chipSize={28} chip={L('ديفي على البلان', 'Devis sur plan')} title={<span data-kind-name="">{name}</span>} />

      <section className="wz" aria-label={L('الطلب', 'La demande')} ref={wzRef}>
        <div className="container">
          <div className="wz-grid" data-grid="">
            <div className="wz-main">
              {view === 'data' ? (
                <div key={`d${enter}`} className={`wz-view${enter ? ' is-enter is-back' : ''}`} data-view="data">
                  <div className="wz-card" ref={cardRef}>
                    <WzTop steps={stepNames} at={step} max={Math.min(3, Math.max(step, done.length))} onGo={goStep} label={L('مراحل المعطيات', 'Étapes des données')} />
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
                        {panes[step]}
                      </div>
                    </form>
                    <div className="wz-nav" data-nav="">
                      {step === 0 ? (
                        <Link className="wz-back" href={startNew}>
                          <Ico id="arrow" className="i" />
                          {L('مشروع آخر', 'Un autre projet')}
                        </Link>
                      ) : (
                        <button className="wz-back" type="button" data-prev="" onClick={() => goStep(step - 1)}>
                          <Ico id="arrow" className="i" />
                          {L('السابق', 'Précédent')}
                        </button>
                      )}
                      <button id="journey-next" className={`wz-next${step === 3 ? ' wz-next--dark' : ''}`} type="button" data-next="" onClick={next}>
                        {step === 3 ? L('شوف الملخّص', 'Voir le récapitulatif') : L('التالي', 'Suivant')}
                        <ArrowSwap />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div key={`r${enter}`} className={`wz-view${enter ? ' is-enter' : ''}`} data-view="recap" id="recap">
                  <div className="wz-card">
                    <div className="send-head">
                      <Ic3d name={icon} size={48} />
                      <div>
                        <h2>{L('ملخّص مشروعك', 'Le récapitulatif de votre projet')}</h2>
                        <p>{L('ثبّت المعطيات قبل ما تبعث. تنجم تبدّل أي حاجة.', 'Vérifiez les données avant d’envoyer. Vous pouvez tout modifier.')}</p>
                      </div>
                    </div>
                    <div className="recap">
                      {stepNames.map((title, i) => (
                        <section key={title} className="recap-sec" style={v({ '--k': i })}>
                          <div className="recap-head">
                            <b>{i + 1}</b>
                            <h3>{title}</h3>
                            <button
                              className="recap-edit"
                              type="button"
                              data-edit={i}
                              onClick={() => {
                                setDir(0)
                                setStep(i)
                                go('data')
                              }}
                            >
                              <Ico id="paint" className="i" />
                              {L('بدّل', 'Modifier')}
                            </button>
                          </div>
                          <dl>
                            {rows[i].map(([a, b], k) => (
                              <Fragment key={a}>
                                <dt>{a}</dt>
                                <dd>
                                  {b}
                                  {i === 2 && k === 0 && s.exact !== null && <span className="ds-words">{amountWords(s.exact, locale)}</span>}
                                </dd>
                              </Fragment>
                            ))}
                          </dl>
                        </section>
                      ))}
                    </div>
                    <div className="wz-nav">
                      <button className="wz-back" type="button" onClick={() => go('data')}>
                        <Ico id="arrow" className="i" />
                        {L('المعطيات', 'Les données')}
                      </button>
                      <Link id="journey-send" className="wz-next" href={sendHref}>
                        {L('التالي: ابعثلنا', 'Suivant : envoyez-nous')}
                        <ArrowSwap />
                      </Link>
                    </div>
                    {/* زايد على التصميم: الحساب وقت ما تبعث، و«عندي حساب» للي موش داخل كحريف */}
                    {!citizen && (
                      <p className="est-note ds-recap-account">
                        {user ? L('انت داخل بحساب موش حريف: اخرج وادخل بحساب حريف باش تبعث.', 'Vous êtes connecté avec un compte qui n’est pas client : changez de compte pour envoyer.') : L('تعمل حسابك باسمك وتليفونك وقت ما تبعث، موش قبل.', 'Vous créez votre compte avec votre nom et votre téléphone au moment d’envoyer, pas avant.')}{' '}
                        <Link href={loginHref}>{L('عندي حساب', 'J’ai un compte')}</Link>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <aside className="side" aria-label={L('مشروعك', 'Votre projet')}>
              <div className="side-card">
                <div className="side-top">
                  <span className="side-ic">
                    <Ic3d name={icon} size={64} eager />
                  </span>
                  <div>
                    <h2>{name}</h2>
                    <p>{L('ديفي على البلان', 'Devis sur plan')}</p>
                  </div>
                </div>
                <div className="side-prog">
                  <p className="side-prog-t">
                    <span>{L('مشروعك', 'Votre projet')}</span>
                    <b>{pct}%</b>
                  </p>
                  <div className="side-prog-bar" aria-hidden="true">
                    <i style={v({ '--p': `${pct}%` })}></i>
                  </div>
                </div>
                <ol className="side-list">
                  {stepNames.map((title, i) => (
                    <li key={title} className={done.includes(i) ? 'is-done' : undefined}>
                      <span className="side-dot">
                        <em>{i + 1}</em>
                        <Ico id="check" className="i" />
                      </span>
                      <div>
                        <small>{title}</small>
                        <b>{done.includes(i) ? line(i) : L('مازال', 'Pas encore')}</b>
                      </div>
                    </li>
                  ))}
                </ol>
                <button className="wz-reset" type="button" data-reset="" style={{ color: '#A9B0B8' }} onClick={reset}>
                  {L('عاود من الأوّل', 'Recommencer')}
                </button>
              </div>
              <p className="side-info">
                <Ic3d name="compass" size={44} eager />
                <span>
                  <b>{L('علاش على البلان؟', 'Pourquoi sur plan ?')}</b>
                  {L(
                    'العمارات، المصانع، التوسعات والبناء الموجود ما يتحسبوش بالمتر برك: فريق اللَّبنة يدرس البلان ويحضّرلك عرض أشغال واضح قبل التعاقد.',
                    'Immeubles, usines, extensions et bâtiments existants ne se chiffrent pas seulement au mètre : l’équipe AL LABINA étudie le plan et vous prépare une offre de travaux claire avant tout contrat.'
                  )}
                </span>
              </p>
              <a className="side-call" href={phone.href}>
                <span className="nu-ring">
                  <Ico id="phone" className="ico" />
                </span>
                <span>
                  {L('تحبّ تحكي معانا؟', 'Envie d’en parler ?')}
                  <b dir="ltr">{phone.label}</b>
                </span>
              </a>
            </aside>
          </div>
        </div>
      </section>
    </>
  )
}
