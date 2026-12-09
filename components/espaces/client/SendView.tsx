import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ai, type AiName } from '@/components/espaces/Ai'
import JourneySteps from '@/components/JourneySteps'
import KeepAnswers from '@/components/KeepAnswers'
import LargeFileInput from '@/components/LargeFileInput'
import StepTop from '@/components/StepTop'
import SubmitOnce from '@/components/SubmitOnce'
import KnownLine, { type KnownPart } from '@/components/espaces/client/KnownLine'
import SendAnswers from '@/components/espaces/client/SendAnswers'
import type { SendAnswers as SendAnswersData } from '@/components/espaces/client/send-answers'
import SendPicksList from '@/components/espaces/client/SendPicks'
import { sendAsks, startOptions, startPreset, type SendPicks } from '@/components/espaces/client/send'
import { Sheet, SheetClose, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead } from '@/components/espaces/kit'
import { Field, Flash, btnGold, inputCls } from '@/components/ui'
import { sendBoardAction } from '@/lib/actions/board'
import { depositRequestAction } from '@/lib/actions/citizen-portal'
import { HOUSING_TYPES, displayPhone } from '@/lib/citizens'
import { acceptOf } from '@/lib/files'
import { formatMoney, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { journeySteps } from '@/lib/journey'
import { AMENAGEMENT_AREA, CLOTURE_LENGTH, PLAN_WORK_KINDS, SPACE_KINDS, WORK_KINDS, asksFloors, isPlanWorkKind, type PlanWorkKind, type RequestWorkKind, type WorkKind } from '@/lib/work-kinds'

// the design's AI-made 3D icons (owner: never hand-drawn ones)
const KIND_ICONS: Record<WorkKind, AiName> = { construction: 'house', cloture: 'wall', amenagement: 'shop' }
const PLAN_ICONS: Record<PlanWorkKind, AiName> = { immeuble: 'crane', usine: 'factory', extension: 'extension', existant: 'toolbox' }

export type SendViewProps = {
  locale: Locale
  t: Dict
  /** `/citoyen/demandes/nouvelle` */
  page: string
  base: string
  kind: RequestWorkKind | null
  title: string
  sp: { ok?: string; err?: string; wanted_start?: string }
  /** «ابدأ مشروعك»: the journey bar and the house as it was estimated (type, area, floors are not asked again) */
  recap: {
    house: { type: string; area: number; floors: number; method: string | null; stage: string | null }
    estimate: { low: number; high: number } | null
    /** every answer on its own line with its own «بدّل», and the money (owner 09/12/2026, point 1): send-answers.ts */
    answers?: SendAnswersData | null
    picks: SendPicks
    change: string
    journey: { project: string; data: string; estimate: string; choices: string | null }
  } | null
  /** the house is sent from «مشروعي» (its board) rather than deposited */
  draft: boolean
  /** carried as they came: the estimate's inputs, a simulation, an offer, a model, a finishing level */
  hidden: [string, string][]
  attached: { model?: string; offer?: string; simulation?: { low: number; high: number }; lbina?: { text: string; cash: number } }
  values: { gov: string; city: string; budget: string; note: string; type: string; area: string; ml: string; space: string; surface: string; floors: string; plan: string; architect: string }
  /** the house's type, the fence's length, the shop's kind and size (or the plan's area): already given */
  sizeKnown: boolean
  governorates: { code: string; label: string }[]
  architects: { supplier_id: string; company_name: string }[]
  contact: { name: string; phone: string }
}

/**
 * «ابعثلنا» (step 5 of the closed loop), order F (owner, 07/12/2026 23:35: "Yes, only what's missing"). For a signed-in
 * client: on top ONE line of what we already know («دار · 180 م² · طابقين · صفاقس · يبدا مارس 2027») with «بدّل»,
 * which opens a sheet holding those same fields; then only what is missing (the governorate if nothing gave it, the
 * start month if the link did not bring it, «عندك بلان؟» and «عندك معماري؟» always for a house — the owner's rule of
 * 23/11 — «عندك بلان؟» on a plan); the rest behind «زيد تفاصيل» (city, the plan file, which architect, budget,
 * note). Same fields, same names, same actions (`depositRequestAction`, `sendBoardAction` from «مشروعي»); nothing
 * deleted. Used by `/citoyen/demandes/nouvelle` and the dev-only `/fournisseur/apercu/f?p=send`.
 */
export default function SendView({ locale, t, page, base, kind, title, sp, recap, draft, hidden, attached, values, sizeKnown, governorates, architects, contact }: SendViewProps) {
  const w = t.works
  const j = t.journey
  const s = t.v4espaces.send
  const f = t.v4espaces.frame
  const guided = !!recap
  const picks = recap?.picks ?? null
  const planKind = kind && isPlanWorkKind(kind) ? kind : null
  const chosenArchitect = values.architect
  const m2 = t.projects.squareMeters
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  // what is known: the governorate (the file, the estimate, the link), the start month (the link), the size
  const known = { gov: values.gov !== '', start: startPreset(sp.wanted_start) !== '', size: sizeKnown }
  const asks = sendAsks(kind === 'construction' ? 'construction' : kind === 'cloture' ? 'cloture' : kind === 'amenagement' ? 'amenagement' : 'plan', known)
  const govPart: KnownPart[] = known.gov ? [{ text: governorates.find((g) => g.code === values.gov)?.label ?? '', of: 'governorate_code' }] : []
  const startValue = startPreset(sp.wanted_start)
  const startLabel = startOptions(s.months).find((o) => o.value === startValue)?.label ?? ''
  const startPart: KnownPart[] = known.start ? [{ text: `${s.startsIn}${startLabel}`, of: 'wanted_start', prefix: s.startsIn }] : []

  const governorateField = (
    <Field label={t.requests.governorate}>
      {/* a new place chosen in its «بدّل» brings a new governorate: the field starts again from it */}
      <select key={values.gov} id="nr-gov" name="governorate_code" required defaultValue={values.gov} className="ui-input">
        <option value="" disabled>
          —
        </option>
        {governorates.map((g) => (
          <option key={g.code} value={g.code}>
            {g.label}
          </option>
        ))}
      </select>
    </Field>
  )
  const cityField = (
    <Field label={w.city} hint={w.cityHint} optional={t.common.optional}>
      <input id="nr-city" name="city" maxLength={120} defaultValue={values.city} className="ui-input" />
    </Field>
  )
  const descriptionField = (
    <div className="sm:col-span-2">
      <Field label={t.requests.description} optional={t.common.optional}>
        <textarea id="nr-description" name="description" rows={4} maxLength={1000} defaultValue={values.note} className="ui-input" />
      </Field>
    </div>
  )
  // «قدّاش عندك للبداية؟» — لكلّ نوع («مهمّة برشا»، 20/11/2026)
  const budgetField = (
    <div className="sm:col-span-2">
      <Field label={w.budget} hint={w.budgetHint} optional={t.common.optional}>
        <input id="nr-budget" name="budget_amount" inputMode="decimal" dir="ltr" defaultValue={values.budget} className={`${inputCls} num`} />
      </Field>
    </div>
  )
  // «وقتاش تحبّ تبدا؟» (V4, 07/12/2026): a month from this one to 24 after (lib/wanted-start.ts), or «ما نعرفش توّا».
  // The link can bring it filled (?wanted_start=YYYY-MM, from «ديفي على البلان»): then it is known, in «بدّل»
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
  // the contact from the account, read only: what we know is not asked. «بدّل» goes to the profile
  const phone = contact.phone
  const callIcon: AiName = 'phone' // a variable: no form field is named phone here (tests/v4-espaces-send)
  const contactLine = (
    <p id="nr-contact" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm sm:col-span-2">
      {/* on a phone the 3D phone says «نتّصلو بيك», the words stay for a screen reader: one line (client compact, 09/12/2026) */}
      <Ai name={callIcon} size={20} />
      <span className="text-ink-soft max-sm:sr-only">{s.contact}</span>
      <b className="font-semibold text-ink">{contact.name}</b>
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
  // «عندك بلان؟ عندك معماري؟» (23/11/2026): for every house, before it is sent — always asked
  // client compact (09/12/2026): the two answers side by side on a phone too (.cx-yn, styles/v4/client-space.css)
  const houseQuestions = (
    <>
      <fieldset id="nr-has-plan" className="cx-yn sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['oui', 'non'] as const).map((v) => (
            <label key={v} className={radioCls}>
              {/* its name is its words, never the value «oui» (journey 09/12/2026) */}
              <input type="radio" name="has_plan" value={v} required defaultChecked={values.plan === v} aria-label={v === 'oui' ? w.planYes : w.planNo} className="accent-brand" />
              <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset id="nr-has-architect" className="cx-yn sm:col-span-2">
        <legend className="mb-2 text-sm font-semibold text-ink">{j.hasArchitect}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(['oui', 'non'] as const).map((v) => (
            <label key={v} className={radioCls}>
              <input type="radio" name="has_architect" value={v} required defaultChecked={v === 'non' && chosenArchitect !== ''} aria-label={v === 'oui' ? j.architectYes : j.architectNo} className="accent-brand" />
              <span className="text-sm font-semibold">{v === 'oui' ? j.architectYes : j.architectNo}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  )
  // behind «زيد تفاصيل»: the plan file, and an architect from the directory (or the team proposes)
  const houseMore = (
    <>
      <div className="sm:col-span-2">
        <Field label={w.planFile} hint={w.planFileHint} optional={t.common.optional}>
          <LargeFileInput id="nr-plan" name="plan_file" kind="citizen" accept={acceptOf('citizen')} className="ui-input" labels={t.notify.bigFile} />
        </Field>
      </div>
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
  // what is known, as fields: in the «بدّل» sheet, inside the form (the same names go with it)
  const knownSheet = (formId: string, fields: React.ReactNode) => (
    <Sheet id={`${formId}-known`} title={s.knownTitle} closeLabel={f.close}>
      <div className="grid gap-4">
        {fields}
        <SheetClose target={`${formId}-known`} className="es-btn es-btn-ink es-btn-block">
          {s.done}
        </SheetClose>
      </div>
    </Sheet>
  )
  const knownLine = (formId: string, parts: KnownPart[]) => (parts.length > 0 ? <KnownLine id={`${formId}-line`} formId={formId} parts={parts} sheet={`${formId}-known`} change={s.change} /> : null)
  const more = (formId: string, fields: React.ReactNode) => (
    <details id={`${formId}-more`} className="es-more-fields sm:col-span-2">
      <summary>{s.more}</summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">{fields}</div>
    </details>
  )
  const hiddenInputs = hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)

  // the house's known line: as estimated («ابدأ مشروعك»), or the type and area given by a simulation, offer, model
  const typeField = (
    <Field label={t.requests.housingType}>
      <select id="nr-type" name="housing_type" required defaultValue={values.type} className="ui-input">
        {HOUSING_TYPES.map((x) => (
          <option key={x} value={x}>
            {t.requests.types[x]}
          </option>
        ))}
      </select>
    </Field>
  )
  const areaField = (
    <Field label={t.requests.area} optional={t.common.optional} hint={t.projects.areaHint}>
      <input id="nr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" placeholder="120 m²" defaultValue={values.area} className="ui-input" />
    </Field>
  )
  const houseParts: KnownPart[] = recap
    ? recap.answers
      ? // every answer is a line of its own (SendAnswers), with its own «بدّل»: here only the start month
        startPart
      : [
          { text: (t.requests.types as Record<string, string>)[recap.house.type] ?? recap.house.type },
          { text: `${formatQuantity(recap.house.area)} ${m2}` },
          { text: floorLabel(recap.house.floors) },
          ...(recap.house.method ? [{ text: recap.house.method }] : []),
          ...(recap.house.stage ? [{ text: (t.sim.stages as Record<string, { name: string }>)[recap.house.stage]?.name ?? '' }] : []),
          ...govPart,
          ...startPart,
        ]
    : [
        ...(known.size ? [{ text: (t.requests.types as Record<string, string>)[values.type] ?? values.type, of: 'housing_type' }, ...(values.area ? [{ text: `${values.area} ${m2}`, of: 'desired_area_m2', unit: m2 }] : [])] : []),
        ...govPart,
        ...startPart,
      ]

  return (
    <>
      {/* no kind yet: the question is the title (it was said twice) */}
      <DoorHead title={kind === null ? w.requestChooseTitle : title} />
      {/* the last step of «ابدأ مشروعك»: the same bar, and what came before is one tap back */}
      {recap && <JourneySteps t={t} className="mb-3" steps={journeySteps('construction')} current="send" hrefs={recap.journey} />}
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {/* back from an architect's page with «اختارو معماري مشروعي»: the screen from the top, and the message shows */}
      {sp.ok === 'architect_chosen' && <StepTop step="architect_chosen" />}

      {/* ── 1. the kind: each tile opens the SAME public wizard as «ابدأ مشروعك» (the client's journey, 09/12/2026: one
          start for everyone — the estimate, its works and the budget for a house, the metres for a fence, the plan wizard
          for the plan kinds), which brings him back here, signed in, with his answers ── */}
      {kind === null && (
        <section id="nr-kinds" className="cx-kinds">
          {/* compact (owner 08/12/2026): every kind a small tile, two a row on a phone, four on a wide screen */}
          <ul className="cx-kinds-grid">
            {WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`/${locale}/simulateur?kind=${k}`} className="cx-kind">
                  <Ai name={KIND_ICONS[k]} size={40} />
                  <b>{w.kinds[k]}</b>
                  <small>{w.kindHints[k]}</small>
                </Link>
              </li>
            ))}
          </ul>
          <h2 className="cx-kinds-h">{t.journey.groupPlan}</h2>
          <ul className="cx-kinds-grid">
            {PLAN_WORK_KINDS.map((k) => (
              <li key={k}>
                <Link href={`/${locale}/commencer?type=${k}`} className="cx-kind">
                  <Ai name={PLAN_ICONS[k]} size={40} />
                  <b>{w.planKinds[k]}</b>
                  <small>{w.planKindHints[k]}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── the house as it was estimated: on top, before the questions ── */}
      {recap && (
        <div id="send-recap" className="es-card mb-3 grid gap-2">
          {recap.answers && <SendAnswers data={recap.answers} page={page} locale={locale} t={t} />}
          {knownLine('nr-house', houseParts)}
          {!recap.answers && recap.estimate && (
            <p id="send-estimate" className="text-sm text-ink-soft">
              {t.sim.total}: {t.sim.between} <span className="num font-semibold text-ink">{formatMoney(recap.estimate.low, locale)}</span>
              <AmountWords amount={recap.estimate.low} locale={locale} className="mb-1" />
              {t.sim.and} <span className="num font-semibold text-ink">{formatMoney(recap.estimate.high, locale)}</span>
              <AmountWords amount={recap.estimate.high} locale={locale} />
            </p>
          )}
          {recap.picks.lines.length > 0 ? (
            <p className="es-quiet-line">
              <SheetOpen id="send-picks-open" target="send-picks-sheet" className="font-semibold text-ink underline underline-offset-4">
                {s.picksSee.replace('{n}', String(recap.picks.lines.length))}
              </SheetOpen>
            </p>
          ) : (
            <p id="send-no-finishes" className="es-words">
              {j.noFinishes}
            </p>
          )}
        </div>
      )}
      {picks && picks.lines.length > 0 && (
        <Sheet id="send-picks-sheet" title={s.picks} closeLabel={f.close} wide>
          <SendPicksList picks={picks} locale={locale} t={t} />
        </Sheet>
      )}

      {/* ── 2. the kind's form: what is known on one line, only the rest asked ── */}
      {kind === 'construction' && (
        <section className="es-card">
          <form id="nr-house" action={draft ? sendBoardAction : depositRequestAction} className="grid gap-3 sm:grid-cols-2">
            {/* «شوف المعماريين وخدمتهم» on the same screen: when he comes back, his answers wait for him */}
            <KeepAnswers formId="nr-house" />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="construction" />
            {hiddenInputs}

            {attached.model && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.models.attached}:</span> {attached.model}
              </p>
            )}
            {attached.offer && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.offers.attached}:</span> {attached.offer}
              </p>
            )}
            {attached.lbina && (
              <p id="nr-lbina" className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm leading-7 text-ink sm:col-span-2">
                <span className="font-semibold">{t.lbina.requestBanner}:</span> {attached.lbina.text} · <span className="num font-semibold">{formatMoney(attached.lbina.cash, locale)}</span>
                <AmountWords amount={attached.lbina.cash} locale={locale} className="text-ink-soft" />
              </p>
            )}
            {attached.simulation && (
              <p className="rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm text-ink sm:col-span-2">
                <span className="font-semibold">{t.space.attachedSimulation}:</span> {t.sim.between} <span className="num font-semibold">{formatMoney(attached.simulation.low, locale)}</span>
                <AmountWords amount={attached.simulation.low} locale={locale} className="mb-1 text-ink-soft" />
                {t.sim.and} <span className="num font-semibold">{formatMoney(attached.simulation.high, locale)}</span>
                <AmountWords amount={attached.simulation.high} locale={locale} className="text-ink-soft" />
              </p>
            )}

            {/* from «ابدأ مشروعك» its type and area are on top: never asked twice */}
            {!guided && (
              <>
                <div className="sm:col-span-2">{knownLine('nr-house', houseParts)}</div>
                {!known.size && (
                  <div className="cx-pair">
                    {typeField}
                    {areaField}
                  </div>
                )}
              </>
            )}
            {/* client compact (09/12/2026): two fields to a row on a phone too — one screen (.cx-pair) */}
            <div className="cx-pair">
              {asks.gov && governorateField}
              {asks.start && startField}
            </div>
            {houseQuestions}
            {more('nr-house', (
              <>
                {cityField}
                {houseMore}
                {budgetField}
                {descriptionField}
              </>
            ))}
            {contactLine}
            {submit(guided ? j.sendSubmit : w.depositConstruction)}
            {knownSheet('nr-house', (
              <>
                {/* the old way back to the simulator, only when the answers cannot be changed one by one here */}
                {recap && !recap.answers && (
                  <Link href={recap.change} className="es-btn es-btn-line">
                    {s.houseChange}
                  </Link>
                )}
                {!guided && known.size && (
                  <>
                    {typeField}
                    {areaField}
                  </>
                )}
                {known.gov && governorateField}
                {known.start && startField}
              </>
            ))}
          </form>
        </section>
      )}

      {kind === 'cloture' && (
        <section className="es-card">
          <form id="nr-cloture" action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="cloture" />
            <div className="sm:col-span-2">
              {knownLine('nr-cloture', [{ text: w.kinds.cloture }, ...(known.size ? [{ text: `${values.ml} ${s.ml}`, of: 'linear_meters', unit: s.ml }] : []), ...govPart, ...startPart])}
            </div>
            {asks.size && mlField(values.ml, w)}
            {asks.gov && governorateField}
            {asks.start && startField}
            {more('nr-cloture', (
              <>
                {budgetField}
                {descriptionField}
              </>
            ))}
            {contactLine}
            {submit(w.depositCloture)}
            {knownSheet('nr-cloture', (
              <>
                {known.size && mlField(values.ml, w)}
                {known.gov && governorateField}
                {known.start && startField}
              </>
            ))}
          </form>
        </section>
      )}

      {kind === 'amenagement' && (
        <section className="es-card">
          <form id="nr-shop" action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value="amenagement" />
            <div className="sm:col-span-2">
              {knownLine('nr-shop', [
                ...(known.size
                  ? [
                      { text: (w.spaces as Record<string, string>)[values.space] ?? values.space, of: 'space_kind' },
                      { text: `${values.surface} ${m2}`, of: 'desired_area_m2', unit: m2 },
                    ]
                  : [{ text: w.kinds.amenagement }]),
                ...govPart,
                ...startPart,
              ])}
            </div>
            {asks.size && shopFields(values, w)}
            {asks.gov && governorateField}
            {asks.start && startField}
            {more('nr-shop', (
              <>
                {budgetField}
                {descriptionField}
              </>
            ))}
            {contactLine}
            {submit(w.depositAmenagement)}
            {knownSheet('nr-shop', (
              <>
                {known.size && shopFields(values, w)}
                {known.gov && governorateField}
                {known.start && startField}
              </>
            ))}
          </form>
        </section>
      )}

      {/* ── on a plan: building, factory, extension, existing ── */}
      {planKind && (
        <section className="es-card">
          <form id="nr-onplan" action={depositRequestAction} className="grid gap-4 sm:grid-cols-2">
            <KeepAnswers formId="nr-onplan" />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="work_kind" value={planKind} />
            <div className="sm:col-span-2">
              {knownLine('nr-onplan', [
                { text: w.planKinds[planKind] },
                ...(values.area ? [{ text: `${values.area} ${m2}`, of: 'desired_area_m2', unit: m2 }] : []),
                ...(values.floors && asksFloors(planKind) ? [{ text: `${values.floors} ${s.floorsN}`, of: 'floors', unit: s.floorsN }] : []),
                ...govPart,
                ...startPart,
              ])}
            </div>
            {asks.gov && governorateField}
            {/* «عندك بلان؟» stays asked on a plan (the request's own rule) */}
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-ink">{w.hasPlan}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(['oui', 'non'] as const).map((v) => (
                  <label key={v} className={radioCls}>
                    <input type="radio" name="has_plan" value={v} required defaultChecked={values.plan === v} aria-label={v === 'oui' ? w.planYes : w.planNo} className="accent-brand" />
                    <span className="text-sm font-semibold">{v === 'oui' ? w.planYes : w.planNo}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {asks.start && startField}
            {more('nr-onplan', (
              <>
                {cityField}
                {!values.area && planArea(values.area, w, t.common.optional)}
                {!values.floors && asksFloors(planKind) && planFloors(values.floors, w, t.common.optional)}
                {budgetField}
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
                {descriptionField}
              </>
            ))}
            {contactLine}
            {submit(w.depositPlan)}
            {knownSheet('nr-onplan', (
              <>
                {values.area && planArea(values.area, w, t.common.optional)}
                {values.floors && asksFloors(planKind) && planFloors(values.floors, w, t.common.optional)}
                {known.gov && governorateField}
                {known.start && startField}
              </>
            ))}
          </form>
        </section>
      )}
    </>
  )
}

type Works = Dict['works']

function mlField(value: string, w: Works) {
  return (
    <Field label={w.linearMeters} hint={w.lengthHint}>
      <input id="nr-ml" name="linear_meters" type="number" dir="ltr" required min={CLOTURE_LENGTH.min} max={CLOTURE_LENGTH.max} step="any" defaultValue={value} className="ui-input" />
    </Field>
  )
}

function shopFields(values: SendViewProps['values'], w: Works) {
  return (
    <>
      <Field label={w.space}>
        <select id="nr-space" name="space_kind" required defaultValue={values.space} className="ui-input">
          {SPACE_KINDS.map((x) => (
            <option key={x} value={x}>
              {w.spaces[x]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={w.surface}>
        <input id="nr-surface" name="desired_area_m2" type="number" dir="ltr" required min={AMENAGEMENT_AREA.min} max={AMENAGEMENT_AREA.max} step="any" defaultValue={values.surface} className="ui-input" />
      </Field>
    </>
  )
}

function planArea(value: string, w: Works, optional: string) {
  return (
    <Field label={w.areaApprox} optional={optional}>
      <input id="nr-area" name="desired_area_m2" inputMode="decimal" dir="ltr" defaultValue={value} className={`${inputCls} num`} />
    </Field>
  )
}

function planFloors(value: string, w: Works, optional: string) {
  return (
    <Field label={w.floors} hint={w.floorsHint} optional={optional}>
      <input id="nr-floors" name="floors" type="number" min={1} max={50} dir="ltr" defaultValue={value} className={`${inputCls} num`} />
    </Field>
  )
}
