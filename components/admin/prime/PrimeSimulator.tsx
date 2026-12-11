'use client'

import { useMemo, useState } from 'react'
import AmountWords from '@/components/AmountWords'
import { THIN_NBSP, currencyLabel, fillText, formatMoney, formatNumber, isolateNumbers } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import type { PrimeDict } from '@/lib/i18n/prime'
import {
  MONEY_SOURCES,
  PRIME_LIMITS,
  parseDinarMillimes,
  pctLabel,
  personPrime,
  primeRoles,
  teamPrime,
  tierProgress,
  type MoneySource,
  type PrimeRule,
  type PrimeSettings,
} from '@/lib/prime'

/**
 * «محاكي البريم» — يقرا القواعد الماشية من «قواعد البريم» ويحسب في البلاصة: شنو يربح واحد (بالخطّ «باقيلك …» للشريحة
 * الجاية)، والفريق كامل (كلّ دور، صندوق الفريق، وقدّاش يكلّف الشركة من الربح الخام). ما يسجّل حتّى شيء.
 */

type Tab = 'person' | 'team'

// المثال: ثلاثي فيه 12 000 د.ت من الباكات، 3 000 تجديد، وعقد بناء متوسّط (131 100 د.ت HT)؛ فريق من 7
const TEAM_MONEY: Record<MoneySource, string> = { platform_new: '12000', platform_renewal: '3000', construction: '131100' }
const PERSON_MONEY: Record<MoneySource, string> = { platform_new: '6000', platform_renewal: '0', construction: '0' }
const TEAM_HEADS: Record<string, string> = { الكوميرسيال: '2', 'رئيس المشروع': '1', 'المكتب الفنّي': '2' }
const TEAM_OTHERS = '2'
const TEAM_COUNTS: Record<string, string> = {
  'زيارة مؤهّلة': '120',
  'قصّة نجاح مقبولة': '2',
  'رابور أسبوعي كامل': '12',
  'دراسة ولّا مخطّطات مقبولة': '4',
  'دراسة معقّدة مقبولة': '1',
}
const PERSON_COUNTS: Record<string, string> = { 'زيارة مؤهّلة': '60', 'قصّة نجاح مقبولة': '1', 'رابور أسبوعي كامل': '12', 'دراسة ولّا مخطّطات مقبولة': '2' }

const money = (s: string) => parseDinarMillimes(s, { allowZero: true, max: PRIME_LIMITS.goal }) ?? 0
const count = (s: string) => {
  const n = Number(String(s).trim())
  return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : 0
}

