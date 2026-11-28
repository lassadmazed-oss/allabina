import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Banner, Card, Pill, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { saveBordereauAction } from '@/lib/actions/metres'
import { type BordereauRow, type BordereauTotals, bordereauComplete } from '@/lib/bordereau'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { type Dict, type Locale, nameOf } from '@/lib/i18n'

type Lot = { id: string; name_ar: string; name_fr: string; outside: boolean }

const STATE_TONE = { confirmed: 'green', provisional: 'amber', missing: 'gold', empty: 'gray' } as const
const decimal = (n: number): string => (n > 0 ? String(n).replace('.', ',') : '')

/**
 * البوردرو (28/11/2026، صاحب المشروع: «تابلو اكسل بالضبط … كلّ خطوه واش فيها واش ما فيهاش»): نفس أعمدة ملفّو —
 * الكود، البند، الوحدة، الكمّية، سوم الوحدة دون أداء، المبلغ، الحالة — والمجموع فوق. كلّ بنود النطاق موجودة من
 * الأوّل؛ الكمّية تتكتب، والسوم يجي من المكتبة. السوم الناقص يتكتب في السطر نفسو لمن يعمّر أسوام البنود.
 * بلا جافاسكريبت: نموذج واحد، زرّ واحد.
 */
export default function BordereauTable({
  locale,
  t,
  metreId,
  lots,
  rows,
  totals,
  margin,
  vat,
  canEdit,
  canPrice,
  clientPicks = 0,
}: {
  locale: Locale
  t: Dict
  metreId: string
  lots: readonly Lot[]
  rows: readonly BordereauRow[]
  totals: BordereauTotals
  margin: number
  vat: number
  canEdit: boolean
  canPrice: boolean
  /** قطع اختارها الحريف وتتزاد للديفي فوق هالمجموع */
  clientPicks?: number
}) {
  const b = t.metres.table
  const units = t.rates.units as Record<string, string>
  const complete = bordereauComplete(totals)

  return (
    <section id="bordereau" className="mt-5 scroll-mt-4">
      <Card title={b.title} hint={b.hint}>
        {/* النتيجة فوق: المجموع كيما الديفي */}
        <div id="bordereau-totals" className="mb-3 grid gap-3 rounded-lg bg-gold-soft px-4 py-3 sm:grid-cols-3">
          <div>
            <p className="text-xs font-semibold text-muted">{b.totalHt}</p>
            <p id="bordereau-ht" className="num display text-xl font-extrabold text-brand">
              {formatMoney(totals.ht, locale)}
            </p>
            <AmountWords amount={totals.ht} locale={locale} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">
              {b.vat} <span className="num">{ltr(`${formatQuantity(vat)} %`)}</span>
            </p>
            <p className="num text-lg font-bold">{formatMoney(totals.vat, locale)}</p>
            <AmountWords amount={totals.vat} locale={locale} />
          </div>
          <div>
            <p className="text-xs font-semibold text-muted">{b.totalTtc}</p>
            <p id="bordereau-ttc" className="num display text-xl font-extrabold text-gold">
              {formatMoney(totals.ttc, locale)}
            </p>
            <AmountWords amount={totals.ttc} locale={locale} />
          </div>
        </div>
        <p id="bordereau-counts" className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>
            {b.lines}: <span className="num font-bold">{formatQuantity(totals.lines)}</span>
          </span>
          <span className={totals.missing > 0 ? 'font-semibold text-bad' : ''}>
            {b.missing}: <span className="num font-bold">{formatQuantity(totals.missing)}</span>
          </span>
          {totals.provisional > 0 && (
            <span>
              {b.provisional}: <span className="num font-bold">{formatQuantity(totals.provisional)}</span>
            </span>
          )}
        </p>
        <div id="bordereau-state" className="mb-3">
          <Banner tone={complete ? 'ok' : totals.lines === 0 ? 'info' : 'warn'}>{complete ? b.complete : totals.lines === 0 ? b.empty : b.incomplete}</Banner>
        </div>
        {clientPicks > 0 && (
          <p id="bordereau-picks" className="mb-3 rounded-lg border border-line bg-canvas px-3 py-2 text-sm">
            {b.clientPicks} <span className="num font-bold">{formatQuantity(clientPicks)}</span>
          </p>
        )}
        <p className="mb-4 text-xs leading-6 text-muted">
          {b.saleRule} <span className="num">{ltr(`${formatQuantity(margin)} %`)}</span> · {b.vatRule} <span className="num">{ltr(`${formatQuantity(vat)} %`)}</span>
        </p>

        <form action={saveBordereauAction} id="bordereau-form">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="metre_id" value={metreId} />
          {lots.map((lot) => {
            const mine = rows.filter((r) => r.item.work_category_id === lot.id)
            if (mine.length === 0) return null
            return (
              <div key={lot.id} className="mb-4">
                <h4 className="mb-1 flex flex-wrap items-center gap-2 bg-brand-soft px-2 py-1 text-sm font-bold text-brand">
                  {nameOf(locale, lot)}
                  {lot.outside && <Pill tone="gray">{b.outside}</Pill>}
                </h4>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th className="ui-th">{b.code}</th>
                        <th className={`${thCls} w-full`}>{b.item}</th>
                        <th className="ui-th">{b.unit}</th>
                        <th className="ui-th">{b.quantity}</th>
                        <th className="ui-th">{b.unitPrice}</th>
                        <th className="ui-th">{b.amount}</th>
                        <th className="ui-th">{b.state}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mine.map((r) => {
                        const w = r.item
                        const excludes = locale === 'fr' ? w.excludes_fr : w.excludes_ar
                        const noPrice = r.labor_rate === null && r.supply_rate === null
                        const askPrice = r.state === 'missing' || (noPrice && r.quantity === 0)
                        return (
                          <tr key={w.id} id={`b-${w.code}`} className={r.state === 'missing' ? 'bg-gold-soft' : r.quantity === 0 ? 'text-ink-soft' : ''}>
                            <td className={`${tdCls} num text-xs text-muted`}>{ltr(w.code)}</td>
                            <td className={`${tdCls} min-w-56`}>
                              <span className="block">{nameOf(locale, w)}</span>
                              {excludes && (
                                <span className="mt-0.5 block text-xs text-muted">
                                  {b.excludes} {excludes}
                                </span>
                              )}
                              {askPrice && canEdit && canPrice && (
                                <span className="mt-2 grid gap-2 sm:grid-cols-2">
                                  <label className="block text-xs">
                                    <span className="mb-0.5 block text-muted">{b.labor}</span>
                                    <input name={`pl_${w.id}`} inputMode="decimal" dir="ltr" defaultValue={r.labor_rate !== null ? decimal(r.labor_rate) : ''} aria-label={`${b.labor} — ${w.code}`} className={`${inputCls} num`} />
                                  </label>
                                  <label className="block text-xs">
                                    <span className="mb-0.5 block text-muted">{b.supply}</span>
                                    <input name={`ps_${w.id}`} inputMode="decimal" dir="ltr" defaultValue={r.supply_rate !== null ? decimal(r.supply_rate) : ''} aria-label={`${b.supply} — ${w.code}`} className={`${inputCls} num`} />
                                  </label>
                                  <span className="text-xs text-muted sm:col-span-2">{b.fillPrice}</span>
                                </span>
                              )}
                              {askPrice && !(canEdit && canPrice) && (
                                <Link href={`/${locale}/admin/postes#${w.code}`} className="mt-1 block text-xs font-semibold text-brand underline underline-offset-4">
                                  {b.fillInLibrary}
                                </Link>
                              )}
                            </td>
                            <td className={`${tdCls} whitespace-nowrap text-sm`}>{units[w.unit] ?? w.unit}</td>
                            <td className="ui-td">
                              {canEdit ? (
                                <>
                                  <input type="hidden" name="item" value={w.id} />
                                  <input
                                    id={`q-${w.code}`}
                                    name={`q_${w.id}`}
                                    inputMode="decimal"
                                    dir="ltr"
                                    defaultValue={decimal(r.quantity)}
                                    aria-label={`${b.quantity} — ${w.code}`}
                                    className={`${inputCls} num w-28`}
                                  />
                                </>
                              ) : (
                                <span className="num whitespace-nowrap font-semibold">{r.quantity > 0 ? formatQuantity(r.quantity) : ''}</span>
                              )}
                            </td>
                            <td className={`${tdCls} num whitespace-nowrap`}>
                              {r.unit_price !== null ? (
                                <>
                                  {formatMoney(r.unit_price, locale)}
                                  <AmountWords amount={r.unit_price} locale={locale} />
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className={`${tdCls} num whitespace-nowrap font-semibold`}>
                              {r.quantity > 0 && r.unit_price !== null ? (
                                <>
                                  {formatMoney(r.amount, locale)}
                                  <AmountWords amount={r.amount} locale={locale} />
                                </>
                              ) : (
                                ''
                              )}
                            </td>
                            <td className="ui-td">{r.state !== 'empty' && <Pill tone={STATE_TONE[r.state]}>{b.states[r.state]}</Pill>}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })}
          {canEdit && (
            <div className="sticky bottom-20 z-10 mt-2 lg:bottom-4">
              <button id="bordereau-save" type="submit" className={`${btnPrimary} min-h-12 w-full text-base shadow-md sm:w-auto`}>
                {b.save}
              </button>
            </div>
          )}
        </form>
      </Card>
    </section>
  )
}
