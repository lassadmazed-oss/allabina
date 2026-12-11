import AmountWords from '@/components/AmountWords'
import { Empty, PageHead, Pill } from '@/components/admin/kit'
import { JarCard, PrimeLinesCard, primeMoney, primeRound } from '@/components/admin/prime/PrimeCards'
import QuarterNav from '@/components/admin/prime/QuarterNav'
import { requireStaff } from '@/lib/auth'
import { dayText } from '@/lib/fariq'
import { getStaffFileIdOfUser } from '@/lib/fariq-queries'
import { fillText, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { primeRoles, quarterBoard, quarterFromKey, quarterWindow } from '@/lib/prime'
import { getPrimeBoard, getPrimeQuarter } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).mineTitle }
}

/**
 * «بريمي» — القطعة 1 (11/12/2026): كلّ موظّف يشوف بريمو في الثلاثي (تقديري)، من وين، و«باقيلك … وتولّي …» للشريحة
 * الجاية، ونصيبو من صندوق الفريق. يشوف أرقامو هو برك: الحساب يدور على الفريق (الصندوق بأيّام الخدمة) والصفحة تورّي
 * سطرو.
 */
export default async function MyPrimePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const back = { href: `/${locale}/admin/compte`, label: t.account.title }
  const path = `/${locale}/admin/compte/prime`

  const [fileId, { rules, settings }] = await Promise.all([getStaffFileIdOfUser(session.userId), getPrimeBoard()])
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

  const data = await getPrimeQuarter(win.from, win.to, quarter.key)
  const board = quarterBoard(rules, settings, { people: data.people, totals: data.totals })
  const mine = board.rows.find((r) => r.person.id === fileId)
  if (!mine) {
    return (
      <>
        {head}
        <Empty ai="coins" title={d.mineOut} />
      </>
    )
  }

  const dt = (m: number) => primeMoney(m, locale)
  const roles = primeRoles(rules)
  const roleName = mine.person.role ? (locale === 'fr' && roles.find((r) => r.ar === mine.person.role)?.fr) || mine.person.role : null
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
      {!mine.person.role ? <p className="ak-notice mb-3">{d.mineNoRole}</p> : null}

      <div className="grid max-w-3xl gap-4">
        {mine.person.role ? (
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

        {rules.some((r) => r.active && r.to_jar) ? (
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

        <section className="rounded-xl border border-line bg-surface p-3">
          <h2 className="text-sm font-semibold text-ink-soft">{d.mineGrand}</h2>
          <p className="mt-1 text-2xl font-extrabold text-ink">{dt(mine.grand)}</p>
          <AmountWords amount={mine.grand / 1000} locale={locale} />
          <p className="mt-2 text-xs text-muted">{d.estimateNote}</p>
        </section>
      </div>
    </>
  )
}
