import AmountWords from '@/components/AmountWords'
import { Btn, Empty, PageHead, Pill } from '@/components/admin/kit'
import CorrectionsList, { correctionWhat, quarterLabel } from '@/components/admin/prime/CorrectionsList'
import { JarCard, PrimeLinesCard, primeMoney, primeRound, primeSigned } from '@/components/admin/prime/PrimeCards'
import QuarterNav from '@/components/admin/prime/QuarterNav'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { dayText } from '@/lib/fariq'
import { getStaffFileIdOfUser } from '@/lib/fariq-queries'
import { fillText, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { isPayMethod, primeRoles, quarterBoard, quarterFromKey, quarterWindow, shiftQuarter, statementLeftover, statementParts, statementTotal } from '@/lib/prime'
import { debtsOf, getJarCarryIn, getPendingCorrections, getPrimeBoard, getPrimeQuarter, getPrimeStatement } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).mineTitle }
}

/**
 * «بريمي» — القطعة 1 (11/12/2026): كلّ موظّف يشوف بريمو في الثلاثي (تقديري)، من وين، و«باقيلك … وتولّي …» للشريحة
 * الجاية، ونصيبو من صندوق الفريق. يشوف أرقامو هو برك: الحساب يدور على الفريق (الصندوق بأيّام الخدمة) والصفحة تورّي
 * سطرو.
 * القطعة 3أ (11/12/2026): كي الثلاثي يتسكّر، «الكشف» فوق: المبلغ النهائي، الزيادات والخصومات بسبابها، والحالة
 * (تحت المراجعة، تقبل، تخلّص).
 */
