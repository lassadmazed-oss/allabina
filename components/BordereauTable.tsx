import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Banner, Card, Pill, btnGhost, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { fillBaremeAction, saveBordereauAction, sendBordereauAction, setBordereauScopeAction } from '@/lib/actions/metres'
import { type BordereauRow, type BordereauTotals, SCOPE_CHOICES, type ScopeChoice, firstMissing } from '@/lib/bordereau'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { type Dict, type Locale, nameOf } from '@/lib/i18n'

type Lot = { id: string; name_ar: string; name_fr: string }

const STATE_TONE = { ready: 'green', qty_missing: 'gold', price_missing: 'gold', not_needed: 'gray' } as const
const decimal = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','))
/** خانة ناقصة: صفرة كيما الماكيت */
const missingCls = 'border-gold bg-gold-soft'

/**
 * «حضّر الديفي» (صاحب المشروع، 28/11/2026، مع الماكيت): جدول واحد — البند، الوحدة، الكمّية، سوم البيع للوحدة HT، المبلغ،
 * الحالة — كلّ واحد يكتب في خانتو (التقني الكمّية، المالية السوم). الشطر يحدّد البنود؛ بلا شطر يتطلب الاختيار. المجموع
 * «جزئي» حتّى يكمل، والأداء والـTTC فارغين. زرّ واحد حسب الحالة: «كمّل الناقص» ولّا «ابعث للمصادقة».
 * بلا جافاسكريبت: نماذج عاديّة.
 */