export default function PrimeSimulator({ rules, settings, locale, d }: { rules: PrimeRule[]; settings: PrimeSettings; locale: Locale; d: PrimeDict }) {
  const active = useMemo(() => rules.filter((r) => r.active).sort((a, b) => a.sort - b.sort), [rules])
  const roles = useMemo(() => primeRoles(active), [active])
  const activity = active.filter((r) => r.source === 'activity')
  const hasJar = active.some((r) => r.to_jar)

  const [tab, setTab] = useState<Tab>('person')
  const [role, setRole] = useState(roles[0]?.ar ?? '')
  const [pMoney, setPMoney] = useState<Record<MoneySource, string>>(PERSON_MONEY)
  const [pCounts, setPCounts] = useState<Record<string, string>>(() => Object.fromEntries(activity.map((r) => [r.id, PERSON_COUNTS[r.unit_ar ?? ''] ?? '0'])))
  const [tMoney, setTMoney] = useState<Record<MoneySource, string>>(TEAM_MONEY)
  const [heads, setHeads] = useState<Record<string, string>>(() => Object.fromEntries(roles.map((r) => [r.ar, TEAM_HEADS[r.ar] ?? '1'])))
  const [others, setOthers] = useState(TEAM_OTHERS)
  const [tCounts, setTCounts] = useState<Record<string, string>>(() => Object.fromEntries(activity.map((r) => [r.id, TEAM_COUNTS[r.unit_ar ?? ''] ?? '0'])))

  const reset = () => {
    setPMoney(PERSON_MONEY)
    setPCounts(Object.fromEntries(activity.map((r) => [r.id, PERSON_COUNTS[r.unit_ar ?? ''] ?? '0'])))
    setTMoney(TEAM_MONEY)
    setHeads(Object.fromEntries(roles.map((r) => [r.ar, TEAM_HEADS[r.ar] ?? '1'])))
    setOthers(TEAM_OTHERS)
    setTCounts(Object.fromEntries(activity.map((r) => [r.id, TEAM_COUNTS[r.unit_ar ?? ''] ?? '0'])))
  }

  const pick = (ar: string | null, fr: string | null) => (locale === 'fr' && fr) || ar || ''
  const roleName = (ar: string) => pick(ar, roles.find((r) => r.ar === ar)?.fr ?? null)
  const dt = (m: number) => formatMoney(m / 1000, locale)
  const dtRound = (m: number) => `${formatNumber(m / 1000, m % 1000 === 0 ? 0 : 3)}${THIN_NBSP}${currencyLabel(locale)}`
  const pct = pctLabel

  if (!roles.length) return <p className="ak-notice">{d.noRules}</p>

  const mine = active.filter((r) => !r.to_jar && (r.role_ar ?? '').trim() === role)
  const mySources = MONEY_SOURCES.filter((s) => mine.some((r) => r.source === s))
  const myActivity = mine.filter((r) => r.source === 'activity')
  const person = personPrime(active, role, {
    money: Object.fromEntries(MONEY_SOURCES.map((s) => [s, money(pMoney[s])])),
    counts: Object.fromEntries(Object.entries(pCounts).map(([k, v]) => [k, count(v)])),
  })
  const team = teamPrime(active, settings, {
    money: Object.fromEntries(MONEY_SOURCES.map((s) => [s, money(tMoney[s])])),
    heads: Object.fromEntries(Object.entries(heads).map(([k, v]) => [k, count(v)])),
    others: count(others),
    counts: Object.fromEntries(Object.entries(tCounts).map(([k, v]) => [k, count(v)])),
  })

  const lineLabel = (r: PrimeRule) => (r.source === 'activity' ? pick(r.unit_ar, r.unit_fr) : d.sourceShort[r.source])
  const numInput = (value: string, onChange: (v: string) => void, label: string, decimal = true) => (
    <label className="ak-field">
      <span className="ak-field-l">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode={decimal ? 'decimal' : 'numeric'} dir="ltr" className="ui-input num" />
    </label>
  )

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label={d.simTitle} className="flex gap-1 rounded-xl border border-line bg-surface p-1">
          {(['person', 'team'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'text-ink-soft'}`}
            >
              {d.tabs[k]}
            </button>
          ))}
        </div>
        <button type="button" onClick={reset} className="min-h-10 rounded-lg px-3 text-sm font-semibold text-muted underline-offset-4 hover:underline">
          {d.reset}
        </button>
      </div>
      <p className="text-xs text-muted">{isolateNumbers(d.example)}</p>

      {tab === 'person' ? (
        <div className="grid gap-4 @3xl:grid-cols-2">
          <section className="rounded-xl border border-line bg-surface p-3">
            <div className="ak-form-grid">
              <label className="ak-field ak-field--wide">
                <span className="ak-field-l">{d.role}</span>
                <select value={role} onChange={(e) => setRole(e.target.value)} className="ui-input">
                  {roles.map((r) => (
                    <option key={r.ar} value={r.ar}>
                      {pick(r.ar, r.fr)}
                    </option>
                  ))}
                </select>
              </label>
              {mySources.map((s) => (
                <div key={s}>{numInput(pMoney[s], (v) => setPMoney({ ...pMoney, [s]: v }), `${d.personMoney[s]} ${d.quarter}`)}</div>
              ))}
              {myActivity.map((r) => (
                <div key={r.id}>{numInput(pCounts[r.id] ?? '0', (v) => setPCounts({ ...pCounts, [r.id]: v }), fillText(d.countOf, { unit: pick(r.unit_ar, r.unit_fr) }), false)}</div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-gold bg-gold-soft p-3" aria-live="polite">
            <h2 className="text-sm font-semibold text-ink-soft">{d.result}</h2>
            <p className="mt-1 text-3xl font-extrabold text-ink">{dt(person.total)}</p>
            <AmountWords amount={person.total / 1000} locale={locale} />
            <ul className="mt-3 grid gap-2">
              {person.lines.map((l) => {
                const prog = l.rule.source !== 'activity' && l.rule.tiers.length ? tierProgress(l.base, l.rule.rate_bp ?? 0, l.rule.tiers) : null
                const width = prog?.next ? Math.round(((l.base - prog.prevFrom) * 100) / Math.max(1, prog.next.from - prog.prevFrom)) : 100
                return (
                  <li key={l.rule.id} className="rounded-lg bg-surface px-3 py-2 text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0">
                        <bdi className="font-semibold text-ink">{lineLabel(l.rule)}</bdi>
                        <span className="block text-xs text-muted">
                          {l.rule.source === 'activity'
                            ? fillText(d.lineUnit, { n: formatNumber(l.base), amount: dtRound(l.rule.amount_millimes ?? 0) })
                            : l.rule.tiers.length
                              ? fillText(d.lineTiered, { base: dtRound(l.base) })
                              : fillText(d.lineMoney, { rate: pct(l.rule.rate_bp ?? 0), base: dtRound(l.base) })}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-ink">{dt(l.amount)}</span>
                    </div>
                    {prog ? (
                      <>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                          <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, Math.max(0, width))}%` }} />
                        </div>
                        <p className="mt-1 text-xs font-semibold text-ink">
                          {prog.next
                            ? fillText(d.nextTier, { remaining: dtRound(prog.next.remaining), rate: pct(prog.next.rate) })
                            : fillText(d.topTier, { rate: pct(prog.rate) })}
                        </p>
                        <p className="text-xs text-muted">{fillText(d.perThousand, { k: dtRound(1_000_000), amount: dtRound(prog.rate * 100) })}</p>
                      </>
                    ) : null}
                  </li>
                )
              })}
            </ul>
            {hasJar ? <p className="mt-2 text-xs text-ink-soft">{d.plusJar}</p> : null}
          </section>
        </div>
      ) : (
        <div className="grid gap-4">
          <section className="rounded-xl border border-line bg-surface p-3">
            <div className="ak-form-grid">
              {MONEY_SOURCES.map((s) => (
                <div key={s}>{numInput(tMoney[s], (v) => setTMoney({ ...tMoney, [s]: v }), `${d.teamMoney[s]} ${d.quarter}`)}</div>
              ))}
              {roles.map((r) => (
                <div key={r.ar}>{numInput(heads[r.ar] ?? '0', (v) => setHeads({ ...heads, [r.ar]: v }), fillText(d.headsOf, { role: pick(r.ar, r.fr) }), false)}</div>
              ))}
              <div>
                {numInput(others, setOthers, fillText(d.headsOf, { role: d.others }), false)}
                <p className="mt-1 text-xs text-muted">{d.othersHint}</p>
              </div>
            </div>
            {activity.length ? (
              <>
                <h3 className="mt-3 text-sm font-semibold text-ink-soft">{d.teamCounts}</h3>
                <div className="ak-form-grid mt-1">
                  {activity.map((r) => (
                    <div key={r.id}>
                      {numInput(tCounts[r.id] ?? '0', (v) => setTCounts({ ...tCounts, [r.id]: v }), `${fillText(d.countOf, { unit: pick(r.unit_ar, r.unit_fr) })} — ${roleName((r.role_ar ?? '').trim())}`, false)}
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </section>

          <section className="overflow-x-auto rounded-xl border border-line bg-surface" aria-live="polite">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="ui-th">{d.cols.role}</th>
                  <th className="ui-th">{d.cols.heads}</th>
                  <th className="ui-th">{d.cols.total}</th>
                  <th className="ui-th">{d.cols.perPerson}</th>
                </tr>
              </thead>
              <tbody>
                {team.roles.map((r) => (
                  <tr key={r.role}>
                    <td className="ui-td font-semibold">
                      <bdi>{roleName(r.role)}</bdi>
                    </td>
                    <td className="ui-td num">{formatNumber(r.heads)}</td>
                    <td className="ui-td num">{r.heads ? dt(r.total) : <span className="text-muted">{d.nobody}</span>}</td>
                    <td className="ui-td">
                      {r.heads ? (
                        <>
                          <span className="num font-bold">{dt(r.perPerson)}</span>
                          <AmountWords amount={r.perPerson / 1000} locale={locale} />
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="grid gap-4 @3xl:grid-cols-2">
            {hasJar ? (
              <section className="rounded-xl border border-gold bg-gold-soft p-3">
                <h2 className="text-sm font-semibold text-ink-soft">{d.jar}</h2>
                <p className="mt-1 text-2xl font-extrabold text-ink">{dt(team.jar.total)}</p>
                <AmountWords amount={team.jar.total / 1000} locale={locale} />
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                  <div
                    className="h-full rounded-full bg-gold"
                    style={{ width: `${team.jar.goal > 0 ? Math.min(100, Math.round((team.jar.collected * 100) / team.jar.goal)) : 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted">{fillText(d.jarFill, { collected: dtRound(team.jar.collected), goal: dtRound(team.jar.goal) })}</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {team.jar.heads === 0
                    ? d.jarNobody
                    : team.jar.released
                      ? fillText(settings.jar_split === 'days' ? d.jarReleasedDays : d.jarReleased, { n: formatNumber(team.jar.heads), each: dt(team.jar.perPerson) })
                      : fillText(d.jarDeferred, { remaining: dtRound(team.jar.goal - team.jar.collected) })}
                </p>
              </section>
            ) : null}

            <section className={`rounded-xl border p-3 ${team.cost.level === 'over' ? 'border-bad' : team.cost.level === 'near' ? 'border-warn' : 'border-line'} bg-surface`}>
              <h2 className="text-sm font-semibold text-ink-soft">{d.costTitle}</h2>
              <dl className="mt-2 grid gap-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{d.costBonus}</dt>
                  <dd className="num font-bold">{dt(team.cost.bonus)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{fillText(d.costCharges, { rate: pct(settings.charges_bp) })}</dt>
                  <dd className="text-end">
                    <span className="num font-bold">{dt(team.cost.withCharges)}</span>
                    <AmountWords amount={team.cost.withCharges / 1000} locale={locale} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{d.costMargin}</dt>
                  <dd className="num">{dt(team.cost.margin)}</dd>
                </div>
              </dl>
              <p className={`mt-2 text-lg font-extrabold ${team.cost.level === 'over' ? 'text-bad' : team.cost.level === 'near' ? 'text-warn' : 'text-ok'}`}>
                {pct(team.cost.ratioBp)} {d.costRatio}
              </p>
              <p className="text-xs font-semibold text-ink-soft">{fillText(d.levels[team.cost.level], { ceiling: pct(settings.ceiling_bp) })}</p>
            </section>
          </div>
        </div>
      )}
      <p className="text-xs text-muted">{d.notSaved}</p>
    </div>
  )
}
