import AmountWords from '@/components/AmountWords'
import OtherTax from '@/components/OtherTax'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Banner, Card, Field, btnDanger, btnGold, btnPrimary, inputCls, tdCls } from '@/components/ui'
import { Btn, Notice, PageHead } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import { publishSimulatorAction, saveConstructionMethodAction, saveFaciliteAction, saveSimulatorOptionsAction, saveSimulatorRatesAction } from '@/lib/actions/simulator'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { formatMoney, formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { HOUSING_TYPES, PUBLIC_STAGES, STAGE_PARTS, stageReady, type Stage } from '@/lib/simulator'
import { DEFAULT_METHOD, DISCOUNT_MAX } from '@/lib/construction'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getSimulatorConfig } from '@/lib/simulator-data'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sim.adminTitle }
}

const decimal = (n: number): string => String(Number(n)).replace('.', ',')
const cellInput = `${inputCls} min-w-24`

/**
 * إعدادات المحاكي (§6). كلّ رقم يراه المواطن يخرج من هذه الصفحة، والنشر
 * قرارٌ ظاهر: قبله لا يرى المواطن أيّ رقم، ومن يدير الإعدادات يعاين.
 */
export default async function SimulatorSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const fac = FACILITE_TEXTS[locale].admin
  // الأثمان علامة، والنشر للعموم علامة أخرى (25/11/2026): من يحمل واحدة يفتح الشاشة، ويبدّل ما أُعطي له وحده
  // speed (11/12/2026): the simulator's settings and the construction methods need no session: they start together with
  // the session check (a refused session drops them; before, one after the other)
  const reads = started(Promise.all([getSimulatorConfig(), getConstructionMethods(false)]))
  const session = await requireStaff(locale, 'estimates.read')
  const canEdit = session.permissions.has('rates.simulator')
  const canPublish = session.permissions.has('rates.publish')
  if (!canEdit && !canPublish) redirect(`/${locale}/interdit`)
  const [config, methods] = await reads
  const { published } = config.settings
  const { rates } = config
  // لا يُنشر وأحد القسمين بلا سعر: المواطن يرى المرحلتين. التشطيبات لا تُسعَّر هنا (من اختياراته)
  const complete = stageReady('semi_fini', rates)
  // سعر المتر إلى كلّ مرحلة: مجموع أقسامها
  const upTo = (stage: Stage): number => Math.round(STAGE_PARTS[stage].reduce((sum, part) => sum + rates[`${part}_m2`], 0) * 1000) / 1000
  // ومرّة للمشروع (بنود «ثابتة» في النسب): تتزاد على المساحة × سوم المتر
  const fixedUpTo = (stage: Stage): number => Math.round(STAGE_PARTS[stage].reduce((sum, part) => sum + (rates.fixed?.[part] ?? 0), 0) * 1000) / 1000

  const buckets: Record<string, string> = {
    gros_oeuvre: t.sim.grosOeuvre,
    second_oeuvre: t.sim.secondOeuvre,
    finitions: t.sim.finitions,
    extras: t.sim.extras,
  }

  // admin compact (manager 09/12/2026, «admin compact»): no lede; what the client sees first (published or not, the price per
  // m² up to each stage and the wall's price per metre, in one strip with their words); then each part folded behind its
  // title with a count: the rates, the wall, the ratios (one form, as before: each fold has its own save, it saves all),
  // the options and the construction methods (their «shown» switch works as before; the actions come back to #methodes)
  const count = (n: number) => <span className="num text-muted"> ({formatNumber(n)})</span>
  const rateErr = ['rate_invalid', 'amount_invalid', 'factor_invalid', 'simulator_incomplete'].includes(sp.err ?? '')
  const optErr = ['amount_invalid', 'quantity_invalid'].includes(sp.err ?? '')
  const saveRates = (
    <div className="mt-4">
      <button type="submit" className={btnPrimary}>
        {t.common.save}
      </button>
    </div>
  )

  return (
    <>
      <PageHead
        title={t.sim.adminTitle}
        action={
          <Btn href={`/${locale}/commencer`} kind="line" size="sm">
            {t.sim.openPublic}
          </Btn>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div id="sim-state" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <Banner tone={published ? 'ok' : 'warn'}>{published ? t.sim.published : t.sim.unpublished}</Banner>
        </div>
        {canPublish && (
          <form action={publishSimulatorAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="publish" value={published ? '0' : '1'} />
            <button type="submit" disabled={!published && !complete} className={published ? btnDanger : btnGold}>
              {published ? t.sim.unpublish : t.sim.publish}
            </button>
          </form>
        )}
      </div>

      {/* ما يراه المواطن: سعر المتر إلى كلّ مرحلة (المحفوظ، لا ما يُكتب الآن)، وثمن متر السور */}
      <p className="mb-1 text-xs text-muted">{t.sim.upToTitle}</p>
      <dl id="sim-up-to" className="aa-strip aa-strip--sums" aria-label={t.sim.upToTitle}>
        {PUBLIC_STAGES.map((stage) => (
          <div key={stage}>
            <dt>{t.sim.stages[stage].name}</dt>
            <dd className="num text-brand">{formatMoney(upTo(stage), locale)}</dd>
            <dd>
              <AmountWords amount={upTo(stage)} locale={locale} />
            </dd>
            <dd>
              <OtherTax id={`up-to-other-${stage}`} amount={upTo(stage)} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} />
            </dd>
            {fixedUpTo(stage) > 0 && (
              <dd className="text-xs text-ink-soft">
                {t.sim.rateFixed} <span className="num font-semibold">{formatMoney(fixedUpTo(stage), locale)}</span>
                <AmountWords amount={fixedUpTo(stage)} locale={locale} />
              </dd>
            )}
          </div>
        ))}
        <div>
          <dt>{t.works.adminClotureTitle}</dt>
          <dd className="num">{formatMoney(config.cloture_ml_rate, locale)}</dd>
          <dd>
            <AmountWords amount={config.cloture_ml_rate} locale={locale} />
          </dd>
          <dd className="text-xs text-muted">{t.works.perMl}</dd>
        </div>
      </dl>

      {/* من ينشر ولا يبدّل الأثمان يرى ولا يكتب: كلّ خانة وزرّ تحت هذا مقفول */}
      <fieldset id="sim-edit" disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
        <form action={saveSimulatorRatesAction}>
          <input type="hidden" name="locale" value={locale} />
          <div className="ak-folds aa-folds aa-folds--grid aa-in-folds">
            <details className="ak-fold" open={rateErr}>
              <summary>
                {t.sim.ratesTitle}
                {count(2)}
              </summary>
              <div>
                <Card title={t.sim.ratesTitle} hint={t.sim.ratesHint}>
                  {/* «صلّح الأربعة الكلّ» (30/11/2026): المحاكي ياخو نفس نسب وأسوام الديفي التقديري — المكتوب هنا احتياطي */}
                  <div id="sim-rates-source" className="mb-4">
                    <Banner tone="info">
                      {t.sim.ratesFromRatios}{' '}
                      <Link href={`/${locale}/admin/postes/nisab`} className="font-semibold underline underline-offset-4">
                        {t.sim.ratesLink}
                      </Link>
                    </Banner>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ['go', 'gros_oeuvre'],
                        ['so', 'second_oeuvre'],
                      ] as const
                    ).map(([prefix, part]) => (
                      <div key={part} id={`rate-source-${prefix}`} className="min-w-0">
                        <p className="text-xs font-semibold text-muted">
                          {buckets[part]} · {t.sim.rateUsed}
                        </p>
                        <p className="num display text-lg font-extrabold text-brand">
                          {formatMoney(rates[`${part}_m2`], locale)} {t.estimates.perSquareMeter}
                        </p>
                        <AmountWords amount={rates[`${part}_m2`]} locale={locale} />
                        <OtherTax id={`rate-other-${prefix}`} amount={rates[`${part}_m2`]} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} suffix={t.estimates.perSquareMeter} />
                        {(rates.fixed?.[part] ?? 0) > 0 && (
                          <>
                            <p className="mt-1 text-xs text-ink-soft">
                              {t.sim.rateFixed} <span className="num font-semibold">{formatMoney(rates.fixed?.[part] ?? 0, locale)}</span>
                            </p>
                            <AmountWords amount={rates.fixed?.[part] ?? 0} locale={locale} />
                            <OtherTax amount={rates.fixed?.[part] ?? 0} mode={config.settings.tax_mode} vatRate={config.settings.vat_rate} locale={locale} labels={{ taxHt: t.sim.taxHt, taxTtc: t.sim.taxTtc, vatRate: t.sim.vatRate }} />
                          </>
                        )}
                        <p className="mt-1 text-xs text-muted">
                          {config.source[part].from === 'ratios' ? (
                            <>
                              {t.sim.rateFromRatios} <span className="num">{config.source[part].items}</span>
                            </>
                          ) : (
                            t.sim.rateFromTyped
                          )}
                        </p>
                        <div className="mt-2">
                          <Field label={buckets[part]} hint={t.sim.rateTypedHint}>
                            <input id={"rate-" + prefix} name={"rate_" + prefix} inputMode="decimal" dir="ltr" defaultValue={decimal(config.typedRates[(part + '_m2') as 'gros_oeuvre_m2' | 'second_oeuvre_m2'])} className="ui-input" />
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>
                  {saveRates}
                </Card>
              </div>
            </details>
            {/* «واحد يحبّ يعمل سور، نعطيوه التكلفة بالمتر لينيير» (20/11/2026) */}
            <details className="ak-fold" open={rateErr}>
              <summary>{t.works.adminClotureTitle}</summary>
              <div>
                <Card title={t.works.adminClotureTitle} hint={t.works.adminClotureHint}>
                  <div id="cloture-rate" className="grid gap-3 sm:grid-cols-2">
                    <Field label={t.works.perMl}>
                      <input id="rate-cloture" name="rate_cloture" inputMode="decimal" dir="ltr" defaultValue={decimal(config.cloture_ml_rate)} className="ui-input" />
                    </Field>
                  </div>
                  {saveRates}
                </Card>
              </div>
            </details>
            <details className="ak-fold" open={rateErr}>
              <summary>
                {t.sim.paramsTitle}
                {count(4 + HOUSING_TYPES.length)}
              </summary>
              <div>
                <Card>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t.sim.taxMode}>
                      <select id="p-tax" name="tax_mode" defaultValue={config.settings.tax_mode} className="ui-input">
                        <option value="ht">{t.sim.taxHt}</option>
                        <option value="ttc">{t.sim.taxTtc}</option>
                      </select>
                    </Field>
                    <Field label={t.sim.floorExtraRate}>
                      <input id="p-floor" name="floor_extra_rate" inputMode="decimal" dir="ltr" defaultValue={decimal(config.settings.floor_extra_rate)} className="ui-input" />
                    </Field>
                    <Field label={t.sim.marginRate} hint={t.sim.marginHint}>
                      <input id="p-margin" name="margin_rate" inputMode="decimal" dir="ltr" defaultValue={decimal(config.settings.margin_rate)} className="ui-input" />
                    </Field>
                    {/* «كيفاش نخلّص؟» (24/11/2026): التسبقة كي يمضي العقد، والباقي حسب كلّ مرحلة تكمل */}
                    <Field label={t.pay.adminAdvance} hint={t.pay.adminAdvanceHint}>
                      <input id="p-advance" name="advance_percent" inputMode="decimal" dir="ltr" defaultValue={decimal(config.settings.advance_percent)} className="ui-input" />
                    </Field>
                  </div>
                  <div role="group" aria-labelledby="sim-factors-h" className="mt-4">
                    <h3 id="sim-factors-h" className="mb-1 text-sm font-bold text-brand">
                      {t.sim.factorsTitle}
                    </h3>
                    <p className="mb-2 text-xs leading-6 text-muted">{t.sim.factorsHint}</p>
                    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
                      {HOUSING_TYPES.map((type) => (
                        <Field key={type} label={t.requests.types[type]}>
                          <input
                            id={`factor-${type}`}
                            name={`factor_${type}`}
                            inputMode="decimal"
                            dir="ltr"
                            defaultValue={decimal(config.factors.find((f) => f.housing_type === type)?.factor ?? 1)}
                            className="ui-input"
                          />
                        </Field>
                      ))}
                    </div>
                  </div>
                  {saveRates}
                </Card>
              </div>
            </details>
          </div>
        </form>

        <div className="ak-folds aa-folds aa-folds--grid aa-in-folds">
          <details className="ak-fold" open={optErr}>
            <summary>
              {t.sim.optionsTitle}
              {count(config.options.length)}
            </summary>
            <div>
              <Card title={t.sim.optionsTitle} hint={t.sim.optionsHint}>
              <form id="options" action={saveSimulatorOptionsAction} className="scroll-mt-4">
                <input type="hidden" name="locale" value={locale} />
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th">{t.sim.option}</th>
                        <th className="ui-th">{t.sim.mode}</th>
                        <th className="ui-th">{t.sim.goesTo}</th>
                        <th className="ui-th">{t.sim.amount}</th>
                        <th className="ui-th">{t.sim.includedUnits}</th>
                        <th className="ui-th">{t.sim.maxCount}</th>
                        <th className="ui-th">{t.common.active}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {config.options.map((o) => (
                        <tr key={o.id}>
                          <td className={`${tdCls} font-semibold`}>{nameOf(locale, o)}</td>
                          <td className={`${tdCls} text-muted`}>{t.sim.modes[o.mode]}</td>
                          <td className={`${tdCls} text-muted`}>{buckets[o.bucket] ?? o.bucket}</td>
                          <td className="ui-td">
                            <input id={`amount-${o.code}`} name={`amount_${o.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.sim.amount} — ${nameOf(locale, o)}`} defaultValue={decimal(o.amount)} className={cellInput} />
                          </td>
                          <td className="ui-td">
                            {o.input === 'count' ? (
                              <input id={`included-${o.code}`} name={`included_${o.id}`} type="number" min={0} max={50} dir="ltr" aria-label={`${t.sim.includedUnits} — ${nameOf(locale, o)}`} defaultValue={o.included} className={`${inputCls} w-20`} />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="ui-td">
                            {o.input === 'count' ? (
                              <input id={`max-${o.code}`} name={`max_${o.id}`} type="number" min={1} max={50} dir="ltr" aria-label={`${t.sim.maxCount} — ${nameOf(locale, o)}`} defaultValue={o.max_count} className={`${inputCls} w-20`} />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="ui-td">
                            <input id={`active-${o.code}`} name={`active_${o.id}`} type="checkbox" defaultChecked={o.is_active} aria-label={`${t.common.active} — ${nameOf(locale, o)}`} className="size-4 accent-brand" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4">
                  <button type="submit" className={btnPrimary}>
                    {t.common.save}
                  </button>
                </div>
              </form>
              </Card>
            </div>
          </details>
          {/* «الخلاص بالتقسيط» (سيف 22/12/2026، lib/facilite.ts): النسبة، الدفعات، الأشهر وعرض الافتتاح يتبدّلو من هنا */}
          <details className="ak-fold" id="facilite">
            <summary>
              {fac.title}
              <span className="text-muted"> ({config.facilite.enabled ? fac.on : fac.off})</span>
            </summary>
            <div>
              <Card title={fac.title} hint={fac.hint}>
                <form action={saveFaciliteAction} className="grid gap-3 sm:grid-cols-3">
                  <input type="hidden" name="locale" value={locale} />
                  <Field label={fac.rate}>
                    <input id="fac-rate" name="facilite_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(config.facilite.yearlyRate)} className={`${inputCls} num`} />
                  </Field>
                  <Field label={fac.downs} hint={fac.listHint}>
                    <input id="fac-downs" name="facilite_downs" inputMode="numeric" dir="ltr" required defaultValue={config.facilite.downs.join(' ')} className={`${inputCls} num`} />
                  </Field>
                  <Field label={fac.months} hint={fac.listHint}>
                    <input id="fac-months" name="facilite_months" inputMode="numeric" dir="ltr" required defaultValue={config.facilite.months.join(' ')} className={`${inputCls} num`} />
                  </Field>
                  <Field label={fac.offerTotal}>
                    <input id="fac-offer-total" name="facilite_offer_total" inputMode="numeric" dir="ltr" required defaultValue={config.facilite.offer.total} className={`${inputCls} num`} />
                  </Field>
                  <Field label={fac.offerTaken} hint={fac.offerHint}>
                    <input id="fac-offer-taken" name="facilite_offer_taken" inputMode="numeric" dir="ltr" required defaultValue={config.facilite.offer.taken} className={`${inputCls} num`} />
                  </Field>
                  <Field label={fac.cashOff} hint={fac.cashOffHint}>
                    <input id="fac-cash-off" name="facilite_cash_off" inputMode="numeric" dir="ltr" required defaultValue={config.facilite.cashOff} className={`${inputCls} num`} />
                  </Field>
                  <label className="flex items-center gap-2 text-sm sm:col-span-3">
                    <input id="fac-on" name="facilite_on" type="checkbox" defaultChecked={config.facilite.enabled} className="size-4 accent-brand" />
                    {fac.shown}
                  </label>
                  <div className="sm:col-span-3">
                    <button type="submit" className={btnPrimary}>
                      {t.common.save}
                    </button>
                  </div>
                </form>
              </Card>
            </div>
          </details>
          {/* «البناء بالبلوك أغلى بـ5 %» (22/12/2026): الرقم يُكتب هنا، لا في الشفرة. «يبان»: مسكّرة = بطاقة وحدة في المحاكي */}
          <details className="ak-fold">
            <summary>
              {t.build.adminTitle}
              {count(methods.length)}
            </summary>
            <div>
              <Card title={t.build.adminTitle} hint={t.build.adminHint}>
              <div id="methodes" className="grid scroll-mt-4 gap-4 @4xl:grid-cols-2">
                {methods.map((x) => {
                  const reference = x.code === DEFAULT_METHOD
                  return (
                    <form key={x.code} action={saveConstructionMethodAction} className="@container grid content-start gap-3 rounded-xl border border-line bg-canvas p-4">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="code" value={x.code} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t.offers.titleAr}>
                          <input id={`m-name-ar-${x.code}`} name="name_ar" dir="rtl" required minLength={2} maxLength={80} defaultValue={x.name_ar} className="ui-input" />
                        </Field>
                        <Field label={t.offers.titleFr}>
                          <input id={`m-name-fr-${x.code}`} name="name_fr" dir="ltr" required minLength={2} maxLength={80} defaultValue={x.name_fr} className="ui-input" />
                        </Field>
                      </div>
                      {reference ? (
                        <p className="text-xs leading-6 text-muted">{t.build.reference}</p>
                      ) : (
                        <div className="grid gap-3 @sm:grid-cols-2 @sm:items-end">
                          <Field label={t.build.discount}>
                            <input id={`m-rate-${x.code}`} name="difference_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(Math.abs(x.discount_rate))} aria-describedby={`m-max-${x.code}`} className={`${inputCls} num`} />
                          </Field>
                          <Field label={t.build.direction}>
                            <select id={`m-way-${x.code}`} name="difference_way" defaultValue={x.discount_rate > 0 ? 'less' : 'more'} className="ui-input">
                              <option value="more">{t.build.directions.more}</option>
                              <option value="less">{t.build.directions.less}</option>
                            </select>
                          </Field>
                          <label className="flex items-center gap-2 pb-2 text-sm">
                            <input id={`m-active-${x.code}`} name="is_active" type="checkbox" defaultChecked={x.is_active} className="size-4 accent-brand" />
                            {t.build.shown}
                          </label>
                          <span id={`m-max-${x.code}`} className="sr-only">
                            {DISCOUNT_MAX}
                          </span>
                        </div>
                      )}
                      {!reference && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={t.build.timeNoteAr} optional={t.common.optional}>
                            <input id={`m-time-ar-${x.code}`} name="time_note_ar" dir="rtl" maxLength={300} defaultValue={x.time_note_ar ?? ''} className="ui-input" />
                          </Field>
                          <Field label={t.build.timeNoteFr} optional={t.common.optional}>
                            <input id={`m-time-fr-${x.code}`} name="time_note_fr" dir="ltr" maxLength={300} defaultValue={x.time_note_fr ?? ''} className="ui-input" />
                          </Field>
                          <Field label={t.build.durationRate} optional={t.common.optional} hint={t.build.durationRateHint}>
                            <input id={`m-gain-${x.code}`} name="duration_gain_rate" inputMode="decimal" dir="ltr" defaultValue={x.duration_gain_rate === null ? '' : decimal(x.duration_gain_rate)} className={`${inputCls} num`} />
                          </Field>
                        </div>
                      )}
                      <Field label={t.build.summaryAr}>
                        <textarea id={`m-sum-ar-${x.code}`} name="summary_ar" dir="rtl" rows={2} required maxLength={400} defaultValue={x.summary_ar} className="ui-input" />
                      </Field>
                      <Field label={t.build.summaryFr}>
                        <textarea id={`m-sum-fr-${x.code}`} name="summary_fr" dir="ltr" rows={2} required maxLength={400} defaultValue={x.summary_fr} className="ui-input" />
                      </Field>
                      <Field label={t.build.principleAr} optional={t.common.optional}>
                        <textarea id={`m-pr-ar-${x.code}`} name="principle_ar" dir="rtl" rows={4} maxLength={1500} defaultValue={x.principle_ar ?? ''} className="ui-input" />
                      </Field>
                      <Field label={t.build.principleFr} optional={t.common.optional}>
                        <textarea id={`m-pr-fr-${x.code}`} name="principle_fr" dir="ltr" rows={4} maxLength={1500} defaultValue={x.principle_fr ?? ''} className="ui-input" />
                      </Field>
                      <div>
                        <button type="submit" className={btnPrimary}>
                          {t.common.save}
                        </button>
                      </div>
                    </form>
                  )
                })}
              </div>
              </Card>
            </div>
          </details>
        </div>
      </fieldset>
    </>
  )
}
