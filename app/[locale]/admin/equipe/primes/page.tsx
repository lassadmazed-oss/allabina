import AmountWords from '@/components/AmountWords'
import { Btn, Field, FormGrid, MoreItem, PageHead, Pill, Section, Sheet, Submit } from '@/components/admin/kit'
import PrimeNotice from '@/components/admin/prime/PrimeNotice'
import { savePrimeRuleAction, savePrimeSettingsAction, setPrimeRuleActiveAction } from '@/lib/actions/prime'
import { requireStaff } from '@/lib/auth'
import { dayText } from '@/lib/fariq'
import { getPositions } from '@/lib/fariq-queries'
import { THIN_NBSP, currencyLabel, fillText, formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { toLocale, type Locale } from '@/lib/i18n'
import { primeDict, type PrimeDict } from '@/lib/i18n/prime'
import { PRIME_COUNTERS, PRIME_LIMITS, PRIME_SOURCES, pctLabel, primeRoles, type PrimeRule, type PrimeSettings, type PrimeSource } from '@/lib/prime'
import { getPrimeBoard } from '@/lib/prime-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).title }
}

const pct = pctLabel
const dt = (m: number, locale: Locale) => `${formatNumber(m / 1000, m % 1000 === 0 ? 0 : 3)}${THIN_NBSP}${currencyLabel(locale)}`
/** للخانة: «12» · «0.4» · «3000» */
const plain = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * «قواعد البريم» — بريم المردودية للفريق كامل (11/12/2026، Saif: «ابنيها بالنسب هذي … كل شيء نخليه بارامترابل من
 * الادمين. نجموا نبدلوا القواعد ونجموا نزيدوا ونجموا ننقصوا»). القواعد مقسومة على نوع الفلوس؛ كلّ قاعدة تتبدّل تحت
 * سطرها، «نحّيها» تحطّها في «القواعد المنحّية» (تقعد في التاريخ). المحاكي في صفحتو.
 */
