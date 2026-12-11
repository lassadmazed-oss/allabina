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
import { getStaffFileIdOfUser } from '@/lib/fariq-queries'
import { fillText, formatNumber } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { getPackSettings } from '@/lib/partner-queries'
import { isPayMethod, primeRoles, quarterFromKey, shiftQuarter, statementLeftover, statementParts, statementTotal } from '@/lib/prime'
import { getPrimeBoard, getPrimeStatement, type StatementRow } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).slipTitle }
}

const cell = 'border-b border-line px-2 py-1.5 align-top text-sm'

/**
 * «ورقة البريم» — البريم، القطعة 3ب (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): ورقة موظّف واحد في كشف: منين جا
 * البريم، الزيادات والخصومات والتصحيحات، المبلغ النهائي بالحروف، الخلاص، ومربّع «استلمت». المالية تطبعها من الكشف،
 * والموظّف يطبع متاعو هو من «بريمي» (سطرو برك).
 */
export default async function PrimeSlipPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; row?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = primeDict(locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const today = tunisToday()
  const quarter = quarterFromKey(sp.q, today)
  if (!sp.row || !isUuid(sp.row)) notFound()
  const [st, { rules }, settings, fileId] = await Promise.all([getPrimeStatement(quarter.key), getPrimeBoard(), getPackSettings(), getStaffFileIdOfUser(session.userId)])
  const row: StatementRow | undefined = st?.rows.find((r) => r.id === sp.row)
  if (!st || !row) notFound()
  const staffSide = session.permissions.has('staff.read') || session.permissions.has('expenses.pay')
  const own = !!fileId && row.staffId === fileId
  if (!staffSide && !own) redirect(`/${locale}/interdit`)

  const seller = sellerOf(settings, locale)
  const dt = (m: number) => primeMoney(m, locale)
  const signed = (m: number) => primeSigned(m, locale)
  const roles = primeRoles(rules)
  const roleName = row.role ? (locale === 'fr' && roles.find((r) => r.ar === row.role)?.fr) || row.role : null
  const qName = quarterLabel(quarter.key, d)
  const prevName = quarterLabel(shiftQuarter(quarter, -1).key, d)
  const parts = statementParts(row)
  const total = statementTotal(row.prime, row.jar, parts)
  const left = statementLeftover(row.prime, row.jar, parts)
  const lineName = (l: StatementRow['lines'][number]) =>
    l.source === 'activity' ? (locale === 'fr' && l.unitFr) || l.unitAr || '—' : (d.sourceShort as Record<string, string>)[l.source] ?? l.source
  const back = staffSide
    ? { href: `/${locale}/admin/equipe/primes/kashf?q=${quarter.key}#row-${row.id}`, label: d.kTitle }
    : { href: `/${locale}/admin/compte/prime?q=${quarter.key}`, label: d.mineTitle }
  const status = row.paid
    ? fillText(d.paidOn, { date: dayText(row.paid.on), method: isPayMethod(row.paid.method) ? d.methods[row.paid.method] : row.paid.method })
    : `${d.status[st.status]} · ${d.slipPaidNot}`

  return (
    <>
      <div className="no-print">
        <PageHead back={back} title={d.slipBtn} sub={`${row.name} · ${qName}`} action={<PrintButton label={t.estimates.printAction} className={btn('gold', 'sm')} />} />
      </div>
      <Fit className="aa-doc" label={d.slipTitle}>
        <article id="prime-slip-doc" className="print-doc mx-auto max-w-3xl min-w-0 rounded-xl border border-line bg-white p-4 sm:p-8">
          <PrimeDocHead
            brand={t.brand}
            company={seller.name}
            address={seller.address}
            title={d.slipTitle}
            quarter={qName}
            extra={<p className="text-xs text-muted">{fillText(d.printedOn, { d: dayText(today) })}</p>}
          />

          <section className="avoid-break mt-4">
            <h2 className="mb-1 text-xs font-semibold text-muted">{d.kCols.person}</h2>
            <p className="font-bold">{row.name}</p>
            <p className="text-sm text-ink-soft">{row.away ? d.corrAway : `${roleName ?? d.noRole} · ${fillText(d.daysOf, { n: formatNumber(row.days) })}`}</p>
          </section>

          <h2 className="mt-4 text-xs font-semibold text-muted">{d.slipLines}</h2>
          <table className="mt-1 w-full border-collapse">
            <tbody>
              {row.lines
                .filter((l) => l.amount > 0)
                .map((l, i) => (
                  <tr key={`${l.ruleId}-${i}`}>
                    <td className={cell}>{lineName(l)}</td>
                    <td className={`${cell} num text-end`}>{dt(l.amount)}</td>
                  </tr>
                ))}
              <tr>
                <td className={`${cell} font-semibold`}>{d.kCols.prime}</td>
                <td className={`${cell} num text-end font-semibold`}>{dt(row.prime)}</td>
              </tr>
              <tr>
                <td className={cell}>{d.kCols.jar}</td>
                <td className={`${cell} num text-end`}>{st.jarReleased ? dt(row.jar) : '—'}</td>
              </tr>
            </tbody>
          </table>

          <h2 className="mt-4 text-xs font-semibold text-muted">{d.slipParts}</h2>
          <table className="mt-1 w-full border-collapse">
            <tbody>
              {row.adjustments.map((a) => (
                <tr key={a.id}>
                  <td className={cell}>{locale === 'fr' ? `« ${a.note} »` : `«${a.note}»`}</td>
                  <td className={`${cell} num text-end`}>{signed(a.amount)}</td>
                </tr>
              ))}
              {row.corrections.map((c) => (
                <tr key={c.id}>
                  <td className={cell}>{correctionWhat(c, d)}</td>
                  <td className={`${cell} num text-end`}>{signed(c.amount)}</td>
                </tr>
              ))}
              {row.debtIn ? (
                <tr>
                  <td className={cell}>{fillText(d.debtLine, { q: prevName })}</td>
                  <td className={`${cell} num text-end`}>{signed(row.debtIn)}</td>
                </tr>
              ) : null}
              {!row.adjustments.length && !row.corrections.length && !row.debtIn ? (
                <tr>
                  <td className={cell} colSpan={2}>
                    {d.slipNone}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>

          <section className="avoid-break mt-4 rounded-lg border border-line p-3">
            <p className="text-xs text-muted">{d.mineFinal}</p>
            <p className="num text-2xl font-extrabold">{dt(row.paid?.amount ?? total)}</p>
            <AmountWords amount={(row.paid?.amount ?? total) / 1000} locale={locale} />
            {left < 0 && !row.away ? <p className="mt-1 text-xs">{fillText(d.leftoverNote, { amount: signed(left) })}</p> : null}
            <p className="mt-2 text-sm">
              <span className="text-muted">{d.slipStatus}: </span>
              {status}
            </p>
            {row.paid?.ref ? (
              <p dir="ltr" className="num text-xs text-muted">
                {row.paid.ref}
              </p>
            ) : null}
          </section>

          <div className="avoid-break mt-6 flex flex-wrap gap-4">
            <SignBox label={d.signEmployee} hint={d.signHint} />
          </div>
        </article>
      </Fit>
    </>
  )
}
