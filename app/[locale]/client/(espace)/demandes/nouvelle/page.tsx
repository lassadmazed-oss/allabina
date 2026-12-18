import SendView, { type SendViewProps } from '@/components/espaces/client/SendView'
import { picksToSend } from '@/components/espaces/client/send'
import { sendAnswers } from '@/components/espaces/client/send-answers'
import { hasibaQuantityRows } from '@/components/HasibaResult'
import { requireCitizen } from '@/lib/auth'
import { getMyBoard, getMyDraft } from '@/lib/board-queries'
import { formatNumber, parseDecimal } from '@/lib/format'
import { getDirectory } from '@/lib/partner-queries'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { governorateOfWilaya } from '@/lib/hasiba'
import { publicStage, simulatorQuery } from '@/lib/journey'
import { LBINA_STAGES, lbinaPlan, parseLbinaToken } from '@/lib/lbina'
import { getLbinaFresh } from '@/lib/lbina-data'
import { labelOf, lbinaRequestText, tpl } from '@/lib/lbina-text'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getGovernorates } from '@/lib/queries'
import { choicesFrom, getSimulatorConfig, runQuery, runSimulation } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { POOL_PARAM, poolAdd, poolFromParam, poolToParam } from '@/lib/pool/estimate'
import { AMENAGEMENT_AREA, BUDGET_MAX, CLOTURE_LENGTH, isPlanWorkKind, isRequestWorkKind, isSpaceKind, type RequestWorkKind, type WorkKind } from '@/lib/work-kinds'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).citizens.newRequest }
}

type Simulation = { id: string; housing_type: string; area_m2: number; finishing_level_code: string; result: { low?: number; high?: number } }

const decimal = (n: number | null | undefined) => (n ? String(Number(n)).replace('.', ',') : '')

/**
 * «Déposer une demande» (§12.1) — بناء دار، سور، أو تهيئة محلّ («كيف كيف ينجم يكون عنده مطلب»، صاحب المشروع،
 * 20/11/2026). أوّلاً النوع (شاشة)، ثمّ نموذجه وحده (شاشة أخرى). The screen is `SendView`; this page only reads.
 *
 * من المحاكي: المعطيات تصل في العنوان (?travaux=cloture&ml=380، ?travaux=amenagement&espace=cafe&surface=120)
 * أو محاكاة محفوظة (?simulation=…). من «ابدأ مشروعك» (?travaux=immeuble&gov=…&budget=…&plan=oui): أشغال على البلان.
 * «ابعثلنا» للدار (23/11/2026): «قولولو: عندك بلان؟ عندك أرشيتكت؟» — من التقدير مباشرة (?travaux=construction&
 * type=…&area=…&floors=…&stage=…&method=…، ويُعاد الحساب هنا) أو من «مشروعي» (?projet=1).
 *
 * Order F (owner, 07/12/2026 23:35: "Yes, only what's missing"): what is read here (the file, the estimate, the board,
 * the link) is the known line with «بدّل»; only the rest is asked (`components/espaces/client/send.ts` `sendAsks`).
 */
