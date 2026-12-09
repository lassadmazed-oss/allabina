import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import SubmitOnChange from '@/components/SubmitOnChange'
import { Pill, btnGhost, btnPrimary } from '@/components/ui'
import Fit from '@/components/admin/kit/Fit'
import { approveBordereauAction, fillBaremeAction, saveBordereauAction, sendBordereauAction, setBordereauScopeAction } from '@/lib/actions/metres'
import { type BordereauRow, type BordereauTotals, type PickRow, QUANTITY_ORIGINS, SCOPE_CHOICES, type ScopeChoice, firstMissing, originCounts } from '@/lib/bordereau'
import { formatNumber, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { type Dict, type Locale, nameOf } from '@/lib/i18n'

const STATE_TONE = { ready: 'green', qty_missing: 'gold', price_missing: 'gold', not_needed: 'gray' } as const
/** من وين جات الكمّية: «بلان» أخضر، «نسبة» ذهبي، «افتراض» رمادي (30/11/2026) */
const ORIGIN_TONE = { plan: 'green', ratio: 'gold', hypothesis: 'gray' } as const
const decimal = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','))
/** خانة ناقصة: صفرة كيما الماكيت */
const missingCls = 'border-gold-light bg-gold-soft'
/** تشطيب تبدّل للمشروع هذا (موش كيما اختارو الحريف) */
const editedCls = 'border-brand bg-brand-soft'
const cellInput = 'ui-input num h-10 text-center font-semibold'
const th = 'px-4 py-3 text-start text-xs font-bold text-muted'
const td = 'px-4 py-2 align-middle'
/** المبالغ بلا «د.ت»: الجدول يقولها مرّة تحت (كيما الماكيت) */
const amount = (v: number) => formatNumber(v, 3)

/**
 * «حضّر الديفي» كيما الماكيت (صاحب المشروع، 28–29/11/2026: «نحب الديزاين هذايا كل شيء هكا مع بعضه»): كارت وحدة فيها
 * شطر الأشغال وزوز أزرار، ومن تحتهم «بوردرُو الأشغال» — البند، الوحدة، الكمّية، سوم البيع للوحدة HT، المبلغ HT، الحالة،
 * «…» — والناقص في سطر تحت الجدول. ومن تحتها شريط المجاميع: «جزئي» حتّى يكمل، الأداء والـTTC «—»، و«احفظ مسوّدة» مع
 * زرّ واحد حسب الحالة («كمّل الناقص» ولّا «ابعث للمصادقة»). كلّ واحد يكتب في خانتو (التقني الكمّية، المالية السوم).
 */
