import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Banner, Card, Field, btnDanger, btnGold, btnPrimary } from '@/components/ui'
import { Btn, MoreItem, Notice, PageHead } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import { resetHasibaAction, saveHasibaAction, toggleHasibaAction } from '@/lib/actions/hasiba'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatNumber } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, SANITARY, STANDINGS, TOGGLES, computeHasiba, wilayaChoices } from '@/lib/hasiba'
import { getHasibaFresh } from '@/lib/hasiba-data'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { getSimulatorConfig } from '@/lib/simulator-data'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).hasibaAdmin.title }
}

const decimal = (n: number): string => String(Number(n)).replace('.', ',')
const numInput = 'ui-input num'
const area = 'w-full min-h-20 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm leading-6 text-ink focus:border-brand focus:outline-none'

/**
 * «الحاسبة الذكية» في الإدارة (05/12/2026). صاحب المشروع: «الحاسبة متاعو تبيع على الزوار … نشوف الرقم متاعو حتى في
 * الإدارة … عندنا الاكسسيبيليتي باش نبدلو نزيدو نغيرو». كلّ رقم يحسب بيه الزائر يتبدّل هنا (الأسوام، معامل كلّ جهة
 * وولاياتها، المدّة، الكمّيات، الاختيارات الأولى، ونصوص «مراحل البناء»)، والتجربة فوق تعاود تحسب بالأرقام المسجّلة.
 * الديفي والبوردرو والمتري ما يتمسّوش: يقعدو كيما هوما.
 */
