import Link from 'next/link'
import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Banner, Card, Field, Flash, PageHeader, btnDanger, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { resetHasibaAction, saveHasibaAction, toggleHasibaAction } from '@/lib/actions/hasiba'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney } from '@/lib/format'
import { ALUS, DOORS, FLOORINGS, FOUNDATIONS, SANITARY, STANDINGS, TOGGLES, WALLS, computeHasiba, wilayaChoices } from '@/lib/hasiba'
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
  const tabs = [
    ['rates', a.tabs.rates],
    ['regions', a.tabs.regions],
    ['durations', a.tabs.durations],
    ['quantities', a.tabs.quantities],
    ['defaults', a.tabs.defaults],
  ] as const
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

  return (
    <>
      <PageHeader
        title={a.title}
        lede={a.lede}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${locale}/simulateur?kind=construction`} className={btnGhost}>
              {t.sim.openPublic}
            </Link>
            {/* «احجز استشارة» (05/12/2026): اللي حجزو من نتيجة الحاسبة */}
            {session.permissions.has('citizens.requests') && (
              <Link id="h-consultations" href={`/${locale}/admin/consultations`} className={btnGhost}>
                {t.consultAdmin.link}
              </Link>
            )}
          </div>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div id="h-status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          {config.failed ? <Banner tone="bad">{a.readFailed}</Banner> : <Banner tone={config.enabled ? 'ok' : 'warn'}>{config.enabled ? a.on : a.off}</Banner>}
          {config.updatedAt && (
            <p className="mt-2 text-xs text-muted">
              {a.updated}: <span className="num">{formatDate(config.updatedAt)}</span>
            </p>
          )}
        </div>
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

      {/* التجربة: النتيجة فوق، بالأرقام المسجّلة */}
      <Card title={a.tryTitle} hint={a.tryLede} className="mb-5">
        <div id="h-try" className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold text-muted">{t.sim.taxTtc}</p>
            <p className="num display text-xl font-extrabold text-brand">{formatMoney(sample.ttc.total, locale)}</p>
            <AmountWords amount={sample.ttc.total} locale={locale} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">{t.sim.taxHt}</p>
            <p className="num display text-xl font-extrabold text-ink">{formatMoney(sample.ht.total, locale)}</p>
            <AmountWords amount={sample.ht.total} locale={locale} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">{h.duration}</p>
            <p className="display text-xl font-extrabold text-ink">
              <span dir="ltr" className="num">
                {sample.months.min} – {sample.months.max}
              </span>{' '}
              {h.months}
            </p>
          </div>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          {(['p1', 'p2', 'p3'] as const).map((k) => (
            <div key={k} className="rounded-lg bg-surface-2 px-3 py-2">
              <dt className="text-xs text-muted">{h.pillars[k].title}</dt>
              <dd className="num font-bold">{formatMoney(sample.ttc[k], locale)}</dd>
              <AmountWords amount={sample.ttc[k]} locale={locale} />
            </div>
          ))}
        </dl>
      </Card>

      <nav aria-label={a.title} className="mb-5 flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <a key={key} href={`#h-${key}`} className={`${btnGhost} min-h-10 text-sm`}>
            {label}
          </a>
        ))}
        <Link href={`/${locale}/admin/prix-marche`} className={`${btnGhost} min-h-10 text-sm`}>
          {a.priceWatch}
        </Link>
      </nav>

      <fieldset disabled={!canEdit} className="m-0 grid min-w-0 gap-5 border-0 p-0">
        {/* ── الأسوام ── */}
        <form id="h-rates" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('rates')}
          <Card title={a.tabs.rates}>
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
            {(['go', 'tech', 'fin', 'floor'] as const).map((group) => (
              <fieldset key={group} className="mt-5 min-w-0 border-0 p-0">
                <legend className="mb-2 text-sm font-bold text-brand">{a.groups[group]}</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  {Object.entries(p[group]).map(([key, value]) => numberField(`${group}.${key}`, (a.f as Record<string, string>)[key] ?? key, value))}
                </div>
              </fieldset>
            ))}
            {save}
          </Card>
        </form>

        {/* ── الجهات والولايات ── */}
        <form id="h-regions" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('regions')}
          <Card title={a.tabs.regions} hint={a.regionsLede}>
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
          </Card>
        </form>

        {/* ── المدّة ── */}
        <form id="h-durations" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('durations')}
          <Card title={a.tabs.durations}>
            <div className="grid gap-3 sm:grid-cols-4">{Object.entries(p.durations).map(([key, value]) => numberField(`durations.${key}`, (a.f as Record<string, string>)[key] ?? key, value))}</div>
            {save}
          </Card>
        </form>

        {/* ── مراحل البناء (الصفحة العمومية /etapes) ── */}
        <form id="h-phases" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('phases')}
          <Card title={t.etapes.nav} hint={a.phasesLede}>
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
          </Card>
        </form>

        {/* ── الكمّيات التقريبية ── */}
        <form id="h-quantities" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('quantities')}
          <Card title={a.tabs.quantities}>
            <div className="grid gap-3 sm:grid-cols-3">{Object.entries(p.quantities).map(([key, value]) => numberField(`quantities.${key}`, (a.fq as Record<string, string>)[key] ?? key, value))}</div>
            {save}
          </Card>
        </form>

        {/* ── الاختيارات الأولى للزائر ── */}
        <form id="h-defaults" action={saveHasibaAction} className="scroll-mt-24">
          {hidden('defaults')}
          <Card title={a.tabs.defaults}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={h.walls}>
                <select name="defaults.walls" defaultValue={p.defaults.walls} className="ui-input">
                  {WALLS.map((v) => (
                    <option key={v} value={v}>
                      {h.wallsOpts[v].name}
                    </option>
                  ))}
                </select>
              </Field>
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
          </Card>
        </form>

        {/* ── رجوع لأرقام الملفّ: القديم يتكتب في السجلّ ── */}
        <form id="h-reset" action={resetHasibaAction} className="scroll-mt-24">
          <input type="hidden" name="locale" value={locale} />
          <Card title={a.reset} hint={a.resetHint}>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" className="size-5" />
              {a.resetConfirm}
            </label>
            <div className="mt-3">
              <button type="submit" className={btnDanger}>
                {a.reset}
              </button>
            </div>
          </Card>
        </form>
      </fieldset>
    </>
  )
}
