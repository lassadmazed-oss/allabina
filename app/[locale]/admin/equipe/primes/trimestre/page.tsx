import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Btn, Empty, Field, FormGrid, PageHead, Pill, Section, Sheet, Submit } from '@/components/admin/kit'
import CorrectionsList, { quarterLabel } from '@/components/admin/prime/CorrectionsList'
import { CostCard, JarCard, primeMoney, primeRound, primeSigned } from '@/components/admin/prime/PrimeCards'
import PrimeNotice from '@/components/admin/prime/PrimeNotice'
import QuarterNav from '@/components/admin/prime/QuarterNav'
import { addPrimeLineAction, closePrimeQuarterAction, removePrimeLineAction } from '@/lib/actions/prime'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { dayText } from '@/lib/fariq'
import { fillText, formatNumber, ltr } from '@/lib/format'
import { toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { MONEY_SOURCES, PRIME_COUNTERS, closeBlock, primeRoles, quarterBoard, quarterFromKey, quarterWindow, shiftQuarter, statementTotal, type PrimeRule } from '@/lib/prime'
import { debtsOf, getJarCarryIn, getPendingCorrections, getPrimeBoard, getPrimeLineProjects, getPrimeQuarter, getPrimeStatement } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).qTitle }
}

/**
 * «البريم في الثلاثي» — القطعة 1 (11/12/2026، Saif: «ابدا بالقطعة 1 بالاقتراحات هذي»). من اللي صار فعلاً: الفواتير
 * الخالصة، دفعات الحرفاء، الزيارات، القصص المقبولة والرابورات المأكّدة، على «قواعد البريم» الماشية. تقديري: الكشف
 * والخلاص في القطعة 3. قبل نهار البداية (الإعدادات) الثلاثي «تجربة».
 * القطعة 2 (11/12/2026): «السطور اليدوية» — المدير يزيد وحدات من قاعدة «يدوي» (الدراسات) لموظّف، بالسبب.
 * القطعة 3أ (11/12/2026): «سكّر الثلاثي» يثبّت الأرقام في الكشف (بعد آخر نهار، موش «تجربة»، واللي قبلو مسكّر)؛ بعد
 * التسكير السطور اليدوية تتقفل. الصندوق المرحّل من كشف الثلاثي اللي قبل يتزاد هنا.
 */
