import Link from 'next/link'
import { permanentRedirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import HasibaForm from '@/components/HasibaForm'
import HasibaResultBlock from '@/components/HasibaResult'
import { hasibaWaText } from '@/lib/hasiba-text'
import Icon, { type IconName } from '@/components/Icon'
import OtherTax from '@/components/OtherTax'
import { otherTax } from '@/lib/other-tax'
import JourneySteps from '@/components/JourneySteps'
import PhoneDoor from '@/components/PhoneDoor'
import PublicHeader from '@/components/PublicHeader'
import SimAreaInput from '@/components/SimAreaInput'
import SimSummary from '@/components/SimSummary'
import StepForm, { QuickChips } from '@/components/StepForm'
import { Banner, Card, Field, Flash, btnGhost, btnGold, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { startChoicesAction } from '@/lib/actions/board'
import { saveSimulationAction } from '@/lib/actions/citizen-portal'
import type { Session } from '@/lib/auth'
import { isFaster, isSameCost, pickMethod } from '@/lib/construction'
import { formatMoney, formatPercent, formatQuantity, ltr, parseDecimal } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { AREA_MAX, AREA_MIN, FLOORS_MAX, HOUSING_TYPES, STAGE_PARTS, isStage, type HousingType } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, readyStages, runQuery, runSimulation } from '@/lib/simulator-data'
import { clientDoor } from '@/lib/sms'
import { AMENAGEMENT_AREA, BUDGET_MAX, CLOTURE_LENGTH, SPACE_KINDS, clotureCost, isSpaceKind, isWorkKind, type WorkKind } from '@/lib/work-kinds'
import { budgetVerdict, paymentPlan, type PayPart } from '@/lib/payment-plan'
import { publicGovernorates, publicHasBanks, publicHasiba, publicMethods, publicSimulatorConfig, publicStageLots } from '@/lib/public-cache'
import { choicesFromRecord, wilayaChoices, wilayaPlace } from '@/lib/hasiba'
import { SITE_URL, pageSeo } from '@/lib/seo'

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')

const AREA_PRESETS = [50, 80, 100, 120, 150, 200, 250, 300]
/** أيقونة كلّ نوع سكن في بطاقات الاختيار */
const TYPE_ICONS: Record<HousingType, IconName> = { maison: 'home', villa: 'tree', duplex: 'layers', appartement: 'building', autre: 'more' }
/**
 * «ابدأ من مثال» (الهويّة الصفراء، 05/12/2026 — من ملفّ صاحب المشروع، «عجبتني l'expérience»): أمثلة يعبّيو النموذج
 * برك (النوع، الطوابق، المساحة)؛ لا مستوى تشطيب ولا رقم فلوس. يبدّلهم كيف يحبّ
 */
const HOUSE_PRESETS: { type: HousingType; area: number; floors: number }[] = [
  { type: 'maison', area: 100, floors: 1 },
  { type: 'maison', area: 160, floors: 2 },
  { type: 'duplex', area: 180, floors: 2 },
  { type: 'villa', area: 220, floors: 2 },
]

/** خطوة من النموذج: رقمها في مربّع فحمي بكتابة صفراء، كيما ملفّ صاحب المشروع */
function SimStep({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card sim-step rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="display flex items-center gap-3 text-base font-bold text-ink sm:text-lg">
        <span className="sim-step-num num">{String(n).padStart(2, '0')}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** علامة الاختيار في البطاقة: دائرة (ولا مربّع للخانات) تتعبّى فحمي بعلامة صفراء كي يختار */
function Tick({ square = false }: { square?: boolean }) {
  return (
    <span className={`sim-tick ${square ? 'sim-tick-square' : ''}`} aria-hidden="true">
      <Icon name="check" className="size-3.5" />
    </span>
  )
}
const KIND_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
/** الأمتار المقترحة للسور: من سور صغير إلى «380 متراً» مثال صاحب المشروع */
const LENGTH_PRESETS = [20, 40, 60, 100, 150, 200, 380]
/** ألوان شريط «كيفاش نخلّص؟»: التسبقة بالذهبي، والمراحل بالأزرق من الأغمق للأفتح بترتيب الإنجاز */
const PAY_TONES: Record<'advance' | PayPart, string> = {
  advance: 'bg-gold-light',
  gros_oeuvre: 'bg-brand',
  second_oeuvre: 'bg-brand/65',
  finitions: 'bg-brand/40',
  extras: 'bg-brand/20',
}

/**
 * المحاكي (§6) — شاشة بشاشة: «كلّ بوطون نزلو عليه يهزّنا لانترفاس أخرى، مش لازمني نهبط لوطة باش
 * نفهم شنوّة اللي صار … الكو يهزّني للريزلتا، والريزلتا تهزّني لريزلتا أخرى» (صاحب المشروع، 20/11/2026).
 *
 *   1. النوع: في «ابدأ مشروعك» — شاشة الأنواع واحدة (مسار واحد، 21/11/2026: «مش احسب الكلفة وحدها،
 *      واختار ما يدخل لدارك وحدها، وابدأ مشروعك وحدها»). المحاكي بلا نوع يرجع إليها.
 *   2. المعطيات: نموذج النوع وحده.
 *   3. التقدير: في أعلى الشاشة، والنموذج لا يُعاد عرضه («عدّل المعطيات» يرجع إليه).
 *   4. الخطوة الجاية: زرّها تحت الرقم مباشرة وفي آخر الشاشة («كيفاش باش يدخل في الأكسيون؟») —
 *      الاختيارات للمحلّ، و«ابعثلنا» للسور. والدار (23/11/2026): «شنوّة تحبّ تعمل توّا؟» — «ابعث مطلبك
 *      توّا» أوّلاً، و«اختار التشطيبات قبل» اختيارية («ما نحبّش نختار تشطيبات، هي أوبسيون … ما
 *      تخلّينيش ندور في سيركل فيسيو»). والتقدير للمرحلة اللي اختارها وحدها («طلبت الأشغال الكبرى،
 *      تعطيني كان الأشغال الكبرى»)؛ المرحلة الأخرى رابط صغير لمن يحبّ يقارن.
 *
 * الدار كما كانت: أشغال كبرى ونصف جاهز، و«تشطيب كامل» من اختيارات صاحبها. السور بالمتر الطولي
 * (ثمنه من الإدارة؛ صفر = لا رقم). التهيئة بلا أشغال كبرى: كلفتها اختياراته، ومعه المعماري الداخلي.
 * كلّ شيء في العنوان (GET) ويُحسب على الخادم: النتيجة تُقرأ، تُعاد، وتُشارَك.
 *
 * «Le résultat du simulateur est indicatif» (§6.3): يُعرض مدىً، ومعه التنبيه.
 */
export type SimulatorQuery = Record<string, string | string[] | undefined>

/**
 * السرعة (06/12/2026): نفس المحاكي في جوج صفحات. ./page.tsx يقرا الجلسة والعنوان في كلّ طلب (`known` = الجلسة).
 * ./r/[key] للزائر بلا جلسة، بالمعطيات اللي في روابط النماذج (النوع، المساحة، الطوابق، الطريقة، المرحلة): النتيجة
 * تتحضّر مرّة وتتخبّى لكلّ زائر (`known` undefined: زائر، والرأس يجيب الحساب في المتصفّح).
 */
export default async function SimulatorView({ locale, sp, known }: { locale: Locale; sp: SimulatorQuery; known?: Session | null }) {
  const t = getDict(locale)
  const w = t.works
  const j = t.journey
  const [session, cachedConfig, methods, stageLots, hasiba, governorates, smsSettings, hasBanks] = await Promise.all([
    known,
    publicSimulatorConfig(),
    publicMethods(),
    publicStageLots(),
    publicHasiba(),
    publicGovernorates(),
    getSmsSettings(),
    publicHasBanks(),
  ])
  const config = session?.kind === 'staff' ? await getSimulatorConfig() : cachedConfig

  // من يدير الإعدادات يعاين قبل النشر؛ غيره لا يرى رقماً قبله
  const preview = !config.settings.published && session?.kind === 'staff' && (session.permissions.has('rates.simulator') || session.permissions.has('rates.publish'))
  const open = config.settings.published || preview
  // «الحاسبة الذكية» (05/12/2026): مفتوحة من الإدارة ← شاشة ملفّ صاحب المشروع، والثلاث ركائز
  const smart = hasiba.enabled
  const stages = readyStages(config, open, hasiba)
  const options = config.options.filter((o) => o.is_active && o.amount > 0)
  const path = `/${locale}/simulateur`
  const citizen = !!session?.citizenId

  // النوع: ما في العنوان؛ وروابط قديمة (?type=…، ?method=bloc) تعني الدار
  const legacy = ['type', 'area', 'floors', 'stage', 'method'].some((k) => one(sp[k]) !== '')
  const asked0: WorkKind | null = isWorkKind(one(sp.kind)) ? (one(sp.kind) as WorkKind) : legacy ? 'construction' : null
  // شاشة الأنواع واحدة: «ابدأ مشروعك». المحاكي خطوته الثانية والثالثة، لا باب وحده
  const start = `/${locale}/commencer`
  // دائم (308، أوديت 04/12/2026): Google ما يعاودش يعدّو صفحة
  if (asked0 === null) permanentRedirect(start)
  const kind: WorkKind = asked0
  const editing = one(sp.edit) === '1'

  // ── الدار
  const asked = kind === 'construction' && one(sp.area) !== ''
  const run = asked && stages.length > 0 ? await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: one(sp.method) }, preview) : null
  // الطريقة المعلَّمة في النموذج: ما حُسب به، أو ما في العنوان، أو التقليدي
  const method = (run?.ok ? run.method : pickMethod(methods, one(sp.method)))?.code ?? ''
  const type = (HOUSING_TYPES as readonly string[]).includes(one(sp.type)) ? one(sp.type) : 'maison'
  // بلا اختيار: أتمّ مرحلة — المجموع الكامل أوّل ما يُسأل عنه
  const asking = one(sp.stage)
  const stage = isStage(asking) && stages.includes(asking) ? asking : stages[stages.length - 1]
  const area = one(sp.area) || '120'
  // بعد الحساب نعرض ما حُسب فعلاً (الدوبلكس طابقان على الأقلّ)، لا ما كُتب في العنوان
  const floors = run?.ok ? String(run.input.floors) : one(sp.floors) || '1'

  // نفس المدخلات، لتُحفظ أو ليرجع إليها بعد الدخول أو ليعدّلها
  const query = new URLSearchParams()
  if (run?.ok) {
    query.set('kind', 'construction')
    query.set('type', run.type)
    query.set('area', String(run.input.area))
    query.set('floors', String(run.input.floors))
    query.set('stage', run.stage)
    if (run.method) query.set('method', run.method.code)
    for (const [key, value] of runQuery(run)) query.set(key, value)
  }
  const back = `${path}?${query.toString()}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  // ── السور: الطول بالمتر الطولي × ثمن المتر (من الإدارة، ومنشوراً)
  const lengthRaw = one(sp.ml)
  const lengthValue = lengthRaw ? parseDecimal(lengthRaw) : null
  const lengthOk = lengthValue !== null && lengthValue >= CLOTURE_LENGTH.min && lengthValue <= CLOTURE_LENGTH.max
  const clotureRate = open ? config.cloture_ml_rate : 0
  const clotureTotal = lengthOk ? clotureCost(lengthValue, clotureRate) : null

  // ── التهيئة: نوع المحلّ والمساحة — بلا رقم: كلفتها اختياراته
  const space = isSpaceKind(one(sp.espace)) ? one(sp.espace) : ''
  const surfaceRaw = one(sp.surface)
  const surfaceValue = surfaceRaw ? parseDecimal(surfaceRaw) : null
  const surfaceOk = surfaceValue !== null && surfaceValue >= AMENAGEMENT_AREA.min && surfaceValue <= AMENAGEMENT_AREA.max

  const done = (kind === 'construction' && !!run?.ok) || (kind === 'cloture' && lengthOk) || (kind === 'amenagement' && !!space && surfaceOk)
  // «كيفاش نخلّص؟» (24/11/2026): شاشة وحدها بعد التقدير (?pay=1) — «كلّ بوطون … لانترفاس أخرى»
  const paying = one(sp.pay) === '1' && kind === 'construction'
  const view: 'form' | 'result' | 'pay' = done && !editing ? (paying ? 'pay' : 'result') : 'form'
  // مدخلات غير صالحة: الرجوع إلى النموذج بتنبيه، لا نتيجة فارغة
  const invalid = !editing && ((kind === 'cloture' && lengthRaw !== '' && !lengthOk) || (kind === 'amenagement' && (surfaceRaw !== '' || one(sp.espace) !== '') && !(space && surfaceOk)))

  const kindQuery =
    kind === 'cloture' && lengthOk
      ? `kind=cloture&ml=${lengthValue}`
      : kind === 'amenagement' && space && surfaceOk
        ? `kind=amenagement&espace=${space}&surface=${surfaceValue}`
        : kind === 'construction'
          ? query.toString()
          : `kind=${kind}`
  const editHref = `${path}?${kindQuery}&edit=1#sim-steps`
  // «نطلبو منه اسمه ورقم التليفون … نتبعوه من أوّل لحظة» (23/11/2026): إن فتحت الإدارة الباب، الزائر يكتب
  // داره ثمّ اسمه ورقمه، ويشوف التقدير بعد الكود. الحساب يُعاد هنا بعد الدخول: لا رقم يُعرض قبله.
  // من هو داخل (حريف، فريق، شريك) معروف: يشوف مباشرة. والمحلّ بلا رقم: لا باب عليه.
  const resultHref = `${path}?${kindQuery}#sim-steps`
  // نفس الباب على «كيفاش نخلّص؟»: فيها أرقام التقدير
  // الحاسبة الذكية: «المبلغ يبان بالكل، الكود بركة كي يبعث المطلب» (05/12/2026) — لا باب قبل التقدير متاع الدار
  const gated = (view === 'result' || view === 'pay') && smsSettings.gate_estimate && !session && ((kind === 'construction' && !smart) || (kind === 'cloture' && clotureTotal !== null))
  const flow = gated ? await codeFlow() : null

  // «30% تسبقة، والباقي حسب كلّ مرحلة تكمل» (24/11/2026): الجدول من التقدير نفسو (lib/payment-plan.ts)
  const plan = run?.ok ? paymentPlan({ gros_oeuvre: run.result.gros_oeuvre, second_oeuvre: run.result.second_oeuvre, finitions: run.result.finitions, extras: run.result.extras }, config.settings.advance_percent) : null
  const payHref = `${path}?${query.toString()}&pay=1#sim-pay`
  // عرض كلّ خلصة في شريط «كيفاش نخلّص؟»: نسبتها من المجموع (الشريط زينة، والأرقام في الجدول تحتو)
  const payShare = (amount: number): string => (plan && plan.total > 0 ? `${(amount / plan.total) * 100}%` : '0%')
  // «قدّاش عندك توّا؟»: يكتبو في الشاشة (رقم في العنوان، لا اسم ولا تليفون)
  const budgetRaw = one(sp.budget)
  const budgetParsed = budgetRaw ? parseDecimal(budgetRaw) : null
  const budget = budgetParsed !== null && budgetParsed >= 0 && budgetParsed <= BUDGET_MAX ? budgetParsed : null
  const verdict = plan && budget !== null ? budgetVerdict(budget, plan.advance) : null
  // ما عندوش التسبقة ونصف جاهز: نفس الدار بالأشغال الكبرى وحدها، تسبقتها أصغر
  const smallerStage = run?.ok && run.stage !== 'gros_oeuvre' && stages.includes('gros_oeuvre') ? (() => {
    const q = new URLSearchParams(query)
    q.set('stage', 'gros_oeuvre')
    if (budget !== null) q.set('budget', String(budget))
    return `${path}?${q.toString()}&pay=1#sim-pay`
  })() : null
  // المطلب بنفس المعطيات؛ ومن لم يدخل يمرّ بالتسجيل ثمّ يصل إليه
  const requestHref = (q: string) => `/${locale}/citoyen/demandes/nouvelle?${q}`
  const viaSignup = (target: string) => `/${locale}/citoyen/entrer?next=${encodeURIComponent(target)}`
  // المطلب يتبعث بحساب حريف. الزرّ يبان لأيّ واحد (صاحب المشروع جرّب بحساب الفريق وما لقاهش، 23/11/2026):
  // الحريف يمشي مباشرة، الزائر يعمل حسابه، وحساب آخر (الفريق، شريك) يتعدّى على «أنت داخل بهذا الحساب» —
  // يخرج، يدخل بحساب حريف، ويرجع لنفس الشاشة (الوجهة تبقى معه: logoutAction)
  const otherAccount = !!session && !citizen
  const asClient = (target: string) => (citizen ? target : otherAccount ? `/${locale}/connexion?next=${encodeURIComponent(target)}` : viaSignup(target))

  // زرّ «الخطوة الجاية»: داره (أو محلّه) كما حسبها هنا تمشي معه للكاتالوج — الحريف في لوحته، والزائر
  // في متصفّحه حتّى يعمل حسابه. نفس الزرّ تحت الرقم وفي آخر الشاشة
  const choicesButton = (fields: Record<string, string>, label: string, id: string, tone: 'gold' | 'quiet' = 'gold') => (
    <form action={startChoicesAction} className="grid sm:block">
      <input type="hidden" name="locale" value={locale} />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="then" value="choix" />
      <button id={id} type="submit" className={`${tone === 'gold' ? btnGold : btnGhost} min-h-13 w-full gap-2 px-6 text-base sm:w-auto`}>
        {label}
        <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
      </button>
    </form>
  )
  const houseFields: Record<string, string> = run?.ok
    ? {
        housing_type: run.type,
        area_m2: String(run.input.area),
        floors: String(run.input.floors),
        stage: run.stage,
        ...(run.method ? { construction_method: run.method.code } : {}),
        // اختيارات الحاسبة (`h_…`) والخيارات (`opt_…`): تقعد مع داره حتّى «ابعثلنا» (أوديت 05/12/2026)
        ...Object.fromEntries(runQuery(run)),
      }
    : {}
  const shopFields: Record<string, string> = { work_kind: 'amenagement', space_kind: space, housing_type: 'autre', area_m2: String(surfaceValue ?? ''), floors: '1' }
  const clotureRequest = requestHref(`travaux=cloture&ml=${lengthValue}`)
  // «ابعث مطلبك توّا» (23/11/2026): داره بمدخلات التقدير نفسها تمشي لشاشة «ابعثلنا» — الحريف مباشرة،
  // والزائر يعمل حسابه ثمّ يصل إليها. لا اسم ولا رقم في العنوان: نوع الدار، مساحتها، طوابقها، المرحلة والطريقة
  const houseSend = requestHref(`travaux=construction&${new URLSearchParams([...query].filter(([key]) => key !== 'kind')).toString()}`)
  const sendButton = (id: string) => (
    <Link id={id} href={asClient(houseSend)} className={`${btnGold} min-h-13 w-full gap-2 px-6 text-base sm:w-auto`}>
      {j.sendNow}
      <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
    </Link>
  )
  // «ابدأ من مثال»: نفس النموذج معبّى بالمثال (edit=1: يبقى النموذج، والحساب كي يضغط)
  const presetHref = (p: (typeof HOUSE_PRESETS)[number]) => {
    const q = new URLSearchParams({ kind: 'construction', type: p.type, area: String(p.area), floors: String(p.floors) })
    if (method) q.set('method', method)
    if (stage) q.set('stage', stage)
    q.set('edit', '1')
    return `${path}?${q.toString()}#sim-form`
  }
  // «كيف يتوزّع التقدير» والتفصيل: أقسام المرحلة المختارة، والخيارات التكميلية إن اختير منها شيء
  // الحاسبة الذكية: أسامي ركائزها (الهيكل، التجهيز والشبكات، التشطيب والنجارة)
  const snap = run?.ok ? (run.result.hasiba ?? null) : null
  // المجموع بالأساس الآخر: ركائز المرحلة بالملّيم، كيما الطباعة والإدارة (موش تحويل المجموع — فرق مليم، أوديت 05/12/2026)
  const snapOther =
    snap && run?.ok
      ? (() => {
          const other = config.settings.tax_mode === 'ttc' ? snap.ht : snap.ttc
          const parts = STAGE_PARTS[run.stage] as readonly string[]
          const keys = [['p1', 'gros_oeuvre'], ['p2', 'second_oeuvre'], ['p3', 'finitions']] as const
          return keys.filter(([, part]) => parts.includes(part)).reduce((acc, [key]) => acc + Math.round(other[key] * 1000), 0) / 1000
        })()
      : undefined
  const partNames = snap ? [t.hasiba.pillars.p1.title, t.hasiba.pillars.p2.title, t.hasiba.pillars.p3.title] : [t.sim.grosOeuvre, t.sim.secondOeuvre, t.sim.finitions]
  const splitParts = run?.ok
    ? (
        [
          ['gros_oeuvre', partNames[0], run.result.gros_oeuvre],
          ['second_oeuvre', partNames[1], run.result.second_oeuvre],
          ['finitions', partNames[2], run.result.finitions],
          ['extras', t.sim.extras, run.result.extras],
        ] as const
      ).filter(([part, , amount]) => (part === 'extras' ? amount > 0 : (STAGE_PARTS[run.stage] as readonly string[]).includes(part)))
    : []
  const splitShare = (amount: number): number => (run?.ok && run.result.total > 0 ? (amount / run.result.total) * 100 : 0)
  // «ملخّص التقدير» للطباعة، وواتساب الشركة بملخّص جاهز (نصّ عادي: بلا علامات العزل)
  const printHref = `${path}/imprimer?${query.toString()}`
  const wilayaName = snap?.wilaya ? wilayaPlace(governorates, snap.wilaya) : null
  const waText =
    run?.ok && snap
      ? hasibaWaText(t, locale, {
          project: `${t.requests.types[run.type]} · ${formatQuantity(run.input.area)} ${t.projects.squareMeters} · ${floorLabel(run.input.floors)} · ${wilayaName ? `${nameOf(locale, wilayaName)} · ` : ''}${locale === 'fr' ? snap.region.label_fr : snap.region.label_ar}`,
          stage: `${t.sim.stages[run.stage].name} · ${t.hasiba.standingOpts[snap.choices.standing].name}`,
          total: run.result.total,
          tax: config.settings.tax_mode,
          url: `${SITE_URL}${back}`,
        })
      : ''
  // الدار في الحاسوب: النموذج وملخّصه جنب بعضهم، والتقدير وبقيّة الشاشة جنب بعضهم
  const wide = kind === 'construction' && stages.length > 0 && (view === 'form' || (view === 'result' && !gated && !!run?.ok))

  // المرحلة الأخرى لنفس الدار: رابط، لا رقم يُعرض بلا طلب
  const otherStages = run?.ok ? stages.filter((x) => x !== run.stage) : []
  const stageHref = (x: string) => {
    const other = new URLSearchParams(query)
    other.set('stage', x)
    return `${path}?${other.toString()}#sim-steps`
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur" />

      <main className={`mx-auto max-w-3xl px-4 py-5 sm:py-10 ${wide ? 'lg:max-w-6xl' : ''}`}>
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{t.sim.title}</h1>
        <Flash ok={one(sp.ok)} err={one(sp.err)} t={t} />
        {preview && (
          <div className="mt-3">
            <Banner tone="warn">{t.sim.previewNote}</Banner>
          </div>
        )}

        {/* أين هو: مشروعك › المعطيات › التقدير › الاختيارات › ابعثلنا — نفس شريط «ابدأ مشروعك»، وما سبق يُرجع إليه بضغطة */}
        <JourneySteps id="sim-steps" t={t} steps={journeySteps(kind)} current={view === 'form' ? 'data' : 'estimate'} hrefs={{ project: start, data: view !== 'form' ? editHref : null }} />

        {/* ── 2. المعطيات ── */}
        {view === 'form' && (
          <section id="sim-form" className="mt-4 scroll-mt-20">
            <h2 className="display mb-3 flex items-center gap-2 text-lg font-bold text-brand">
              <Icon name={KIND_ICONS[kind!]} className="size-6" />
              {w.kinds[kind!]}
            </h2>
            {(invalid || (run && !run.ok)) && (
              <div className="mb-3">
                <Banner tone="bad">{run && !run.ok && run.reason === 'unpublished' ? t.err.simulator_closed : t.err.simulator_invalid}</Banner>
              </div>
            )}

            {kind === 'construction' &&
              (stages.length === 0 ? (
                <Card title={t.sim.closedTitle}>
                  <p className="text-sm text-muted">{t.sim.closedBody}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={asClient(requestHref('travaux=construction'))} className={btnPrimary}>
                      {t.space.deposit}
                    </Link>
                  </div>
                </Card>
              ) : smart ? (
                <HasibaForm
                  locale={locale}
                  action={`${path}#sim-steps`}
                  params={hasiba.params}
                  vatRate={config.settings.vat_rate}
                  taxMode={config.settings.tax_mode}
                  initial={{
                    ...choicesFromRecord(sp as Record<string, unknown>, hasiba.params),
                    type: type as HousingType,
                    area: Number(area) || 120,
                    floors: Number(floors) || 1,
                    method,
                    stage,
                  }}
                  governorates={wilayaChoices(governorates).map((g) => ({ code: g.code, name: nameOf(locale, g) }))}
                  methods={methods.map((x) => ({
                    code: x.code,
                    name: nameOf(locale, x),
                    summary: (locale === 'fr' ? x.summary_fr : x.summary_ar) ?? '',
                    badge: x.discount_rate > 0 ? null : isSameCost(x) ? (isFaster(x) ? 'same_faster' : 'same') : null,
                    cheaper: x.discount_rate > 0 ? `${t.build.cheaper} ${formatPercent(x.discount_rate)}` : null,
                  }))}
                  stages={stages}
                  text={{
                    h: t.hasiba,
                    types: t.requests.types,
                    stages: t.sim.stages,
                    wizard: t.journey.wizard,
                    squareMeters: t.projects.squareMeters,
                    floorGround: t.sim.floorGround,
                    floorPlus: t.sim.floorPlus,
                    taxHt: t.sim.taxHt,
                    taxTtc: t.sim.taxTtc,
                    vatRate: t.sim.vatRate,
                    methodTitle: t.build.label,
                    sameCost: t.build.sameCost,
                    faster: t.build.faster,
                  }}
                />
              ) : (
                <form method="get" action={`${path}#sim-steps`} id="sim-form-el" className="grid gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
                  <input type="hidden" name="kind" value="construction" />
                  <div className="grid gap-4 lg:col-span-7">
                    {/* «ابدأ من مثال» (ملفّ صاحب المشروع): نوع، طوابق ومساحة — يعبّيو النموذج برك، بلا رقم فلوس */}
                    <div id="sim-presets" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                      <p className="display text-base font-bold text-ink">{t.sim.presetsTitle}</p>
                      <p className="mt-0.5 text-xs leading-6 text-muted">{t.sim.presetsHint}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                        {HOUSE_PRESETS.map((p) => {
                          const on = p.type === type && String(p.area) === area && String(p.floors) === floors
                          return (
                            <Link key={`${p.type}-${p.area}`} href={presetHref(p)} aria-current={on ? 'true' : undefined} className="sim-example">
                              <span className="flex items-center justify-between gap-2">
                                <Icon name={TYPE_ICONS[p.type]} className="size-5" />
                                <span className="sim-example-area">
                                  <span className="num">{formatQuantity(p.area)}</span> {t.projects.squareMeters}
                                </span>
                              </span>
                              <span className="mt-2 block font-bold text-ink">{t.requests.types[p.type]}</span>
                              <span className="num block text-xs text-muted">{floorLabel(p.floors)}</span>
                            </Link>
                          )
                        })}
                      </div>
                    </div>

                    <SimStep n={1} title={t.sim.step1}>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                        {HOUSING_TYPES.map((x) => (
                          <label key={x} className="sim-choice sim-choice-tile">
                            <input type="radio" name="type" value={x} defaultChecked={x === type} className="sr-only" />
                            <Icon name={TYPE_ICONS[x]} className="sim-choice-icon size-6" />
                            <span>{t.requests.types[x]}</span>
                            <Tick />
                          </label>
                        ))}
                      </div>
                    </SimStep>

                    <SimStep n={2} title={t.sim.step2}>
                      <div className="grid gap-5">
                        <SimAreaInput
                          id="sim-area"
                          name="area"
                          label={t.sim.areaShort}
                          hint={t.sim.areaHint}
                          exact={t.sim.areaExact}
                          unit={t.projects.squareMeters}
                          min={AREA_MIN}
                          max={AREA_MAX}
                          presets={AREA_PRESETS}
                          listId="sim-area-presets"
                          defaultValue={area}
                        />
                        {/* العمارات والمشاريع الكبرى: الحدّ الأقصى يُقال، فلا يكتشفه الباعث العقاري برسالة خطأ */}
                        <p className="-mt-3 text-xs text-muted">
                          {t.sim.areaBig} <span className="num font-semibold text-ink-soft">{formatQuantity(AREA_MAX)}</span> {t.projects.squareMeters}.
                        </p>
                        <fieldset id="sim-floors">
                          <legend className="mb-2 text-sm font-semibold text-ink">{t.sim.floors}</legend>
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                            {Array.from({ length: FLOORS_MAX }, (_, i) => i + 1).map((n) => (
                              // «طابق أرضي فقط» أطول من «أرضي + 1»: ياخو بلاصتين على التليفون
                              <label key={n} className={`sim-choice sim-choice-chip ${n === 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
                                <input type="radio" name="floors" value={n} defaultChecked={String(n) === floors} className="sr-only" />
                                <span className="num">{floorLabel(n)}</span>
                                <Tick />
                              </label>
                            ))}
                          </div>
                          <p className="mt-2 text-xs text-muted">{t.sim.floorsHint}</p>
                        </fieldset>
                      </div>
                    </SimStep>

                    {/* «عندنا زوز طرق في البناء»: التقليدي والبلوك — «نفس الكلفة · أسرع» (05/12/2026)، ولّا «أقلّ بنسبة» كي ترجع نسبة في اللوحة */}
                    <SimStep n={3} title={t.build.label}>
                      <div id="sim-methods" className="grid gap-2 sm:grid-cols-2">
                        {methods.map((x) => (
                          <label key={x.code} className="sim-choice sim-choice-card">
                            <input type="radio" name="method" value={x.code} defaultChecked={x.code === method} className="sr-only" />
                            <span className="min-w-0 flex-1">
                              <span className="block">{nameOf(locale, x)}</span>
                              {x.discount_rate > 0 ? (
                                <span className="mt-1 inline-block rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-bold text-ink">
                                  {t.build.cheaper} <span className="num">{formatPercent(x.discount_rate)}</span>
                                </span>
                              ) : (
                                isSameCost(x) && (
                                  <span className="mt-1 inline-block rounded-full bg-gold-light px-2 py-0.5 text-[11px] font-bold text-ink">
                                    {t.build.sameCost}
                                    {isFaster(x) && ` · ${t.build.faster}`}
                                  </span>
                                )
                              )}
                              <span className="mt-1 block text-xs leading-5 font-normal text-muted">{locale === 'fr' ? x.summary_fr : x.summary_ar}</span>
                            </span>
                            <Tick />
                          </label>
                        ))}
                      </div>
                      <p className="mt-3 text-xs">
                        <Link href={`/${locale}/methodes`} className="font-semibold text-brand underline underline-offset-4">
                          {t.build.compare}
                        </Link>
                      </p>
                    </SimStep>

                    <SimStep n={4} title={t.sim.step3}>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {stages.map((x) => (
                          <label key={x} className="sim-choice sim-choice-card">
                            <input type="radio" name="stage" value={x} defaultChecked={x === stage} className="sr-only" />
                            <span className="min-w-0 flex-1">
                              <span className="block">{t.sim.stages[x].name}</span>
                              <span className="mt-1 block text-xs leading-5 font-normal text-muted">{t.sim.stages[x].hint}</span>
                            </span>
                            <Tick />
                          </label>
                        ))}
                      </div>
                      <p className="mt-3 text-xs font-semibold text-ink-soft">{t.sim.laborIncluded}</p>
                    </SimStep>

                    {options.length > 0 && (
                      <SimStep n={5} title={t.sim.step4}>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {options.map((o) =>
                            o.input === 'count' ? (
                              <Field key={o.code} label={nameOf(locale, o)} hint={`${t.sim.includedNote} ${formatQuantity(o.included)}`}>
                                <input
                                  id={`sim-${o.code}`}
                                  name={`opt_${o.code}`}
                                  type="number"
                                  dir="ltr"
                                  min={0}
                                  max={o.max_count}
                                  step={1}
                                  defaultValue={one(sp[`opt_${o.code}`]) || String(o.included)}
                                  className="ui-input"
                                />
                              </Field>
                            ) : (
                              <label key={o.code} className="sim-choice sim-choice-card self-end">
                                <input type="checkbox" name={`opt_${o.code}`} defaultChecked={one(sp[`opt_${o.code}`]) !== ''} className="sr-only" />
                                <span className="min-w-0 flex-1">{nameOf(locale, o)}</span>
                                <Tick square />
                              </label>
                            )
                          )}
                        </div>
                      </SimStep>
                    )}
                  </div>

                  {/*
                    «ملخّص مشروعك» (ملفّ صاحب المشروع): فحمي، لاصق جنب النموذج في الحاسوب، وفي التليفون في آخر النموذج
                    بزرّ الحساب. يتبدّل مع كلّ اختيار — بلا أرقام فلوس: التقدير يتحسب في الخادم ويبان في الشاشة الجاية
                  */}
                  <aside id="sim-summary" className="sim-dark rounded-2xl p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5">
                    <p className="sim-dark-eyebrow">{t.sim.summaryTitle}</p>
                    <SimSummary
                      formId="sim-form-el"
                      initial={{ type, area, floors, method, stage }}
                      rows={[
                        { name: 'type', label: t.sim.step1, kind: 'choice', options: Object.fromEntries(HOUSING_TYPES.map((x) => [x, t.requests.types[x]])) },
                        { name: 'area', label: t.sim.areaShort, kind: 'area', unit: t.projects.squareMeters },
                        { name: 'floors', label: t.sim.floors, kind: 'floors', ground: t.sim.floorGround, plus: t.sim.floorPlus },
                        { name: 'method', label: t.build.label, kind: 'choice', options: Object.fromEntries(methods.map((x) => [x.code, nameOf(locale, x)])) },
                        { name: 'stage', label: t.sim.stage, kind: 'choice', options: Object.fromEntries(stages.map((x) => [x, t.sim.stages[x].name])) },
                      ]}
                    />
                    <button type="submit" className={`${btnGold} mt-5 min-h-13 w-full gap-2 text-base`}>
                      {t.sim.calculate}
                      <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
                    </button>
                    <p className="mt-2.5 text-center text-xs leading-6 text-muted">{t.sim.summaryNote}</p>
                  </aside>
                </form>
              ))}

            {kind === 'cloture' && (
              <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
                <input type="hidden" name="kind" value="cloture" />
                <div className="wiz-shell rounded-3xl border border-line bg-surface p-5 shadow-[var(--shadow-sm)] sm:p-7">
                  <Field label={w.length}>
                    <input
                      id="sim-ml"
                      name="ml"
                      type="number"
                      dir="ltr"
                      required
                      min={CLOTURE_LENGTH.min}
                      max={CLOTURE_LENGTH.max}
                      step="any"
                      list="sim-ml-presets"
                      defaultValue={lengthRaw || '100'}
                      className="ui-input num text-lg font-bold"
                    />
                    <datalist id="sim-ml-presets">
                      {LENGTH_PRESETS.map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  </Field>
                  <QuickChips
                    targetId="sim-ml"
                    options={LENGTH_PRESETS.map((n) => ({ value: String(n), label: `${formatQuantity(n)} ${w.mlUnit}` }))}
                  />
                  <div className="mt-6 flex justify-end border-t border-line pt-5">
                    <button type="submit" className={`${btnGold} min-h-12 w-full gap-2 px-6 text-base sm:w-auto`}>
                      {t.sim.calculate}
                      <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
                    </button>
                  </div>
                </div>
              </form>
            )}

            {kind === 'amenagement' && (
              <form method="get" action={`${path}#sim-steps`} className="grid gap-4">
                <input type="hidden" name="kind" value="amenagement" />
                <StepForm
                  steps={[
                    { id: 'space', label: j.wizard.stepSpace, required: ['espace'] },
                    { id: 'surface', label: j.wizard.stepSurface, required: ['surface'] },
                  ]}
                  labels={{ back: j.wizard.back, next: j.wizard.next, skip: j.wizard.skip, submit: t.sim.calculate }}
                  cancelHref={start}
                  cancelLabel={j.otherProject}
                >
                  <fieldset className="grid gap-3">
                    <legend className="display text-xl font-extrabold text-ink">{w.space}</legend>
                    <div id="sim-spaces" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {SPACE_KINDS.map((x, i) => (
                        <label key={x} className="sim-choice sim-choice-card justify-between">
                          <input type="radio" name="espace" value={x} required defaultChecked={space ? x === space : i === 0} className="sr-only" />
                          <span>{w.spaces[x]}</span>
                          <Tick />
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="grid gap-3">
                    <h3 className="display text-xl font-extrabold text-ink">{w.surface}</h3>
                    <input
                      id="sim-surface"
                      name="surface"
                      type="number"
                      dir="ltr"
                      required
                      min={AMENAGEMENT_AREA.min}
                      max={AMENAGEMENT_AREA.max}
                      step="any"
                      aria-label={w.surface}
                      defaultValue={surfaceRaw || '100'}
                      className="ui-input num text-lg font-bold"
                    />
                    <QuickChips
                      targetId="sim-surface"
                      options={[40, 80, 120, 200, 350].map((n) => ({ value: String(n), label: `${formatQuantity(n)} ${t.projects.squareMeters}` }))}
                    />
                  </div>
                </StepForm>
              </form>
            )}
          </section>
        )}

        {/* ── 3. النتيجة: في أعلى الشاشة ── */}
        {/* ── الباب قبل التقدير: مشروعه كما كتبه (بلا رقم)، ثمّ الاسم والرقم ── */}
        {gated && (
          <section id="sim-gate" className="mt-4 scroll-mt-20">
            <Card title={t.sms.gateTitle} className="border-gold-light">
              <p className="text-sm text-ink-soft">
                {t.sim.project}:{' '}
                {kind === 'construction' && run?.ok ? (
                  <>
                    {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(run.input.floors)}</span> ·{' '}
                    {t.sim.stages[run.stage].name}
                    {run.method && ` · ${nameOf(locale, run.method)}`}
                  </>
                ) : (
                  <>
                    {w.kinds.cloture} · <span className="num">{formatQuantity(lengthValue ?? 0)}</span> {w.mlUnit}
                  </>
                )}
              </p>
              <p className="mt-2 mb-4 text-sm leading-7 text-ink">{t.sms.gateBody}</p>
              {flow ? (
                <PhoneDoor locale={locale} t={t} next={resultHref} idPrefix="gate" submit={t.sms.gateSubmit} />
              ) : (
                <Link id="gate-signup" href={clientDoor(locale, resultHref, false)} className={`${btnGold} min-h-12 w-full text-base sm:w-auto`}>
                  {t.sms.gatePassword}
                </Link>
              )}
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <Link href={`/${locale}/connexion?next=${encodeURIComponent(resultHref)}`} className="font-semibold text-brand underline underline-offset-4">
                  {j.haveAccount}
                </Link>
                <Link id="gate-edit" href={editHref} className="font-semibold text-brand underline underline-offset-4">
                  {w.edit}
                </Link>
              </p>
            </Card>
          </section>
        )}

        {view === 'result' && !gated && (
          <section id="resultat" className={`mt-4 grid scroll-mt-20 gap-4 ${wide ? 'lg:grid-cols-12 lg:items-start lg:gap-6' : ''}`}>
            {kind === 'construction' && run?.ok && (
              <>
                {/* ── التقدير في بطاقة فحمية: الرقم بالأصفر، لاصقة جنب الباقي في الحاسوب، وفي التليفون الأولى ── */}
                <div id="sim-result-card" className="sim-dark rounded-2xl p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5 lg:row-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="sim-dark-eyebrow">{t.sim.step5}</h2>
                    <span className="sim-dark-badge">{t.sim.stages[run.stage].name}</span>
                  </div>
    <p className="mt-2 text-sm text-ink-soft">
                      {t.sim.project}: {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} ·{' '}
                      <span className="num">{floorLabel(run.input.floors)}</span> · {t.sim.stages[run.stage].name}
                      {run.method && ` · ${nameOf(locale, run.method)}`}
                    </p>

    <p className="mt-4 text-xs font-semibold text-muted">{t.sim.total}</p>
                    {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026): كلّ مبلغ وتحته حروفه — 106 920,000 مائة وستّة آلاف، لا ملايين */}
                    <p id="sim-range" className="display mt-1 text-2xl font-extrabold sm:text-3xl">
                      {t.sim.between} <span className="num">{formatMoney(run.result.low, locale)}</span>
                      <AmountWords amount={run.result.low} locale={locale} className="mb-1.5 text-sm" />
                      {t.sim.and} <span className="num">{formatMoney(run.result.high, locale)}</span>
                      <AmountWords amount={run.result.high} locale={locale} className="text-sm" />
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.sim.perM2}: <span className="num font-semibold text-ink">{formatMoney(run.result.perM2, locale)}</span>
                      <AmountWords amount={run.result.perM2} locale={locale} />
                    </p>
                    {/* «نعطيوها HT وTTC باش يفضوا» (30/11/2026): نفس الأرقام بالأساس الآخر، بنسبة الأداء متاع الإدارة */}
                    <div id="sim-other-tax" className="sim-dark-box mt-3 rounded-xl px-3 py-2">
                      <p className="text-xs font-semibold text-muted">
                        {config.settings.tax_mode === 'ttc' ? t.sim.taxHt : t.sim.taxTtc} ({t.sim.vatRate} <span className="num">{formatPercent(config.settings.vat_rate)}</span>)
                      </p>
                      <p id="sim-other-range" className="mt-1 text-base font-bold text-ink">
                        {t.sim.between} <span className="num">{formatMoney(otherTax(run.result.low, config.settings.tax_mode, config.settings.vat_rate), locale)}</span>
                        <AmountWords amount={otherTax(run.result.low, config.settings.tax_mode, config.settings.vat_rate)} locale={locale} className="mb-1 text-xs font-normal" />
                        {t.sim.and} <span className="num">{formatMoney(otherTax(run.result.high, config.settings.tax_mode, config.settings.vat_rate), locale)}</span>
                        <AmountWords amount={otherTax(run.result.high, config.settings.tax_mode, config.settings.vat_rate)} locale={locale} className="text-xs font-normal" />
                      </p>
                      <p id="sim-other-m2" className="mt-1 text-xs text-muted">
                        {t.sim.perM2}: <span className="num font-semibold text-ink">{formatMoney(otherTax(run.result.perM2, config.settings.tax_mode, config.settings.vat_rate), locale)}</span>
                        <AmountWords amount={otherTax(run.result.perM2, config.settings.tax_mode, config.settings.vat_rate)} locale={locale} />
                      </p>
                    </div>

                    <p className="mt-2 text-xs font-semibold text-ink-soft">{t.sim.laborIncluded}</p>
                    {run.method && run.saving > 0 && (
                      <p id="sim-saving" className="sim-dark-box mt-3 rounded-xl px-3 py-2 text-sm">
                        <strong>{nameOf(locale, run.method)}</strong>: {t.build.cheaper} <span className="num font-bold">{formatPercent(run.method.discount_rate)}</span> — {t.build.saving}{' '}
                        <span className="num font-bold">{formatMoney(run.saving, locale)}</span>
                        <AmountWords amount={run.saving} locale={locale} className="text-ink-soft" />
                      </p>
                    )}

                    {/*
                      «كيف يتوزّع التقدير» (الهويّة الصفراء، 05/12/2026، من ملفّ صاحب المشروع): شريط بأقسام التقدير نفسها
                      ونسبة كلّ قسم من المجموع — أرقامنا (الإعدادات)، لا نسب مكتوبة. المبالغ بحروفها في التفصيل تحت.
                    */}
                    {splitParts.length > 0 && (
                      <div id="sim-split" className="mt-5">
                        <p className="text-xs font-semibold text-muted">{t.sim.splitTitle}</p>
                        <div className="sim-split-bar mt-2" aria-hidden="true">
                          {splitParts.map(([part, , amount]) => (
                            <span key={part} className={`sim-part-${part}`} style={{ width: `${splitShare(amount)}%` }} />
                          ))}
                        </div>
                        <ul className="mt-3 grid gap-1.5 text-sm">
                          {splitParts.map(([part, label, amount]) => (
                            <li key={part} className="flex items-center justify-between gap-3">
                              <span className="flex items-center gap-2">
                                <span className={`sim-swatch sim-part-${part}`} aria-hidden="true" />
                                {label}
                              </span>
                              <span className="num font-bold">{formatPercent(Math.round(splitShare(amount)))}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>

                <div className="grid gap-4 lg:col-span-7">
                  {snap && hasiba && (
                    <HasibaResultBlock
                      locale={locale}
                      t={t}
                      snapshot={snap}
                      params={hasiba.params}
                      stage={run.stage}
                      wilayaName={wilayaName ? nameOf(locale, wilayaName) : null}
                      printHref={printHref}
                      consultHref={`${path}/consultation?${query.toString()}`}
                      waText={waText}
                    />
                  )}
    {/*
                      «كيفاش نخلّص؟» (24/11/2026) — «نزيد نظهروها خير» (25/11/2026): الجدول الكلّ يبان هنا مباشرة، بلا
                      ضغطة: شريط يورّي كيفاش يتقسم المبلغ (التسبقة بالذهبي، والمراحل بالأزرق بترتيب الإنجاز)، وتحته كلّ
                      خلصة وقتاش وقدّاش، بحروفها. الشاشة الكاملة (?pay=1) تبقى للتفاصيل والمقارنة مع اللي عندو توّا.
                    */}
                    {plan && plan.total > 0 && (
                      <div id="sim-pay-summary" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                        <div className="flex items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-soft text-gold" aria-hidden>
                            <Icon name="coins" className="size-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="display text-lg font-extrabold text-brand-deep">{t.pay.howToPay}</p>
                            <p className="text-sm leading-6 text-ink-soft">{t.pay.summaryLede}</p>
                          </div>
                        </div>

                        <div id="sim-pay-bar" className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface" aria-hidden>
                          <span className={PAY_TONES.advance} style={{ width: payShare(plan.advance) }} />
                          {plan.steps.map((step) => (
                            <span key={step.part} className={PAY_TONES[step.part]} style={{ width: payShare(step.amount) }} />
                          ))}
                        </div>

                        <ol id="sim-pay-steps" className="mt-4 grid gap-2">
                          <li id="sim-pay-step-advance" className="flex gap-3 rounded-xl border-2 border-gold-light bg-surface px-3.5 py-3">
                            <span className={`mt-1.5 size-3 shrink-0 rounded-full ${PAY_TONES.advance}`} aria-hidden />
                            <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <p className="text-sm font-semibold text-ink">
                                <span className="num">1</span> · {t.pay.advanceWhen}
                                <span className="ms-2 rounded-md bg-gold-soft px-1.5 py-0.5 text-xs font-bold text-gold">
                                  {t.pay.advanceLabel} <span className="num">{formatPercent(plan.percent)}</span>
                                </span>
                              </p>
                              <div className="ms-auto text-end">
                                <p className="num text-base font-extrabold text-brand">{formatMoney(plan.advance, locale)}</p>
                                <AmountWords amount={plan.advance} locale={locale} className="text-ink-soft" />
                              </div>
                            </div>
                          </li>
                          {plan.steps.map((step, i) => (
                            <li key={step.part} id={`sim-pay-step-${step.part}`} className="flex gap-3 rounded-xl border border-line bg-surface px-3.5 py-3">
                              <span className={`mt-1.5 size-3 shrink-0 rounded-full ${PAY_TONES[step.part]}`} aria-hidden />
                              <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                                <p className="text-sm font-semibold text-ink">
                                  <span className="num">{i + 2}</span> · {t.pay.when[step.part]}
                                </p>
                                <div className="ms-auto text-end">
                                  <p className="num text-base font-extrabold text-brand">{formatMoney(step.amount, locale)}</p>
                                  <AmountWords amount={step.amount} locale={locale} className="text-ink-soft" />
                                </div>
                              </div>
                            </li>
                          ))}
                        </ol>

                        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-brand/20 pt-3">
                          <p className="text-sm font-semibold text-ink">{t.pay.total}</p>
                          <div className="ms-auto text-end">
                            <p id="sim-pay-summary-total" className="num text-base font-extrabold text-brand-deep">{formatMoney(plan.total, locale)}</p>
                            <AmountWords amount={plan.total} locale={locale} />
                          </div>
                        </div>
                        {/* المبالغ هنا بأساس الإدارة (HT ولّا TTC): نقولوه، كيف الجدول الكامل تحت (أوديت 06/12/2026) */}
                        <p className="mt-1 text-xs leading-5 text-muted">
                          {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.pay.middle}
                        </p>

                        <Link id="sim-pay-link" href={payHref} className={`${btnGhost} mt-3 w-full gap-1.5 sm:w-auto`}>
                          {t.pay.summaryMore}
                          <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
                        </Link>
                      </div>
                    )}

    {/*
                      «شنوّة تحبّ تعمل توّا؟» (23/11/2026) — تحت الرقم مباشرة. «ابعث مطلبك توّا» هي الخطوة الجاية:
                      من حاجتو بالأشغال هذي وحدها يبعث ويتعدّى. «اختار التشطيبات قبل» اختيارية، ومنها زادة يوصل لـ«ابعثلنا».
                    */}
                    <div id="sim-finish" className="rounded-2xl border-2 border-gold-light bg-gold-soft p-4 sm:p-5">
                      <p className="display text-lg font-extrabold text-brand-deep sm:text-xl">{j.whatNow}</p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div id="sim-send-box" className="flex flex-col rounded-xl border border-gold bg-surface p-3.5">
                          <p className="flex-1 text-sm leading-7 text-ink">{j.sendNowBody}</p>
                          <div className="mt-3 grid sm:block">{sendButton('sim-send')}</div>
                          {!session && <p className="mt-2 text-xs leading-6 text-muted">{j.recapLede}</p>}
                          {otherAccount && (
                            <p id="sim-send-other" className="mt-2 text-xs leading-6 text-muted">
                              {j.sendOtherAccount}
                            </p>
                          )}
                        </div>
                        <div id="sim-choices-box" className="flex flex-col rounded-xl border border-line bg-surface p-3.5">
                          <p className="flex-1 text-sm leading-7 text-ink-soft">
                            <span className="me-1.5 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-ink-soft">{t.common.optional}</span>
                            {j.choicesFirstBody}
                          </p>
                          <div className="mt-3">{choicesButton(houseFields, j.choicesFirst, 'sim-next', 'quiet')}</div>
                        </div>
                      </div>
                    </div>

    {/* «طلبت الأشغال الكبرى، تعطيني كان الأشغال الكبرى»: المرحلة الأخرى لا تُعرض؛ من يحبّ يقارن يفتحها */}
                    {otherStages.length > 0 && (
                      <p id="sim-other-stage" className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm">
                        {otherStages.map((x) => (
                          <Link key={x} href={stageHref(x)} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-brand underline underline-offset-4">
                            {(j.otherStage as Record<string, string>)[x]}
                          </Link>
                        ))}
                      </p>
                    )}

                  <Card>
    <p className="text-xs font-semibold text-muted">{t.sim.detailTitle}</p>
                    <dl className="mt-2 grid gap-1.5 text-sm">
                      {/* القسم الذي لم تبلغه المرحلة لا يُعرض؛ والخيارات التكميلية تُعرض إن اختير منها شيء (splitParts) */}
                      {splitParts.map(([part, label, amount]) => (
                        // الحروف في سطر وحدها تحت السطر (خارج `.num`: لا ينكسر الرقم، والحروف ترجع للسطر)
                        <div key={part} className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <dt className="flex items-center gap-2 text-ink-soft">
                            <span className={`sim-swatch sim-part-${part}`} aria-hidden="true" />
                            {label}
                          </dt>
                          <dd className="num font-semibold">{formatMoney(amount, locale)}</dd>
                          <dd className="basis-full text-end">
                            <AmountWords amount={amount} locale={locale} />
                          </dd>
                        </div>
                      ))}
                      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line pt-2">
                        <dt className="font-bold text-brand">{t.sim.total}</dt>
                        <dd id="sim-total" className="num font-extrabold text-brand">
                          {formatMoney(run.result.total, locale)}
                        </dd>
                        <dd className="basis-full text-end">
                          <AmountWords amount={run.result.total} locale={locale} />
                        </dd>
                        <dd className="basis-full text-end">
                          <OtherTax id="sim-total-other" amount={run.result.total} exact={snapOther} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} />
                        </dd>
                      </div>
                    </dl>

                    {/*
                      شنوّة داخل في المرحلة وشنوّة لا (التقرير الخارجي، 28/11/2026: «فسّر نصف جاهز بالأشغال الداخلة والمستثناة»):
                      من لوطات الأشغال ومرحلة كلّ لوط (/admin/lots) — تتبدّل من غادي، موش مكتوبة هنا
                    */}
                    {stageLots.length > 0 && (
                      <div id="sim-included" className="mt-4 grid gap-1.5 border-t border-line pt-3 text-sm leading-6">
                        <p className="text-xs font-semibold text-muted">{t.sim.includedTitle}</p>
                        {(['gros_oeuvre', 'second_oeuvre'] as const)
                          .filter((part) => (STAGE_PARTS[run.stage] as readonly string[]).includes(part))
                          .map((part) => (
                            <p key={part}>
                              <span className="font-semibold text-brand">{part === 'gros_oeuvre' ? t.sim.grosOeuvre : t.sim.secondOeuvre}:</span>{' '}
                              {stageLots.filter((l) => l.stage_part === part).map((l) => nameOf(locale, l)).join(locale === 'ar' ? '، ' : ', ')}
                            </p>
                          ))}
                        {stageLots.some((l) => !(STAGE_PARTS[run.stage] as readonly string[]).includes(l.stage_part ?? '')) && (
                          <p className="text-ink-soft">
                            <span className="font-semibold">{t.sim.notIncluded}:</span>{' '}
                            {stageLots
                              .filter((l) => !(STAGE_PARTS[run.stage] as readonly string[]).includes(l.stage_part ?? ''))
                              .map((l) => nameOf(locale, l))
                              .join(locale === 'ar' ? '، ' : ', ')}
                          </p>
                        )}
                        {/* «الأسوام دون أداء… الأداء يجي في الديفي» كان يناقض المبلغ بالأداء اللي فوق (أوديت 06/12/2026) */}
                        <p className="text-xs text-muted">
                          {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}. {t.sim.includedTaxNote}
                        </p>
                      </div>
                    )}

                    {run.result.optionLines.length > 0 && (
                      <div className="mt-4 border-t border-line pt-3">
                        <p className="text-xs font-semibold text-muted">{t.sim.optionsDetail}</p>
                        <ul className="mt-1 grid gap-1 text-sm">
                          {run.result.optionLines.map((line) => (
                            <li key={line.code} className="flex flex-wrap items-baseline justify-between gap-x-4">
                              <span className="text-ink-soft">
                                {nameOf(locale, line)}
                                {/* العدّاد: كم وحدة فوق المتضمَّنة */}
                                {line.input === 'count' && <span className="num ms-1 text-xs text-faint">{ltr(`+${line.quantity}`)}</span>}
                              </span>
                              <span className="num">{formatMoney(line.amount, locale)}</span>
                              <span className="basis-full text-end">
                                <AmountWords amount={line.amount} locale={locale} />
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-xs leading-6 text-ink-soft">{t.sim.disclaimer}</p>

                    {/* ── الحفظ في ملفّه: للحريف وحده. البعث («ابعث مطلبك توّا») زرّه فوق وفي آخر الشاشة ── */}
                    <div className="mt-4">
                      {citizen ? (
                        <form action={saveSimulationAction} className="flex flex-wrap gap-2">
                          <input type="hidden" name="locale" value={locale} />
                          {[...query.entries()].map(([key, value]) => (
                            <input key={key} type="hidden" name={key} value={value} />
                          ))}
                          <button id="sim-save" type="submit" name="then" value="" className={`${btnGhost} ${btnSmall}`}>
                            {t.sim.save}
                          </button>
                        </form>
                      ) : session ? (
                        <p className="text-xs text-muted">{t.sim.staffNote}</p>
                      ) : (
                        <p className="text-xs">
                          <Link id="sim-login" href={`/${locale}/connexion?next=${encodeURIComponent(back)}`} className="font-semibold text-brand underline underline-offset-4">
                            {j.haveAccount}
                          </Link>
                        </p>
                      )}
                    </div>
                  </Card>
                </div>
              </>
            )}

            {kind === 'cloture' && lengthOk && (
              <Card title={w.clotureTotal} className="border-gold-light">
                <p className="text-sm text-ink-soft">
                  {w.kinds.cloture} · <span className="num">{formatQuantity(lengthValue)}</span> {w.mlUnit}
                </p>
                {clotureTotal !== null ? (
                  <>
                    <p id="sim-cloture-total" className="display mt-3 text-2xl font-extrabold text-brand">
                      <span className="num">{formatMoney(clotureTotal, locale)}</span>
                      <AmountWords amount={clotureTotal} locale={locale} className="text-sm" />
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {w.perMl}: <span className="num font-semibold text-ink">{formatMoney(clotureRate, locale)}</span>
                      <AmountWords amount={clotureRate} locale={locale} />
                    </p>
                    <OtherTax id="sim-cloture-other" amount={clotureTotal} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} />
                    <OtherTax amount={clotureRate} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} suffix={w.perMl} />
                    {/*
                      فرضيات السور (التقرير الخارجي: «أظهر نوع السياج والارتفاع والفرضيات والاستثناءات»؛ سيف، 28/11/2026:
                      «المعمول به») — نفس تركيبة البند 10.1 في المكتبة. السوم بالمتر يقعد سومو هو (الإعدادات).
                    */}
                    <div id="sim-cloture-basis" className="mt-3 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-6 text-ink-soft">
                      <p className="font-semibold text-ink">{w.clotureBasisTitle}</p>
                      <ul className="mt-1 list-disc ps-5">
                        {w.clotureBasis.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      <p className="mt-1.5">{w.clotureExcluded}</p>
                    </div>
                  </>
                ) : (
                  <p id="sim-cloture-norate" className="mt-3 rounded-xl border border-brand bg-brand-soft px-3 py-2.5 text-sm leading-7 text-ink">
                    {w.clotureNoRate}
                  </p>
                )}
                <div id="sim-finish" className="mt-4 rounded-2xl border-2 border-gold bg-gold-soft p-4 sm:p-5">
                  <p className="text-xs font-bold text-gold">{t.journey.nextLabel}</p>
                  <p className="display mt-0.5 text-lg font-extrabold text-brand-deep sm:text-xl">{t.journey.send}</p>
                  <p className="mt-1 text-sm leading-7 text-ink-soft">{t.journey.recapLede}</p>
                  <div className="mt-3 grid sm:block">
                    <Link id="sim-next" href={asClient(clotureRequest)} className={`${btnGold} min-h-13 w-full gap-2 px-6 text-base sm:w-auto`}>
                      {w.depositCloture}
                      <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
                    </Link>
                  </div>
                  {otherAccount && <p className="mt-2 text-xs leading-6 text-muted">{j.sendOtherAccount}</p>}
                </div>
              </Card>
            )}

            {kind === 'amenagement' && space && surfaceOk && (
              <Card title={w.kinds.amenagement} className="border-gold-light">
                <p className="text-sm text-ink-soft">
                  {w.spaces[space as keyof typeof w.spaces]} · <span className="num">{formatQuantity(surfaceValue)}</span> {t.projects.squareMeters}
                </p>
                <p id="sim-amenagement" className="mt-3 rounded-xl border border-brand bg-brand-soft px-3 py-2.5 text-sm leading-7 text-ink">
                  {w.amenagementNote}
                </p>
                {/*
                  التقرير الخارجي (28/11/2026): «زر التقدير مشى للتشطيبات من غير مبلغ». كيف الدار («ابعث مطلبك توّا» أوّلاً):
                  الخطوة الجاية «ابدا دراسة التهيئة» (المطلب يوصل للفريق، والمعاينة قبل أيّ رقم)، والاختيارات اختيارية تحتها.
                  المحلّ يمشي معه للاختيارات كيما قبل: لوحته إن دخل، ومتصفّحه إن لم يدخل.
                */}
                <div id="sim-finish" className="mt-4 rounded-2xl border-2 border-gold bg-gold-soft p-4 sm:p-5">
                  <p className="text-xs font-bold text-gold">{t.journey.nextLabel}</p>
                  <p className="display mt-0.5 text-lg font-extrabold text-brand-deep sm:text-xl">{w.studyAmenagement}</p>
                  <p className="mt-1 text-sm leading-6 text-ink-soft">{w.studyAmenagementHint}</p>
                  <div className="mt-3">
                    <Link id="sim-next" href={asClient(requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`))} className={`${btnGold} min-h-13 w-full gap-2 px-6 text-base sm:w-auto`}>
                      {w.studyAmenagement}
                      <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
                    </Link>
                  </div>
                  <div id="sim-shop-choices" className="mt-4 border-t border-gold-light pt-3">
                    <p className="mb-2 text-xs text-muted">
                      {t.journey.choicesFirst} · {t.common.optional}
                    </p>
                    {choicesButton(shopFields, t.journey.choicesFirst, 'sim-shop-choices-button', 'quiet')}
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
                  <Link href={`/${locale}/architectes?type=interieur`} className={`${btnPrimary} min-h-12`}>
                    {w.interiorArchitect}
                  </Link>
                  <Link href={`/${locale}/architectes`} className={`${btnGhost} min-h-12`}>
                    {w.architect}
                  </Link>
                </div>
              </Card>
            )}

            {/*
              آخر الشاشة: من نزل إلى هنا يلقى الخطوة الجاية — «ابعث مطلبك توّا»، ثمّ «اختار التشطيبات قبل» —
              و«عدّل المعطيات» و«نوع آخر» رابطان صغيران تحتهما، لا زرّان يردّانه للوراء وحدهما.
              للدار وحدها: شاشتها طويلة (التفصيل). السور والمحلّ بطاقتهما قصيرة والزرّ فيها ظاهر.
              في الحاسوب تحت عمود الدار، والتقدير الفحمي لاصق جنبهم
            */}
            <div id="sim-actions" className={`grid gap-3 ${wide ? 'lg:col-span-7 lg:col-start-6' : ''}`}>
              {kind === 'construction' && run?.ok && (
                <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                  {sendButton('sim-send-bottom')}
                  {choicesButton(houseFields, j.choicesFirst, 'sim-next-bottom', 'quiet')}
                </div>
              )}
              <p className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <Link id="sim-edit" href={editHref} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-brand underline underline-offset-4">
                  {w.edit}
                </Link>
                <Link id="sim-other-kind" href={start} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-brand underline underline-offset-4">
                  {w.otherKind}
                </Link>
              </p>
            </div>
          </section>
        )}

        {/*
          «كيفاش نخلّص؟» (24/11/2026) — «يعرف هو الحاجة شنو باش يدفع فيها»: التسبقة كي يمضي العقد، ثمّ كلّ
          مرحلة كي تكمل (من التقدير نفسو)، ثمّ «قدّاش عندك توّا؟» مقابل التسبقة، ثمّ نفس الزرّين. تقدير برك:
          الديفي والعقد يحدّدو، وما يتخلّص حتّى شيء على الموقع.
        */}
        {view === 'pay' && !gated && run?.ok && plan && (
          <section id="sim-pay" className="mt-4 grid scroll-mt-20 gap-4">
            <Card title={t.pay.title} className="border-gold-light">
              <p className="text-sm leading-7 text-ink-soft">{t.pay.lede}</p>
              <p className="mt-3 text-sm text-ink-soft">
                {t.sim.project}: {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} ·{' '}
                <span className="num">{floorLabel(run.input.floors)}</span> · {t.sim.stages[run.stage].name}
              </p>

              <ol id="sim-pay-plan" className="mt-4 grid gap-3">
                <li id="sim-pay-advance" className="rounded-xl border-2 border-gold bg-gold-soft px-4 py-3">
                  <p className="text-xs font-semibold text-brand-deep">
                    <span className="num">1</span> · {t.pay.advanceWhen}
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {t.pay.advanceLabel} <span className="num font-bold">{formatPercent(plan.percent)}</span>
                  </p>
                  <p className="display mt-1 text-xl font-extrabold text-brand">
                    <span className="num">{formatMoney(plan.advance, locale)}</span>
                  </p>
                  <AmountWords amount={plan.advance} locale={locale} className="text-sm text-ink-soft" />
                </li>
                {plan.steps.map((step, i) => (
                  <li key={step.part} id={`sim-pay-${step.part}`} className="rounded-xl border border-line bg-surface px-4 py-3">
                    <p className="text-xs font-semibold text-muted">
                      <span className="num">{i + 2}</span> · {t.pay.when[step.part]}
                    </p>
                    {step.part !== 'extras' && <p className="mt-1 text-xs leading-6 text-ink-soft">{t.pay.hints[step.part]}</p>}
                    <p className="display mt-1 text-lg font-extrabold text-brand">
                      <span className="num">{formatMoney(step.amount, locale)}</span>
                    </p>
                    <AmountWords amount={step.amount} locale={locale} className="text-sm text-ink-soft" />
                  </li>
                ))}
              </ol>

              <dl className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-sm">
                <dt className="font-semibold text-ink">{t.pay.total}</dt>
                <dd id="sim-pay-total" className="text-end">
                  <span className="num font-extrabold text-brand">{formatMoney(plan.total, locale)}</span>
                  <AmountWords amount={plan.total} locale={locale} />
                </dd>
              </dl>
              <p className="mt-1 text-xs text-muted">
                {config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.pay.middle}
              </p>

              <p id="sim-pay-note" className="mt-4 rounded-xl border border-brand bg-brand-soft px-3.5 py-2.5 text-sm leading-7 text-ink">
                {t.pay.note}
              </p>
            </Card>

            {/* «قدّاش عندك توّا؟»: يكتب الرقم، ويشوف واش يكفي للتسبقة */}
            <Card title={t.pay.budgetTitle}>
              <form id="sim-pay-budget" action={`${path}#sim-pay`} method="get" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                {[...query.entries()].map(([name, value]) => (
                  <input key={name} type="hidden" name={name} value={value} />
                ))}
                <input type="hidden" name="pay" value="1" />
                <Field label={t.pay.budgetLabel} hint={t.pay.budgetHint}>
                  <input id="sim-pay-budget-input" name="budget" inputMode="decimal" dir="ltr" defaultValue={budget ?? ''} className={`${inputCls} num`} />
                </Field>
                <button type="submit" className={`${btnPrimary} min-h-12 px-6`}>
                  {t.pay.budgetSubmit}
                </button>
              </form>
              {verdict?.enough && (
                <div id="sim-pay-enough" className="mt-3">
                  <Banner tone="ok">{t.pay.enough}</Banner>
                </div>
              )}
              {verdict && !verdict.enough && (
                <div id="sim-pay-short" className="mt-3 grid gap-2 text-sm leading-7">
                  <Banner tone="warn">
                    {t.pay.short} <span className="num font-bold">{formatMoney(verdict.missing, locale)}</span>
                    <AmountWords amount={verdict.missing} locale={locale} />
                  </Banner>
                  <p className="font-semibold text-ink">{t.pay.shortWhat}</p>
                  <ul className="grid gap-1.5 ps-5 [list-style:disc]">
                    {smallerStage && (
                      <li>
                        <Link id="sim-pay-smaller" href={smallerStage} className="font-semibold text-brand underline underline-offset-4">
                          {t.pay.startSmaller}
                        </Link>
                      </li>
                    )}
                    {/* «اطلب تمويل من بنك شريك» كي يكون فمّا بنك شريك برك (أوديت 06/12/2026) */}
                    {hasBanks && (
                      <li>
                        <Link id="sim-pay-financing" href={`/${locale}/financement`} className="font-semibold text-brand underline underline-offset-4">
                          {t.pay.financing}
                        </Link>
                      </li>
                    )}
                    <li className="text-ink-soft">{t.pay.talkToUs}</li>
                  </ul>
                </div>
              )}
            </Card>

            {/* نفس الخطوة الجاية متاع التقدير */}
            <div id="sim-pay-next" className="rounded-2xl border-2 border-gold bg-gold-soft p-4 sm:p-5">
              <p className="display text-lg font-extrabold text-brand-deep sm:text-xl">{j.whatNow}</p>
              <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                {sendButton('sim-pay-send')}
                {choicesButton(houseFields, j.choicesFirst, 'sim-pay-choices', 'quiet')}
              </div>
              {otherAccount && <p className="mt-2 text-xs leading-6 text-muted">{j.sendOtherAccount}</p>}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
