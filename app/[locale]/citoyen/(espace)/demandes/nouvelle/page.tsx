import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon, { type IconName } from '@/components/Icon'
import JourneySteps from '@/components/JourneySteps'
import KeepAnswers from '@/components/KeepAnswers'
import StepTop from '@/components/StepTop'
import SubmitOnce from '@/components/SubmitOnce'
import SendPicksList from '@/components/espaces/client/SendPicks'
import { picksToSend, startOptions, startPreset } from '@/components/espaces/client/send'
import { Card, Field, Flash, PageHeader, btnGold, inputCls } from '@/components/ui'
import { sendBoardAction } from '@/lib/actions/board'
import { depositRequestAction } from '@/lib/actions/citizen-portal'
import { requireCitizen } from '@/lib/auth'
import { getMyBoard, getMyDraft } from '@/lib/board-queries'
import { HOUSING_TYPES, displayPhone } from '@/lib/citizens'
import LargeFileInput from '@/components/LargeFileInput'
import { acceptOf } from '@/lib/files'
import { formatMoney, formatNumber, formatQuantity, parseDecimal } from '@/lib/format'
import { getDirectory } from '@/lib/partner-queries'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { governorateOfWilaya } from '@/lib/hasiba'
import { journeySteps, publicStage, simulatorQuery } from '@/lib/journey'
import { LBINA_STAGES, lbinaPlan, parseLbinaToken } from '@/lib/lbina'
import { getLbinaFresh } from '@/lib/lbina-data'
import { labelOf, lbinaRequestText, tpl } from '@/lib/lbina-text'
import { getGovernorates } from '@/lib/queries'
import { choicesFrom, runQuery, runSimulation } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import {
  AMENAGEMENT_AREA,
  BUDGET_MAX,
  CLOTURE_LENGTH,
  PLAN_WORK_KINDS,
  SPACE_KINDS,
  WORK_KINDS,
  asksFloors,
  isPlanWorkKind,
  isRequestWorkKind,
  isSpaceKind,
  type PlanWorkKind,
  type RequestWorkKind,
  type WorkKind,
} from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.newRequest }
}

type Simulation = { id: string; housing_type: string; area_m2: number; finishing_level_code: string; result: { low?: number; high?: number } }

const KIND_ICONS: Record<WorkKind, IconName> = { construction: 'home', cloture: 'bricks', amenagement: 'store' }
const PLAN_ICONS: Record<PlanWorkKind, IconName> = { immeuble: 'building', usine: 'box', extension: 'plus', existant: 'helmet' }
const decimal = (n: number | null | undefined) => (n ? String(Number(n)).replace('.', ',') : '')

/**
 * «Déposer une demande» (§12.1) — بناء دار، سور، أو تهيئة محلّ («كيف كيف ينجم يكون عنده مطلب»،
 * صاحب المشروع، 20/11/2026). أوّلاً النوع (شاشة)، ثمّ نموذجه وحده (شاشة أخرى).
 *
 * من المحاكي: المعطيات تصل في العنوان (?travaux=cloture&ml=380، ?travaux=amenagement&espace=cafe&surface=120)
 * أو محاكاة محفوظة (?simulation=…)، فلا يعيد كتابة شيء. ومن عرضٍ أو نموذجٍ: دار.
 *
 * مسار الحريف (20/11/2026): ومن «ابدأ مشروعك» (?travaux=immeuble&gov=…&budget=…&plan=oui) — أشغال على
 * البلان: عمارة، مصنع، توسعة، بناء موجود. يرفع البلان أو يختار معمارياً. و«قدّاش عندك للبداية؟» لكلّ نوع.
 *
 * «ابعثلنا» للدار (23/11/2026): «يبعثلنا المطلب هذاك يوصللنا، نلقى أنا عامل رسمك وكذا … قولولو: عندك بلان؟
 * عندك أرشيتكت؟». من التقدير مباشرة (?travaux=construction&type=…&area=…&floors=…&stage=…&method=… — نفس
 * أسماء المحاكي، ويُعاد الحساب هنا) أو من «مشروعي» (?projet=1، باختياراته أو بلاها): مشروعه ملخَّص فوق،
 * وتحته وين الأرض، البلان، المعماري، وقدّاش عنده. بناء الدار من أيّ باب يُسأل نفس السؤالين.
 */
