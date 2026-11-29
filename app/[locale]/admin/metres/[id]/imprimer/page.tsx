import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import AutoPrint from '@/components/AutoPrint'
import PrintButton from '@/components/PrintButton'
import { Banner, btnGold } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { loadBordereau } from '@/lib/bordereau-data'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { formatDate, formatNumber, formatQuantity, ltr } from '@/lib/format'
import { isUuid, todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { loadMetre } from '@/lib/metre-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.estimative.print }
}

const amount = (v: number) => formatNumber(v, 3)

/**
 * «اطبع البوردرو» (29/11/2026، صاحب المشروع: «ديما ثم طباعه البوردورو ولا الديفي»): الجدول كيما هو توّا — الأشغال
 * والتشطيبات، الكمّية، سوم البيع للوحدة HT، المبلغ، والمجاميع بالحروف. صفحة تُطبع (ولّا تتحفظ PDF من نافذة الطباعة).
 * البنود اللي ما تتحسبش (ما يلزمش) ما تتطبعش؛ الناقص يتطبع «—».
 */
export default async function BordereauPrintPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const b = t.metres.table
  const e = t.metres.estimative
  await requireStaff(locale, 'estimates.read')
  if (!isUuid(id)) notFound()
  const loaded = await loadMetre(id)
  if (!loaded) notFound()
  const { metre, project } = loaded
  const data = await loadBordereau(metre)
  const units = b.unitsShort as Record<string, string>
  const rows = data.rows.filter((r) => r.state !== 'not_needed')
  const picks = data.picks.filter((p) => p.state !== 'not_needed')
  const totals = data.totals
  const cell = 'border border-line px-2 py-1.5 align-top'
  const head = `${cell} bg-canvas text-start text-xs font-bold`

  return (
    <>
      {/* نافذة الطباعة تتحلّ وحدها (29/11/2026)؛ الزرّ باش تعاود؛ الرجوع بالسهم فوق (موش زرّ ثاني) */}
      <AutoPrint />
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <PrintButton label={e.print} className={btnGold} />
      </div>
      {totals.ready === 0 && (
        <div id="print-empty" className="no-print mb-4">
          <Banner tone="warn">{e.printEmpty}</Banner>
        </div>
      )}

      <article id="bordereau-print" className="mx-auto max-w-4xl bg-surface p-6 text-sm text-ink print:p-0">
        <header className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="display text-xl font-extrabold text-brand">{t.brand}</p>
            <p className="text-xs text-muted">{COMPANY.legalName[locale]}</p>
            <p className="text-xs text-muted">
              <span className="num">{ltr(companyPhoneLabel())}</span> · <span dir="ltr">{COMPANY.website}</span>
            </p>
          </div>
          <div className="text-end">
            <h1 className="display text-2xl font-extrabold">{b.title}</h1>
            <p className="text-xs text-muted">
              {metre.version_id ? (metre.kind === 'definitif' ? e.kindFinal : e.kindEstimative) : metre.title} · <span className="num">{ltr(`${project.ref} · ${metre.ref}`)}</span>
            </p>
            <p className="text-xs text-muted">
              <span className="num">{formatDate(todayIso())}</span>
            </p>
          </div>
        </header>

        <p className="mb-3 font-semibold">{project.name}</p>
        {metre.kind === 'approximatif' && metre.version_id && <p className="mb-3 text-xs text-muted">{e.estimativeNote}</p>}

        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={head}>{b.code}</th>
              <th className={head}>{b.item}</th>
              <th className={head}>{b.unit}</th>
              <th className={head}>{b.quantity}</th>
              <th className={head}>{b.unitPrice}</th>
              <th className={head}>{b.amount}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.item.id}>
                <td className={`${cell} num whitespace-nowrap text-xs`}>{ltr(r.item.code)}</td>
                <td className={cell}>{nameOf(locale, r.item)}</td>
                <td className={`${cell} whitespace-nowrap`}>{units[r.item.unit] ?? r.item.unit}</td>
                <td className={`${cell} num whitespace-nowrap`}>{r.quantity !== null ? formatQuantity(r.quantity) : '—'}</td>
                <td className={`${cell} num whitespace-nowrap`}>{r.sale_rate !== null ? amount(r.sale_rate) : '—'}</td>
                <td className={`${cell} num whitespace-nowrap font-semibold`}>{r.state === 'ready' ? amount(r.amount) : '—'}</td>
              </tr>
            ))}
            {picks.length > 0 && (
              <tr>
                <td colSpan={6} className={`${cell} bg-canvas text-xs font-bold`}>
                  {b.finishes}
                </td>
              </tr>
            )}
            {picks.map((x) => (
              <tr key={x.pick.article_id}>
                <td className={`${cell} num whitespace-nowrap text-xs`}>{ltr(x.pick.ref)}</td>
                <td className={cell}>
                  {x.pick.name} <span className="text-xs text-muted">— {x.pick.company_name}</span>
                </td>
                <td className={`${cell} whitespace-nowrap`}>{units[x.unit] ?? x.unit}</td>
                <td className={`${cell} num whitespace-nowrap`}>{formatQuantity(x.quantity)}</td>
                <td className={`${cell} num whitespace-nowrap`}>{amount(x.sale_rate)}</td>
                <td className={`${cell} num whitespace-nowrap font-semibold`}>{amount(x.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ms-auto mt-4 grid max-w-sm gap-1 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="font-semibold">{totals.complete ? b.total : b.subtotal}</dt>
            <dd className="num font-extrabold">{amount(totals.ht)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>{b.vat}</dt>
            <dd className="num">{totals.vat !== null ? amount(totals.vat) : '—'}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-1">
            <dt className="font-semibold">{b.ttc}</dt>
            <dd className="num font-extrabold">{totals.ttc !== null ? amount(totals.ttc) : '—'}</dd>
          </div>
        </dl>
        <div className="mt-2 text-end">
          <AmountWords amount={totals.ttc ?? totals.ht} locale={locale} label />
        </div>
        <p className="mt-4 text-xs text-muted">{b.currency}</p>
      </article>
    </>
  )
}
