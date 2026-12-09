import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Banner, Card, Field, btnDanger, btnGold, btnPrimary } from '@/components/ui'
import { Btn, Notice, PageHead } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import { resetLbinaAction, saveLbinaAction, toggleLbinaAction } from '@/lib/actions/lbina'
import { requireStaff } from '@/lib/auth'
import { getChoiceCategories } from '@/lib/choice-queries'
import { formatDate, formatMoney, formatNumber, formatPercent, isolateNumbers, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { LBINA_CATS, LBINA_STAGES, LBINA_WHO, lbinaPlan, pctSum, stageNo } from '@/lib/lbina'
import { getLbinaFresh } from '@/lib/lbina-data'
import { labelOf, stageText, tpl } from '@/lib/lbina-text'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).lbinaAdmin.title }
}

const decimal = (n: number): string => String(Number(n)).replace('.', ',')
const numInput = 'ui-input num'
const area = 'w-full min-h-20 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-6 text-ink focus:border-brand focus:outline-none'

/**
 * برنامج «لبنة بلبنة» في الإدارة (05/12/2026). صاحب المشروع: «تربطها بالإدارة». كلّ ما يشوفو الزائر في صفحة
 * /brique-par-brique يتبدّل هنا: المساحات وسوم المتر، حدود الفلوس والادخار، نصيب كلّ مرحلة ومدّتها ومحطّات التوقّف،
 * نصوصها، وشكون يدخل فيها (الفريق، المعماري، الدليل، الشركاء، البنوك) وأصناف الكاتالوج. التجربة فوق تعاود تحسب
 * بالأرقام المسجّلة. الديفي والبوردرو والمتري ما يتمسّوش.
 */