export default async function MyPrimePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const t = getDict(locale)
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const prevKey = shiftQuarter(quarter, -1).key
  // speed (11/12/2026): the quarter's reads need no session (the rules, the counter, the statements: the page keeps only
  // the viewer's own line, after the check), so they start with the session check, each as soon as what it needs is
  // there; a refused session drops them. Only the viewer's file waits for the session. Same reads as before.
  const boardRead = started(getPrimeBoard())
  const quarterRead = started(
    boardRead.then(({ settings }) => {
      const w = quarterWindow(quarter, settings.starts_on, today)
      // this page never shows the people without a staff file: their names are not read (one wave less)
      return w ? getPrimeQuarter(w.from, w.to, quarter.key, { withoutFile: false }) : null
    }),
  )
  const statementRead = started(getPrimeStatement(quarter.key))
  const prevRead = started(getJarCarryIn(prevKey))
  const prevStRead = started(getPrimeStatement(prevKey))
  const pendingRead = started(boardRead.then(({ rules }) => getPendingCorrections(quarter.key, rules)))
  const session = await requireStaff(locale)
  const back = { href: `/${locale}/admin/compte`, label: t.account.title }
  const path = `/${locale}/admin/compte/prime`

  const [fileId, { rules, settings }] = await Promise.all([getStaffFileIdOfUser(session.userId), boardRead])
  const win = quarterWindow(quarter, settings.starts_on, today)
  const head = (
    <>
      <PageHead back={back} title={d.mineTitle} sub={d.mineSub} />
      {fileId ? (
        <QuarterNav quarter={quarter} today={today} path={path} locale={locale} d={d} running={win?.running ? fillText(d.runningTo, { d: dayText(today) }) : null} />
      ) : null}
    </>
  )
  if (!fileId) {
    return (
      <>
        {head}
        <Empty ai="coins" title={d.mineNoFile} />
      </>
    )
  }
  if (!win) {
    return (
      <>
        {head}
        <Empty ai="stopwatch" title={d.notStarted} />
      </>
    )
  }

  const [quarterData, statement, prev, prevSt, pendingAll] = await Promise.all([quarterRead, statementRead, prevRead, prevStRead, pendingRead])
  // the same window as `win` (same settings, same day): never null here
  const data = quarterData!
  // القطعة 3ب: كي الثلاثي مازال ما تسكّرش — تصحيحاتي اللي تستنّى، والباقي المرحّل من الكشف اللي قبل
  const jarCorrection = statement ? 0 : pendingAll.filter((c) => !c.staffId).reduce((s, c) => s + c.amount, 0)
  const board = quarterBoard(rules, settings, { people: data.people, totals: data.totals, jarCarryIn: prev.carry, jarCorrection })
  const mine = board.rows.find((r) => r.person.id === fileId)
  const stRow = statement?.rows.find((r) => r.staffId === fileId) ?? null
  const myPending = statement ? [] : pendingAll.filter((c) => c.staffId === fileId)
  const myDebt = statement ? 0 : (debtsOf(prevSt).get(fileId) ?? 0)
  if (!mine && !stRow && !myPending.length && !myDebt) {
    return (
      <>
        {head}
        <Empty ai="coins" title={d.mineOut} />
      </>
    )
  }

  const dt = (m: number) => primeMoney(m, locale)
  const roles = primeRoles(rules)
  const roleName = mine?.person.role ? (locale === 'fr' && roles.find((r) => r.ar === mine.person.role)?.fr) || mine.person.role : null
  const stTotal = stRow ? statementTotal(stRow.prime, stRow.jar, statementParts(stRow)) : 0
  const stLeft = stRow ? statementLeftover(stRow.prime, stRow.jar, statementParts(stRow)) : 0
  const prevName = quarterLabel(prevKey, d)
  const signed = (m: number) => primeSigned(m, locale)
  // السطور اليدوية متاعي برك (الدراسات…)، بالسبب
  const myLines = data.lines.filter((l) => l.staffId === fileId)
  const ruleById = new Map(rules.map((r) => [r.id, r]))

  return (
    <>
      {head}
      {win.trial ? (
        <p className="ak-notice mb-3">{fillText(d.trialBanner, { date: dayText(settings.starts_on) })}</p>
      ) : win.from > quarter.from ? (
        <p className="ak-notice mb-3">{fillText(d.partialBanner, { date: dayText(win.from) })}</p>
      ) : null}
      {mine && !mine.person.role && !stRow ? <p className="ak-notice mb-3">{d.mineNoRole}</p> : null}

      <div className="grid max-w-3xl gap-4">
        {statement && stRow ? (
          <section id="my-statement" className="rounded-xl border border-gold bg-gold-soft p-3">
            <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-soft">
              {d.mineStatement}
              <Pill tone={stRow.paid ? 'ok' : statement.status === 'approved' ? 'info' : 'warn'}>
                {stRow.paid
                  ? fillText(d.paidOn, { date: dayText(stRow.paid.on), method: isPayMethod(stRow.paid.method) ? d.methods[stRow.paid.method] : stRow.paid.method })
                  : d.status[statement.status]}
              </Pill>
            </h2>
            <p className="mt-2 text-xs text-muted">{d.mineFinal}</p>
            <p className="text-2xl font-extrabold text-ink">{dt(stRow.paid?.amount ?? stTotal)}</p>
            <AmountWords amount={(stRow.paid?.amount ?? stTotal) / 1000} locale={locale} />
            <dl className="mt-3 grid gap-1 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{d.kCols.prime}</dt>
                <dd className="num">{dt(stRow.prime)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{d.kCols.jar}</dt>
                <dd className="num">{statement.jarReleased ? dt(stRow.jar) : '—'}</dd>
              </div>
            </dl>
            {stRow.adjustments.length || stRow.corrections.length || stRow.debtIn ? (
              <>
                <h3 className="mt-3 text-sm font-semibold text-ink-soft">{d.mineAdjust}</h3>
                <ul className="mt-1 grid gap-1 text-sm">
                  {stRow.adjustments.map((a) => (
                    <li key={a.id} className="flex justify-between gap-3">
                      <span className="text-ink-soft">{locale === 'fr' ? `«\u202F${a.note}\u202F»` : `«${a.note}»`}</span>
                      <span className={`num shrink-0 font-semibold ${a.amount < 0 ? 'text-bad' : 'text-ok'}`}>{signed(a.amount)}</span>
                    </li>
                  ))}
                  {stRow.corrections.map((c) => (
                    <li key={c.id} className="flex justify-between gap-3">
                      <span className="text-ink-soft">{correctionWhat(c, d)}</span>
                      <span className={`num shrink-0 font-semibold ${c.amount < 0 ? 'text-bad' : 'text-ok'}`}>{signed(c.amount)}</span>
                    </li>
                  ))}
                  {stRow.debtIn ? (
                    <li className="flex justify-between gap-3">
                      <span className="text-ink-soft">{fillText(d.debtLine, { q: prevName })}</span>
                      <span className="num shrink-0 font-semibold text-bad">{signed(stRow.debtIn)}</span>
                    </li>
                  ) : null}
                </ul>
              </>
            ) : null}
            {stLeft < 0 && !stRow.away ? <p className="mt-2 text-xs text-warn">{fillText(d.leftoverNote, { amount: signed(stLeft) })}</p> : null}
            {!stRow.paid ? <p className="mt-3 text-xs text-ink-soft">{statement.status === 'approved' ? d.mineApproved : d.mineReview}</p> : null}
            <p className="mt-1 text-xs text-muted">{d.floorNote}</p>
            <p className="mt-3">
              <Btn href={`/${locale}/admin/equipe/primes/kashf/waraqa?q=${quarter.key}&row=${stRow.id}`} kind="line" size="sm">
                {d.slipBtn}
              </Btn>
            </p>
          </section>
        ) : statement ? (
          <p className="ak-notice text-sm">{d.mineNotInStatement}</p>
        ) : null}

        {myPending.length || myDebt ? (
          <section id="corrections" className="rounded-xl border border-line bg-surface p-3">
            <h2 className="text-sm font-semibold text-ink-soft">{d.corrTitle}</h2>
            <p className="mb-2 mt-1 text-xs text-muted">{d.corrMineHint}</p>
            <CorrectionsList
              items={myPending.map((c) => ({ key: `${c.originStatementId}:${c.kind}:${c.itemId}`, who: null, ...c }))}
              locale={locale}
              d={d}
              showWho={false}
            />
            {myDebt ? (
              <p className="mt-2 flex flex-wrap items-baseline justify-between gap-3 rounded-xl border border-line px-3 py-2 text-sm">
                <span className="text-ink-soft">{fillText(d.debtLine, { q: prevName })}</span>
                <span className="num font-bold text-bad">{signed(myDebt)}</span>
              </p>
            ) : null}
          </section>
        ) : null}

        {mine?.person.role && !statement ? (
          <PrimeLinesCard
            id="my-prime"
            title={d.mineTotal}
            badge={
              <>
                <bdi className="font-normal text-muted">{roleName}</bdi>
                <Pill tone="info">{d.mineEstimate}</Pill>
              </>
            }
            total={mine.total}
            lines={mine.lines}
            locale={locale}
            d={d}
            footer={mine.lines.every((l) => l.amount === 0) ? <p className="mt-2 text-sm text-ink-soft">{d.mineNothing}</p> : null}
          />
        ) : null}

        {myLines.length ? (
          <section id="prime-lines" className="rounded-xl border border-line bg-surface p-3">
            <h2 className="text-sm font-semibold text-ink-soft">{d.mineLines}</h2>
            <ul className="mt-2 grid gap-2">
              {myLines.map((l) => {
                const rule = ruleById.get(l.ruleId)
                const unit = rule ? (locale === 'fr' && rule.unit_fr) || rule.unit_ar || '—' : '—'
                return (
                  <li key={l.id} className="border-t border-line pt-2 first:border-t-0 first:pt-0">
                    <p className="font-semibold text-ink">
                      {fillText(d.lineUnits, { n: formatNumber(l.quantity), unit })}
                      {rule?.amount_millimes ? <span className="num ms-2 text-ink-soft">{dt(l.quantity * rule.amount_millimes)}</span> : null}
                    </p>
                    <p className="text-sm text-ink-soft">{locale === 'fr' ? `«\u202F${l.note}\u202F»` : `«${l.note}»`}</p>
                    <p className="text-xs text-muted">
                      {l.project ? (
                        <>
                          {ltr(l.project.ref)} <bdi>{l.project.name}</bdi>
                          {' · '}
                        </>
                      ) : null}
                      {fillText(d.lineBy, { name: l.createdBy ?? '—', date: dayText(l.createdAt.slice(0, 10)) })}
                    </p>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}

        {mine && !statement && rules.some((r) => r.active && r.to_jar) ? (
          <JarCard
            total={board.jar.total}
            collected={board.jar.collected}
            goal={board.jar.goal}
            locale={locale}
            d={d}
            message={
              board.jar.released ? (
                <>
                  {d.mineJarShare}: <span className="num">{dt(mine.jarShare)}</span>
                </>
              ) : (
                <>
                  {d.mineJarWait} {fillText(d.jarDeferred, { remaining: primeRound(board.jar.goal - board.jar.collected, locale) })}
                </>
              )
            }
          />
        ) : null}

        {mine && !statement ? (
          <section className="rounded-xl border border-line bg-surface p-3">
            <h2 className="text-sm font-semibold text-ink-soft">{d.mineGrand}</h2>
            <p className="mt-1 text-2xl font-extrabold text-ink">{dt(mine.grand)}</p>
            <AmountWords amount={mine.grand / 1000} locale={locale} />
            <p className="mt-2 text-xs text-muted">{d.estimateNote}</p>
          </section>
        ) : null}
      </div>
    </>
  )
}