export default function BordereauTable({
  locale,
  t,
  metreId,
  rows,
  picks = [],
  totals,
  scope,
  draft,
  canQty,
  canPrice,
  canSend,
  devisHref,
  vatRate,
  canValidate = false,
  versionNo = null,
}: {
  locale: Locale
  t: Dict
  metreId: string
  rows: readonly BordereauRow[]
  /** التشطيبات: القطع اللي اختارها الحريف في «مشروعي» (29/11/2026) */
  picks?: readonly PickRow[]
  totals: BordereauTotals
  scope: ScopeChoice | null
  draft: boolean
  canQty: boolean
  canPrice: boolean
  canSend: boolean
  /** الديفي اللي خرج من هالجدول، كي تبعث */
  devisHref: string | null
  /** نسبة الأداء: متاع الديفي، وإلّا متاع الإدارة */
  vatRate: number
  /** يصادق زادة (estimates.validate): زرّ واحد «صادق على الديفي» بلاصة «ابعث للمصادقة» (النموذج V3، 02/12/2026) */
  canValidate?: boolean
  /** نسخة الديفي، للوحة «التثبّت المالي» */
  versionNo?: number | null
}) {
  const b = t.metres.table
  // الوحدة قصيرة كيما الماكيت (م² · م³ · كغ)
  const units = b.unitsShort as Record<string, string>
  const missing = firstMissing(rows)
  const origins = originCounts(rows)
  const editQty = draft && canQty
  const editPrice = draft && canPrice
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="metre_id" value={metreId} />
    </>
  )
  // «في بند» · «في بندين» · «في 3 بنود» · «في 11 بند»
  const count = (n: number) =>
    n === 1 ? (
      b.countOne
    ) : n === 2 && locale === 'ar' ? (
      b.countTwo
    ) : (
      <>
        <span className="num">{formatQuantity(n)}</span> {n <= 10 ? b.countFew : b.countMany}
      </>
    )

  return (
    <section id="bordereau" className="scroll-mt-4 grid items-start gap-4 @5xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
        {/* ── الشطر والزوز أزرار ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          {draft && canQty ? (
            <form action={setBordereauScopeAction} className="flex items-center gap-3">
              {hidden}
              <label htmlFor="bordereau-scope" className="whitespace-nowrap text-sm font-bold text-ink">
                {b.scope}
              </label>
              <SubmitOnChange
                id="bordereau-scope"
                name="scope"
                defaultValue={scope ?? ''}
                label={b.scope}
                submitLabel={b.scopeSave}
                className="ui-input h-10 min-w-48 font-semibold"
              >
                <option value="" disabled>
                  {b.scopePick}
                </option>
                {(Object.keys(SCOPE_CHOICES) as ScopeChoice[]).map((c) => (
                  <option key={c} value={c}>
                    {b.scopes[c]}
                  </option>
                ))}
              </SubmitOnChange>
            </form>
          ) : (
            <p className="text-sm">
              <span className="font-bold text-ink">{b.scope}</span> <span className="ms-2 font-semibold">{scope ? b.scopes[scope] : '—'}</span>
            </p>
          )}
          {draft && scope && (canQty || canPrice) && (
            <div className="flex flex-wrap gap-2">
              {canQty && (
                <Link id="bordereau-import" href={`/${locale}/admin/metres/${metreId}/import`} className={btnGhost}>
                  {b.importQty}
                </Link>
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

        {/* ── بوردرُو الأشغال ── */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-lg font-extrabold text-ink">{b.title}</h2>
          {scope && (
            <p id="bordereau-ready" className="text-sm text-muted">
              <span className="num">{formatQuantity(totals.ready)}</span> {b.of} <span className="num">{formatQuantity(totals.counted)}</span> {b.ready}
            </p>
          )}
          {/* «علامة بلان / نسبة على كلّ سطر» (30/11/2026): كم كمّية من البلان وكم بالنسب — للفريق برك */}
          {scope && origins.plan + origins.ratio + origins.hypothesis > 0 && (
            <p id="bordereau-origins" className="w-full text-xs text-muted" title={b.originHint}>
              {b.originCount}{' '}
              {QUANTITY_ORIGINS.filter((o) => origins[o] > 0).map((o, i) => (
                <span key={o}>
                  {i > 0 && ' · '}
                  <span className="font-semibold text-ink-soft">{b.origins[o]}</span> <span className="num">{formatQuantity(origins[o])}</span>
                </span>
              ))}
            </p>
          )}
        </div>

        {!scope ? (
          <p className="px-4 py-6 text-sm font-semibold text-gold">{b.scopeAsk}</p>
        ) : (
          <>
            <form action={saveBordereauAction} id="bordereau-form" className="overflow-x-auto">
              {hidden}
              {/* compact (owner 08/12): the lines scroll in their own box, the header row stays on top */}
              <Fit min={240} label={b.title}>
                <table className="bordereau-grid w-full border-collapse @3xl:min-w-[44rem]">
                  <thead className="bg-canvas">
                    <tr>
                      <th className={th}>{b.item}</th>
                      <th className={th}>{b.unit}</th>
                      <th className={th}>{b.quantity}</th>
                      <th className={th}>{b.unitPrice}</th>
                      <th className={th}>{b.amount}</th>
                      <th className={th}>{b.state}</th>
                      <th className={th}>
                        <span className="sr-only">{b.more}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const w = r.item
                      const excludes = locale === 'fr' ? w.excludes_fr : w.excludes_ar
                      return (
                        <tr key={w.id} id={`b-${w.code}`} className={`scroll-mt-24 border-t border-line ${r.state === 'not_needed' ? 'text-ink-soft' : ''}`}>
                          <td className={`${td} min-w-56`} data-cell="item">
                            <input type="hidden" name="item" value={w.id} />
                            <span className="block font-bold text-ink">{nameOf(locale, w)}</span>
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="num text-xs text-muted">{ltr(w.code)}</span>
                              {r.origin && (
                                <span data-origin={r.origin} title={b.originHint}>
                                  <Pill tone={ORIGIN_TONE[r.origin]}>{b.origins[r.origin]}</Pill>
                                </span>
                              )}
                            </span>
                          </td>
                          <td data-label={b.unit} className={`${td} whitespace-nowrap text-sm text-ink-soft`}>{units[w.unit] ?? w.unit}</td>
                          <td data-label={b.quantity} className={td}>
                            {editQty ? (
                              <input
                                id={`q-${w.code}`}
                                name={`q_${w.id}`}
                                inputMode="decimal"
                                dir="ltr"
                                defaultValue={decimal(r.quantity)}
                                placeholder="—"
                                aria-label={`${b.quantity} — ${w.code}`}
                                className={`${cellInput} w-24 ${r.state === 'qty_missing' ? missingCls : ''}`}
                              />
                            ) : (
                              <span className="num whitespace-nowrap font-semibold">{r.quantity !== null ? formatQuantity(r.quantity) : '—'}</span>
                            )}
                          </td>
                          <td data-label={b.unitPrice} className={td}>
                            {editPrice && r.state !== 'not_needed' ? (
                              <input
                                id={`p-${w.code}`}
                                name={`p_${w.id}`}
                                inputMode="decimal"
                                dir="ltr"
                                defaultValue={decimal(r.sale_rate)}
                                placeholder="—"
                                aria-label={`${b.unitPrice} — ${w.code}`}
                                className={`${cellInput} w-28 ${r.sale_rate === null ? missingCls : ''}`}
                              />
                            ) : (
                              <span className="num whitespace-nowrap font-semibold">{r.sale_rate !== null ? amount(r.sale_rate) : '—'}</span>
                            )}
                          </td>
                          <td data-label={b.amount} className={`${td} num whitespace-nowrap text-lg font-extrabold text-ink`}>{r.state === 'ready' ? amount(r.amount) : '—'}</td>
                          <td data-label={b.state} className={td}>
                            <Pill tone={STATE_TONE[r.state]}>{b.states[r.state]}</Pill>
                          </td>
                          <td className={`${td} w-12`} data-cell="more">
                            <details className="relative">
                              <summary
                                aria-label={b.more}
                                className="grid h-8 w-10 cursor-pointer list-none place-items-center rounded-lg border border-line bg-surface font-bold text-muted hover:bg-canvas"
                              >
                                …
                              </summary>
                              <div className="absolute end-0 z-20 mt-1 grid w-64 gap-1 rounded-lg border border-line bg-surface p-3 text-xs leading-5 text-ink-soft shadow-lg">
                                {excludes && (
                                  <span>
                                    {b.excludes} {excludes}
                                  </span>
                                )}
                                {r.bareme !== null && (
                                  <span>
                                    {b.bareme} <span className="num">{amount(r.bareme)}</span>
                                  </span>
                                )}
                                {r.detail && (
                                  <span>
                                    {b.detail} {r.detail}
                                  </span>
                                )}
                                <span className="text-muted">{b.notNeededHint}</span>
                              </div>
                            </details>
                          </td>
                        </tr>
                      )
                    })}

                    {/* ── التشطيبات: اللي اختارو الحريف، في نفس الجدول، والسوم يتبدّل ── */}
                    {picks.length > 0 && (
                      <tr id="bordereau-finishes" className="border-t-2 border-line-strong bg-gold-soft/40">
                        <td colSpan={7} className="px-4 py-2 text-sm font-extrabold text-ink">
                          {b.finishes} <span className="ms-2 text-xs font-semibold text-muted">{b.finishesHint}</span>
                        </td>
                      </tr>
                    )}
                    {picks.map((x) => {
                      const id = x.pick.article_id
                      return (
                        <tr key={id} id={`c-${x.pick.ref}`} className={`scroll-mt-24 border-t border-line ${x.state === 'not_needed' ? 'text-ink-soft' : ''}`}>
                          <td className={`${td} min-w-56`} data-cell="item">
                            <input type="hidden" name="pick" value={id} />
                            <span className="block font-bold text-ink">{x.pick.name}</span>
                            <span className="block text-xs text-muted">
                              {x.pick.company_name} · <span className="num">{ltr(x.pick.ref)}</span>
                            </span>
                          </td>
                          <td data-label={b.unit} className={`${td} whitespace-nowrap text-sm text-ink-soft`}>{units[x.unit] ?? x.unit}</td>
                          <td data-label={b.quantity} className={td}>
                            {editQty ? (
                              <input
                                id={`cq-${x.pick.ref}`}
                                name={`cq_${id}`}
                                inputMode="decimal"
                                dir="ltr"
                                defaultValue={decimal(x.quantity)}
                                placeholder={decimal(x.defaults.quantity)}
                                aria-label={`${b.quantity} — ${x.pick.ref}`}
                                className={`${cellInput} w-24 ${x.edited.quantity ? editedCls : ''}`}
                              />
                            ) : (
                              <span className="num whitespace-nowrap font-semibold">{formatQuantity(x.quantity)}</span>
                            )}
                          </td>
                          <td data-label={b.unitPrice} className={td}>
                            {editPrice && x.state !== 'not_needed' ? (
                              <input
                                id={`cp-${x.pick.ref}`}
                                name={`cp_${id}`}
                                inputMode="decimal"
                                dir="ltr"
                                defaultValue={decimal(x.sale_rate)}
                                placeholder={decimal(x.defaults.sale_rate)}
                                aria-label={`${b.unitPrice} — ${x.pick.ref}`}
                                className={`${cellInput} w-28 ${x.edited.sale_rate ? editedCls : ''}`}
                              />
                            ) : (
                              <span className="num whitespace-nowrap font-semibold">{amount(x.sale_rate)}</span>
                            )}
                          </td>
                          <td data-label={b.amount} className={`${td} num whitespace-nowrap text-lg font-extrabold text-ink`}>{x.state === 'ready' ? amount(x.amount) : '—'}</td>
                          <td data-label={b.state} className={td}>
                            <Pill tone={STATE_TONE[x.state]}>{b.states[x.state]}</Pill>
                          </td>
                          <td className={`${td} w-12`} data-cell="more">
                            <details className="relative">
                              <summary
                                aria-label={b.more}
                                className="grid h-8 w-10 cursor-pointer list-none place-items-center rounded-lg border border-line bg-surface font-bold text-muted hover:bg-canvas"
                              >
                                …
                              </summary>
                              <div className="absolute end-0 z-20 mt-1 grid w-64 gap-1 rounded-lg border border-line bg-surface p-3 text-xs leading-5 text-ink-soft shadow-lg">
                                <span>
                                  {b.chosen} <span className="num">{formatQuantity(x.defaults.quantity)}</span> {units[x.unit] ?? x.unit} ·{' '}
                                  <span className="num">{amount(x.defaults.sale_rate)}</span>
                                </span>
                                <span>
                                  {b.catalogue} <span className="num">{amount(x.pick.price)}</span>
                                </span>
                                {(x.edited.quantity || x.edited.sale_rate) && <span className="font-semibold text-brand">{b.edited}</span>}
                                <span className="text-muted">{b.notNeededHint}</span>
                              </div>
                            </details>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </Fit>
            </form>

            {/* ── الناقص، والعملة ── */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              {totals.qtyMissing + totals.priceMissing > 0 ? (
                <p id="bordereau-missing" className="text-sm font-bold text-gold">
                  {b.missingLine}{' '}
                  {totals.qtyMissing > 0 && (
                    <>
                      {b.missingQty} {count(totals.qtyMissing)}
                    </>
                  )}
                  {totals.qtyMissing > 0 && totals.priceMissing > 0 && ` ${b.and}`}
                  {/* «وسوم» ملصوقة بالعربي؛ «et » فيها فراغها بالفرنساوي */}
                  {totals.priceMissing > 0 && (
                    <>
                      {b.missingPrice} {count(totals.priceMissing)}
                    </>
                  )}
                </p>
              ) : (
                <span />
              )}
              <p className="text-xs text-muted">{b.currency}</p>
            </div>
          </>
        )}
      </div>

      {/* ── الأزرار تحت الجدول (النموذج V3): احفظ، كمّل الناقص، وزرّ واحد للبعث ولّا للمصادقة ── */}
      {scope && (
        <div id="bordereau-actions" className="mt-3 flex flex-wrap items-center gap-2">
          {draft && !totals.complete && missing && (
            <a id="bordereau-next" href={`#b-${missing.item.code}`} className={btnPrimary}>
              {b.complete} ‹
            </a>
          )}
          {draft && totals.complete && canSend && canValidate && (
            <form action={approveBordereauAction}>
              {hidden}
              <button id="bordereau-approve" type="submit" className={btnPrimary} title={t.admin3.devis.approveHint}>
                {t.admin3.devis.approve}
              </button>
            </form>
          )}
          {draft && totals.complete && canSend && !canValidate && (
            <form action={sendBordereauAction}>
              {hidden}
              <button id="bordereau-send" type="submit" className={btnPrimary}>
                {b.send}
              </button>
            </form>
          )}
          {draft && (canQty || canPrice) && (
            <button id="bordereau-save" type="submit" form="bordereau-form" className={btnGhost}>
              {b.saveDraft}
            </button>
          )}
          {!draft && devisHref && (
            <Link id="bordereau-devis" href={devisHref} className={btnPrimary}>
              {b.openDevis}
            </Link>
          )}
          {draft && totals.complete && canSend && canValidate && <p className="w-full text-xs text-muted">{t.admin3.devis.approveHint}</p>}
        </div>
      )}
      </div>

      {/* ── «التثبّت المالي» على الجنب (النموذج V3، 02/12/2026): الناقص، المجموع HT والأداء وTTC بالحروف، والنسخة.
          على التليفون تجي تحت الجدول. «جزئي» والأداء فارغ حتّى يكمل الجدول ── */}
      {scope && (
        <aside id="bordereau-check" className="rounded-2xl border border-line bg-surface p-4 shadow-sm @5xl:sticky @5xl:top-4">
          <h2 className="text-base font-extrabold text-ink">{t.admin3.devis.check}</h2>
          <dl id="bordereau-totals" className="mt-1 grid text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">{t.admin3.devis.missingPrices}</dt>
              <dd id="bordereau-missing-prices" className={`num text-base font-extrabold ${totals.priceMissing > 0 ? 'text-bad' : 'text-ok'}`}>
                {formatQuantity(totals.priceMissing)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">{t.admin3.devis.missingQty}</dt>
              <dd id="bordereau-missing-qty" className={`num text-base font-extrabold ${totals.qtyMissing > 0 ? 'text-bad' : 'text-ok'}`}>
                {formatQuantity(totals.qtyMissing)}
              </dd>
            </div>
            <div className="grid gap-0.5 border-b border-line py-1.5">
              <dt className="text-muted">{totals.complete ? b.total : b.subtotal}</dt>
              <dd id="bordereau-ht" className="num display text-xl font-extrabold text-ink">
                {amount(totals.ht)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b border-line py-1.5">
              <dt className="text-muted">
                {b.vat} <span className="num">{formatPercent(vatRate)}</span>
              </dt>
              <dd id="bordereau-vat" className="num text-base font-extrabold text-ink">
                {totals.vat !== null ? amount(totals.vat) : '—'}
              </dd>
            </div>
            <div className="grid gap-0.5 border-b border-line py-1.5">
              <dt className="text-muted">{b.ttc}</dt>
              <dd id="bordereau-ttc" className="num display text-xl font-extrabold text-gold">
                {totals.ttc !== null ? amount(totals.ttc) : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-1.5">
              <dt className="text-muted">{t.admin3.devis.devis}</dt>
              <dd className="font-bold text-ink">
                {t.admin3.devis.version} <span className="num">{formatQuantity(versionNo ?? 1)}</span>
              </dd>
            </div>
          </dl>
          {/* كلّ مبلغ بالحروف (21/11/2026) */}
          <div id="bordereau-words" className="grid gap-0.5">
            <AmountWords amount={totals.ht} locale={locale} label />
            {totals.ttc !== null && (
              <span className="text-xs text-muted">
                {b.ttc}: <AmountWords amount={totals.ttc} locale={locale} block={false} />
              </span>
            )}
          </div>
          <p className="mt-2 rounded-lg bg-gold-soft px-3 py-2 text-xs leading-5 text-warn">{t.admin3.devis.note}</p>
        </aside>
      )}
    </section>
  )
}
