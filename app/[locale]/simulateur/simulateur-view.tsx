import Link from 'next/link'
import { permanentRedirect } from 'next/navigation'
import type { ReactNode } from 'react'
import PhoneDoor from '@/components/PhoneDoor'
import PublicHeader from '@/components/PublicHeader'
import { hasibaQuantityRows } from '@/components/HasibaResult'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import SimWizard, { type SimMethod } from '@/components/ds/wizard/SimWizard'
import CallMe from '@/components/ds/wizard/CallMe'
import { SIM_SEED_IGNORE, wizardSeedOf } from '@/lib/ds/wizard-memory'
import { ArrowSwap } from '@/components/ds/wizard/fields'
import { Dt, Words } from '@/components/ds/wizard/money'
import { WzHero, type WzStep } from '@/components/ds/wizard/WzHero'
import { Flash } from '@/components/ui'
import { saveSimulationAction } from '@/lib/actions/citizen-portal'
import type { Session } from '@/lib/auth'
import { companyWhatsappHref } from '@/lib/company'
import { pickMethod } from '@/lib/construction'
import FacilitePay from '@/components/FacilitePay'
import FullCashNote from '@/components/FullCashNote'
import { FACILITE_PARAM, FACILITE_SLOT, cashTtc, faciliteCash, faciliteFromParam, faciliteToParam, firstChoice, lowestMonthly, type FaciliteChoice } from '@/lib/facilite'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { OFFER_PARAM } from '@/lib/ds/offer'
import { wayBadge } from '@/lib/ds/build-way'
import { formatNumber, formatPercent, formatQuantity, parseDecimal } from '@/lib/format'
import { hasibaWaText } from '@/lib/hasiba-text'
import { choicesFromRecord, durationOf, regionOf, wilayaChoices, wilayaPlace } from '@/lib/hasiba'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { otherTax } from '@/lib/other-tax'
import { budgetVerdict, paymentPlan } from '@/lib/payment-plan'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { publicGovernorates, publicHasBanks, publicHasiba, publicMethods, publicSimulatorConfig, publicStageLots } from '@/lib/public-cache'
import { SITE_URL } from '@/lib/seo'
import { HOUSING_TYPES, STAGE_PARTS, isStage, type Stage } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, readyStages, runQuery, runSimulation } from '@/lib/simulator-data'
import { clientDoor } from '@/lib/sms'
import { AMENAGEMENT_AREA, BUDGET_MAX, CLOTURE_LENGTH, clotureCost, isSpaceKind, isWorkKind, type WorkKind } from '@/lib/work-kinds'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'
import '@/styles/v4/sim-steps.css'
import { iconHref } from '@/components/ds/sprite-url'
import { POOL_PARAM, POOL_TAG, POOL_TEXT, poolAdd, poolTotalTag, poolEstimate, poolFromParam, poolPerM2Text, poolRangeText, poolSizeText, poolToParam } from '@/lib/pool/estimate'

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')

/** أيقونات التصميم لكلّ نوع (commencer.html، simulateur.html) */
const KIND_IC: Record<WorkKind, string> = { construction: 'house', cloture: 'wall', amenagement: 'shop' }

/**
 * المحاكي = simulateur.html + wizard.js متاع التصميم (07/12/2026، «use every design I made exactly»): مراحل الطلب فوق
 * (مشروعك ← المعطيات ← التقدير ← التشطيبات ← ابعثلنا)، كبسولة النوع و«محاكي كلفة البناء»، ثمّ:
 *
 *   · المعطيات: البطاقة البيضاء خطوة بخطوة والتقدير الحيني الفحمي جنبها (components/ds/wizard/SimWizard.tsx).
 *   · التقدير: «التقدير المفصّل» (`sheet`) — الرأس، الملخّص، اللوطات بأرقامها، المجموع دون أداءات/الأداء/بالأداء، المدى في
 *     السوق، المدّة، الكمّيات، والتنبيه. الحساب في الخادم (runSimulation، أسوام الإدارة)، موش في المتصفّح.
 *   · التشطيبات: موش من المحاكي (صاحب المشروع، 08/12/2026): تتختار بعد ما يتبعث المطلب، لذاك المطلب؛ الخطوة في الشريط
 *     تقول وين جاية برك. «ابعثلنا»: نموذج الطلب في فضاء الحريف.
 *
 * زايد على التصميم (اللي كان المحاكي يعملو): «ابعث مطلبك توّا» قبل التشطيبات، «كيفاش نخلّص؟» (?pay=1)، الباب بالكود
 * (PhoneDoor) كي الإدارة تحلّو، المراحل الأخرى، شنوّة داخل في المرحلة، الحفظ في ملفّ الحريف، استشارة/واتساب/الطباعة،
 * السور (بالمتر الطولي) والتهيئة (بلا رقم). «تشطيب كامل» ما يتعرضش بسوم: الركيزة اللي موش في المرحلة = «موش داخل».
 *
 * السرعة (06/12/2026): نفس الشاشة في ثلاث صفحات — ./page.tsx بالجلسة (`known`)، ./r/[key] و ./k/[kind] مخبّيين للزائر.
 */
export type SimulatorQuery = Record<string, string | string[] | undefined>

/** «تحبّ تشوف زادة؟» (owner 10/12/2026): the other stages as tiles — a short name, and what the stage holds */
const STAGE_TILES = {
  gros_oeuvre: { icon: 'crane', title: ['الأشغال الكبرى وحدها', 'Le gros œuvre seul'], hint: ['الأساسات، الهيكل والسقف', 'Fondations, structure, toiture'] },
  semi_fini: { icon: 'trowel', title: ['بالنصف جاهز', 'En semi-fini'], hint: ['زيد اللّيقة والماء والضوء', '+ enduits, eau et électricité'] },
  fini: { icon: 'key-gold', title: ['الدار كاملة', 'La maison finie'], hint: ['بالأرضيات والدهن والنجارة', 'Sols, peinture, menuiserie'] },
} as const satisfies Record<string, { icon: string; title: readonly [string, string]; hint: readonly [string, string] }>