export default async function NewRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  // simulation، offre، modele، travaux، ml، espace، surface، gov، ville، etages، budget، plan، note، projet، wanted_start —
  // ومن التقدير: type، area، floors، stage، method و`opt_<رمز>`. قيمة مكرّرة في العنوان لا تُقرأ
  const sp: Record<string, string | undefined> = Object.fromEntries(Object.entries(await searchParams).map(([key, value]) => [key, typeof value === 'string' ? value : undefined]))
  const t = getDict(locale)
  const w = t.works
  const j = t.journey
  const session = await requireCitizen(locale)
  const base = `/${locale}/client`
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
  // a cart he fills for one of his requests (finishes per project, 08/12/2026) never opens a new request
  const draft = board && board.project.status === 'draft' && board.project.details_confirmed && board.project.work_kind === 'construction' && !board.project.request_id ? board : null
  // التقدير يُعاد حسابه هنا من إعدادات اليوم: لوحته بالمرحلة اللي اختارها، أو مدخلات المحاكي كما وصلت في العنوان
  const boardStage = draft ? publicStage(draft.project.completion_stage) : ''
  const run = draft
    ? boardStage
      ? // باختياراتو كيما حسبها في المحاكي (أوديت 05/12/2026)، نفس الرقم اللي يوصل للإدارة
        await runSimulation({ type: draft.project.housing_type, stage: boardStage, area: draft.project.area_m2, floors: draft.project.floors, choices: choicesFrom(draft.project.estimate_choices ?? {}), method: draft.project.construction_method })
      : null
    : plain && sp.area
      ? await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: sp.method, normalOnly: true })
      : null
  const estimate = run?.ok ? run : null
  // «مسبح (اختياري)» (owner 14/12): from the simulator's address or the saved project; runQuery doesn't carry it
  const pool = estimate ? poolFromParam(sp[POOL_PARAM] ?? draft?.project.estimate_choices?.[POOL_PARAM]) : null
  // مسار «ابدأ مشروعك»: مشروعه ملخَّص فوق، ونوعه ومساحته لا يُسأل عنهما مرّة أخرى
  const guided = !!draft || !!estimate
  const house = draft
    ? { type: draft.project.housing_type as string, area: draft.project.area_m2, floors: draft.project.floors, method: draft.method, stage: boardStage }
    : estimate
      ? { type: estimate.type as string, area: estimate.input.area, floors: estimate.input.floors, method: estimate.method, stage: estimate.stage as string }
      : null
  // مدخلات التقدير كما حُسبت: تمشي في النموذج (ويُعاد الحساب عند البعث)، وبها يرجع للمحاكي
  const runFields: [string, string][] = estimate
    ? [
        ['type', estimate.type],
        ['area', String(estimate.input.area)],
        ['floors', String(estimate.input.floors)],
        ['stage', estimate.stage],
        ...(estimate.method ? ([['method', estimate.method.code]] as [string, string][]) : []),
        // الخيارات (`opt_…`) واختيارات الحاسبة الذكية (`h_…`)
        ...runQuery(estimate),
        ...(pool ? ([[POOL_PARAM, poolToParam(pool)]] as [string, string][]) : []),
      ]
    : []
  const estimateFields: [string, string][] = estimate && !draft ? runFields : []
  const simulator = draft
    ? `/${locale}/simulateur?${simulatorQuery(draft.project)}`
    : estimate
      ? `/${locale}/simulateur?${new URLSearchParams([['kind', 'construction'], ...estimateFields]).toString()}`
      : ''
  // ما يمشي مع المطلب (V4، الحلقة المغلقة): قطع لوحته، من «مشروعي» أو من التقدير (sendDraftWithRequest)، كما يبعثها الخادم
  const estimateBoard = estimate && !draft ? await getMyBoard(session.citizenId) : null
  const picks = picksToSend(draft ?? estimateBoard, draft ? null : (estimate?.input.area ?? null))

  // ما جاء من المحاكي، إن كان صالحاً
  const ml = sp.ml ? parseDecimal(sp.ml) : null
  const mlOk = ml !== null && ml >= CLOTURE_LENGTH.min && ml <= CLOTURE_LENGTH.max
  const surface = sp.surface ? parseDecimal(sp.surface) : null
  const spaceOk = !!sp.espace && isSpaceKind(sp.espace)
  const surfaceOk = surface !== null && surface >= AMENAGEMENT_AREA.min && surface <= AMENAGEMENT_AREA.max
  // ما جاء من «ابدأ مشروعك»
  const budgetIn = sp.budget ? parseDecimal(sp.budget) : null
  const budget = budgetIn !== null && budgetIn >= 0 && budgetIn <= BUDGET_MAX ? budgetIn : null
  const floorsIn = sp.etages ? Number.parseInt(sp.etages, 10) : NaN
  const planAnswer = sp.plan === 'oui' || sp.plan === 'non' ? sp.plan : ''

  // الولاية: من العرض، من العنوان، من الحاسبة (الولاية اللي اختارها، أوديت 05/12/2026)، وإلّا من ملفّه — وكان ما ثمّاش، تتسأل
  const gov =
    offer?.governorate_code ??
    [sp.gov, estimate?.hasiba?.choices.wilaya ? governorateOfWilaya(estimate.hasiba.choices.wilaya) : null].find((code) => !!code && governorates.some((g) => g.code === code)) ??
    (citizen?.governorate_code && governorates.some((g) => g.code === citizen.governorate_code) ? (citizen.governorate_code as string) : '')

  // من برنامج «لبنة بلبنة» (05/12/2026، ?lbina=المساحة-السوم-الفلوس-الشهري): المساحة والفلوس يجيو معبّيين، وملخّص
  // البرنامج يتكتب في الوصف — الإدارة تقراه في الدوسي. الأرقام تتعاود تتحسب هنا من إعداد اليوم، موش من نصّ في الرابط
  const lbinaConfig = plain && !guided && sp.lbina ? await getLbinaFresh() : null
  const lbinaInput = lbinaConfig?.enabled ? parseLbinaToken(sp.lbina, lbinaConfig.params) : null
  const lbina = lbinaConfig && lbinaInput ? lbinaPlan(lbinaConfig.params, lbinaInput) : null
  const lbinaStanding = lbinaConfig && lbina ? lbinaConfig.params.standings.find((x) => x.rate === lbina.rate) : null
  const lbinaNote = lbinaConfig && lbina ? lbinaRequestText(t.lbina, locale, lbinaConfig.params, lbina) : ''
  // من «ديفي على البلان» (التصميم، 07/12/2026): الأجوبة اللي ما عندهاش خانة هنا (الشقق، الهيكل، التمويل، الرخصة…) تجي في الوصف
  const planNote = planKind && sp.note ? sp.note.slice(0, 1000) : ''

  // المعماري اللي اختارو في لوحته يبقى مختاراً في القائمة؛ يبدّلو ولّا يخلّيها للفريق. ومن أيّ باب (التقدير،
  // «ابدأ مشروعك»): «اختارو معماري مشروعي» في صفحة المعماري يرجّعو هنا والمعماري مختار (05/12/2026)
  const boardArchitect = draft ? draft.project.architect_id : architects.length > 0 ? ((await getMyDraft(session.citizenId))?.architect_id ?? null) : null
  const chosenArchitect = boardArchitect && architects.some((a) => a.supplier_id === boardArchitect) ? boardArchitect : ''

  // the house's type: as estimated, or given by a simulation, an offer, a model — then it is known, not asked
  const givenType = simulation?.housing_type ?? offer?.housing_type ?? model?.housing_type ?? null
  const hidden: [string, string][] = [
    // من التقدير: مدخلاته تمشي معه، والخادم يعيد الحساب ويرفق تقديره بالمطلب
    ...(estimateFields.length > 0 ? ([['from_estimate', '1']] as [string, string][]) : []),
    ...estimateFields,
    ...(simulation ? ([['simulation_id', simulation.id]] as [string, string][]) : []),
    ...(offer ? ([['offer_id', offer.id]] as [string, string][]) : []),
    ...(model ? ([['model_id', model.id]] as [string, string][]) : []),
    // «اقتصادي / متوسّط / رفيع» لم يعد يُسأل عنه المواطن (18/11/2026). عرضٌ له مستوى يحمله إلى المطلب بلا سؤال
    ...(offer?.finishing_level_code ? ([['finishing_level_code', offer.finishing_level_code]] as [string, string][]) : []),
  ]

  const title =
    kind === null
      ? t.nav.newRequest
      : planKind
        ? `${t.nav.newRequest} · ${w.planKinds[planKind]}`
        : guided
          ? j.sendTitle
          : kind === 'construction'
            ? `${t.citizens.newRequest} · ${w.kinds[kind as WorkKind]}`
            : `${t.nav.newRequest} · ${w.kinds[kind as WorkKind]}`

  // «بدّل» on each answer (owner 09/12/2026, point 1): this same page with that one answer changed, every other one
  // carried as it is — from «مشروعي» too, then as the estimate's fields (its board goes with the request the same way)
  const keep = new Map<string, string>([['travaux', 'construction']])
  for (const [key, value] of Object.entries(sp)) if (value !== undefined && !['ok', 'err', 'projet'].includes(key)) keep.set(key, value)
  for (const [key, value] of runFields) keep.set(key, value)
  const [simConfig, methods] = estimate ? await Promise.all([getSimulatorConfig(), getConstructionMethods(true)]) : [null, []]
  const answers =
    estimate && simConfig
      ? sendAnswers({
          run: estimate,
          t,
          locale,
          keep: [...keep],
          governorates,
          gov,
          methods,
          tax: { mode: simConfig.settings.tax_mode, vat: simConfig.settings.vat_rate },
          quantities: estimate.result.hasiba ? hasibaQuantityRows(estimate.result.hasiba, t) : [],
          pool,
        })
      : null
  const poolIn = poolAdd(pool, simConfig?.settings.tax_mode === 'ttc' ? 'ttc' : 'ht', simConfig?.settings.vat_rate ?? 0)

  const view: SendViewProps = {
    locale,
    t,
    page,
    base,
    kind,
    title,
    sp: { ok: sp.ok, err: sp.err, wanted_start: sp.wanted_start },
    recap:
      guided && house
        ? {
            house: { type: house.type, area: house.area, floors: house.floors, method: house.method ? nameOf(locale, house.method) : null, stage: house.stage || null },
            estimate: estimate ? { low: estimate.result.low + poolIn.low, high: estimate.result.high + poolIn.high } : null,
            answers,
            picks,
            change: draft ? `${base}/projet` : `${simulator}&edit=1#sim-steps`,
            journey: { project: `/${locale}/commencer`, data: `${simulator}&edit=1#sim-steps`, estimate: `${simulator}#sim-steps`, choices: draft ? `/${locale}/choix` : null },
          }
        : null,
    draft: !!draft,
    hidden,
    attached: {
      model: model ? (locale === 'fr' ? model.title_fr : model.title_ar) : undefined,
      offer: offer ? (locale === 'fr' ? offer.title_fr : offer.title_ar) : undefined,
      simulation: simulation ? { low: Number(simulation.result.low ?? 0), high: Number(simulation.result.high ?? 0) } : undefined,
      lbina:
        lbina && lbinaConfig
          ? {
              text: `${tpl(t.lbina.booklet.modelValue, { area: formatNumber(lbina.area), standing: lbinaStanding ? labelOf(lbinaStanding, locale) : '' })} · ${tpl(t.lbina.booklet.unlockedValue, { n: formatNumber(lbina.unlocked), stages: LBINA_STAGES })}`,
              cash: lbina.cash,
            }
          : undefined,
    },
    values: {
      gov,
      city: sp.ville ?? '',
      budget: budget !== null ? decimal(budget) : '',
      note: lbinaNote || planNote,
      type: givenType ?? 'maison',
      area: kind === 'construction' ? (simulation ? decimal(simulation.area_m2) : offer?.area_m2 ? decimal(offer.area_m2) : model ? decimal(model.area_m2) : lbina ? decimal(lbina.area) : '') : planKind && surface ? decimal(surface) : '',
      ml: mlOk ? String(ml) : '',
      space: spaceOk ? (sp.espace as string) : 'cafe',
      surface: surfaceOk ? String(surface) : '',
      floors: planKind && Number.isFinite(floorsIn) && floorsIn >= 1 && floorsIn <= 50 ? String(floorsIn) : '',
      plan: planAnswer,
      architect: chosenArchitect,
    },
    sizeKnown: kind === 'cloture' ? mlOk : kind === 'amenagement' ? spaceOk && surfaceOk : kind === 'construction' ? !!givenType : true,
    governorates: governorates.map((g) => ({ code: g.code, label: nameOf(locale, g) })),
    architects: architects.map((a) => ({ supplier_id: a.supplier_id, company_name: a.company_name })),
    contact: { name: (citizen?.full_name as string | null | undefined) || session.fullName, phone: (citizen?.phone as string | null | undefined) ?? '' },
  }
  return <SendView {...view} />
}
