import { notFound, redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import PrintButton from '@/components/PrintButton'
import { PageHead, btn } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { correctionWhat, quarterLabel } from '@/components/admin/prime/CorrectionsList'
import { primeMoney, primeSigned } from '@/components/admin/prime/PrimeCards'
import { PrimeDocHead, SignBox } from '@/components/admin/prime/PrimePrint'
import { requireStaff } from '@/lib/auth'
import { sellerOf } from '@/lib/company'
import { dayText } from '@/lib/fariq'
import { fillText, formatNumber } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { getPackSettings } from '@/lib/partner-queries'
import { isPayMethod, primeRoles, quarterFromKey, shiftQuarter, statementLeftover, statementParts, statementTotal } from '@/lib/prime'
import { getPrimeBoard, getPrimeStatement, type StatementRow } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).printTitle }
}

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'

/**
 * «اطبع الكشف» — البريم، القطعة 3ب (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): الكشف كامل على ورقة A4 للمالية:
 * كلّ موظّف بالبريم والصندوق والزيادات/الخصومات والتصحيحات والمبلغ النهائي والخلاص، المجموع بالحروف، شكون سكّر
 * وشكون قبل، ومربّعين إمضاء (المدير العامّ والمالية). نفس الحقوق متاع صفحة الكشف (الفريق ولّا الخلاص).
 */