export default async function NewRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  // simulation، offre، modele، travaux، ml، espace، surface، gov، ville، etages، budget، plan، note، projet —
  // ومن التقدير: type، area، floors، stage، method و`opt_<رمز>`. قيمة مكرّرة في العنوان لا تُقرأ
  const sp: Record<string, string | undefined> = Object.fromEntries(Object.entries(await searchParams).map(([key, value]) => [key, typeof value === 'string' ? value : undefined]))
  const t = getDict(locale)
  const w = t.works
  const j = t.journey
  const session = await requireCitizen(locale)
  const base = `/${locale}/citoyen`
  const page = `${base}/demandes/nouvelle`

  const simulationId = sp.simulation && isUuid(sp.simulation) ? sp.simulation : null
  const offerId = sp.offre && isUuid(sp.offre) ? sp.offre : null
  const modelId = sp.modele && isUuid(sp.modele) ? sp.modele : null
  // من محاكاة دار، عرض أو نموذج: دار، بلا سؤال
  const kind: RequestWorkKind | null = simulationId || offerId || modelId ? 'construction' : sp.travaux && isRequestWorkKind(sp.travaux) ? sp.travaux : null
  const planKind = kind && isPlanWorkKind(kind) ? kind : null

  const [{ data: citizen }, governorates, { data: simulationData }, { data: offerData }, { data: modelData }, architects] = await Promise.all([
    // الاسم والتليفون من الحساب: يتقراو، ما يتسألوش مرّة أخرى (V4، الحلقة المغلقة)
    sb().from('citizens').select('governorate_code, full_name, phone').eq('id', session.citizenId).maybeSingle(),
    getGovernorates(),
    simulationId
      ? // محاكاته هو: محاكاة غيره لا تُقرأ ولو كُتب معرّفها في العنوان
        sb().from('housing_simulations').select('id, housing_type, area_m2, finishing_level_code, result').eq('id', simulationId).eq('citizen_id', session.citizenId).maybeSingle()
      : Promise.resolve({ data: null }),
    offerId
      ? sb().from('housing_offers').select('id, title_ar, title_fr, housing_type, governorate_code, area_m2, finishing_level_code').eq('id', offerId).eq('status', 'published').maybeSingle()
      : Promise.resolve({ data: null }),
    modelId ? sb().from('house_models').select('id, title_ar, title_fr, housing_type, area_m2').eq('id', modelId).eq('status', 'published').maybeSingle() : Promise.resolve({ data: null }),
    // على البلان، ولبناء الدار: معماري من الدليل يعمل البلان والتصوّر
    planKind || kind === 'construction' ? getDirectory({ trade: 'architecte' }) : Promise.resolve([]),
  ])
  const model = modelData as { id: string; title_ar: string; title_fr: string; housing_type: string; area_m2: number } | null
  const simulation = simulationData as Simulation | null
  const offer = offerData as { id: string; title_ar: string; title_fr: string; housing_type: string; governorate_code: string; area_m2: number | null; finishing_level_code: string | null } | null

  // ── «ابعثلنا» للدار: من «مشروعي» (لوحته قيد التحضير، بداره المؤكَّدة) أو من التقدير مباشرة
  const plain = kind === 'construction' && !simulationId && !offerId && !modelId
  const board = plain && sp.projet === '1' ? await getMyBoard(session.citizenId) : null
  const draft = board && board.project.status === 'draft' && board.project.details_confirmed && board.project.work_kind === 'construction' ? board : null
  // التقدير يُعاد حسابه هنا من إعدادات اليوم: لوحته بالمرحلة اللي اختارها، أو مدخلات المحاكي كما وصلت في العنوان
  const boardStage = draft ? publicStage(draft.project.completion_stage) : ''
  const run = draft
    ? boardStage
      ? // باختياراتو كيما حسبها في المحاكي (أوديت 05/12/2026)، نفس الرقم اللي يوصل للإدارة
        await runSimulation({ type: draft.project.housing_type, stage: boardStage, area: draft.project.area_m2, floors: draft.project.floors, choices: choicesFrom(draft.project.estimate_choices ?? {}), method: draft.project.construction_method })
      : null
    : plain && sp.area
      ? await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: sp.method })
      : null
  const estimate = run?.ok ? run : null
  // مسار «ابدأ مشروعك»: مشروعه ملخَّص فوق، ونوعه ومساحته لا يُسأل عنهما مرّة أخرى
  const guided = !!draft || !!estimate
  const house = draft
    ? { type: draft.project.housing_type as string, area: draft.project.area_m2, floors: draft.project.floors, method: draft.method, stage: boardStage }
    : estimate
      ? { type: estimate.type as string, area: estimate.input.area, floors: estimate.input.floors, method: estimate.method, stage: estimate.stage as string }
      : null
  // مدخلات التقدير كما حُسبت: تمشي في النموذج (ويُعاد الحساب عند البعث)، وبها يرجع للمحاكي
  const estimateFields: [string, string][] =
    estimate && !draft
      ? [
          ['type', estimate.type],
          ['area', String(estimate.input.area)],
          ['floors', String(estimate.input.floors)],
          ['stage', estimate.stage],
          ...(estimate.method ? ([['method', estimate.method.code]] as [string, string][]) : []),
          // الخيارات (`opt_…`) واختيارات الحاسبة الذكية (`h_…`)
          ...runQuery(estimate),
        ]
      : []
  const simulator = draft
    ? `/${locale}/simulateur?${simulatorQuery(draft.project)}`
    : estimate
      ? `/${locale}/simulateur?${new URLSearchParams([['kind', 'construction'], ...estimateFields]).toString()}`
      : ''
  // ما يمشي مع المطلب (V4، الحلقة المغلقة): قطع لوحته، من «مشروعي» أو من التقدير (sendDraftWithRequest)، كما يبعثها الخادم
  const estimateBoard = estimate && !draft ? await getMyBoard(session.citizenId) : null
  const picks = picksToSend(draft ?? estimateBoard, draft ? null : (estimate?.input.area ?? null))
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  // ما جاء من المحاكي، إن كان صالحاً
  const ml = sp.ml ? parseDecimal(sp.ml) : null
  const surface = sp.surface ? parseDecimal(sp.surface) : null
  const space = sp.espace && isSpaceKind(sp.espace) ? sp.espace : SPACE_KINDS[0]
  // ما جاء من «ابدأ مشروعك»
  const budgetIn = sp.budget ? parseDecimal(sp.budget) : null
  const budget = budgetIn !== null && budgetIn >= 0 && budgetIn <= BUDGET_MAX ? budgetIn : null
  const floorsIn = sp.etages ? Number.parseInt(sp.etages, 10) : NaN
  const planAnswer = sp.plan === 'oui' || sp.plan === 'non' ? sp.plan : ''

  const governorateField = (
    <Field label={t.requests.governorate}>
      <select
        id="nr-gov"
        name="governorate_code"
        required
        // الولاية اللي اختارها في الحاسبة تجي معبّية (أوديت 05/12/2026)
        defaultValue={offer?.governorate_code ?? [sp.gov, estimate?.hasiba?.choices.wilaya ? governorateOfWilaya(estimate.hasiba.choices.wilaya) : null].find((code) => !!code && governorates.some((g) => g.code === code)) ?? citizen?.governorate_code ?? ''}
        className="ui-input"
      >
        <option value="" disabled>
          —
        </option>
        {governorates.map((g) => (
          <option key={g.code} value={g.code}>
            {nameOf(locale, g)}
          </option>
        ))}
      </select>
    </Field>
  )
  // من برنامج «لبنة بلبنة» (05/12/2026، ?lbina=المساحة-السوم-الفلوس-الشهري): المساحة والفلوس يجيو معبّيين، وملخّص
  // البرنامج يتكتب في الوصف — الإدارة تقراه في الدوسي. الأرقام تتعاود تتحسب هنا من إعداد اليوم، موش من نصّ في الرابط
  const lbinaConfig = plain && !guided && sp.lbina ? await getLbinaFresh() : null
  const lbinaInput = lbinaConfig?.enabled ? parseLbinaToken(sp.lbina, lbinaConfig.params) : null
  const lbina = lbinaConfig && lbinaInput ? lbinaPlan(lbinaConfig.params, lbinaInput) : null
  const lbinaStanding = lbinaConfig && lbina ? lbinaConfig.params.standings.find((x) => x.rate === lbina.rate) : null
  const lbinaNote = lbinaConfig && lbina ? lbinaRequestText(t.lbina, locale, lbinaConfig.params, lbina) : ''
  // من «ديفي على البلان» (التصميم، 07/12/2026): الأجوبة اللي ما عندهاش خانة هنا (الشقق، الهيكل، التمويل، الرخصة…) تجي في الوصف
  const planNote = planKind && sp.note ? sp.note.slice(0, 1000) : ''
  const descriptionField = (
    <div className="sm:col-span-2">
      <Field label={t.requests.description} optional={t.common.optional}>
        <textarea id="nr-description" name="description" rows={4} maxLength={1000} defaultValue={lbinaNote || planNote} className="ui-input" />
      </Field>
    </div>
  )
  // «قدّاش عندك للبداية؟» — لكلّ نوع («مهمّة برشا»، 20/11/2026)
  const budgetField = (
    <div className="sm:col-span-2">
      <Field label={w.budget} hint={w.budgetHint} optional={t.common.optional}>
        <input id="nr-budget" name="budget_amount" inputMode="decimal" dir="ltr" defaultValue={budget !== null ? decimal(budget) : ''} className={`${inputCls} num`} />
      </Field>
    </div>
  )
  const s = t.v4espaces.send
  // «وقتاش تحبّ تبدا؟» (V4، 07/12/2026): شهر من هذا الشهر إلى 24 بعده (lib/wanted-start.ts)، وإلّا «ما نعرفش توّا».
  // الرابط ينجم يجيبو معبّي (?wanted_start=YYYY-MM، من «ديفي على البلان»)
  const startField = (
    <div className="sm:col-span-2">
      <Field label={s.start}>
        <select id="nr-start" name="wanted_start" defaultValue={startPreset(sp.wanted_start)} className="ui-input">
          <option value="">{s.startUnknown}</option>
          {startOptions(s.months).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  )
  // الاتّصال من الحساب، يتقرا برك: ما نسألوش على حاجة نعرفوها. «بدّل» يمشي لمعطياته
  const phone = (citizen?.phone as string | null | undefined) ?? ''
  const contactLine = (
    <p id="nr-contact" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm sm:col-span-2">
      <span className="text-ink-soft">{s.contact}</span>
      <b className="font-semibold text-ink">{(citizen?.full_name as string | null | undefined) || session.fullName}</b>
      {phone && (
        <span className="num text-ink" dir="ltr">
          {displayPhone(phone)}
        </span>
      )}
      <Link id="nr-contact-change" href={`${base}/profil`} className="ms-auto font-semibold text-brand underline underline-offset-4">
        {s.contactChange}
      </Link>
    </p>
  )
  const radioCls = 'flex items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft'
  // المعماري اللي اختارو في لوحته يبقى مختاراً في القائمة؛ يبدّلو ولّا يخلّيها للفريق. ومن أيّ باب (التقدير،
  // «ابدأ مشروعك»): «اختارو معماري مشروعي» في صفحة المعماري يرجّعو هنا والمعماري مختار (05/12/2026)
  const boardArchitect = draft ? draft.project.architect_id : architects.length > 0 ? ((await getMyDraft(session.citizenId))?.architect_id ?? null) : null
  const chosenArchitect = boardArchitect && architects.some((a) => a.supplier_id === boardArchitect) ? boardArchitect : ''
  // «عندك بلان؟ عندك معماري؟» (23/11/2026) — لكلّ مطلب بناء دار، قبل ما يبعث
  const houseQuestions = (
    <>
      <h2 id="nr-plan-title" className="display border-t border-line pt-4 text-base font-bold text-brand sm:col-span-2">{j.planTitle}</h2>
      <fieldset id="nr-has-plan" className="sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['oui', 'non'] as const).map((v) => (
            <label key={v} className={radioCls}>
              <input type="radio" name="has_plan" value={v} required defaultChecked={planAnswer === v} className="accent-brand" />
              <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <Field label={w.planFile} hint={w.planFileHint} optional={t.common.optional}>
          <LargeFileInput id="nr-plan" name="plan_file" kind="citizen" accept={acceptOf('citizen')} className="ui-input" labels={t.notify.bigFile} />
        </Field>
      </div>
      <fieldset id="nr-has-architect" className="sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-ink">{j.hasArchitect}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['oui', 'non'] as const).map((v) => (
            <label key={v} className={radioCls}>
              <input type="radio" name="has_architect" value={v} required defaultChecked={v === 'non' && chosenArchitect !== ''} className="accent-brand" />
              <span className="text-sm font-semibold">{v === 'oui' ? j.architectYes : j.architectNo}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="sm:col-span-2">
        <Field label={j.pickArchitect} hint={j.pickArchitectHint} optional={t.common.optional}>
          <select id="nr-architect" name="architect_id" defaultValue={chosenArchitect} className="ui-input">
            <option value="">{j.teamProposes}</option>
            {architects.map((a) => (
              <option key={a.supplier_id} value={a.supplier_id}>
                {a.company_name}
              </option>
            ))}
          </select>
        </Field>
        <p className="mt-2 text-sm">
          <Link href={`/${locale}/architectes`} className="font-semibold text-brand underline underline-offset-4">
            {w.seeArchitects}
          </Link>
        </p>
      </div>
    </>
  )
  const submit = (label: string) => (
    <div className="sm:col-span-2">
      <SubmitOnce className={`${btnGold} min-h-12 w-full sm:w-auto`} pendingLabel={t.common.sending}>
        {label}
      </SubmitOnce>
    </div>
  )

  return (
    <>
      <PageHeader
        // «مطلب سكن» للدار؛ السور والتهيئة «مطلب جديد»
        title={
          kind === null
            ? t.nav.newRequest
            : planKind
              ? `${t.nav.newRequest} · ${w.planKinds[planKind]}`
              : guided
                ? j.sendTitle
                : kind === 'construction'
                ? `${t.citizens.newRequest} · ${w.kinds[kind as WorkKind]}`
                : `${t.nav.newRequest} · ${w.kinds[kind as WorkKind]}`
        }
        lede={guided ? j.sendLede : t.space.requestNewLede}
      />
      {/* آخر خطوة في «ابدأ مشروعك»: نفس الشريط، وما سبق يُرجع إليه بضغطة */}
      {guided && (
        <JourneySteps
          t={t}
          className="mb-4"
          steps={journeySteps('construction')}
          current="send"
          hrefs={{ project: `/${locale}/commencer`, data: `${simulator}&edit=1#sim-steps`, estimate: `${simulator}#sim-steps`, choices: draft ? `/${locale}/choix` : null }}
        />
      )}
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* رجع من صفحة المعماري بـ«اختارو معماري مشروعي»: الشاشة من فوق، والرسالة تبان */}
      {sp.ok === 'architect_chosen' && <StepTop step="architect_chosen" />}

      {/* ── مشروعه كما حسبه: في أعلى الشاشة، قبل الأسئلة ── */}
      {guided && house && (
        <div id="send-recap" className="mb-4">
          <Card title={j.yourProject} className="border-gold-light">
            <p className="text-sm leading-7 font-semibold text-ink">
              {(t.requests.types as Record<string, string>)[house.type]} · <span className="num">{formatQuantity(house.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(house.floors)}</span>
              {house.method && ` · ${nameOf(locale, house.method)}`}
              {house.stage && ` · ${(t.sim.stages as Record<string, { name: string }>)[house.stage].name}`}
            </p>
            {estimate && (
              <p id="send-estimate" className="mt-2 text-sm text-ink-soft">
                {t.sim.total}: {t.sim.between} <span className="num font-semibold text-brand">{formatMoney(estimate.result.low, locale)}</span>
                <AmountWords amount={estimate.result.low} locale={locale} className="mb-1" />
                {t.sim.and} <span className="num font-semibold text-brand">{formatMoney(estimate.result.high, locale)}</span>
                <AmountWords amount={estimate.result.high} locale={locale} />
              </p>
            )}
            {picks.lines.length > 0 ? (
              <SendPicksList picks={picks} locale={locale} t={t} />
            ) : (
              <p id="send-no-finishes" className="mt-2 text-sm text-ink-soft">
                {j.noFinishes}
              </p>
            )}
            <p className="mt-3 text-sm">
              <Link href={draft ? `${base}/projet` : `${simulator}&edit=1#sim-steps`} className="font-semibold text-brand underline underline-offset-4">
                {j.change}
              </Link>
            </p>
          </Card>
        </div>
      )}

      {/* ── 1. النوع ── */}
      {kind === null && (
        <section id="nr-kinds">
          <h2 className="display text-lg font-bold text-brand">{w.requestChooseTitle}</h2>
          <ul className="mt-3 grid gap-3">
            {WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`${page}?travaux=${k}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <Icon name={KIND_ICONS[k]} className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="display block text-lg font-bold text-brand">{w.kinds[k]}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-ink-soft">{w.kindHints[k]}</span>
                  </span>
                  <Icon name="chevron" className="size-5 shrink-0 text-faint rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
          </ul>
          <h2 className="display mt-6 text-lg font-bold text-brand">{t.journey.groupPlan}</h2>
          <ul className="mt-3 grid gap-3">
            {PLAN_WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`${page}?travaux=${k}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand sm:p-5">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
                    <Icon name={PLAN_ICONS[k]} className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="display block text-lg font-bold text-brand">{w.planKinds[k]}</span>
                    <span className="mt-0.5 block text-sm leading-6 text-ink-soft">{w.planKindHints[k]}</span>
                  </span>
                  <Icon name="chevron" className="size-5 shrink-0 text-faint rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── 2. نموذج النوع ── */}
      {kind === 'construction' && (
        <Card>
          <form id="nr-house" action={draft ? sendBoardAction : depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            {/* «شوف المعماريين وخدمتهم» في نفس الشاشة: كي يرجع، أجوبتو تستنّاه */}
            <KeepAnswers formId="nr-house" />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="construction" />
            {/* من التقدير: مدخلاته تمشي معه، والخادم يعيد الحساب ويرفق تقديره بالمطلب */}
            {estimateFields.length > 0 && <input type="hidden" name="from_estimate" value="1" />}
            {estimateFields.map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {simulation && <input type="hidden" name="simulation_id" value={simulation.id} />}
            {offer && <input type="hidden" name="offer_id" value={offer.id} />}
            {model && <input type="hidden" name="model_id" value={model.id} />}

            {model && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.models.attached}:</span> {locale === 'fr' ? model.title_fr : model.title_ar}
              </p>
            )}

            {offer && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.offers.attached}:</span> {locale === 'fr' ? offer.title_fr : offer.title_ar}
              </p>
            )}

            {lbina && (
              <p id="nr-lbina" className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm leading-7 text-ink sm:col-span-2">
                <span className="font-semibold">{t.lbina.requestBanner}:</span>{' '}
                {tpl(t.lbina.booklet.modelValue, { area: formatNumber(lbina.area), standing: lbinaStanding ? labelOf(lbinaStanding, locale) : '' })} ·{' '}
                {tpl(t.lbina.booklet.unlockedValue, { n: formatNumber(lbina.unlocked), stages: LBINA_STAGES })} · <span className="num font-semibold">{formatMoney(lbina.cash, locale)}</span>
                <AmountWords amount={lbina.cash} locale={locale} className="text-ink-soft" />
              </p>
            )}

            {simulation && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.space.attachedSimulation}:</span> {t.sim.between}{' '}
                <span className="num font-semibold">{formatMoney(Number(simulation.result.low ?? 0), locale)}</span>
                <AmountWords amount={Number(simulation.result.low ?? 0)} locale={locale} className="mb-1 text-ink-soft" />
                {t.sim.and} <span className="num font-semibold">{formatMoney(Number(simulation.result.high ?? 0), locale)}</span>
                <AmountWords amount={Number(simulation.result.high ?? 0)} locale={locale} className="text-ink-soft" />
              </p>
            )}

            {/* من «ابدأ مشروعك» نوعه ومساحته فوق في الملخّص: لا يُسأل عنهما مرّتين */}
            {!guided && (
              <>
                <Field label={t.requests.housingType}>
                  <select id="nr-type" name="housing_type" required defaultValue={simulation?.housing_type ?? offer?.housing_type ?? model?.housing_type ?? 'maison'} className="ui-input">
                    {HOUSING_TYPES.map((x) => (
                      <option key={x} value={x}>
                        {t.requests.types[x]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
                  <input
                    id="nr-area"
                    name="desired_area_m2"
                    inputMode="decimal"
                    dir="ltr"
                    placeholder="120"
                    defaultValue={simulation ? decimal(simulation.area_m2) : offer?.area_m2 ? decimal(offer.area_m2) : model ? decimal(model.area_m2) : lbina ? decimal(lbina.area) : ''}
                    className="ui-input"
                  />
                </Field>
              </>
            )}
            {guided && <h2 className="display text-base font-bold text-brand sm:col-span-2">{j.whereTitle}</h2>}
            {governorateField}
            <Field label={w.city} hint={w.cityHint} optional={t.common.optional}>
              <input id="nr-city" name="city" maxLength={120} defaultValue={sp.ville ?? ''} className="ui-input" />
            </Field>
            {houseQuestions}
            {/* «اقتصادي / متوسّط / رفيع» لم يعد يُسأل عنه المواطن (18/11/2026). عرضٌ له مستوى يحمله إلى المطلب بلا سؤال */}
            {offer?.finishing_level_code && <input type="hidden" name="finishing_level_code" value={offer.finishing_level_code} />}
            {budgetField}
            {startField}
            {descriptionField}
            {contactLine}
            {submit(guided ? j.sendSubmit : w.depositConstruction)}
          </form>
        </Card>
      )}

      {kind === 'cloture' && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="cloture" />
            <Field label={w.linearMeters} hint={w.lengthHint}>
              <input id="nr-ml" name="linear_meters" type="number" dir="ltr" required min={CLOTURE_LENGTH.min} max={CLOTURE_LENGTH.max} step="any" defaultValue={ml ? String(ml) : ''} className="ui-input" />
            </Field>
            {governorateField}
            {budgetField}
            {startField}
            {descriptionField}
            {contactLine}
            {submit(w.depositCloture)}
          </form>
        </Card>
      )}

      {kind === 'amenagement' && (
        <Card>
          <form action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="amenagement" />
            <Field label={w.space}>
              <select id="nr-space" name="space_kind" required defaultValue={space} className="ui-input">
                {SPACE_KINDS.map((x) => (
                  <option key={x} value={x}>
                    {w.spaces[x]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={w.surface}>
              <input id="nr-surface" name="desired_area_m2" type="number" dir="ltr" required min={AMENAGEMENT_AREA.min} max={AMENAGEMENT_AREA.max} step="any" defaultValue={surface ? String(surface) : ''} className="ui-input" />
            </Field>
            {governorateField}
            {budgetField}
            {startField}
            {descriptionField}
            {contactLine}
            {submit(w.depositAmenagement)}
          </form>
        </Card>
      )}

      {/* ── على البلان: عمارة، مصنع، توسعة، بناء موجود ── */}
      {planKind && (
        <Card>
          <form id="nr-onplan" action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <KeepAnswers formId="nr-onplan" />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value={planKind} />
            <p className="text-sm leading-6 text-ink-soft sm:col-span-2">{w.planKindHints[planKind]}</p>
            {governorateField}
            <Field label={w.city} hint={w.cityHint} optional={t.common.optional}>
              <input id="nr-city" name="city" maxLength={120} defaultValue={sp.ville ?? ''} className="ui-input" />
            </Field>
            <Field label={w.areaApprox} optional={t.common.optional}>
              <input id="nr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" defaultValue={surface ? decimal(surface) : ''} className={`${inputCls} num`} />
            </Field>
            {asksFloors(planKind) && (
              <Field label={w.floors} hint={w.floorsHint} optional={t.common.optional}>
                <input id="nr-floors" name="floors" type="number" min={1} max={50} dir="ltr" defaultValue={Number.isFinite(floorsIn) ? String(floorsIn) : ''} className={`${inputCls} num`} />
              </Field>
            )}
            {budgetField}
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['oui', 'non'] as const).map((v) => (
                  <label key={v} className="flex items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                    <input type="radio" name="has_plan" value={v} required defaultChecked={planAnswer === v} className="accent-brand" />
                    <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={w.planFile} hint={w.planFileHint} optional={t.common.optional}>
              <LargeFileInput id="nr-plan" name="plan_file" kind="citizen" accept={acceptOf('citizen')} className="ui-input" labels={t.notify.bigFile} />
            </Field>
            <Field label={w.chooseArchitect} hint={w.chooseArchitectHint} optional={t.common.optional}>
              <select id="nr-architect" name="architect_id" defaultValue={chosenArchitect} className="ui-input">
                <option value="">{w.noArchitect}</option>
                {architects.map((a) => (
                  <option key={a.supplier_id} value={a.supplier_id}>
                    {a.company_name}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-sm sm:col-span-2">
              <Link href={`/${locale}/architectes`} className="font-semibold text-brand underline underline-offset-4">
                {w.seeArchitects}
              </Link>
            </p>
            {startField}
            {descriptionField}
            {contactLine}
            {submit(w.depositPlan)}
          </form>
        </Card>
      )}
    </>
  )
}