export default async function LbinaAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.lbinaAdmin
  const session = await requireStaff(locale, 'estimates.read')
  const canEdit = session.permissions.has('rates.simulator')
  const canPublish = session.permissions.has('rates.publish')
  if (!canEdit && !canPublish) redirect(`/${locale}/interdit`)

  const [config, categories] = await Promise.all([getLbinaFresh(), getChoiceCategories(false)])
  const p = config.params
  // التجربة: المساحة والمستوى والمبالغ اللي يلقاهم الزائر كي يحلّ الصفحة — نفس الحساب
  const first = p.standings[0]
  const sample = lbinaPlan(p, { area: p.defaultArea, rate: first.rate, cash: p.cash.start, monthly: p.monthly.start })
  const catNames = new Map(categories.map((c) => [c.code, nameOf(locale, c)]))
  const sum = pctSum(p.stages.map((s) => s.pct))
  const count = (n: number) => <span className="num text-muted"> ({formatNumber(n)})</span>
  const hidden = (section: string) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="section" value={section} />
    </>
  )
  const save = (
    <div className="mt-4">
      <button type="submit" className={btnPrimary}>
        {a.save}
      </button>
    </div>
  )
  const numberField = (name: string, label: string, value: number) => (
    <Field key={name} label={label}>
      <input name={name} inputMode="decimal" dir="ltr" defaultValue={decimal(value)} className={numInput} required />
    </Field>
  )
  const textField = (name: string, label: string, value: string, dir?: 'ltr') => (
    <Field key={name} label={label}>
      <input name={name} defaultValue={value} dir={dir} className="ui-input" />
    </Field>
  )
  const group = (title: string, children: React.ReactNode) => (
    <fieldset className="mt-5 min-w-0 border-0 p-0 first:mt-0">
      <legend className="mb-2 text-sm font-bold text-brand">{title}</legend>
      {children}
    </fieldset>
  )

  // admin compact (manager 09/12/2026, «admin compact»): no lede; the state and its switch in one row, the sample saver in
  // one strip (its words kept); each settings form folded behind its title with a count, three a row (an opened one takes
  // the row). The actions come back to #l-<section> / #l-stage-N, inside its fold, so the browser opens it. Look only.
  return (
    <>
      <PageHead
        title={a.title}
        action={
          <Btn href={`/${locale}/brique-par-brique`} kind="line" size="sm">
            {a.openPublic}
          </Btn>
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div id="l-status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {config.failed ? <Banner tone="bad">{a.readFailed}</Banner> : <Banner tone={config.enabled ? 'ok' : 'warn'}>{config.enabled ? a.on : a.off}</Banner>}
        </div>
        {config.updatedAt && (
          <p className="text-xs text-muted">
            {a.updated}: <span className="num">{formatDate(config.updatedAt)}</span>
          </p>
        )}
        {canPublish && (
          <form action={toggleLbinaAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="enabled" value={config.enabled ? '0' : '1'} />
            <button id="l-toggle" type="submit" className={config.enabled ? btnDanger : btnGold}>
              {config.enabled ? a.close : a.open}
            </button>
          </form>
        )}
      </div>

      {/* التجربة: اللي يلقاه الزائر كي يحلّ الصفحة، بالأرقام المسجّلة — المبلغ بحروفه */}
      <p className="mb-1 text-xs text-muted">
        {a.tryTitle} · {tpl(a.tryLede, { area: formatNumber(sample.area), standing: labelOf(first, locale), cash: formatNumber(sample.cash), monthly: formatNumber(sample.monthly) })}
      </p>
      <dl id="l-try" className="aa-strip aa-strip--sums" aria-label={a.tryTitle}>
        <div>
          <dt>{a.tryTotal}</dt>
          <dd className="num text-brand">{formatMoney(sample.total, locale)}</dd>
          <dd>
            <AmountWords amount={sample.total} locale={locale} />
          </dd>
          <dd className="text-xs text-muted">{p.tax === 'ht' ? t.lbina.taxHt : t.lbina.taxTtc}</dd>
        </div>
        <div>
          <dt>{a.tryUnlocked}</dt>
          <dd className="num">
            {ltr(String(sample.unlocked))} <span className="text-xs font-normal text-muted">{tpl(a.tryOf, { stages: LBINA_STAGES })}</span>
          </dd>
        </div>
        <div>
          <dt>{a.tryKey}</dt>
          <dd className="num">{tpl(a.tryMonths, { months: ltr(String(sample.monthsToKey)) })}</dd>
        </div>
      </dl>

      <fieldset disabled={!canEdit} className="ak-folds aa-folds aa-folds--grid aa-in-folds m-0 min-w-0 border-0 p-0">
        {/* ── المساحات، الأسوام، الحدود، الباقات ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.base}
            {count(6)}
          </summary>
          <div>
            <Card>
              <form id="l-base" action={saveLbinaAction} className="scroll-mt-24">
                {hidden('base')}
                {group(
                  a.areas,
                  <>
                    <div className="grid gap-3">
                      {p.areas.map((item, i) => (
                        <div key={item.m2} className="grid gap-3 sm:grid-cols-3">
                          {numberField(`area.${i}.m2`, a.areaM2, item.m2)}
                          {textField(`area.${i}.label_ar`, a.labelAr, item.label_ar)}
                          {textField(`area.${i}.label_fr`, a.labelFr, item.label_fr, 'ltr')}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 max-w-xs">{numberField('defaultArea', a.defaultArea, p.defaultArea)}</div>
                  </>,
                )}
                {group(
                  a.standings,
                  <div className="grid gap-3">
                    {p.standings.map((s) => (
                      <div key={s.code} className="grid gap-3 sm:grid-cols-3">
                        {numberField(`standing.${s.code}.rate`, a.rate, s.rate)}
                        {textField(`standing.${s.code}.label_ar`, a.labelAr, s.label_ar)}
                        {textField(`standing.${s.code}.label_fr`, a.labelFr, s.label_fr, 'ltr')}
                      </div>
                    ))}
                    {/* أوديت 05/12/2026 العشية: الصفحة تكتب تحت الكلفة الجملية الأسوام بالأداء ولّا بلاه */}
                    <div className="max-w-sm">
                      <Field label={a.tax} hint={a.taxHint}>
                        <select id="l-tax" name="tax" defaultValue={p.tax} className="ui-input">
                          <option value="ttc">{t.lbina.taxTtc}</option>
                          <option value="ht">{t.lbina.taxHt}</option>
                        </select>
                      </Field>
                    </div>
                  </div>,
                )}
                {group(
                  a.cash,
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {numberField('cash.min', a.cashMin, p.cash.min)}
                      {numberField('cash.step', a.cashStep, p.cash.step)}
                      {numberField('cash.start', a.cashStart, p.cash.start)}
                    </div>
                    <p className="mt-4 mb-2 text-xs font-semibold text-ink-soft">{a.quick}</p>
                    <div className="grid gap-3">
                      {p.cash.quick.map((q, i) => (
                        <div key={q.amount} className="grid gap-3 sm:grid-cols-3">
                          {/* فارغة = الزرّ يتنحّى: موش إجبارية */}
                          <Field label={a.quickAmount}>
                            <input name={`quick.${i}.amount`} inputMode="decimal" dir="ltr" defaultValue={decimal(q.amount)} className={numInput} />
                          </Field>
                          {textField(`quick.${i}.label_ar`, a.labelAr, q.label_ar)}
                          {textField(`quick.${i}.label_fr`, a.labelFr, q.label_fr, 'ltr')}
                        </div>
                      ))}
                    </div>
                  </>,
                )}
                {group(
                  a.monthly,
                  <div className="grid gap-3 sm:grid-cols-4">
                    {numberField('monthly.min', a.monthlyMin, p.monthly.min)}
                    {numberField('monthly.max', a.monthlyMax, p.monthly.max)}
                    {numberField('monthly.step', a.monthlyStep, p.monthly.step)}
                    {numberField('monthly.start', a.monthlyStart, p.monthly.start)}
                  </div>,
                )}
                {group(
                  a.milestones,
                  <>
                    <div className="grid gap-3 sm:grid-cols-4">
                      {numberField('lockStage', a.lockStage, p.lockStage)}
                      {p.packs.map((until, i) => numberField(`pack.${i}`, tpl(a.pack, { n: i + 1 }), until))}
                    </div>
                    <p className="mt-2 text-xs leading-6 text-muted">{isolateNumbers(a.packsHint)}</p>
                  </>,
                )}
                {group(
                  a.phases,
                  <div className="grid gap-3">
                    {p.phases.map((ph) => (
                      <div key={ph.code} className="grid gap-3 sm:grid-cols-2">
                        {textField(`phase.${ph.code}.label_ar`, a.labelAr, ph.label_ar)}
                        {textField(`phase.${ph.code}.label_fr`, a.labelFr, ph.label_fr, 'ltr')}
                      </div>
                    ))}
                  </div>,
                )}
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── أنصبة المراحل: مجموعها 100 ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.stages}
            {count(p.stages.length)}
          </summary>
          <div>
            <Card title={a.tabs.stages} hint={isolateNumbers(a.stagesLede)}>
              <form id="l-stages" action={saveLbinaAction} className="scroll-mt-24">
                {hidden('stages')}
                <div className="table-wrap">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <th className="ui-th">{a.thStage}</th>
                        <th className="ui-th">{a.thPhase}</th>
                        <th className="ui-th">{a.thPct}</th>
                        <th className="ui-th">{a.thDays}</th>
                        <th className="ui-th">{a.thCheckpoint}</th>
                        <th className="ui-th">{a.thCost}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.stages.map((s) => (
                        <tr key={s.id}>
                          <td className="ui-td">
                            <span className="num font-bold">{ltr(stageNo(s.id))}</span> {isolateNumbers(stageText(s, locale).title)}
                          </td>
                          <td className="ui-td">
                            <select name={`stage.${s.id}.phase`} defaultValue={s.phase} aria-label={a.thPhase} className="ui-input min-w-36">
                              {p.phases.map((ph) => (
                                <option key={ph.code} value={ph.code}>
                                  {labelOf(ph, locale)}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="ui-td">
                            <input name={`stage.${s.id}.pct`} inputMode="decimal" dir="ltr" defaultValue={decimal(s.pct)} aria-label={a.thPct} className={`${numInput} w-20`} required />
                          </td>
                          <td className="ui-td">
                            <input name={`stage.${s.id}.days`} inputMode="numeric" dir="ltr" defaultValue={s.days} aria-label={a.thDays} className={`${numInput} w-20`} required />
                          </td>
                          <td className="ui-td">
                            <input type="checkbox" name={`stage.${s.id}.checkpoint`} defaultChecked={s.checkpoint} aria-label={a.thCheckpoint} className="size-5" />
                          </td>
                          <td className="ui-td">
                            <span className="num">{formatMoney(sample.costs[s.id - 1], locale)}</span>
                            <AmountWords amount={sample.costs[s.id - 1]} locale={locale} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p id="l-sum" className="mt-3 text-sm font-semibold text-ink">
                  {a.sum} <span className="num">{formatPercent(sum)}</span>
                </p>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── نصوص كلّ مرحلة، وشكون يدخل فيها ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.texts}
            {count(p.stages.length)}
          </summary>
          <div>
            <Card title={a.tabs.texts} hint={a.textsLede}>
              <div id="l-texts" className="grid scroll-mt-24 gap-2">
                {p.stages.map((s) => (
                  <details key={s.id} id={`l-stage-${s.id}`} className="scroll-mt-24 rounded-lg border border-line px-3">
                    <summary className="cursor-pointer py-3.5 text-sm font-bold text-ink">
                      <span className="num">{ltr(stageNo(s.id))}</span> · {isolateNumbers(stageText(s, locale).title)}
                    </summary>
                    <form action={saveLbinaAction} className="grid gap-3 pb-4">
                      {hidden('stage')}
                      <input type="hidden" name="stage" value={s.id} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        {textField('title_ar', `${a.fTitle} (${a.ar})`, s.title_ar)}
                        {textField('title_fr', `${a.fTitle} (${a.fr})`, s.title_fr, 'ltr')}
                        <Field label={`${a.fDesc} (${a.ar})`}>
                          <textarea name="desc_ar" defaultValue={s.desc_ar} maxLength={800} className={area} />
                        </Field>
                        <Field label={`${a.fDesc} (${a.fr})`}>
                          <textarea name="desc_fr" defaultValue={s.desc_fr} maxLength={800} dir="ltr" className={area} />
                        </Field>
                        <Field label={`${a.fMaterials} (${a.ar})`}>
                          <textarea name="materials_ar" defaultValue={s.materials_ar.join('\n')} className={area} />
                        </Field>
                        <Field label={`${a.fMaterials} (${a.fr})`}>
                          <textarea name="materials_fr" defaultValue={s.materials_fr.join('\n')} dir="ltr" className={area} />
                        </Field>
                        <Field label={`${a.fMotivation} (${a.ar})`}>
                          <textarea name="motivation_ar" defaultValue={s.motivation_ar} maxLength={500} className={area} />
                        </Field>
                        <Field label={`${a.fMotivation} (${a.fr})`}>
                          <textarea name="motivation_fr" defaultValue={s.motivation_fr} maxLength={500} dir="ltr" className={area} />
                        </Field>
                      </div>
                      <fieldset className="min-w-0 border-0 p-0">
                        <legend className="mb-1 text-xs font-semibold text-ink-soft">{a.fWho}</legend>
                        <div className="flex flex-wrap gap-x-5 gap-y-1">
                          {LBINA_WHO.map((w) => (
                            <label key={w} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                              <input type="checkbox" name={`who.${w}`} defaultChecked={s.who.includes(w)} className="size-5" />
                              {t.lbina.who[w].name}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <fieldset className="min-w-0 border-0 p-0">
                        <legend className="mb-1 text-xs font-semibold text-ink-soft">{a.fCats}</legend>
                        <div className="flex flex-wrap gap-x-5 gap-y-1">
                          {LBINA_CATS.filter((c) => catNames.has(c)).map((c) => (
                            <label key={c} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                              <input type="checkbox" name={`cat.${c}`} defaultChecked={s.cats.includes(c)} className="size-5" />
                              {catNames.get(c)}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      <div>
                        <button type="submit" className={btnPrimary}>
                          {a.save}
                        </button>
                      </div>
                    </form>
                  </details>
                ))}
              </div>
            </Card>
          </div>
        </details>

        {/* ── رجوع لأرقام ونصوص الملفّ: القديم يتكتب في السجلّ ── */}
        <details className="ak-fold">
          <summary>
            {a.reset}
          </summary>
          <div>
            <Card title={a.reset} hint={isolateNumbers(a.resetHint)}>
              <form id="l-reset" action={resetLbinaAction} className="scroll-mt-24">
                <input type="hidden" name="locale" value={locale} />
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="confirm" className="size-5" />
                  {a.resetConfirm}
                </label>
                <div className="mt-3">
                  <button type="submit" className={btnDanger}>
                    {a.reset}
                  </button>
                </div>
              </form>
            </Card>
          </div>
        </details>
      </fieldset>
    </>
  )
}