export default async function PrimeStatementPrintPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  if (!session.permissions.has('staff.read') && !session.permissions.has('expenses.pay')) redirect(`/${locale}/interdit`)
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  const [st, { rules }, settings] = await Promise.all([getPrimeStatement(quarter.key), getPrimeBoard(), getPackSettings()])
  if (!st) notFound()

  const seller = sellerOf(settings, locale)
  const dt = (m: number) => primeMoney(m, locale)
  const signed = (m: number) => primeSigned(m, locale)
  const roles = primeRoles(rules)
  const roleName = (ar: string | null) => (ar ? (locale === 'fr' && roles.find((r) => r.ar === ar)?.fr) || ar : null)
  const qName = quarterLabel(quarter.key, d)
  const prevName = quarterLabel(shiftQuarter(quarter, -1).key, d)
  const totalOf = (r: StatementRow) => statementTotal(r.prime, r.jar, statementParts(r))
  const partsOf = (r: StatementRow) => statementParts(r).reduce((s, a) => s + a, 0)
  const rows = [...st.rows].sort((a, b) => totalOf(b) - totalOf(a) || a.name.localeCompare(b.name))
  const sum = (f: (r: StatementRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  const grand = sum(totalOf)
  const jarShared = Math.max(0, st.jarOwn + st.jarCarryIn + st.jarCorrection)
  const kashf = `/${locale}/admin/equipe/primes/kashf?q=${quarter.key}`

  return (
    <>
      <div className="no-print">
        <PageHead back={{ href: kashf, label: d.kTitle }} title={d.printBtn} sub={qName} action={<PrintButton label={t.estimates.printAction} className={btn('gold', 'sm')} />} />
      </div>
      <Fit className="aa-doc" label={d.printTitle}>
        <article id="prime-statement-doc" className="print-doc mx-auto max-w-4xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-8">
          <PrimeDocHead
            brand={t.brand}
            company={seller.name}
            address={seller.address}
            title={d.printTitle}
            quarter={qName}
            extra={
              <>
                <p className="text-xs font-semibold">{d.status[st.status]}</p>
                <p className="text-xs text-muted">{fillText(d.printedOn, { d: dayText(today) })}</p>
              </>
            }
          />

          <table className="mt-4 w-full border-collapse">
            <thead>
              <tr>
                <th className={`${cell} text-start text-xs text-muted`}>{d.kCols.person}</th>
                <th className={`${cell} text-end text-xs text-muted`}>{d.kCols.prime}</th>
                <th className={`${cell} text-end text-xs text-muted`}>{d.kCols.jar}</th>
                <th className={`${cell} text-start text-xs text-muted`}>{d.kCols.adjust}</th>
                <th className={`${cell} text-end text-xs text-muted`}>{d.kCols.total}</th>
                <th className={`${cell} text-start text-xs text-muted`}>{d.kCols.paid}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="avoid-break">
                  <td className={cell}>
                    <b>{r.name}</b>
                    <span className="block text-xs text-muted">
                      {r.away ? d.corrAway : `${roleName(r.role) ?? d.noRole} · ${fillText(d.daysOf, { n: formatNumber(r.days) })}`}
                    </span>
                  </td>
                  <td className={`${cell} num text-end`}>{dt(r.prime)}</td>
                  <td className={`${cell} num text-end`}>{st.jarReleased ? dt(r.jar) : '—'}</td>
                  <td className={cell}>
                    {r.adjustments.map((a) => (
                      <span key={a.id} className="block text-xs">
                        <span className="num font-semibold">{signed(a.amount)}</span> {locale === 'fr' ? `« ${a.note} »` : `«${a.note}»`}
                      </span>
                    ))}
                    {r.corrections.map((c) => (
                      <span key={c.id} className="block text-xs">
                        <span className="num font-semibold">{signed(c.amount)}</span> {correctionWhat(c, d)}
                      </span>
                    ))}
                    {r.debtIn ? (
                      <span className="block text-xs">
                        <span className="num font-semibold">{signed(r.debtIn)}</span> {fillText(d.debtLine, { q: prevName })}
                      </span>
                    ) : null}
                    {!r.adjustments.length && !r.corrections.length && !r.debtIn ? '—' : null}
                  </td>
                  <td className={`${cell} num text-end font-bold`}>
                    {dt(totalOf(r))}
                    {!r.away && statementLeftover(r.prime, r.jar, statementParts(r)) < 0 ? (
                      <span className="block text-xs font-normal">{fillText(d.leftoverNote, { amount: signed(statementLeftover(r.prime, r.jar, statementParts(r))) })}</span>
                    ) : null}
                  </td>
                  <td className={`${cell} text-xs`}>
                    {r.paid ? (
                      <>
                        {fillText(d.paidOn, { date: dayText(r.paid.on), method: isPayMethod(r.paid.method) ? d.methods[r.paid.method] : r.paid.method })}
                        {r.paid.ref ? (
                          <span dir="ltr" className="num block">
                            {r.paid.ref}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th className={`${cell} text-start`}>{d.qTotal}</th>
                <th className={`${cell} num text-end`}>{dt(sum((r) => r.prime))}</th>
                <th className={`${cell} num text-end`}>{dt(sum((r) => r.jar))}</th>
                <th className={`${cell} num text-start`}>{signed(sum(partsOf))}</th>
                <th className={`${cell} num text-end`}>{dt(grand)}</th>
                <th className={cell} />
              </tr>
            </tfoot>
          </table>
          <div className="avoid-break mt-3 text-sm">
            <p className="font-bold">
              {d.kCols.total}: <span className="num">{dt(grand)}</span>
            </p>
            <AmountWords amount={grand / 1000} locale={locale} />
            <p className="mt-1 text-xs text-muted">{d.floorNote}</p>
          </div>

          <dl className="avoid-break mt-4 grid gap-1 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted">{d.jarOwn}</dt>
              <dd className="num">{dt(st.jarOwn)}</dd>
            </div>
            {st.jarCarryIn > 0 ? (
              <div className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{d.jarCarryIn}</dt>
                <dd className="num">{dt(st.jarCarryIn)}</dd>
              </div>
            ) : null}
            {st.jarCorrections.map((c) => (
              <div key={c.id} className="flex flex-wrap justify-between gap-3">
                <dt className="text-muted">{correctionWhat(c, d)}</dt>
                <dd className="num">{signed(c.amount)}</dd>
              </div>
            ))}
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="font-semibold">{st.jarReleased ? d.jarShared : d.jarCarryOut}</dt>
              <dd className="num font-semibold">{dt(st.jarReleased ? jarShared : st.jarCarryOut)}</dd>
            </div>
          </dl>

          <div className="avoid-break mt-4 grid gap-1 text-xs text-muted">
            <p>{fillText(d.closedBy, { name: st.closedBy ?? '—', date: dayText(st.closedAt.slice(0, 10)) })}</p>
            {st.approvedAt ? <p>{fillText(d.approvedBy, { name: st.approvedBy ?? '—', date: dayText(st.approvedAt.slice(0, 10)) })}</p> : null}
          </div>
          <div className="avoid-break mt-6 flex flex-wrap gap-4">
            <SignBox label={d.signGm} hint={d.signHint} />
            <SignBox label={d.signFinance} hint={d.signHint} />
          </div>
        </article>
      </Fit>
    </>
  )
}