export default async function SimulatorView({ locale, sp, known }: { locale: Locale; sp: SimulatorQuery; known?: Session | null }) {
  const t = getDict(locale)
  const L = pick(locale)
  const w = t.works
  const j = t.journey
  const h = t.hasiba
  const ft = FACILITE_TEXTS[locale]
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
  // «الحاسبة الذكية» (05/12/2026): مفتوحة من الإدارة ← الثلاث ركائز والتقدير الحيني
  const smart = hasiba.enabled
  const stages = readyStages(config, open, hasiba)
  const options = config.options.filter((o) => o.is_active && o.amount > 0)
  const path = `/${locale}/simulateur`
  const citizen = !!session?.citizenId
  const mode = config.settings.tax_mode
  const vat = config.settings.vat_rate
  const taxLabel = config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt

  // النوع: ما في العنوان؛ وروابط قديمة (?type=…، ?method=bloc) تعني الدار
  const legacy = ['type', 'area', 'floors', 'stage', 'method'].some((k) => one(sp[k]) !== '')
  const asked0: WorkKind | null = isWorkKind(one(sp.kind)) ? (one(sp.kind) as WorkKind) : legacy ? 'construction' : null
  // شاشة الأنواع واحدة: «ابدأ مشروعك». المحاكي خطوته الثانية والثالثة، لا باب وحده
  const start = `/${locale}/commencer`
  // دائم (308، أوديت 04/12/2026): Google ما يعاودش يعدّو صفحة
  if (asked0 === null) permanentRedirect(start)
  // «مشروعك» (الخطوة 1)، «نوع آخر»، «مشروع آخر»: البداية ديما، حتّى لمن عندو مشروع («ابدأ مشروعك» وحدها تكمّل، lib/ds/journey-resume.ts)
  const startNew = `${start}?${NEW_PROJECT_QUERY}`
  const kind: WorkKind = asked0
  const editing = one(sp.edit) === '1'

  // ── الدار
  const asked = kind === 'construction' && one(sp.area) !== ''
  const run = asked && stages.length > 0 ? await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: one(sp.method), wayWalls: true }, preview) : null
  const method = (run?.ok ? run.method : pickMethod(methods, one(sp.method)))?.code ?? ''
  const type = (HOUSING_TYPES as readonly string[]).includes(one(sp.type)) ? (one(sp.type) as (typeof HOUSING_TYPES)[number]) : 'maison'
  const asking = one(sp.stage)
  // بلا مرحلة: المحاكي يبدا بالأشغال الكبرى (سيف 23/12/2026)؛ تقدير قديم بلا مرحلة يتعدّل بمرحلتو هو
  const stage: Stage = isStage(asking) && stages.includes(asking) ? asking : run?.ok ? run.stage : stages[0]
  const area = Number(one(sp.area)) || 120
  const floors = run?.ok ? run.input.floors : Number(one(sp.floors)) || 1

  // «مسبح (اختياري)»: تقدير وحدو، موش داخل في ثمن الدار (lib/pool/estimate.ts)، ويمشي في كلّ رابط كيف الاختيارات (h_pool)
  const pool = kind === 'construction' ? poolFromParam(one(sp[POOL_PARAM])) : null
  // داخل في المجموع، على سطر وحدو (owner 14/12): وسطو في المجموع والخلاص، أقلّو وأكثرو في المدى، بأساس الصفحة (HT ولّا TTC)
  const poolIn = poolAdd(run?.ok ? pool : null, mode, vat)
  const poolOther = poolAdd(run?.ok ? pool : null, mode === 'ttc' ? 'ht' : 'ttc', vat)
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
    if (pool) query.set(POOL_PARAM, poolToParam(pool))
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
  // «كيفاش نخلّص؟» (24/11/2026): شاشة وحدها بعد التقدير (?pay=1)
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
  const editHref = `${path}?${kindQuery}&edit=1#main`
  const resultHref = `${path}?${kindQuery}#resultat`
  // الباب قبل التقدير (كي الإدارة تحلّو): الزائر يكتب اسمو ورقمو ويشوف التقدير بعد الكود. الحاسبة الذكية: الكود كي يبعث برك
  const gated = (view === 'result' || view === 'pay') && smsSettings.gate_estimate && !session && ((kind === 'construction' && !smart) || (kind === 'cloture' && clotureTotal !== null))
  // نفس الباب على التقدير الحيني متاع السور: ثمن المتر ما يمشيش للمتصفّح قبل الكود (الدار العادية ما عندهاش رقم حيني)
  const liveGated = smsSettings.gate_estimate && !session
  const flow = gated ? await codeFlow() : null

  // «30% تسبقة، والباقي حسب كلّ مرحلة تكمل» (lib/payment-plan.ts)
  // المسبح يتخلّص مع الزيادات
  const plan = run?.ok ? paymentPlan({ gros_oeuvre: run.result.gros_oeuvre, second_oeuvre: run.result.second_oeuvre, finitions: run.result.finitions, extras: run.result.extras + poolIn.mid }, config.settings.advance_percent) : null
  const payHref = `${path}?${query.toString()}&pay=1#resultat`
  // «الخلاص بالتقسيط» (سيف 22/12/2026، lib/facilite.ts): على الأشغال الكبرى والثانوية برك. الاختيار (h_fac) يمشي في الروابط
  // كيما المسبح، والشاشة هذي تحلّ على الطريقة اللي اختارها
  const facilite = config.facilite
  const facCash = run?.ok ? faciliteCash(run.result, mode, vat) : 0
  const facFrom = lowestMonthly(facCash, facilite)
  const facChoice = run?.ok && run.result.facilite ? { down: run.result.facilite.down, months: run.result.facilite.months } : null
  const withFac = (value: string | null) => {
    const q = new URLSearchParams(query)
    if (value === null) q.delete(FACILITE_PARAM)
    else q.set(FACILITE_PARAM, value)
    return q
  }
  // الأقساط بالدينار الصحيح: بلا ملّيمات
  const facAmount = (n: number) => (
    <>
      <bdi dir="ltr">{formatNumber(n)}</bdi> <small>{L('د.ت', 'DT')}</small>
    </>
  )
  const cashHref = `${path}?${withFac(null).toString()}&pay=1#resultat`
  const facHref = `${path}?${withFac(faciliteToParam(facChoice ?? firstChoice(facilite))).toString()}&pay=1#resultat`
  const budgetRaw = one(sp.budget)
  const budgetParsed = budgetRaw ? parseDecimal(budgetRaw) : null
  const budget = budgetParsed !== null && budgetParsed >= 0 && budgetParsed <= BUDGET_MAX ? budgetParsed : null
  const verdict = plan && budget !== null ? budgetVerdict(budget, plan.advance) : null
  const smallerStage =
    run?.ok && run.stage !== 'gros_oeuvre' && stages.includes('gros_oeuvre')
      ? (() => {
          const q = new URLSearchParams(query)
          q.set('stage', 'gros_oeuvre')
          if (budget !== null) q.set('budget', String(budget))
          return `${path}?${q.toString()}&pay=1#resultat`
        })()
      : null

  // المطلب بنفس المعطيات: الحريف مباشرة، الزائر يعمل حسابو، وحساب آخر (الفريق، شريك) يبدّل الحساب ويرجع
  const requestHref = (q: string) => `/${locale}/client/demandes/nouvelle?${q}`
  const otherAccount = !!session && !citizen
  const asClient = (target: string) => (citizen ? target : otherAccount ? `/${locale}/connexion?next=${encodeURIComponent(target)}` : `/${locale}/client/entrer?next=${encodeURIComponent(target)}`)
  const houseSend = requestHref(`travaux=construction&${new URLSearchParams([...query].filter(([key]) => key !== 'kind')).toString()}`)
  const clotureSend = requestHref(`travaux=cloture&ml=${lengthValue}`)
  const shopSend = requestHref(`travaux=amenagement&espace=${space}&surface=${surfaceValue}`)
  // نفس المطلب، والاختيار يتحطّ في مكانو كي يبدّل الدفعة ولّا المدّة (components/FacilitePay.tsx)
  const facSendHref = asClient(requestHref(`travaux=construction&${new URLSearchParams([...withFac(FACILITE_SLOT)].filter(([key]) => key !== 'kind')).toString()}`))
  const sendHref = kind === 'construction' ? asClient(houseSend) : kind === 'cloture' ? asClient(clotureSend) : asClient(shopSend)

  // «التشطيبات»: داره (ولّا محلّو) تمشي معاه للكاتالوج — الحريف في لوحتو، والزائر في متصفّحو حتّى يعمل حسابو
  const snap = run?.ok ? (run.result.hasiba ?? null) : null
  const wilayaName = snap?.wilaya ? wilayaPlace(governorates, snap.wilaya) : null
  const regionName = snap ? `${wilayaName ? `${nameOf(locale, wilayaName)} · ` : ''}${locale === 'fr' ? snap.region.label_fr : snap.region.label_ar}` : ''
  const printHref = `${path}/imprimer?${query.toString()}`
  const waText =
    run?.ok && snap
      ? hasibaWaText(t, locale, {
          project: `${t.requests.types[run.type]} · ${formatQuantity(run.input.area)} ${t.projects.squareMeters} · ${floorLabel(run.input.floors)} · ${regionName}`,
          stage: `${t.sim.stages[run.stage].name} · ${h.standingOpts[snap.choices.standing].name}`,
          total: run.result.total + poolIn.mid,
          tax: mode,
          url: `${SITE_URL}${back}`,
        })
      : ''

  // ── مراحل الطلب فوق (devis/simulateur.html): السور بلا «التشطيبات»
  const steps = journeySteps(kind)
  const after = view !== 'form' && !gated
  const heroSteps: WzStep[] = steps.map((key) =>
    key === 'project'
      ? { key, label: j.steps.project, state: 'done', href: startNew }
      : key === 'data'
        ? { key, label: j.steps.data, state: view === 'form' ? 'on' : 'done', href: view === 'form' ? null : editHref }
        : key === 'estimate'
          ? { key, label: j.steps.estimate, state: view === 'form' ? 'todo' : 'on', href: view === 'pay' ? resultHref : null }
          : key === 'choices'
            ? { key, label: j.steps.choices, state: 'todo' }
            : { key, label: j.steps[key as 'send'], state: 'todo', href: after ? sendHref : null }
  )

  const today = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Tunis', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())
  // التنبيه متاع التصميم: النتيجة «تقدير»، موش عرض سعر ولا ديفي
  const sheetNote = (
    <p className="sheet-note" id="sim-disclaimer">
      <Ico id="shield" />
      <span>
        {L(
          'هذا تقدير تقريبي باش تعرف وين ماشي، موش عرض سعر. فريق اللَّبنة يدرس مشروعك ويعطيك عرض أشغال واضح قبل التعاقد، والكلفة والآجال يتثبّتو بعد الدراسة.',
          'Ceci est une estimation approximative pour vous orienter, pas un devis. L’équipe AL LABINA étudie votre projet et vous remet une offre de travaux claire avant tout contrat ; coût et délais sont confirmés après l’étude.'
        )}
      </span>
    </p>
  )
  const head = (title: string, sub: string, meta: [string, ReactNode][]) => (
    <header className="sheet-head">
      <div className="sheet-brand">
        <svg aria-hidden="true">
          <use href={iconHref('logo')} />
        </svg>
        <div>
          <h2 id="sheet-title">{title}</h2>
          <p>{sub}</p>
        </div>
      </div>
      <p className="sheet-meta">
        {meta.map(([a, b]) => (
          <span key={a}>
            {a}: <b>{b}</b>
          </span>
        ))}
      </p>
    </header>
  )
  const sum = (cells: [string, ReactNode][]) => (
    <div className="sheet-sum">
      {cells.map(([a, b]) => (
        <div key={a}>
          <small>{a}</small>
          <b>{b}</b>
        </div>
      ))}
    </div>
  )
  /** «المجموع دون أداءات / الأداء / بالأداء» بالفحمي، وتحت كلّ مبلغ حروفو */
  // المجموع بالأساس الآخر (30/11/2026: «نعطيوها HT وTTC») = السطر اللي موش أساس الإعداد (`otherId`)
  const totals = (amount: number, { exactOther, extra, id = 'sim-total', otherId = 'sim-total-other' }: { exactOther?: number; extra?: ReactNode; id?: string; otherId?: string } = {}) => {
    const other = exactOther ?? otherTax(amount, mode, vat)
    const ht = mode === 'ht' ? amount : other
    const ttc = mode === 'ttc' ? amount : other
    const rows: [string, number, boolean, string | undefined][] = [
      [L('المجموع دون أداءات', 'Total hors taxes'), ht, false, mode === 'ttc' ? otherId : undefined],
      [`${L('الأداء', 'TVA')} (${formatNumber(vat)} %)`, Math.round((ttc - ht) * 1000) / 1000, false, undefined],
      [L('المجموع بالأداء', 'Total TTC'), ttc, true, mode === 'ht' ? otherId : undefined],
    ]
    return (
      <ul className="totals" id={id}>
        {rows.map(([a, n, big, rowId]) => (
          <li key={a} className={big ? 'is-big' : undefined} id={rowId}>
            <span>{a}</span>
            <b>
              <Dt v={n} locale={locale} />
              <Words v={n} locale={locale} dark />
            </b>
          </li>
        ))}
        {extra}
      </ul>
    )
  }
  // amount = null: الركيزة موش في المرحلة («موش محسوب»)؛ ولّا (`noRate`) ثمن ما تنشرش بعد — بلا رقم
  // سطر لكلّ جزء (owner 08/12/2026): الاسم، المبلغ، النسبة والخطّ الرقيق؛ ضغطة تحلّو على تفاصيلو (اسم … قيمة، في عمودين).
  // القائمة بلا أثمان (السور) تبقى محلولة
  const lot = (i: number, name: string, sub: string, amount: number | null, total: number, lines: [string, ReactNode][], id?: string, noRate = false) => (
    <details key={name} className="lot sx-lot" id={id} open={noRate}>
      <summary className="lot-head">
        <span className="lot-n">0{i + 1}</span>
        <h3>
          {name}
          <small>{amount === null && !noRate ? L('موش محسوب في هالمرحلة', 'Non compté à cette étape') : sub}</small>
        </h3>
        <b>
          {amount !== null ? <Dt v={amount} locale={locale} /> : noRate ? '—' : h.notIncluded}
          {amount !== null && total > 0 && <em className="sx-lot-pc">{Math.round((amount / total) * 100)} %</em>}
        </b>
        <span className="lot-bar">
          <i style={v({ '--w': `${amount !== null && total > 0 ? ((amount / total) * 100).toFixed(1) : 0}%` })}></i>
        </span>
        <Ico id="chev" className="i sx-lot-chev" />
      </summary>
      {amount !== null && <Words v={amount} locale={locale} className="ds-lot-words" />}
      {lines.length > 0 && (
        <ul>
          {lines.map(([a, b], k) => (
            <li key={`${a}${k}`} className={amount === null && !noRate ? 'is-off' : undefined}>
              <span>{a}</span>
              <b>{b}</b>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
  const acts = (children: ReactNode) => <div className="sheet-acts">{children}</div>
  const editLink = (
    <Link className="wz-back" id="sim-edit" href={editHref}>
      <Ico id="arrow" className="i" />
      {L('بدّل المعطيات', 'Modifier les données')}
    </Link>
  )
  const accountNote = otherAccount ? (
    <p className="est-note" id="sim-send-other">
      {j.sendOtherAccount}
    </p>
  ) : !session ? (
    <p className="est-note">
      {j.recapLede}{' '}
      <Link id="sim-login" href={`/${locale}/connexion?next=${encodeURIComponent(kind === 'construction' ? back : resultHref)}`}>
        {j.haveAccount}
      </Link>
    </p>
  ) : null

  // ── «التقدير المفصّل» متاع الدار
  const houseSheet = () => {
    if (!run?.ok) return null
    const parts = STAGE_PARTS[run.stage] as readonly string[]
    const yes = (b: boolean) => (b ? h.yes : h.no)
    const methodLine: [string, ReactNode][] = run.method ? [[t.build.label, nameOf(locale, run.method)]] : []
    const c = snap?.choices
    const lotsOf = (part: string) => stageLots.filter((l) => l.stage_part === part).map((l): [string, ReactNode] => [nameOf(locale, l), <Ico key="c" id="check" className="i ds-lot-check" />])
    const lots: { part: string; name: string; sub: string; amount: number; lines: [string, ReactNode][] }[] = c
      ? [
          { part: 'gros_oeuvre', name: h.pillars.p1.title, sub: h.pillars.p1.sub, amount: run.result.gros_oeuvre, lines: [[h.walls, h.wallsOpts[c.walls].name], [h.foundation, h.foundationOpts[c.foundation].name], [h.toggles.bpe.name, yes(c.bpe)], ...methodLine] },
          { part: 'second_oeuvre', name: h.pillars.p2.title, sub: h.pillars.p2.sub, amount: run.result.second_oeuvre, lines: [[h.sanitary, h.sanitaryOpts[c.sanitary].name], [h.toggles.etanch.name, yes(c.etanch)], [h.toggles.somfy.name, yes(c.somfy)], [h.toggles.clim.name, yes(c.clim)], [h.toggles.solar.name, yes(c.solar)]] },
          { part: 'finitions', name: h.pillars.p3.title, sub: h.pillars.p3.sub, amount: run.result.finitions, lines: [[h.standing, h.standingOpts[c.standing].name], [h.flooring, h.flooringOpts[c.flooring]], [h.alu, h.aluOpts[c.alu]], [h.door, h.doorOpts[c.door]]] },
        ]
      : [
          { part: 'gros_oeuvre', name: t.sim.grosOeuvre, sub: t.sim.stages.gros_oeuvre.hint, amount: run.result.gros_oeuvre, lines: [...methodLine, ...lotsOf('gros_oeuvre')] },
          { part: 'second_oeuvre', name: t.sim.secondOeuvre, sub: t.sim.stages.semi_fini.hint, amount: run.result.second_oeuvre, lines: lotsOf('second_oeuvre') },
        ]
    /** الدار وحدها: الأجزاء ونسبها منها */
    const house = run.result.total
    /** المجموع: الدار + المسبح (owner 14/12)، والدار وحدها كي ما فمّاش مسبح */
    const total = house + poolIn.mid
    const exactOther = snap
      ? (() => {
          const other = mode === 'ttc' ? snap.ht : snap.ttc
          const keys = [['p1', 'gros_oeuvre'], ['p2', 'second_oeuvre'], ['p3', 'finitions']] as const
          return keys.filter(([, part]) => parts.includes(part)).reduce((acc, [key]) => acc + Math.round(other[key] * 1000), 0) / 1000
        })()
      : undefined
    const advice = snap ? (locale === 'fr' ? regionOf(hasiba.params, snap.wilaya).advice_fr : regionOf(hasiba.params, snap.wilaya).advice_ar) : ''
    const otherStages = stages.filter((x) => x !== run.stage)
    const tile = (key: string, href: string, icon: string, title: string, hint: string, id?: string) => (
      <li key={key}>
        <Link className="sx-tile" id={id} href={href}>
          <Ic3d name={icon} size={36} className="sx-tile-ic" />
          <span className="sx-tile-t">
            <b>{title}</b>
            <small>{hint}</small>
          </span>
        </Link>
      </li>
    )
    const stageHref = (x: string) => {
      const other = new URLSearchParams(query)
      other.set('stage', x)
      return `${path}?${other.toString()}#resultat`
    }
    // «التقدير المفصّل» صغير ونظيف (owner 08/12/2026: «looks awful, the way of listing»): المجموع أوّلاً، كبير، وحروفو في سطر؛
    // الأداء، المدى، المدّة والمتر في سطر؛ الأجزاء الثلاثة سطور تتحلّ على تفاصيلها؛ الموادّ حبّات صغار؛ والباقي يتطوى.
    // الحروف تحت كلّ مبلغ قاعدة (tests/amount-words.test.ts): تتطوى مع مبلغها، ما تطيحش.
    const otherAmount = (exactOther ?? otherTax(house, mode, vat)) + poolOther.mid
    const quantityRows = snap ? hasibaQuantityRows(snap, t).filter(([, value]) => /[1-9]/.test(value)) : []
    return (
      <article className="wz-card sheet sx-res" aria-labelledby="sheet-title" id="resultat">
        {head(`${L('التقدير المفصّل', 'L’estimation détaillée')} · ${w.kinds.construction}`, L('تقدير تقريبي حسب أسعار السوق في تونس', 'Estimation approximative aux prix du marché tunisien'), [
          [L('التاريخ', 'Date'), <bdi key="d" dir="ltr">{today}</bdi>],
          [L('المرحلة', 'Étape'), t.sim.stages[run.stage].name],
          ...(snap ? [[L('المنطقة', 'Région'), locale === 'fr' ? snap.region.label_fr : snap.region.label_ar] as [string, ReactNode]] : []),
        ])}
        {sum([
          [L('النوع', 'Type'), t.requests.types[run.type]],
          snap ? [L('الموقع', 'Lieu'), wilayaName ? nameOf(locale, wilayaName) : locale === 'fr' ? snap.region.label_fr : snap.region.label_ar] : [t.build.label, run.method ? nameOf(locale, run.method) : '—'],
          [L('المساحة', 'Surface'), <bdi key="a">{`${formatNumber(run.input.area)} ${t.projects.squareMeters}`}</bdi>],
          [L('الطوابق', 'Niveaux'), floorLabel(run.input.floors)],
        ])}
        <div className="sheet-layout">
          <div className="sx-res-main">
            <div className="sx-res-total" id="sim-headline">
              <p className="sx-res-label">
                {L('المجموع', 'Total')} · {taxLabel}
              </p>
              <p className="sx-res-num">
                <Dt v={total} locale={locale} />
              </p>
              {pool && (
                <p className="sx-res-label" id="sim-house-pool" style={{ fontSize: 16 }}>
                  {POOL_TEXT.house[locale]} <Dt v={house} locale={locale} /> + {POOL_TEXT.title[locale]} <Dt v={poolIn.mid} locale={locale} /> = {POOL_TEXT.total[locale]} <Dt v={total} locale={locale} /> · {poolTotalTag(mode, locale)}
                </p>
              )}
              <Words v={total} locale={locale} />
            </div>
            {/* «كلّموني» (سيف 28/12/2026): اسم ورقم برك، مباشرة تحت السوم: يبان بلا ما ينزل، فوق الشريط العايم */}
            <CallMe locale={locale} query={query.toString()} waText={waText} />
            <ul className="sx-res-row" id="sim-quick">
              <li>
                <small>
                  {mode === 'ttc' ? t.sim.taxHt : t.sim.taxTtc} ({formatPercent(vat)})
                </small>
                <b>
                  <Dt v={otherAmount} locale={locale} />
                </b>
              </li>
              <li className="sx-res-range">
                <small>{h.range}</small>
                <b>
                  <Dt v={run.result.low + poolIn.low} locale={locale} /> – <Dt v={run.result.high + poolIn.high} locale={locale} />
                </b>
              </li>
              {snap && (
                <li>
                  <small>{h.duration}</small>
                  <b>
                    <bdi dir="ltr">
                      {durationOf(snap, h).min} – {durationOf(snap, h).max}
                    </bdi>{' '}
                    {durationOf(snap, h).unit}
                  </b>
                </li>
              )}
              <li>
                <small>{pool ? POOL_TEXT.perM2House[locale] : t.sim.perM2}</small>
                <b>
                  <Dt v={run.result.perM2} locale={locale} />
                </b>
              </li>
            </ul>
            {/* التقسيط قدّام عينيه، موش مطوي تحت (سيف 22/12/2026): اختيارو، ولّا أصغر قسط */}
            {facFrom !== null && (
              <Link className="sx-res-fac" id="sim-fac-line" href={facHref}>
                <Ic3d name="coins" size={36} className="sx-res-fac-ic" />
                <span>
                  {run.result.facilite ? `${ft.name} · ${ft.advance(run.result.facilite.down)}: ` : `${ft.from} `}
                  {run.result.facilite && (
                    <>
                      <b>{facAmount(run.result.facilite.advance)}</b> <Words v={run.result.facilite.advance} locale={locale} />
                    </>
                  )}
                  <b className="is-month">
                    {facAmount(run.result.facilite?.monthly ?? facFrom)} TTC {ft.perMonth}
                    {run.result.facilite && ` · ${ft.time(run.result.facilite.months)}`}
                  </b>
                  <Words v={run.result.facilite?.monthly ?? facFrom} locale={locale} />
                </span>
                <em>{ft.open}</em>
              </Link>
            )}
            {pool && (
              <div className="sheet-box" id="sim-pool">
                <h3>
                  <Ico id="water" />
                  {POOL_TEXT.title[locale]} · <bdi>{poolSizeText(pool, locale)}</bdi>
                </h3>
                <p style={{ margin: '0 0 6px', fontSize: 20, lineHeight: 1.35 }}>
                  <b>{poolRangeText(poolEstimate(pool), locale)}</b>
                </p>
                <p className="wz-hint">
                  {[POOL_TEXT[pool.finish][locale], pool.heating ? POOL_TEXT.heating[locale] : '', pool.overflow ? POOL_TEXT.overflow[locale] : ''].filter(Boolean).join(L('، ', ', '))} · {poolPerM2Text(poolEstimate(pool), locale)} · {POOL_TAG[locale]}
                </p>
                <p className="wz-hint">{POOL_TEXT.inTotal[locale]}</p>
              </div>
            )}
            {quantityRows.length > 0 && (
              <div className="sheet-box" id="h-result-quantities">
                <h3>
                  <Ico id="bricks" />
                  {h.quantities}
                </h3>
                <ul className="qty-grid sx-chips">
                  {quantityRows.map(([label, value, unit]) => (
                    <li key={label}>
                      {label}
                      <b>
                        <bdi>
                          ≈ {value} {unit}
                        </bdi>
                      </b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="sx-res-side">
            {lots.map((x, i) => lot(i, x.name, x.sub, parts.includes(x.part) ? x.amount : null, house, x.lines, `sim-lot-${x.part}`))}
            {run.result.extras > 0 &&
              lot(
                lots.length,
                t.sim.extras,
                t.sim.optionsDetail,
                run.result.extras,
                house,
                run.result.optionLines.map((line): [string, ReactNode] => [
                  `${nameOf(locale, line)}${line.input === 'count' ? ` (+${line.quantity})` : ''}`,
                  <>
                    <Dt v={line.amount} locale={locale} />
                    <Words v={line.amount} locale={locale} />
                  </>,
                ]),
                'sim-lot-extras'
              )}
            {/* زايد: شنوّة داخل في المرحلة وشنوّة لا (لوطات الإدارة، /admin/lots) */}
            {stageLots.length > 0 && (
              <details className="sx-fold">
                <summary>
                  {t.sim.includedTitle}
                  <Ico id="chev" className="i" />
                </summary>
              <div className="sheet-box" id="sim-included">
                <h3>
                  <Ico id="stages" />
                  {t.sim.includedTitle}
                </h3>
                {(['gros_oeuvre', 'second_oeuvre'] as const)
                  .filter((part) => parts.includes(part))
                  .map((part) => (
                    <p className="wz-hint" key={part}>
                      <b>{part === 'gros_oeuvre' ? t.sim.grosOeuvre : t.sim.secondOeuvre}:</b> {stageLots.filter((l) => l.stage_part === part).map((l) => nameOf(locale, l)).join(L('، ', ', '))}
                    </p>
                  ))}
                {stageLots.some((l) => !parts.includes(l.stage_part ?? '')) && (
                  <p className="wz-hint">
                    <b>{t.sim.notIncluded}:</b>{' '}
                    {stageLots
                      .filter((l) => !parts.includes(l.stage_part ?? ''))
                      .map((l) => nameOf(locale, l))
                      .join(L('، ', ', '))}
                  </p>
                )}
                <p className="wz-hint">
                  {taxLabel}. {t.sim.includedTaxNote}
                </p>
              </div>
              </details>
            )}
            {/* المبالغ بالأداء وبلاش، بحروفها، والمدى والمدّة بتفاصيلهم */}
            <details className="sx-fold" id="sim-money">
              <summary>
                {L('المبالغ بالتفصيل', 'Les montants en détail')}
                <Ico id="chev" className="i" />
              </summary>
              {totals(total, {
                exactOther: exactOther === undefined ? undefined : exactOther + poolOther.mid,
                extra: (
                  <li className="ds-totals-note">
                    <span>
                      {t.sim.laborIncluded}
                      {run.method && run.saving > 0 && (
                        <span id="sim-saving">
                          {' '}
                          · {nameOf(locale, run.method)}: {t.build.cheaper} {formatPercent(run.method.discount_rate)} — {t.build.saving} <Dt v={run.saving} locale={locale} />
                          <Words v={run.saving} locale={locale} dark />
                        </span>
                      )}
                    </span>
                  </li>
                ),
              })}
              <div className="sheet-box" id="sim-range">
                <h3>
                  <Ico id="prices" />
                  {h.range}
                </h3>
                <p className="wz-hint">
                  {pool && `${POOL_TEXT.house[locale]}: `}
                  {h.between} <b><Dt v={run.result.low} locale={locale} /></b> {h.and} <b><Dt v={run.result.high} locale={locale} /></b> {taxLabel}{L('، أي', ', soit')} <b><Dt v={run.result.perM2} locale={locale} /></b> {h.perM2}.
                </p>
                <Words v={run.result.low} locale={locale} />
                <Words v={run.result.high} locale={locale} />
                <Words v={run.result.perM2} locale={locale} />
                {/* زايد (30/11/2026): نفس المدى والمتر بالأساس الآخر، بنسبة الأداء متاع الإدارة */}
                <div id="sim-other-tax">
                  <p className="wz-hint" id="sim-other-range">
                    <b>
                      {mode === 'ttc' ? t.sim.taxHt : t.sim.taxTtc} ({t.sim.vatRate} {formatPercent(vat)}):
                    </b>{' '}
                    {t.sim.between} <b><Dt v={otherTax(run.result.low, mode, vat)} locale={locale} /></b> {t.sim.and} <b><Dt v={otherTax(run.result.high, mode, vat)} locale={locale} /></b>
                  </p>
                  <Words v={otherTax(run.result.low, mode, vat)} locale={locale} />
                  <Words v={otherTax(run.result.high, mode, vat)} locale={locale} />
                  <p className="wz-hint" id="sim-other-m2">
                    {t.sim.perM2}: <b><Dt v={otherTax(run.result.perM2, mode, vat)} locale={locale} /></b>
                  </p>
                  <Words v={otherTax(run.result.perM2, mode, vat)} locale={locale} />
                </div>
                {/* + المسبح (owner 14/12): مداه وحدو، والمجموع أقلّ مع أقلّ وأكثر مع أكثر */}
                {pool && (
                  <>
                    <p className="wz-hint" id="sim-range-pool">
                      {POOL_TEXT.title[locale]}: {poolRangeText(poolEstimate(pool), locale)}. {POOL_TEXT.total[locale]}: {h.between} <b><Dt v={run.result.low + poolIn.low} locale={locale} /></b> {h.and}{' '}
                      <b><Dt v={run.result.high + poolIn.high} locale={locale} /></b> {taxLabel}
                    </p>
                    <Words v={run.result.low + poolIn.low} locale={locale} />
                    <Words v={run.result.high + poolIn.high} locale={locale} />
                  </>
                )}
              </div>
              {snap && (
                <div className="sheet-box" id="h-result-duration">
                  <h3>
                    <Ico id="clock" />
                    {h.duration}: <bdi dir="ltr">{durationOf(snap, h).min} – {durationOf(snap, h).max}</bdi> {durationOf(snap, h).unit}
                  </h3>
                  <p className="wz-hint">{durationOf(snap, h).note}</p>
                </div>
              )}
            </details>
            {/* زايد: نصيحة الجهة، و«كيفاش نخلّص؟» */}
            {advice && (
              <details className="sx-fold">
                <summary>
                  {h.advice}
                  <Ico id="chev" className="i" />
                </summary>
              <div className="sheet-box" id="h-result-advice">
                <h3>
                  <Ico id="bulb" />
                  {h.advice}
                </h3>
                <p className="wz-hint">{advice}</p>
              </div>
              </details>
            )}
            {plan && plan.total > 0 && (
              <details className="sx-fold">
                <summary>
                  {t.pay.howToPay}
                  <Ico id="chev" className="i" />
                </summary>
              <div className="sheet-box" id="sim-pay-summary">
                <h3>
                  <Ico id="finance" />
                  {t.pay.howToPay}
                </h3>
                <p className="wz-hint">{t.pay.summaryLede}</p>
                {/* الشريط من نفس الجدول: كلّ خلصة قدّاش من المجموع */}
                <div className="ds-pay-bar" id="sim-pay-bar" aria-hidden="true">
                  {[plan.advance, ...plan.steps.map((step) => step.amount)].map((amount, i) => (
                    <i key={i} style={{ flexGrow: amount / plan.total }} />
                  ))}
                </div>
                <ul className="ds-pay">
                  <li id="sim-pay-step-advance">
                    <span>
                      1 · {t.pay.advanceWhen} ({t.pay.advanceLabel} {formatPercent(plan.percent)})
                    </span>
                    <b><Dt v={plan.advance} locale={locale} /></b>
                    <Words v={plan.advance} locale={locale} />
                  </li>
                  {plan.steps.map((step, i) => (
                    <li key={step.part} id={`sim-pay-step-${step.part}`}>
                      <span>
                        {i + 2} · {t.pay.when[step.part]}
                      </span>
                      <b><Dt v={step.amount} locale={locale} /></b>
                      <Words v={step.amount} locale={locale} />
                    </li>
                  ))}
                </ul>
                <p className="wz-hint">
                  {taxLabel} · {t.pay.middle}
                </p>
                <Link className="fin-link" id="sim-pay-link" href={payHref}>
                  {t.pay.summaryMore} <Ico id="arrow" className="i" />
                </Link>
                {facFrom !== null && (
                  <Link className="fin-link" id="sim-fac-link" href={facHref}>
                    <span>
                      {ft.from} {facAmount(facFrom)} {ft.perMonth}
                    </span>{' '}
                    <Ico id="arrow" className="i" />
                  </Link>
                )}
              </div>
              </details>
            )}
          </div>
        </div>
        {/* فعل واحد: «ابعث مطلبك توّا» (التشطيبات تجي بعد ما يبعث، owner 08/12/2026) */}
        {acts(
          <>
            {editLink}
            <Link className="wz-next wz-next--dark" id="sim-send" href={sendHref}>
              {j.sendNow}
              <ArrowSwap />
            </Link>
          </>
        )}
        {accountNote}
        {sheetNote}
        {/* التليفون (manager 09/12/2026): شريط عايم تحت، كيما شريط الخطوات — المجموع و«ابعث مطلبك توّا» ديما قدّام العين */}
        <div className="sx-res-bar" id="sim-send-bar">
          <span className="sx-bar-t">
            <small>
              {L('المجموع', 'Total')} · {taxLabel}
            </small>
            <b className="sx-bar-n">
              <Dt v={total} locale={locale} />
            </b>
          </span>
          <Link className="sx-res-bar-go" href={sendHref}>
            {j.sendNow}
            <ArrowSwap />
          </Link>
        </div>
        {/* بعد النتيجة (صاحب المشروع 10/12/2026): ما عادش «خيارات أخرى» مطويّة — ثلاث أفعال أزرار، والاستكشاف مربّعات بأيقوناتها */}
        <section className="sx-next" id="sx-next" aria-labelledby="sx-next-h">
          <div className="sx-next-acts">
            {snap && (
              <>
                <Link className="wz-next sx-act" id="h-consult" href={`${path}/consultation?${query.toString()}`}>
                  <Ico id="headset" className="i" />
                  {h.consult}
                </Link>
                <a className="wz-back sx-act" id="h-whatsapp" href={companyWhatsappHref(waText)} target="_blank" rel="noopener noreferrer" aria-label={h.whatsapp}>
                  <Ico id="chat" className="i" />
                  {L('واتساب', 'WhatsApp')}
                </a>
              </>
            )}
            <Link className="wz-back sx-act" id="h-print" href={printHref} aria-label={L('اطبع ولّا خبّي PDF', 'Imprimer ou enregistrer en PDF')}>
              <Ico id="quote" className="i" />
              {L('اطبع', 'Imprimer')} · <bdi dir="ltr">PDF</bdi>
            </Link>
            {citizen && (
              <form action={saveSimulationAction} className="sx-act-form">
                <input type="hidden" name="locale" value={locale} />
                {[...query.entries()].map(([key, value]) => (
                  <input key={key} type="hidden" name={key} value={value} />
                ))}
                <button id="sim-save" type="submit" name="then" value="" className="wz-back sx-act">
                  <Ico id="check" className="i" />
                  {t.sim.save}
                </button>
              </form>
            )}
          </div>
          <h3 className="sx-next-h" id="sx-next-h">
            {L('تحبّ تشوف زادة؟', 'Envie d’en voir plus ?')}
          </h3>
          {/* owner 23/12/2026: «they should guide them to the pages they lead to» — these tiles go to the page itself, never the popup */}
          <ul className="sx-tiles" data-no-peek="">
            {snap && (
              <>
                {tile('etapes', `/${locale}/etapes`, 'roadmap', L('مراحل البناء', 'Les étapes'), L('من البلان للمفتاح', 'Du plan aux clés'))}
                {tile('lbina', `/${locale}/brique-par-brique`, 'bricks', L('لبنة بلبنة', 'Brique par brique'), L('ابنيها مرحلة بمرحلة', 'Construire pas à pas'), 'h-lbina')}
              </>
            )}
            {otherStages.map((x) => {
              const other = STAGE_TILES[x as keyof typeof STAGE_TILES]
              return other ? tile(x, stageHref(x), other.icon, L(other.title[0], other.title[1]), L(other.hint[0], other.hint[1]), `sim-other-stage-${x}`) : null
            })}
            {/* في بلاصة الشريط العايم اللي كان يغطّي الزرّ (28/12/2026). التليفون برك، وموش داخل التطبيق (sim-steps.css) */}
            <li className="sx-tile-app">
              <Link className="sx-tile" id="sim-app" href={`/${locale}/application`}>
                <Ic3d name="phone" size={36} className="sx-tile-ic" />
                <span className="sx-tile-t">
                  <b>{L('التطبيق', 'L’application')}</b>
                  <small>{L('على تليفونك', 'Sur votre téléphone')}</small>
                </span>
              </Link>
            </li>
            {tile('kind', startNew, 'toolbox', w.otherKind, L('سور ولّا تهيئة', 'Clôture ou aménagement'), 'sim-other-kind')}
          </ul>
          {!citizen && session ? <p className="est-note">{t.sim.staffNote}</p> : null}
        </section>
      </article>
    )
  }

  // ── «بالتقسيط» (22/12/2026): الدفعة والأعوام والقسط، وبجنبهم اللي يقعد بالخلاص العادي (التشطيبات، المسبح والزيادات)
  const facSheet = (first: FaciliteChoice) => {
    if (!run?.ok) return null
    const finishes = Math.round(cashTtc(run.result.finitions, mode, vat))
    const others = Math.round(cashTtc(run.result.extras + poolIn.mid, mode, vat))
    const facRow = (id: string, label: string, n: number) => (
      <li id={id}>
        <span>
          {label} <small>{ft.ttc}</small>
        </span>
        <b>{facAmount(n)}</b>
        <Words v={n} locale={locale} className="fac-words" />
      </li>
    )
    return (
      <section className="sheet-box" id="sim-fac">
        <FacilitePay
          key={faciliteToParam(first)}
          locale={locale}
          cash={facCash}
          vat={vat}
          settings={facilite}
          first={first}
          more={
            <>
              {finishes > 0 && facRow('sim-fac-finishes', ft.finishes, finishes)}
              {others > 0 && facRow('sim-fac-others', ft.others, others)}
            </>
          }
          sendHref={facSendHref}
          sendLabel={
            <>
              {ft.send}
              <ArrowSwap />
            </>
          }
        >
          <Link className="wz-back" href={resultHref}>
            <Ico id="arrow" className="i" />
            {j.steps.estimate}
          </Link>
        </FacilitePay>
      </section>
    )
  }

  // ── «كيفاش نخلّص؟» (?pay=1)
  const paySheet = () => {
    if (!run?.ok || !plan) return null
    return (
      <article className="wz-card sheet" aria-labelledby="sheet-title" id="resultat">
        {head(t.pay.title, t.pay.lede, [[L('المرحلة', 'Étape'), t.sim.stages[run.stage].name]])}
        {sum([
          [L('النوع', 'Type'), t.requests.types[run.type]],
          [L('المساحة', 'Surface'), <bdi key="a">{`${formatNumber(run.input.area)} ${t.projects.squareMeters}`}</bdi>],
          [L('الطوابق', 'Niveaux'), floorLabel(run.input.floors)],
          [L('المرحلة', 'Étape'), t.sim.stages[run.stage].name],
        ])}
        {facFrom !== null && (
          <nav className="fac-tabs" id="sim-pay-ways" aria-label={ft.title}>
            <Link className="fac-tab" href={cashHref} aria-current={facChoice ? undefined : 'true'}>
              <b>{ft.cash}</b>
              <span>{ft.cashLine(plan.percent)}</span>
            </Link>
            <Link className="fac-tab" id="sim-pay-fac" href={facHref} aria-current={facChoice ? 'true' : undefined}>
              <b>{ft.name}</b>
              <span>
                {ft.nameLine(Math.min(...facilite.months), Math.max(...facilite.months))} · {ft.fromShort} {facAmount(facFrom)} {ft.perMonth}
              </span>
            </Link>
          </nav>
        )}
        {facChoice ? facSheet(facChoice) : (
        <>
        <FullCashNote locale={locale} price={facCash} settings={facilite} id="sim-full-cash" />
        <div className="sheet-layout" id="sim-pay">
          <div>
            <section className="lot" id="sim-pay-plan" aria-label={t.pay.title}>
              <div className="lot-head">
                <span className="lot-n">01</span>
                <h3>
                  {t.pay.advanceWhen}
                  <small>
                    {t.pay.advanceLabel} {formatPercent(plan.percent)}
                  </small>
                </h3>
                <b id="sim-pay-advance">
                  <Dt v={plan.advance} locale={locale} />
                </b>
              </div>
              <Words v={plan.advance} locale={locale} className="ds-lot-words" />
              <div className="lot-bar">
                <i style={v({ '--w': `${((plan.advance / plan.total) * 100).toFixed(1)}%` })}></i>
              </div>
            </section>
            {plan.steps.map((step, i) => (
              <section key={step.part} className="lot" id={`sim-pay-${step.part}`} aria-label={t.pay.when[step.part]}>
                <div className="lot-head">
                  <span className="lot-n">0{i + 2}</span>
                  <h3>
                    {t.pay.when[step.part]}
                    {step.part !== 'extras' && <small>{t.pay.hints[step.part]}</small>}
                  </h3>
                  <b>
                    <Dt v={step.amount} locale={locale} />
                  </b>
                </div>
                <Words v={step.amount} locale={locale} className="ds-lot-words" />
                <div className="lot-bar">
                  <i style={v({ '--w': `${((step.amount / plan.total) * 100).toFixed(1)}%` })}></i>
                </div>
              </section>
            ))}
          </div>
          <div>
            <ul className="totals" id="sim-pay-total">
              <li className="is-big">
                <span>{t.pay.total}</span>
                <b>
                  <Dt v={plan.total} locale={locale} />
                  <Words v={plan.total} locale={locale} dark />
                </b>
              </li>
              <li className="ds-totals-note">
                <span>
                  {taxLabel} · {t.pay.middle}
                </span>
              </li>
            </ul>
            <div className="sheet-box" id="sim-pay-budget-box">
              <h3>
                <Ico id="finance" />
                {t.pay.budgetTitle}
              </h3>
              <form id="sim-pay-budget" action={`${path}#resultat`} method="get" className="ds-pay-form">
                {[...query.entries()].map(([name, value]) => (
                  <input key={name} type="hidden" name={name} value={value} />
                ))}
                <input type="hidden" name="pay" value="1" />
                <label className="wz-label" htmlFor="sim-pay-budget-input">
                  {t.pay.budgetLabel}
                </label>
                <p className="wz-hint">{t.pay.budgetHint}</p>
                <span className="num-in">
                  <input id="sim-pay-budget-input" name="budget" inputMode="decimal" dir="ltr" defaultValue={budget ?? ''} />
                  <span>{L('د.ت', 'DT')}</span>
                </span>
                <button type="submit" className="wz-next">
                  {t.pay.budgetSubmit}
                  <ArrowSwap />
                </button>
              </form>
              {verdict?.enough && (
                <p className="wz-hint" id="sim-pay-enough">
                  <b>{t.pay.enough}</b>
                </p>
              )}
              {verdict && !verdict.enough && (
                <div id="sim-pay-short">
                  <p className="wz-hint">
                    {t.pay.short} <b><Dt v={verdict.missing} locale={locale} /></b>
                  </p>
                  <Words v={verdict.missing} locale={locale} />
                  <p className="wz-hint">
                    <b>{t.pay.shortWhat}</b>
                  </p>
                  <p className="ds-sim-links">
                    {smallerStage && (
                      <Link className="fin-link" id="sim-pay-smaller" href={smallerStage}>
                        {t.pay.startSmaller} <Ico id="arrow" className="i" />
                      </Link>
                    )}
                    {/* «اطلب تمويل من بنك شريك» كي يكون فمّا بنك شريك برك (أوديت 06/12/2026) */}
                    {hasBanks && (
                      <Link className="fin-link" id="sim-pay-financing" href={`/${locale}/financement`}>
                        {t.pay.financing} <Ico id="arrow" className="i" />
                      </Link>
                    )}
                  </p>
                  <p className="wz-hint">{t.pay.talkToUs}</p>
                </div>
              )}
            </div>
          </div>
        </div>
        <p className="sheet-note" id="sim-pay-note">
          <Ico id="shield" />
          <span>{t.pay.note}</span>
        </p>
        {acts(
          <>
            <Link className="wz-back" href={resultHref}>
              <Ico id="arrow" className="i" />
              {j.steps.estimate}
            </Link>
            <Link className="wz-next wz-next--dark" id="sim-pay-send" href={sendHref}>
              {j.sendNow}
              <ArrowSwap />
            </Link>
          </>
        )}
        </>
        )}
        {accountNote}
      </article>
    )
  }

  // ── السور: الطول × ثمن المتر
  const clotureSheet = () => (
    <article className="wz-card sheet" aria-labelledby="sheet-title" id="resultat">
      {head(`${L('التقدير المفصّل', 'L’estimation détaillée')} · ${w.kinds.cloture}`, L('تقدير تقريبي حسب أسعار السوق في تونس', 'Estimation approximative aux prix du marché tunisien'), [[L('التاريخ', 'Date'), <bdi key="d" dir="ltr">{today}</bdi>]])}
      {sum([
        [L('النوع', 'Type'), w.kinds.cloture],
        [L('الطول', 'Longueur'), <bdi key="l">{`${formatNumber(lengthValue ?? 0)} ${w.mlUnit}`}</bdi>],
        [w.perMl, clotureTotal !== null ? <Dt key="r" v={clotureRate} locale={locale} /> : '—'],
        [L('الأداء', 'Taxes'), taxLabel],
      ])}
      <div className="sheet-layout">
        <div>{lot(0, w.clotureBasisTitle, w.clotureExcluded, clotureTotal, clotureTotal ?? 0, w.clotureBasis.map((x): [string, ReactNode] => [x, <Ico key="c" id="check" className="i ds-lot-check" />]), 'sim-cloture-basis', true)}</div>
        <div>
          {clotureTotal !== null ? (
            <>
              {totals(clotureTotal, { id: 'sim-cloture-total', otherId: 'sim-cloture-other' })}
              <CallMe locale={locale} query={`kind=cloture&ml=${lengthValue ?? ''}`} />
              <div className="sheet-box" id="sim-cloture-rate">
                <h3>
                  <Ico id="prices" />
                  {w.perMl}
                </h3>
                <p className="wz-hint">
                  <b><Dt v={clotureRate} locale={locale} /></b> {taxLabel} · {mode === 'ttc' ? t.sim.taxHt : t.sim.taxTtc}: <b><Dt v={otherTax(clotureRate, mode, vat)} locale={locale} /></b>
                </p>
                <Words v={clotureRate} locale={locale} />
                <Words v={otherTax(clotureRate, mode, vat)} locale={locale} />
              </div>
            </>
          ) : (
            <p className="sheet-note" id="sim-cloture-norate">
              <Ico id="prices" />
              <span>{w.clotureNoRate}</span>
            </p>
          )}
        </div>
      </div>
      {sheetNote}
      {acts(
        <>
          {editLink}
          <Link className="wz-next wz-next--dark" id="sim-next" href={sendHref}>
            {w.depositCloture}
            <ArrowSwap />
          </Link>
        </>
      )}
      {accountNote}
      <p className="ds-sim-links">
        <Link className="fin-link" id="sim-other-kind" href={startNew}>
          {w.otherKind} <Ico id="arrow" className="i" />
        </Link>
      </p>
    </article>
  )

  // ── التهيئة: بلا رقم — المعاينة قبل أيّ رقم، والاختيارات تعطي الكلفة
  const shopSheet = () => (
    <article className="wz-card sheet" aria-labelledby="sheet-title" id="resultat">
      {head(`${w.kinds.amenagement} · ${w.spaces[space as keyof typeof w.spaces]}`, w.studyAmenagementHint, [[L('التاريخ', 'Date'), <bdi key="d" dir="ltr">{today}</bdi>]])}
      {sum([
        [L('النوع', 'Type'), w.kinds.amenagement],
        [w.space, w.spaces[space as keyof typeof w.spaces]],
        [w.surface, <bdi key="s">{`${formatNumber(surfaceValue ?? 0)} ${t.projects.squareMeters}`}</bdi>],
        [L('التقدير', 'Estimation'), L('حسب اختياراتك', 'Selon vos choix')],
      ])}
      <p className="sheet-note" id="sim-amenagement">
        <Ico id="shop" />
        <span>{w.amenagementNote}</span>
      </p>
      {acts(
        <>
          {editLink}
          <Link className="wz-back" href={`/${locale}/architectes?type=interieur`}>
            <Ico id="architect" />
            {w.interiorArchitect}
          </Link>
          <Link className="wz-next wz-next--dark" id="sim-next" href={sendHref}>
            {w.studyAmenagement}
            <ArrowSwap />
          </Link>
        </>
      )}
      {accountNote}
      <p className="ds-sim-links">
        <Link className="fin-link" href={`/${locale}/architectes`}>
          {w.architect} <Ico id="arrow" className="i" />
        </Link>
        <Link className="fin-link" id="sim-other-kind" href={startNew}>
          {w.otherKind} <Ico id="arrow" className="i" />
        </Link>
      </p>
    </article>
  )

  // ── الباب قبل التقدير: مشروعو كيما كتبو (بلا رقم)، ثمّ الاسم والرقم
  const gate = () => (
    <div className="wz-card" id="sim-gate">
      <div className="send-head">
        <Ic3d name="headset" size={48} />
        <div>
          <h2>{t.sms.gateTitle}</h2>
          <p>
            {t.sim.project}:{' '}
            {kind === 'construction' && run?.ok ? (
              <>
                {t.requests.types[run.type]} · <bdi>{formatNumber(run.input.area)}</bdi> {t.projects.squareMeters} · {floorLabel(run.input.floors)} · {t.sim.stages[run.stage].name}
                {run.method && ` · ${nameOf(locale, run.method)}`}
              </>
            ) : (
              <>
                {w.kinds.cloture} · <bdi>{formatNumber(lengthValue ?? 0)}</bdi> {w.mlUnit}
              </>
            )}
          </p>
        </div>
      </div>
      <p className="wz-hint">{t.sms.gateBody}</p>
      {flow ? (
        <PhoneDoor locale={locale} t={t} next={resultHref} idPrefix="gate" submit={t.sms.gateSubmit} />
      ) : (
        <Link id="gate-signup" className="wz-next wz-next--dark" href={clientDoor(locale, resultHref, false)}>
          {t.sms.gatePassword}
          <ArrowSwap />
        </Link>
      )}
      <div className="wz-nav">
        <Link id="gate-edit" className="wz-back" href={editHref}>
          <Ico id="arrow" className="i" />
          {w.edit}
        </Link>
        <Link className="fin-link" href={`/${locale}/connexion?next=${encodeURIComponent(resultHref)}`}>
          {j.haveAccount}
        </Link>
      </div>
    </div>
  )

  // ── المعطيات: البطاقة والتقدير الحيني (في المتصفّح)
  const fresh = !['type', 'area', 'floors', 'stage', 'method', 'ml', 'espace', 'surface'].some((k) => one(sp[k]) !== '')
  // المحاكي بالبناء التقليدي برك (سيف 18/12/2026): البلوك يقعد في «المنزل الاقتصادي السريع» و/methodes
  const simMethods: SimMethod[] = methods.map((x) => ({
    code: x.code,
    name: nameOf(locale, x),
    summary: (locale === 'fr' ? x.summary_fr : x.summary_ar) ?? '',
    // «أسرع»: جملة الوقت متاع الطريقة، في بطاقتها (owner 09/12/2026: «don't strip the details»)
    time: (locale === 'fr' ? x.time_note_fr : x.time_note_ar) || null,
    // «أقلّ بنسبة 7 % · أسرع» (08/12/2026)، ولّا «نفس الكلفة · أسرع» كي النسبة صفر — ما نخترعوش ربح وقت
    // the shared rule (lib/ds/build-way.ts, agent 2), so the simulator and the build page can't drift (manager 09/12)
    badge: wayBadge(x, t.build),
    rate: x.discount_rate,
  }))
  const houseOpen = kind === 'construction' && stages.length > 0
  const wizard =
    view === 'form' && !(kind === 'construction' && stages.length === 0) ? (
      <SimWizard
        locale={locale}
        kind={kind}
        path={path}
        startHref={startNew}
        fresh={fresh}
        seed={wizardSeedOf(sp, SIM_SEED_IGNORE)}
        taxMode={mode}
        vatRate={vat}
        hasiba={
          houseOpen && smart
            ? {
                params: hasiba.params,
                governorates: wilayaChoices(governorates).map((g) => ({ code: g.code, name: nameOf(locale, g) })),
                initial: { ...choicesFromRecord(sp as Record<string, unknown>, hasiba.params), type, area, floors, method, stage },
              }
            : null
        }
        basic={
          houseOpen && !smart
            ? {
                options: options.map((o) => ({ code: o.code, name: nameOf(locale, o), input: o.input === 'count' ? 'count' : 'check', included: o.included, max: o.max_count })),
                initial: { type, area, floors, method, stage, opts: Object.fromEntries(options.map((o) => [o.code, one(sp[`opt_${o.code}`])]).filter(([, x]) => x !== '')) },
              }
            : null
        }
        methods={simMethods}
        stages={stages}
        cloture={kind === 'cloture' ? { rate: liveGated ? 0 : clotureRate, initial: lengthOk ? lengthValue : null } : null}
        amenagement={kind === 'amenagement' ? { initial: { espace: space || null, surface: surfaceOk ? surfaceValue : null } } : null}
        pool={pool}
        offer={fresh && one(sp[OFFER_PARAM]) === 'bloc' && stages.includes('semi_fini') && methods.some((m) => m.code === 'bloc') ? { method: 'bloc', walls: 'blocs', stage: 'semi_fini' } : null}
        facilite={{ settings: facilite, advance: config.settings.advance_percent, initial: faciliteFromParam(one(sp[FACILITE_PARAM]), facilite) }}
        text={{
          h,
          sim: {
            taxHt: t.sim.taxHt,
            taxTtc: t.sim.taxTtc,
            vatRate: t.sim.vatRate,
            floorGround: t.sim.floorGround,
            floorPlus: t.sim.floorPlus,
            stages: t.sim.stages,
            stage: t.sim.stage,
            step4: t.sim.step4,
            includedNote: t.sim.includedNote,
            laborIncluded: t.sim.laborIncluded,
            summaryTitle: t.sim.summaryTitle,
            calculate: t.sim.calculate,
            areaBig: t.sim.areaBig,
          },
          types: t.requests.types,
          wizard: j.wizard,
          otherProject: j.otherProject,
          sqm: t.projects.squareMeters,
          compare: t.build.compare,
          methodTitle: t.build.label,
          spaces: w.spaces,
          clotureNoRate: liveGated && clotureRate > 0 ? t.sms.gateBody : w.clotureNoRate,
          amenagementNote: w.amenagementNote,
          perMl: w.perMl,
          mlUnit: w.mlUnit,
        }}
      />
    ) : null

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur" overlay />
      <div className="ds ds-c-start ds-c-wizard">
        {/* 7 خطوات (08/12/2026): الواجهة صغيرة وبلا شريط المراحل الثاني، باش الخطوة والتقدير يدخلو في شاشة؛ والتقدير المفصّل صغير زادة */}
        <main id="main" className={`wz-page ${view === 'form' ? 'sx-page' : 'sx-res-page'}`}>
          <WzHero
            steps={heroSteps}
            stepsLabel={L('مراحل الطّلب', 'Les étapes de la demande')}
            chipIcon={KIND_IC[kind]}
            chip={w.kinds[kind]}
            chipTag={kind === 'amenagement' ? L('على اختياراتك', 'Selon vos choix') : L('تقدير في الحين', 'Estimation immédiate')}
            title={
              <>
                {L('محاكي', 'Simulateur du')} <span className="st-hl">{L('كلفة', 'coût')}</span> {L('البناء', 'de construction')}
              </>
            }
          />
          <section className="wz" id="sim-steps" aria-label={L('المحاكي', 'Le simulateur')}>
            <div className="container">
              {/* التنبيهات: المعاينة قبل النشر، الرجوع بغلطة، ورسائل الحفظ */}
              {(preview || invalid || (run && !run.ok) || one(sp.ok) || one(sp.err)) && (
                <div className="ds-sim-notes">
                  <Flash ok={one(sp.ok)} err={one(sp.err)} t={t} />
                  {preview && (
                    <p className="sheet-note">
                      <Ico id="shield" />
                      <span>{t.sim.previewNote}</span>
                    </p>
                  )}
                  {(invalid || (run && !run.ok)) && (
                    <p className="sheet-note" role="alert">
                      <Ico id="close" />
                      <span>{run && !run.ok && run.reason === 'unpublished' ? t.err.simulator_closed : t.err.simulator_invalid}</span>
                    </p>
                  )}
                </div>
              )}

              {view === 'form' && kind === 'construction' && stages.length === 0 && (
                <div className="wz-card" id="sim-closed">
                  <div className="send-head">
                    <Ic3d name="house" size={48} />
                    <div>
                      <h2>{t.sim.closedTitle}</h2>
                      <p>{t.sim.closedBody}</p>
                    </div>
                  </div>
                  <div className="wz-nav">
                    <Link className="wz-back" href={startNew}>
                      <Ico id="arrow" className="i" />
                      {j.otherProject}
                    </Link>
                    <Link className="wz-next wz-next--dark" href={asClient(requestHref('travaux=construction'))}>
                      {t.space.deposit}
                      <ArrowSwap />
                    </Link>
                  </div>
                </div>
              )}
              {wizard}
              {gated && gate()}
              {!gated && view === 'result' && kind === 'construction' && houseSheet()}
              {!gated && view === 'result' && kind === 'cloture' && clotureSheet()}
              {!gated && view === 'result' && kind === 'amenagement' && shopSheet()}
              {!gated && view === 'pay' && paySheet()}
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