export default async function PrimeRulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string; edit?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const session = await requireStaff(locale, 'staff.read')
  const canManage = session.permissions.has('staff.manage')
  const [{ rules, settings }, positions] = await Promise.all([getPrimeBoard(), getPositions()])

  const team = `/${locale}/admin/equipe`
  const path = `${team}/primes`
  const editing = sp.edit && isUuid(sp.edit) ? sp.edit : null
  const refusedNew = sp.open === 'new-rule' && !!sp.err
  const refusedSettings = sp.open === 'settings' && !!sp.err
  const active = rules.filter((r) => r.active)
  const archived = rules.filter((r) => !r.active)
  const roles = primeRoles(rules.map((r) => ({ ...r, active: true })))

  const pick = (ar: string | null, fr: string | null) => (locale === 'fr' && fr) || ar || ''
  const who = (r: PrimeRule) => (r.to_jar ? d.jar : pick(r.role_ar, r.role_fr))

  const value = (r: PrimeRule) =>
    r.source === 'activity' ? (
      <>
        <span className="font-semibold text-ink">{fillText(d.perUnit, { amount: dt(r.amount_millimes ?? 0, locale) })}</span>
        <AmountWords amount={(r.amount_millimes ?? 0) / 1000} locale={locale} />
      </>
    ) : (
      <>
        <span className="font-semibold text-ink">{fillText(d.ofCollected, { rate: pct(r.rate_bp ?? 0) })}</span>
        {r.tiers.map((t) => (
          <span key={t.from} className="block text-sm text-ink-soft">
            {fillText(d.tierLine, { rate: pct(t.rate), from: dt(t.from, locale) })}
          </span>
        ))}
      </>
    )

  const sum = (s: PrimeSource) => {
    const list = active.filter((r) => r.source === s)
    const base = list.reduce((n, r) => n + (r.rate_bp ?? 0), 0)
    const top = list.reduce((n, r) => n + (r.tiers.length ? r.tiers[r.tiers.length - 1].rate : (r.rate_bp ?? 0)), 0)
    return { base, top }
  }

  const ruleForm = (r: PrimeRule | null, formId: string) => {
    const isNew = !r
    const activity = r?.source === 'activity'
    const money = r ? !activity : true
    const tierRows = [0, 1, 2, 3].map((i) => r?.tiers[i] ?? null)
    return (
      <form id={formId} action={savePrimeRuleAction}>
        <input type="hidden" name="locale" value={locale} />
        {r ? <input type="hidden" name="id" value={r.id} /> : null}
        <FormGrid>
          {isNew ? (
            <Field label={d.source} required={d.required} wide>
              <select name="source" required defaultValue="activity" className="ui-input">
                {PRIME_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {d.sources[s].title}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label={d.source} hint={d.sourceFixed} wide>
              <p className="min-h-10 py-2 text-sm font-semibold text-ink">{d.sources[r.source].title}</p>
            </Field>
          )}
          {!activity ? (
            <Field label={d.who} wide>
              <span className="flex min-h-10 flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input type="radio" name="who" value="role" defaultChecked={!r?.to_jar} className="size-5 accent-[#12313c]" />
                  {d.whoRole}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="who" value="jar" defaultChecked={!!r?.to_jar} className="size-5 accent-[#12313c]" />
                  {d.whoJar}
                </label>
              </span>
            </Field>
          ) : (
            <input type="hidden" name="who" value="role" />
          )}
          {!r?.to_jar ? (
            <>
              <Field label={d.roleAr} hint={d.roleHint} required={isNew ? undefined : d.required}>
                <input name="role_ar" list="prime-roles" maxLength={PRIME_LIMITS.role} dir="auto" defaultValue={r?.role_ar ?? ''} className="ui-input" />
              </Field>
              <Field label={d.roleFr} optional={d.optional}>
                <input name="role_fr" maxLength={PRIME_LIMITS.role} dir="ltr" defaultValue={r?.role_fr ?? ''} className="ui-input" />
              </Field>
            </>
          ) : null}
          {isNew || activity ? (
            <>
              <Field label={d.unitAr} hint={isNew ? d.unitHint : undefined} required={activity ? d.required : undefined}>
                <input name="unit_ar" maxLength={PRIME_LIMITS.unit} dir="auto" defaultValue={r?.unit_ar ?? ''} className="ui-input" />
              </Field>
              <Field label={d.unitFr} optional={d.optional}>
                <input name="unit_fr" maxLength={PRIME_LIMITS.unit} dir="ltr" defaultValue={r?.unit_fr ?? ''} className="ui-input" />
              </Field>
              <Field label={d.counter} hint={d.counterHint} wide>
                <select name="counter" defaultValue={r?.counter ?? 'manual'} className="ui-input">
                  {PRIME_COUNTERS.map((c) => (
                    <option key={c} value={c}>
                      {d.counters[c]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.amount} hint={isNew ? d.amountHint : undefined} required={activity ? d.required : undefined}>
                <input name="amount" inputMode="decimal" dir="ltr" defaultValue={r?.amount_millimes != null ? plain(r.amount_millimes / 1000) : ''} className="ui-input num" />
              </Field>
            </>
          ) : null}
          {money ? (
            <Field label={d.rate} hint={isNew ? d.rateHint : undefined} required={!isNew ? d.required : undefined}>
              <input name="rate" inputMode="decimal" dir="ltr" defaultValue={r?.rate_bp != null ? plain(r.rate_bp / 100) : ''} className="ui-input num" />
            </Field>
          ) : null}
          {money && !r?.to_jar ? (
            <Field label={d.tiers} hint={d.tiersHint} wide>
              <div className="grid gap-2">
                {tierRows.map((t, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2">
                    <input name={`tier_from_${i + 1}`} inputMode="decimal" dir="ltr" placeholder={d.tierFrom} aria-label={`${d.tierFrom} ${i + 1}`} defaultValue={t ? plain(t.from / 1000) : ''} className="ui-input num" />
                    <input name={`tier_rate_${i + 1}`} inputMode="decimal" dir="ltr" placeholder={d.tierRate} aria-label={`${d.tierRate} ${i + 1}`} defaultValue={t ? plain(t.rate / 100) : ''} className="ui-input num" />
                  </div>
                ))}
              </div>
            </Field>
          ) : null}
          <Field label={d.noteAr} optional={d.optional} wide>
            <textarea name="note_ar" rows={2} maxLength={PRIME_LIMITS.note} dir="auto" defaultValue={r?.note_ar ?? ''} className="ui-input" />
          </Field>
          <Field label={d.noteFr} optional={d.optional} wide>
            <textarea name="note_fr" rows={2} maxLength={PRIME_LIMITS.note} dir="ltr" defaultValue={r?.note_fr ?? ''} className="ui-input" />
          </Field>
        </FormGrid>
      </form>
    )
  }

  const card = (r: PrimeRule) => (
    <li key={r.id} id={`rule-${r.id}`} className="scroll-mt-2 rounded-xl border border-line bg-surface px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0">
          <bdi className="font-semibold text-ink">{r.source === 'activity' ? pick(r.unit_ar, r.unit_fr) : who(r)}</bdi>
          {r.source === 'activity' ? (
            <span className="block text-xs text-muted">
              <bdi>{who(r)}</bdi> · {d.counterShort[r.counter ?? 'manual']}
            </span>
          ) : null}
          {pick(r.note_ar, r.note_fr) ? <span className="mt-0.5 block text-xs text-ink-soft">{pick(r.note_ar, r.note_fr)}</span> : null}
        </p>
      </div>
      <div className="mt-1.5">{value(r)}</div>
      {canManage ? (
        <details className="mt-2 text-sm" open={editing === r.id}>
          <summary className="cursor-pointer text-xs font-semibold text-muted">{d.edit}</summary>
          <div className="mt-2">
            {editing === r.id && sp.err ? <PrimeNotice err={sp.err} d={d} /> : null}
            {ruleForm(r, `rule-form-${r.id}`)}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Submit form={`rule-form-${r.id}`} kind="primary" size="sm" pending={d.saving}>
                {d.save}
              </Submit>
              <form action={setPrimeRuleActiveAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="active" value="0" />
                <Submit kind="quiet" size="sm" pending={d.saving}>
                  {d.off}
                </Submit>
              </form>
              <span className="text-xs text-muted">{d.offHint}</span>
            </div>
          </div>
        </details>
      ) : null}
    </li>
  )

  return (
    <>
      <PageHead
        back={{ href: team, label: d.back }}
        title={d.title}
        sub={d.sub}
        action={
          canManage ? (
            <Btn sheet="new-rule" kind="gold" ai="coins">
              {d.newRule}
            </Btn>
          ) : (
            <Btn href={`${path}/simulateur`} kind="gold" ai="calculator">
              {d.simulator}
            </Btn>
          )
        }
        more={
          <>
            <MoreItem href={`${path}/trimestre`} ai="chart" label={d.quarterLink} hint={d.quarterLinkHint} />
            <MoreItem href={`${path}/simulateur`} ai="calculator" label={d.simulator} hint={d.simulatorHint} />
            {canManage ? <MoreItem href={`${path}?open=settings`} ai="toolbox" label={d.settings} hint={d.settingsHint} /> : null}
          </>
        }
        moreLabel={d.more}
        closeLabel={d.close}
      />
      {!refusedNew && !refusedSettings && !editing ? <PrimeNotice ok={sp.ok} err={sp.err} d={d} /> : null}

      <SettingsLine settings={settings} d={d} locale={locale} canManage={canManage} simulator={`${path}/simulateur`} quarter={`${path}/trimestre`} />

      {PRIME_SOURCES.map((s) => {
        const list = active.filter((r) => r.source === s)
        const { base, top } = sum(s)
        return (
          <Section key={s} id={`source-${s}`} title={d.sources[s].title}>
            <p className="-mt-1 mb-2 text-sm text-ink-soft">
              {d.sources[s].hint}
              {s !== 'activity' && list.length ? (
                <span className="block font-semibold text-ink">
                  {fillText(d.sumLine, { base: pct(base) })}
                  {top > base ? ` ${fillText(d.sumTop, { top: pct(top) })}` : ''}
                </span>
              ) : null}
            </p>
            {list.length ? <ul className="grid gap-2 @3xl:grid-cols-2">{list.map(card)}</ul> : <p className="text-sm text-muted">{d.emptySource}</p>}
          </Section>
        )
      })}

      <Section id="positions" title={d.positionsTitle}>
        <p className="-mt-1 mb-2 text-sm text-ink-soft">{d.positionsHint}</p>
        {positions.filter((x) => x.active).length ? (
          <ul className="grid gap-2 @3xl:grid-cols-2">
            {positions
              .filter((x) => x.active)
              .map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <bdi className="font-semibold text-ink">{(locale === 'fr' && x.title_fr) || x.title_ar}</bdi>
                    <span className="block text-xs">
                      {x.prime_role ? <bdi className="font-semibold text-ink-soft">{x.prime_role}</bdi> : <span className="text-warn">{d.noRole}</span>}
                    </span>
                  </span>
                  {canManage ? (
                    <Btn href={`${team}/fonctions?edit=${x.id}#pos-${x.id}`} kind="quiet" size="sm">
                      {d.editPosition}
                    </Btn>
                  ) : null}
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{d.positionsEmpty}</p>
        )}
      </Section>

      {archived.length ? (
        <Section id="archived" title={d.archived}>
          <ul className="grid gap-2 @3xl:grid-cols-2">
            {archived.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2 opacity-80">
                <span className="min-w-0 text-sm">
                  <bdi className="font-semibold text-ink">{r.source === 'activity' ? pick(r.unit_ar, r.unit_fr) : who(r)}</bdi>
                  <span className="block text-xs text-muted">
                    {d.sourceShort[r.source]} ·{' '}
                    {r.source === 'activity' ? fillText(d.perUnit, { amount: dt(r.amount_millimes ?? 0, locale) }) : fillText(d.ofCollected, { rate: pct(r.rate_bp ?? 0) })}
                  </span>
                </span>
                {canManage ? (
                  <form action={setPrimeRuleActiveAction} className="shrink-0">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="active" value="1" />
                    <Submit kind="line" size="sm" pending={d.saving}>
                      {d.on}
                    </Submit>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <datalist id="prime-roles">
        {roles.map((r) => (
          <option key={r.ar} value={r.ar} />
        ))}
      </datalist>

      {canManage && (
        <Sheet
          id="new-rule"
          title={d.newRule}
          closeLabel={d.close}
          size="wide"
          defaultOpen={refusedNew}
          closeHref={path}
          notice={refusedNew ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="new-rule-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          {ruleForm(null, 'new-rule-form')}
        </Sheet>
      )}
      {canManage && (
        <Sheet
          id="settings"
          title={d.settings}
          closeLabel={d.close}
          size="wide"
          defaultOpen={sp.open === 'settings'}
          closeHref={path}
          notice={refusedSettings ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="settings-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <form id="settings-form" action={savePrimeSettingsAction}>
            <input type="hidden" name="locale" value={locale} />
            <FormGrid>
              <Field label={d.marginPlatform} hint={d.marginHint} required={d.required}>
                <input name="margin_platform" required inputMode="decimal" dir="ltr" defaultValue={plain(settings.margin_platform_bp / 100)} className="ui-input num" />
              </Field>
              <Field label={d.marginConstruction} required={d.required}>
                <input name="margin_construction" required inputMode="decimal" dir="ltr" defaultValue={plain(settings.margin_construction_bp / 100)} className="ui-input num" />
              </Field>
              <Field label={d.ceiling} hint={d.ceilingHint} required={d.required}>
                <input name="ceiling" required inputMode="decimal" dir="ltr" defaultValue={plain(settings.ceiling_bp / 100)} className="ui-input num" />
              </Field>
              <Field label={d.charges} hint={d.chargesHint} required={d.required}>
                <input name="charges" required inputMode="decimal" dir="ltr" defaultValue={plain(settings.charges_bp / 100)} className="ui-input num" />
              </Field>
              <Field label={d.jarGoal} hint={d.jarGoalHint} required={d.required}>
                <input name="jar_goal" required inputMode="decimal" dir="ltr" defaultValue={plain(settings.jar_goal_millimes / 1000)} className="ui-input num" />
              </Field>
              <Field label={d.jarSplit}>
                <select name="jar_split" defaultValue={settings.jar_split} className="ui-input">
                  <option value="days">{d.splits.days}</option>
                  <option value="equal">{d.splits.equal}</option>
                </select>
              </Field>
              <Field label={d.startsOn} hint={d.startsOnHint} required={d.required}>
                <input name="starts_on" type="date" required min="2026-01-01" max="2100-12-31" defaultValue={settings.starts_on} className="ui-input num" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}
    </>
  )
}

/** سطر الإعدادات فوق القواعد: الحدّ الأحمر، هدف الفريق، قسمة الصندوق */
function SettingsLine({
  settings,
  d,
  locale,
  canManage,
  simulator,
  quarter,
}: {
  settings: PrimeSettings
  d: PrimeDict
  locale: Locale
  canManage: boolean
  simulator: string
  quarter: string
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
      <Pill tone="warn">{fillText(d.pillCeiling, { v: pct(settings.ceiling_bp) })}</Pill>
      <Pill tone="gold">{fillText(d.pillGoal, { v: dt(settings.jar_goal_millimes, locale) })}</Pill>
      <Pill tone="dim">{fillText(d.pillSplit, { v: d.splits[settings.jar_split] })}</Pill>
      <Pill tone="info">{fillText(d.pillStarts, { v: dayText(settings.starts_on) })}</Pill>
      <span className="flex flex-wrap gap-2">
        <Btn href={quarter} kind="primary" size="sm" ai="chart">
          {d.quarterLink}
        </Btn>
        <Btn href={simulator} kind="line" size="sm" ai="calculator">
          {d.simulator}
        </Btn>
        {canManage ? (
          <Btn sheet="settings" kind="quiet" size="sm">
            {d.settings}
          </Btn>
        ) : null}
      </span>
    </div>
  )
}