export default async function PrimeQuarterPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ q?: string; ok?: string; err?: string; open?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const prevQ = shiftQuarter(quarter, -1)
  // speed (11/12/2026), as «بريمي»: the quarter's reads need no session: they start with the session check (a refused
  // session drops them). The quarter's counter starts as soon as the rules give its window (none: not started, nothing
  // read, as before); the statements and the carry-in at once; the corrections as soon as the rules are there.
  const boardRead = started(getPrimeBoard())
  const windowRead = boardRead.then(({ settings }) => quarterWindow(quarter, settings.starts_on, today))
  const quarterRead = started(windowRead.then((w) => (w ? getPrimeQuarter(w.from, w.to, quarter.key) : null)))
  const statementRead = started(getPrimeStatement(quarter.key))
  const prevRead = started(getJarCarryIn(prevQ.key))
  const prevStRead = started(getPrimeStatement(prevQ.key))
  const pendingRead = started(boardRead.then(({ rules }) => getPendingCorrections(quarter.key, rules)))
  const session = await requireStaff(locale, 'staff.read')
  const canManage = session.permissions.has('staff.manage')
  // the projects of a manual line: by right, once the quarter has a window (as before)
  const projectsRead = started(canManage ? windowRead.then((w) => (w ? getPrimeLineProjects() : [])) : Promise.resolve([]))
  const { rules, settings } = await boardRead

  const team = `/${locale}/admin/equipe`
  const path = `${team}/primes/trimestre`
  const dt = (m: number) => primeMoney(m, locale)
  const dtRound = (m: number) => primeRound(m, locale)
  const roles = primeRoles(rules)
  const roleName = (ar: string | null) => (ar ? (locale === 'fr' && roles.find((r) => r.ar === ar)?.fr) || ar : null)
  const win = quarterWindow(quarter, settings.starts_on, today)

  const head = (
    <>
      <PageHead
        back={{ href: `${team}/primes`, label: d.title }}
        title={d.qTitle}
        sub={d.qSub}
        action={
          <Btn href={`${team}/primes/simulateur`} kind="line" ai="calculator">
            {d.simulator}
          </Btn>
        }
      />
      <QuarterNav quarter={quarter} today={today} path={path} locale={locale} d={d} running={win?.running ? fillText(d.runningTo, { d: dayText(today) }) : null} />
    </>
  )
  if (!win) {
    return (
      <>
        {head}
        <Empty ai="stopwatch" title={d.notStarted} />
      </>
    )
  }

  const [quarterData, projects, statement, prev, prevSt, pendingAll] = await Promise.all([quarterRead, projectsRead, statementRead, prevRead, prevStRead, pendingRead])
  // the same window as `win` (same rules, same day): never null here
  const data = quarterData!
  const closed = !!statement
  // القطعة 3ب: التصحيحات اللي تستنّى (كي الثلاثي مازال ما تسكّرش) والباقي المرحّل من الكشف اللي قبل
  const pending = closed ? [] : pendingAll
  const debts = closed ? new Map<string, number>() : debtsOf(prevSt)
  const jarCorrection = pending.filter((c) => !c.staffId).reduce((s, c) => s + c.amount, 0)
  const board = quarterBoard(rules, settings, { people: data.people, totals: data.totals, jarCarryIn: prev.carry, jarCorrection })
  const block = closed ? null : closeBlock(quarter, settings.starts_on, today, prev.state)
  const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const kashf = `${team}/primes/kashf?q=${quarter.key}`
  const canAddLines = canManage && !closed
  const manualRules = rules.filter((r) => r.active && r.source === 'activity' && r.counter === 'manual')
  const ruleById = new Map(rules.map((r) => [r.id, r]))
  const unitOf = (r: PrimeRule | undefined) => (r ? (locale === 'fr' && r.unit_fr) || r.unit_ar || '—' : '—')
  const refusedLine = sp.open === 'new-line' && !!sp.err
  const refusedClose = sp.open === 'close' && !!sp.err
  const rows = [...board.rows].sort((a, b) => b.grand - a.grand || a.person.name.localeCompare(b.person.name))
  const noRole = rows.filter((r) => !r.person.role)
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0)
  const collected = MONEY_SOURCES.reduce((s, k) => s + data.totals[k], 0)
  const sep = locale === 'fr' ? ', ' : '، '
  // المجموع نهار التسكير: البريم والصندوق، والتصحيحات والباقي المرحّل (كلّ واحد ما يهبطش تحت الصفر)، والغايبين بتصحيحاتهم
  const corrFor = (staffId: string) => pending.filter((c) => c.staffId === staffId).map((c) => c.amount)
  const inBoard = new Set(rows.map((r) => r.person.id))
  const awayIds = [...new Set(pending.filter((c) => c.staffId && !inBoard.has(c.staffId)).map((c) => c.staffId as string))]
  const closeTotal =
    rows.reduce((s, r) => s + statementTotal(r.total, r.jarShare, [...corrFor(r.person.id), debts.get(r.person.id) ?? 0]), 0) +
    awayIds.reduce((s, id) => s + statementTotal(0, 0, corrFor(id)), 0)
  const closeCount = rows.length + awayIds.length

  const moneyCell = (m: Partial<Record<(typeof MONEY_SOURCES)[number], number>>) => {
    const parts = MONEY_SOURCES.filter((k) => (m[k] ?? 0) > 0)
    if (!parts.length) return <span className="text-muted">—</span>
    return parts.map((k) => (
      <span key={k} className="block whitespace-nowrap">
        <span className="text-xs text-muted">{d.sourceShort[k]}</span> <span className="num">{dtRound(m[k] ?? 0)}</span>
      </span>
    ))
  }
  const activityCell = (c: Partial<Record<(typeof PRIME_COUNTERS)[number], number>>, manual: Partial<Record<string, number>> = {}) => {
    const parts = PRIME_COUNTERS.filter((k) => (c[k] ?? 0) > 0)
    const hand = Object.entries(manual).filter(([, n]) => (n ?? 0) > 0)
    if (!parts.length && !hand.length) return <span className="text-muted">—</span>
    return (
      <>
        {parts.map((k) => (
          <span key={k} className="block whitespace-nowrap">
            {fillText(d.units[k], { n: formatNumber(c[k] ?? 0) })}
          </span>
        ))}
        {hand.map(([id, n]) => (
          <span key={id} className="block whitespace-nowrap">
            {fillText(d.lineUnits, { n: formatNumber(n ?? 0), unit: unitOf(ruleById.get(id)) })}
          </span>
        ))}
      </>
    )
  }

  return (
    <>
      {head}
      {!refusedLine && !refusedClose ? <PrimeNotice ok={sp.ok} err={sp.err} d={d} /> : null}
      {closed ? (
        <div className="ak-notice mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>
            <Pill tone={statement.status === 'approved' ? 'ok' : 'warn'}>{d.status[statement.status]}</Pill> {d.closedNote}
          </p>
          <Btn href={kashf} kind="line" size="sm" ai="roadmap">
            {d.kOpen}
          </Btn>
        </div>
      ) : canManage && !win.trial ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
          <p className="text-ink-soft">
            {block === 'running'
              ? fillText(d.closeBlocked.running, { date: dayText(dayAfter(quarter.to)) })
              : block === 'previous' || block === 'previous_review'
                ? fillText(d.closeBlocked[block], { q: fillText(d.quarterName[prevQ.q], { y: prevQ.year }) })
                : d.closeHint}
          </p>
          {block === null ? (
            <Btn sheet="close" kind="gold" size="sm" ai="key">
              {d.closeBtn}
            </Btn>
          ) : block === 'previous' ? (
            <Btn href={`${path}?q=${prevQ.key}`} kind="line" size="sm">
              {fillText(d.quarterName[prevQ.q], { y: prevQ.year })}
            </Btn>
          ) : block === 'previous_review' ? (
            <Btn href={`${team}/primes/kashf?q=${prevQ.key}`} kind="line" size="sm" ai="roadmap">
              {fillText(d.quarterName[prevQ.q], { y: prevQ.year })}
            </Btn>
          ) : null}
        </div>
      ) : null}
      {win.trial ? (
        <p className="ak-notice mb-3">{fillText(d.trialBanner, { date: dayText(settings.starts_on) })}</p>
      ) : win.from > quarter.from ? (
        <p className="ak-notice mb-3">{fillText(d.partialBanner, { date: dayText(win.from) })}</p>
      ) : null}

      <Section id="collected" title={d.collected}>
        <ul className="grid gap-2 @xl:grid-cols-2 @3xl:grid-cols-4">
          {MONEY_SOURCES.map((k) => (
            <li key={k} className="rounded-xl border border-line bg-surface px-3 py-2">
              <span className="block text-xs text-muted">{d.sourceShort[k]}</span>
              <span className="text-lg font-bold text-ink">{dt(data.totals[k])}</span>
            </li>
          ))}
          <li className="rounded-xl border border-gold bg-gold-soft px-3 py-2">
            <span className="block text-xs text-ink-soft">{d.qTotal}</span>
            <span className="text-lg font-extrabold text-ink">{dt(collected)}</span>
            <AmountWords amount={collected / 1000} locale={locale} />
          </li>
        </ul>
      </Section>

      <Section id="people" title={fillText(d.quarterName[quarter.q], { y: quarter.year })}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{d.noTeam}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr>
                  <th className="ui-th">{d.qCols.person}</th>
                  <th className="ui-th">{d.qCols.money}</th>
                  <th className="ui-th">{d.qCols.activity}</th>
                  <th className="ui-th text-end">{d.qCols.bonus}</th>
                  <th className="ui-th text-end">{d.qCols.jar}</th>
                  <th className="ui-th text-end">{d.qCols.total}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.person.id} id={`person-${r.person.id}`}>
                    <td className="ui-td">
                      <Link href={`${team}/${r.person.id}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                        <bdi>{r.person.name}</bdi>
                      </Link>
                      <span className="block text-xs text-muted">
                        {r.person.role ? <bdi>{roleName(r.person.role)}</bdi> : <span className="text-warn">{d.noRole}</span>}
                        {' · '}
                        {fillText(d.daysOf, { n: formatNumber(r.person.days) })}
                      </span>
                    </td>
                    <td className="ui-td">{moneyCell(r.person.money)}</td>
                    <td className="ui-td">{activityCell(r.person.counts, r.person.manual)}</td>
                    <td className="ui-td num text-end">{dt(r.total)}</td>
                    <td className="ui-td num text-end">{board.jar.released ? dt(r.jarShare) : <span className="text-muted">—</span>}</td>
                    <td className="ui-td text-end">
                      <span className="num font-bold text-ink">{dt(r.grand)}</span>
                      <AmountWords amount={r.grand / 1000} locale={locale} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th className="ui-th" colSpan={3}>
                    {d.qTotal}
                  </th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.total))}</th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.jarShare))}</th>
                  <th className="ui-th num text-end">{dt(sum((r) => r.grand))}</th>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {noRole.length ? (
          <div className="ak-notice mt-3 text-sm">
            <p>{fillText(d.noRoleWarn, { n: formatNumber(noRole.length) })}</p>
            <p className="mt-1 font-semibold">
              {noRole.map((r, i) => (
                <span key={r.person.id}>
                  {i ? sep : ''}
                  <bdi>{r.person.name}</bdi>
                </span>
              ))}
            </p>
            {canManage ? (
              <p className="mt-2">
                <Btn href={`${team}/fonctions`} kind="line" size="sm">
                  {d.fixPositions}
                </Btn>
              </p>
            ) : null}
          </div>
        ) : null}
        {data.withoutFile.length ? (
          <div className="ak-notice mt-3 text-sm">
            <p>{d.withoutFileWarn}</p>
            <p className="mt-1 font-semibold">
              {data.withoutFile.map((u, i) => (
                <span key={u.id}>
                  {i ? sep : ''}
                  <bdi>{u.name}</bdi>
                </span>
              ))}
            </p>
          </div>
        ) : null}
      </Section>

      {pending.length || debts.size ? (
        <Section id="corrections" title={d.corrTitle}>
          <p className="mb-3 text-sm text-ink-soft">{d.corrHint}</p>
          <CorrectionsList
            items={[
              ...pending.map((c) => ({ key: `${c.originStatementId}:${c.kind}:${c.itemId}:${c.staffId ?? 'jar'}`, who: c.staffId ? (c.staffName ?? '—') : null, ...c })),
            ]}
            locale={locale}
            d={d}
          />
          {debts.size ? (
            <ul className="mt-2 grid gap-2">
              {[...debts].map(([staffId, debt]) => (
                <li key={staffId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                  <span>
                    <b className="block text-ink">{prevSt?.rows.find((r) => r.staffId === staffId)?.name ?? '—'}</b>
                    <span className="block text-ink-soft">
                      {fillText(d.debtLine, { q: quarterLabel(prevQ.key, d) })} · {d.debtHint}
                    </span>
                  </span>
                  <span className="num font-bold text-bad">{primeSigned(debt, locale)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>
      ) : null}

      <Section
        id="prime-lines"
        title={d.linesTitle}
        action={
          canAddLines && manualRules.length && rows.length ? (
            <Btn sheet="new-line" kind="gold" size="sm" ai="coins">
              {d.addLine}
            </Btn>
          ) : undefined
        }
      >
        <p className="mb-3 text-sm text-ink-soft">{d.linesHint}</p>
        {canManage && !manualRules.length ? <p className="ak-notice mb-3 text-sm">{d.noManualRules}</p> : null}
        {data.lines.length === 0 ? (
          <p className="text-sm text-muted">{d.linesEmpty}</p>
        ) : (
          <ul className="grid gap-2">
            {data.lines.map((l) => {
              const rule = ruleById.get(l.ruleId)
              return (
                <li key={l.id} id={`line-${l.id}`} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      <bdi>{l.staffName}</bdi>
                      {' · '}
                      {fillText(d.lineUnits, { n: formatNumber(l.quantity), unit: unitOf(rule) })}
                      {rule?.amount_millimes ? <span className="num ms-2 text-ink-soft">{dt(l.quantity * rule.amount_millimes)}</span> : null}
                    </p>
                    <p className="text-sm text-ink-soft">{locale === 'fr' ? `«\u202F${l.note}\u202F»` : `«${l.note}»`}</p>
                    <p className="text-xs text-muted">
                      {l.project ? (
                        <>
                          <Link href={`/${locale}/admin/projets/${l.project.id}`} className="underline-offset-4 hover:underline">
                            {ltr(l.project.ref)} <bdi>{l.project.name}</bdi>
                          </Link>
                          {' · '}
                        </>
                      ) : null}
                      {fillText(d.lineBy, { name: l.createdBy ?? '—', date: dayText(l.createdAt.slice(0, 10)) })}
                    </p>
                  </div>
                  {canAddLines ? (
                    <form action={removePrimeLineAction} className="shrink-0">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={l.id} />
                      <input type="hidden" name="quarter" value={quarter.key} />
                      <Submit kind="quiet" size="sm" pending={d.saving}>
                        {d.lineRemove}
                      </Submit>
                    </form>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <div className="grid gap-4 @3xl:grid-cols-2">
        <JarCard
          total={board.jar.total}
          collected={board.jar.collected}
          goal={board.jar.goal}
          locale={locale}
          d={d}
          message={
            board.jar.heads === 0
              ? d.jarNobody
              : board.jar.released
                ? fillText(settings.jar_split === 'days' ? d.jarReleasedDays : d.jarReleased, {
                    n: formatNumber(board.jar.heads),
                    each: dt(Math.round(board.jar.total / board.jar.heads)),
                  })
                : fillText(d.jarDeferred, { remaining: dtRound(board.jar.goal - board.jar.collected) })
          }
        />
        <CostCard cost={board.cost} settings={settings} locale={locale} d={d} />
      </div>
      {board.jar.carryIn > 0 ? <p className="mt-2 text-xs text-muted">{fillText(d.carryInNote, { jar: dt(board.jar.carryIn) })}</p> : null}
      {board.jar.correction !== 0 ? <p className="mt-1 text-xs text-muted">{fillText(d.jarCorrectionNote, { jar: primeSigned(board.jar.correction, locale) })}</p> : null}

      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
        <Pill tone="info">{d.mineEstimate}</Pill>
        {d.estimateNote}
      </p>

      {canManage && !closed && block === null ? (
        <Sheet
          id="close"
          title={d.closeTitle}
          kicker={fillText(d.quarterName[quarter.q], { y: quarter.year })}
          closeLabel={d.close}
          defaultOpen={refusedClose}
          closeHref={`${path}?q=${quarter.key}`}
          notice={refusedClose ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="close-form" kind="gold" pending={d.saving}>
              {d.closeConfirm}
            </Submit>
          }
        >
          <p className="text-base font-bold text-ink">{fillText(d.closeSummary, { n: formatNumber(closeCount), total: dt(closeTotal) })}</p>
          <AmountWords amount={closeTotal / 1000} locale={locale} />
          {pending.length ? <p className="mt-2 text-sm text-ink-soft">{fillText(d.closeCorrections, { n: pending.length })}</p> : null}
          {board.jar.total > 0 ? (
            <p className="mt-2 text-sm text-ink-soft">{board.jar.released ? d.closeJarReleased : fillText(d.closeJarCarry, { jar: dt(board.jar.total) })}</p>
          ) : null}
          <p className="mt-3 text-sm text-ink-soft">{d.closeHint}</p>
          <form id="close-form" action={closePrimeQuarterAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="quarter" value={quarter.key} />
          </form>
        </Sheet>
      ) : null}

      {canAddLines && manualRules.length && rows.length ? (
        <Sheet
          id="new-line"
          title={d.newLine}
          kicker={fillText(d.quarterName[quarter.q], { y: quarter.year })}
          closeLabel={d.close}
          size="wide"
          defaultOpen={refusedLine}
          closeHref={`${path}?q=${quarter.key}`}
          notice={refusedLine ? <PrimeNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="new-line-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <form id="new-line-form" action={addPrimeLineAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="quarter" value={quarter.key} />
            <FormGrid>
              <Field label={d.linePerson} hint={d.linePersonHint} required={d.required}>
                <select name="staff_id" required defaultValue="" className="ui-input">
                  <option value="" disabled>
                    —
                  </option>
                  {[...rows]
                    .sort((a, b) => a.person.name.localeCompare(b.person.name))
                    .map((r) => (
                      <option key={r.person.id} value={r.person.id}>
                        {r.person.name}
                        {r.person.role ? ` — ${roleName(r.person.role)}` : ` — ${d.noRole}`}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={d.lineRule} hint={d.lineRuleHint} required={d.required}>
                <select name="rule_id" required defaultValue={manualRules.length === 1 ? manualRules[0].id : ''} className="ui-input">
                  {manualRules.length > 1 ? (
                    <option value="" disabled>
                      —
                    </option>
                  ) : null}
                  {manualRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {unitOf(r)} — {roleName(r.role_ar)} ({primeMoney(r.amount_millimes ?? 0, locale)})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.lineQuantity} required={d.required}>
                <input name="quantity" type="number" min={1} max={999} step={1} required defaultValue={1} dir="ltr" className="ui-input" />
              </Field>
              <Field label={d.lineProject} optional={d.optional}>
                <select name="project_id" defaultValue="" className="ui-input">
                  <option value="">—</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.ref} — {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={d.lineNote} hint={d.lineNoteHint} required={d.required} wide>
                <input name="note" required minLength={2} maxLength={300} dir="auto" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      ) : null}
    </>
  )
}