export default async function HasibaAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.hasibaAdmin
  const h = t.hasiba
  const session = await requireStaff(locale, 'estimates.read')
  const canEdit = session.permissions.has('rates.simulator')
  const canPublish = session.permissions.has('rates.publish')
  if (!canEdit && !canPublish) redirect(`/${locale}/interdit`)

  const [config, sim, governorates] = await Promise.all([getHasibaFresh(), getSimulatorConfig(), getGovernorates()])
  const p = config.params
  const vat = sim.settings.vat_rate
  // التجربة: دار 120 م²، أرضي، صفاقس، بالاختيارات الأولى — نفس الحساب اللي يشوفو الزائر
  const sample = computeHasiba({ ...p.defaults, area: 120, floors: 1, wilaya: '61' }, p, vat)
  const count = (n: number) => <span className="num text-muted"> ({formatNumber(n)})</span>
  const groups = ['go', 'tech', 'fin', 'floor'] as const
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

  // admin compact (manager 09/12/2026, «admin compact»): no lede; the state and its switch in one row, the sample house in
  // one strip (its words kept); each settings form folded behind its title with a count, three a row (an opened one takes
  // the row). The actions come back to #h-<section>, inside its fold, so the browser opens it. Look only: same forms, fields.
  return (
    <>
      <PageHead
        title={a.title}
        action={
          <Btn href={`/${locale}/simulateur?kind=construction`} kind="line" size="sm">
            {t.sim.openPublic}
          </Btn>
        }
        more={
          <>
            {/* «احجز استشارة» (05/12/2026): اللي حجزو من نتيجة الحاسبة */}
            {session.permissions.has('citizens.requests') && <MoreItem href={`/${locale}/admin/consultations`} ai="headset" label={t.consultAdmin.link} />}
            <MoreItem href={`/${locale}/admin/prix-marche`} ai="pricetag" label={a.priceWatch} />
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div id="h-status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {config.failed ? <Banner tone="bad">{a.readFailed}</Banner> : <Banner tone={config.enabled ? 'ok' : 'warn'}>{config.enabled ? a.on : a.off}</Banner>}
        </div>
        {config.updatedAt && (
          <p className="text-xs text-muted">
            {a.updated}: <span className="num">{formatDate(config.updatedAt)}</span>
          </p>
        )}
        {canPublish && (
          <form action={toggleHasibaAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="enabled" value={config.enabled ? '0' : '1'} />
            <button id="h-toggle" type="submit" className={config.enabled ? btnDanger : btnGold}>
              {config.enabled ? a.close : a.open}
            </button>
          </form>
        )}
      </div>

      {/* التجربة: دار 120 م² أرضي صفاقس بالاختيارات الأولى، بالأرقام المسجّلة — المبالغ بحروفها */}
      <p className="mb-1 text-xs text-muted">
        {a.tryTitle} · {a.tryLede}
      </p>
      <dl id="h-try" className="aa-strip aa-strip--sums" aria-label={a.tryTitle}>
        <div>
          <dt>{t.sim.taxTtc}</dt>
          <dd className="num text-brand">{formatMoney(sample.ttc.total, locale)}</dd>
          <dd>
            <AmountWords amount={sample.ttc.total} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>{t.sim.taxHt}</dt>
          <dd className="num">{formatMoney(sample.ht.total, locale)}</dd>
          <dd>
            <AmountWords amount={sample.ht.total} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>{h.duration}</dt>
          <dd className="num">
            <span dir="ltr">
              {sample.months.min} – {sample.months.max}
            </span>{' '}
            {h.months}
          </dd>
        </div>
        {(['p1', 'p2', 'p3'] as const).map((k) => (
          <div key={k}>
            <dt>{h.pillars[k].title}</dt>
            <dd className="num">{formatMoney(sample.ttc[k], locale)}</dd>
            <dd>
              <AmountWords amount={sample.ttc[k]} locale={locale} />
            </dd>
          </div>
        ))}
      </dl>

      <fieldset disabled={!canEdit} className="ak-folds aa-folds aa-folds--grid aa-in-folds m-0 min-w-0 border-0 p-0">
        {/* ── الأسوام ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.rates}
            {count(3 + groups.reduce((n, g) => n + Object.keys(p[g]).length, 0))}
          </summary>
          <div>
            <Card>
              <form id="h-rates" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('rates')}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={a.pricesTax}>
                    <select name="pricesTax" defaultValue={p.pricesTax} className="ui-input">
                      <option value="ttc">{a.ttc}</option>
                      <option value="ht">{a.ht}</option>
                    </select>
                  </Field>
                  {numberField('rangePercent', a.rangePercent, p.rangePercent)}
                  {numberField('pricesYear', a.pricesYear, p.pricesYear)}
                </div>
                {groups.map((group) => (
                  <fieldset key={group} className="mt-5 min-w-0 border-0 p-0">
                    <legend className="mb-2 text-sm font-bold text-brand">{a.groups[group]}</legend>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {Object.entries(p[group]).map(([key, value]) => numberField(`${group}.${key}`, (a.f as Record<string, string>)[key] ?? key, value))}
                    </div>
                  </fieldset>
                ))}
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── الجهات والولايات ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.regions}
            {count(p.regions.length)}
          </summary>
          <div>
            <Card title={a.tabs.regions} hint={a.regionsLede}>
              <form id="h-regions" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('regions')}
                <div className="grid gap-4">
                  {p.regions.map((r) => (
                    <fieldset key={r.code} id={`h-region-${r.code}`} className="min-w-0 rounded-lg border border-line p-3">
                      <legend className="px-1 text-sm font-bold text-ink">{locale === 'fr' ? r.label_fr : r.label_ar}</legend>
                      <div className="grid gap-3 sm:grid-cols-4">
                        <Field label={a.labelAr}>
                          <input name={`region.${r.code}.label_ar`} defaultValue={r.label_ar} className="ui-input" />
                        </Field>
                        <Field label={a.labelFr}>
                          <input name={`region.${r.code}.label_fr`} defaultValue={r.label_fr} dir="ltr" className="ui-input" />
                        </Field>
                        {numberField(`region.${r.code}.factor`, a.factor, r.factor)}
                        <label className="flex min-h-11 items-center gap-2 self-end text-sm font-semibold">
                          <input type="checkbox" name={`region.${r.code}.hrs`} defaultChecked={r.hrs} className="size-5" />
                          {a.hrs}
                        </label>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={a.adviceAr}>
                          <textarea name={`region.${r.code}.advice_ar`} defaultValue={r.advice_ar} className={area} />
                        </Field>
                        <Field label={a.adviceFr}>
                          <textarea name={`region.${r.code}.advice_fr`} defaultValue={r.advice_fr} dir="ltr" className={area} />
                        </Field>
                      </div>
                    </fieldset>
                  ))}
                </div>
                <h3 className="mt-5 text-sm font-bold text-brand">{a.wilayas}</h3>
                <div id="h-wilayas" className="mt-2 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {wilayaChoices(governorates).map((g) => (
                    <Field key={g.code} label={nameOf(locale, g)}>
                      <select name={`wilaya.${g.code}`} defaultValue={p.wilayas[g.code] ?? p.defaultRegion} className="ui-input">
                        {p.regions.map((r) => (
                          <option key={r.code} value={r.code}>
                            {locale === 'fr' ? r.label_fr : r.label_ar}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ))}
                </div>
                <div className="mt-4 max-w-sm">
                  <Field label={a.defaultRegion}>
                    <select name="defaultRegion" defaultValue={p.defaultRegion} className="ui-input">
                      {p.regions.map((r) => (
                        <option key={r.code} value={r.code}>
                          {locale === 'fr' ? r.label_fr : r.label_ar}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── المدّة ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.durations}
            {count(Object.keys(p.durations).length)}
          </summary>
          <div>
            <Card>
              <form id="h-durations" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('durations')}
                <div className="grid gap-3 sm:grid-cols-4">{Object.entries(p.durations).map(([key, value]) => numberField(`durations.${key}`, (a.f as Record<string, string>)[key] ?? key, value))}</div>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── مراحل البناء (الصفحة العمومية /etapes) ── */}
        <details className="ak-fold">
          <summary>
            {t.etapes.nav}
            {count(p.phases.length)}
          </summary>
          <div>
            <Card title={t.etapes.nav} hint={a.phasesLede}>
              <form id="h-phases" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('phases')}
                <div className="grid gap-4">
                  {p.phases.map((ph, i) => (
                    <fieldset key={ph.num} className="min-w-0 rounded-lg border border-line p-3">
                      <legend className="px-1 text-sm font-bold text-ink">
                        <span className="num">{ph.num}</span> · {locale === 'fr' ? ph.title_fr : ph.title_ar}
                      </legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {(['title', 'share', 'duration'] as const).flatMap((field) => [
                          <Field key={`${field}_ar`} label={`${a.phaseFields[field]} (AR)`}>
                            <input name={`phase.${i}.${field}_ar`} defaultValue={ph[`${field}_ar`]} className="ui-input" />
                          </Field>,
                          <Field key={`${field}_fr`} label={`${a.phaseFields[field]} (FR)`}>
                            <input name={`phase.${i}.${field}_fr`} defaultValue={ph[`${field}_fr`]} dir="ltr" className="ui-input" />
                          </Field>,
                        ])}
                        {(['desc', 'tip'] as const).flatMap((field) => [
                          <Field key={`${field}_ar`} label={`${a.phaseFields[field]} (AR)`}>
                            <textarea name={`phase.${i}.${field}_ar`} defaultValue={ph[`${field}_ar`]} className={area} />
                          </Field>,
                          <Field key={`${field}_fr`} label={`${a.phaseFields[field]} (FR)`}>
                            <textarea name={`phase.${i}.${field}_fr`} defaultValue={ph[`${field}_fr`]} dir="ltr" className={area} />
                          </Field>,
                        ])}
                      </div>
                    </fieldset>
                  ))}
                </div>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── الكمّيات التقريبية ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.quantities}
            {count(Object.keys(p.quantities).length)}
          </summary>
          <div>
            <Card>
              <form id="h-quantities" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('quantities')}
                <div className="grid gap-3 sm:grid-cols-3">{Object.entries(p.quantities).map(([key, value]) => numberField(`quantities.${key}`, (a.fq as Record<string, string>)[key] ?? key, value))}</div>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── الاختيارات الأولى للزائر ── */}
        <details className="ak-fold">
          <summary>
            {a.tabs.defaults}
            {count(6 + TOGGLES.length)}
          </summary>
          <div>
            <Card>
              <form id="h-defaults" action={saveHasibaAction} className="scroll-mt-24">
                {hidden('defaults')}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {/* الحيوط تتبع طريقة البناء (owner 09/12/2026: «كيفاش تتبنى؟» سؤال واحد، lib/ds/build-way.ts) — ما عادش
                      اختيار. القيمة المسجّلة تقعد كيما هي: الخادم ياخذها كي رابط قديم ما فيهوش الحيوط */}
                  <div id="h-walls-follow" className="grid content-start gap-1">
                    <input type="hidden" name="defaults.walls" value={p.defaults.walls} />
                    <p className="text-sm font-semibold text-ink">{h.walls}</p>
                    <p className="text-xs leading-6 text-muted">{locale === 'fr' ? 'Les murs suivent la méthode de construction : traditionnelle → briques, blocs → agglos.' : 'الحيوط تتبع طريقة البناء: تقليدي ← آجور، بلوك ← بلوك.'}</p>
                  </div>
                  <Field label={h.foundation}>
                    <select name="defaults.foundation" defaultValue={p.defaults.foundation} className="ui-input">
                      {FOUNDATIONS.map((v) => (
                        <option key={v} value={v}>
                          {h.foundationOpts[v].name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={h.sanitary}>
                    <select name="defaults.sanitary" defaultValue={p.defaults.sanitary} className="ui-input">
                      {SANITARY.map((v) => (
                        <option key={v} value={v}>
                          {h.sanitaryOpts[v].name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={h.standing}>
                    <select name="defaults.standing" defaultValue={p.defaults.standing} className="ui-input">
                      {STANDINGS.map((v) => (
                        <option key={v} value={v}>
                          {h.standingOpts[v].name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={h.flooring}>
                    <select name="defaults.flooring" defaultValue={p.defaults.flooring} className="ui-input">
                      {FLOORINGS.map((v) => (
                        <option key={v} value={v}>
                          {h.flooringOpts[v]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={h.alu}>
                    <select name="defaults.alu" defaultValue={p.defaults.alu} className="ui-input">
                      {ALUS.map((v) => (
                        <option key={v} value={v}>
                          {h.aluOpts[v]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={h.door}>
                    <select name="defaults.door" defaultValue={p.defaults.door} className="ui-input">
                      {DOORS.map((v) => (
                        <option key={v} value={v}>
                          {h.doorOpts[v]}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {TOGGLES.map((k) => (
                    <label key={k} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" name={`defaults.${k}`} defaultChecked={p.defaults[k]} className="size-5" />
                      {h.toggles[k].name}
                    </label>
                  ))}
                </div>
                {save}
              </form>
            </Card>
          </div>
        </details>

        {/* ── رجوع لأرقام الملفّ: القديم يتكتب في السجلّ ── */}
        <details className="ak-fold">
          <summary>
            {a.reset}
          </summary>
          <div>
            <Card title={a.reset} hint={a.resetHint}>
              <form id="h-reset" action={resetHasibaAction} className="scroll-mt-24">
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