export default function BordereauTable({
  locale,
  t,
  metreId,
  lots,
  rows,
  totals,
  scope,
  draft,
  canQty,
  canPrice,
  canSend,
  devisHref,
  clientPicks = 0,
}: {
  locale: Locale
  t: Dict
  metreId: string
  lots: readonly Lot[]
  rows: readonly BordereauRow[]
  totals: BordereauTotals
  scope: ScopeChoice | null
  draft: boolean
  canQty: boolean
  canPrice: boolean
  canSend: boolean
  /** الديفي اللي خرج من هالجدول، كي تبعث */
  devisHref: string | null
  clientPicks?: number
}) {
  const b = t.metres.table
  const units = t.rates.units as Record<string, string>
  const missing = firstMissing(rows)
  const editQty = draft && canQty
  const editPrice = draft && canPrice
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="metre_id" value={metreId} />
    </>
  )

  return (
    <section id="bordereau" className="mt-5 scroll-mt-4">
      {/* الشطر والأدوات */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
        {draft && canQty ? (
          <form action={setBordereauScopeAction} className="flex flex-wrap items-end gap-2">
            {hidden}
            <label className="block">
              <span className="mb-1 block text-sm font-bold text-brand">{b.scope}</span>
              <select id="bordereau-scope" name="scope" defaultValue={scope ?? ''} required className="ui-input min-w-48">
                <option value="" disabled>
                  {b.scopePick}
                </option>
                {(Object.keys(SCOPE_CHOICES) as ScopeChoice[]).map((c) => (
                  <option key={c} value={c}>
                    {b.scopes[c]}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={btnGhost}>
              {b.scopeSave}
            </button>
          </form>
        ) : (
          <p className="text-sm">
            <span className="font-bold text-brand">{b.scope}: </span>
            {scope ? b.scopes[scope] : '—'}
          </p>
        )}
        {draft && scope && (
          <div className="flex flex-wrap gap-2">
            {canQty && (
              <a href="#import" id="bordereau-import" className={btnGhost}>
                {b.importQty}
              </a>
            )}
            {canPrice && (
              <form action={fillBaremeAction}>
                {hidden}
                <button id="bordereau-bareme" type="submit" className={btnGhost}>
                  {b.fillBareme}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {!scope ? (
        <Banner tone="warn">{b.scopeAsk}</Banner>
      ) : (
        <>
          <Card title={b.title}>
            <p id="bordereau-ready" className="-mt-1 mb-2 text-sm text-muted">
              <span className="num font-bold text-ink">{formatQuantity(totals.ready)}</span> {b.of}{' '}
              <span className="num font-bold text-ink">{formatQuantity(totals.counted)}</span> {b.ready}
            </p>
            <p className="mb-3 text-xs leading-6 text-muted">{b.roles}</p>
            <form action={saveBordereauAction} id="bordereau-form">
              {hidden}
              {lots.map((lot) => {
                const mine = rows.filter((r) => r.item.work_category_id === lot.id)
                if (mine.length === 0) return null
                return (
                  <div key={lot.id} className="mb-4">
                    <h4 className="mb-1 bg-brand-soft px-2 py-1 text-sm font-bold text-brand">{nameOf(locale, lot)}</h4>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th className={`${thCls} w-full`}>{b.item}</th>
                            <th className="ui-th">{b.unit}</th>
                            <th className="ui-th">{b.quantity}</th>
                            <th className="ui-th">{b.unitPrice}</th>
                            <th className="ui-th">{b.amount}</th>
                            <th className="ui-th">{b.state}</th>
                            <th className="ui-th">
                              <span className="sr-only">{b.more}</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {mine.map((r) => {
                            const w = r.item
                            const excludes = locale === 'fr' ? w.excludes_fr : w.excludes_ar
                            return (
                              <tr key={w.id} id={`b-${w.code}`} className={`scroll-mt-24 ${r.state === 'not_needed' ? 'text-ink-soft' : ''}`}>
                                <td className={`${tdCls} min-w-52`}>
                                  <input type="hidden" name="item" value={w.id} />
                                  <span className="block font-semibold">{nameOf(locale, w)}</span>
                                  <span className="num block text-xs text-muted">{ltr(w.code)}</span>
                                </td>
                                <td className={`${tdCls} whitespace-nowrap text-sm`}>{units[w.unit] ?? w.unit}</td>
                                <td className="ui-td">
                                  {editQty ? (
                                    <input
                                      id={`q-${w.code}`}
                                      name={`q_${w.id}`}
                                      inputMode="decimal"
                                      dir="ltr"
                                      defaultValue={decimal(r.quantity)}
                                      placeholder="—"
                                      aria-label={`${b.quantity} — ${w.code}`}
                                      className={`${inputCls} num w-28 ${r.state === 'qty_missing' ? missingCls : ''}`}
                                    />
                                  ) : (
                                    <span className="num whitespace-nowrap font-semibold">{r.quantity !== null ? formatQuantity(r.quantity) : '—'}</span>
                                  )}
                                </td>
                                <td className="ui-td">
                                  {editPrice && r.state !== 'not_needed' ? (
                                    <input
                                      id={`p-${w.code}`}
                                      name={`p_${w.id}`}
                                      inputMode="decimal"
                                      dir="ltr"
                                      defaultValue={decimal(r.sale_rate)}
                                      placeholder="—"
                                      aria-label={`${b.unitPrice} — ${w.code}`}
                                      className={`${inputCls} num w-32 ${r.sale_rate === null ? missingCls : ''}`}
                                    />
                                  ) : (
                                    <span className="num whitespace-nowrap">{r.sale_rate !== null ? formatMoney(r.sale_rate, locale) : '—'}</span>
                                  )}
                                </td>
                                <td className={`${tdCls} num whitespace-nowrap font-semibold`}>
                                  {r.state === 'ready' ? (
                                    <>
                                      {formatMoney(r.amount, locale)}
                                      <AmountWords amount={r.amount} locale={locale} />
                                    </>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="ui-td">
                                  <Pill tone={STATE_TONE[r.state]}>{b.states[r.state]}</Pill>
                                </td>
                                <td className="ui-td">
                                  <details className="text-xs">
                                    <summary aria-label={b.more} className="cursor-pointer list-none rounded-lg border border-line px-2 py-1 text-center font-bold text-muted">
                                      …
                                    </summary>
                                    <div className="mt-1 grid min-w-48 gap-1 text-ink-soft">
                                      {excludes && (
                                        <span>
                                          {b.excludes} {excludes}
                                        </span>
                                      )}
                                      {r.bareme !== null && (
                                        <span>
                                          {b.bareme} <span className="num">{formatMoney(r.bareme, locale)}</span>
                                        </span>
                                      )}
                                      {r.detail && (
                                        <span>
                                          {b.detail} {r.detail}
                                        </span>
                                      )}
                                    </div>
                                  </details>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-sm">
              {totals.qtyMissing + totals.priceMissing > 0 ? (
                <p id="bordereau-missing" className="font-semibold text-gold">
                  {b.missingLine}{' '}
                  {totals.qtyMissing > 0 && (
                    <>
                      {b.missingQty} <span className="num">{formatQuantity(totals.qtyMissing)}</span> {b.items}
                    </>
                  )}
                  {totals.qtyMissing > 0 && totals.priceMissing > 0 && ` ${b.and}`}
                  {/* «وسوم» ملصوقة بالعربي؛ «et » فيها فراغها بالفرنساوي */}
                  {totals.priceMissing > 0 && (
                    <>
                      {b.missingPrice} <span className="num">{formatQuantity(totals.priceMissing)}</span> {b.items}
                    </>
                  )}
                </p>
              ) : (
                <p className="text-xs text-muted">{b.notNeededHint}</p>
              )}
              <p className="text-xs text-muted">{b.currency}</p>
            </div>
          </Card>

          {clientPicks > 0 && (
            <p id="bordereau-picks" className="mt-3 rounded-lg border border-line bg-canvas px-3 py-2 text-sm">
              {b.clientPicks} <span className="num font-bold">{formatQuantity(clientPicks)}</span>
            </p>
          )}

          {/* المجاميع والزرّ: «جزئي» والأداء فارغ حتّى يكمل الجدول */}
          <div id="bordereau-totals" className="sticky bottom-20 z-10 mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 shadow-md lg:bottom-4">
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              <div>
                <dt className="text-xs text-muted">{totals.complete ? b.total : b.subtotal}</dt>
                <dd id="bordereau-ht" className="num display text-xl font-extrabold text-brand">
                  {formatMoney(totals.ht, locale)}
                </dd>
                <AmountWords amount={totals.ht} locale={locale} />
              </div>
              <div>
                <dt className="text-xs text-muted">{b.vat}</dt>
                <dd id="bordereau-vat" className="num text-lg font-bold">
                  {totals.vat !== null ? formatMoney(totals.vat, locale) : '—'}
                </dd>
                {totals.vat !== null && <AmountWords amount={totals.vat} locale={locale} />}
              </div>
              <div>
                <dt className="text-xs text-muted">{b.ttc}</dt>
                <dd id="bordereau-ttc" className="num text-lg font-bold text-gold">
                  {totals.ttc !== null ? formatMoney(totals.ttc, locale) : '—'}
                </dd>
                {totals.ttc !== null && <AmountWords amount={totals.ttc} locale={locale} />}
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              {draft && (canQty || canPrice) && (
                <button id="bordereau-save" type="submit" form="bordereau-form" className={btnGhost}>
                  {b.saveDraft}
                </button>
              )}
              {draft && !totals.complete && missing && (
                <a id="bordereau-next" href={`#b-${missing.item.code}`} className={btnPrimary}>
                  {b.complete} ‹
                </a>
              )}
              {draft && totals.complete && canSend && (
                <form action={sendBordereauAction}>
                  {hidden}
                  <button id="bordereau-send" type="submit" className={btnPrimary}>
                    {b.send}
                  </button>
                </form>
              )}
              {!draft && devisHref && (
                <Link id="bordereau-devis" href={devisHref} className={btnPrimary}>
                  {b.openDevis}
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
