import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { btnDanger, btnGhost, btnSmall, inputCls } from '@/components/ui'
import { unpickArticleAction } from '@/lib/actions/basket'
import { chooseArticleAction, removeChoiceAction } from '@/lib/actions/board'
import type { BoardLine, BoardTotals } from '@/lib/board'
import { articleSlug, type ChoiceCategory } from '@/lib/choices'
import { formatMoney, formatQuantity } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'
import { fileImage } from '@/lib/file-image'

/**
 * لوحة «مشروعي» كما تُقرأ: ما لا اختيار فيه، الاختيارات صنفاً صنفاً، ثمّ المجموع.
 * نفس المكوّن لصاحبها (مع تبديل الكمّية والنزع)، لرابط المشاركة، وللإدارة.
 *
 * «يشوف السوم ويختار، ويتزادلو ويشوف الأثر على المجموع» (صاحب المشروع، 18/11/2026).
 */
export default function BoardView({
  lines,
  totals,
  categories,
  taxMode,
  locale,
  t,
  editable = false,
  visitor = false,
  amenagement = false,
}: {
  lines: BoardLine[]
  totals: BoardTotals
  categories: ChoiceCategory[]
  taxMode: 'ht' | 'ttc'
  locale: Locale
  t: Dict
  /** صاحب اللوحة، وهي قيد التحضير: يبدّل الكمّية وينزع */
  editable?: boolean
  /** الزائر بلا حساب (23/11/2026): ينزع ويختار، والكمّيات تُحسب على داره إلى أن يعمل حسابه */
  visitor?: boolean
  /** تهيئة محلّ: لا أشغال كبرى ولا ثانوية — المجموع اختياراته */
  amenagement?: boolean
}) {
  const c = t.choices
  const shown = categories.filter((cat) => cat.is_active || lines.some((l) => l.category_code === cat.code))
  const chosen = shown.filter((cat) => lines.some((l) => l.category_code === cat.code && l.available)).length
  const row = (label: string, value: number, cls = '') => (
    // «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026): الحروف في سطر تحت المبلغ، خارج `.num`
    <div className={`flex flex-wrap items-baseline justify-between gap-x-4 py-1 ${cls}`}>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="num text-sm font-semibold">{formatMoney(value, locale)}</dd>
      <dd className="basis-full text-end">
        <AmountWords amount={value} locale={locale} />
      </dd>
    </div>
  )

  return (
    <div className="grid gap-5">
      {amenagement ? (
        <section id="board-amenagement" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h2 className="display text-base font-bold text-brand">{t.works.boardAmenagementTitle}</h2>
          <p className="mt-1 text-xs leading-6 text-muted">{t.works.boardAmenagementNote}</p>
        </section>
      ) : (
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h2 className="display text-base font-bold text-brand">{c.baseTitle}</h2>
          <p className="mt-1 text-xs leading-6 text-muted">{c.baseNote}</p>
          <dl className="mt-2">
            {row(t.sim.grosOeuvre, totals.gros_oeuvre)}
            {row(t.sim.secondOeuvre, totals.second_oeuvre)}
          </dl>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="display text-base font-bold text-brand">{c.myChoices}</h2>
          <p className="text-xs text-muted">
            {c.chosenOf}: <span className="num font-semibold text-ink-soft">{formatQuantity(chosen)}</span> / <span className="num">{formatQuantity(shown.length)}</span>
          </p>
        </div>

        <ul id="board-categories" className="mt-3 grid gap-4">
          {shown.map((cat) => {
            const mine = lines.filter((l) => l.category_code === cat.code)
            return (
              <li key={cat.code} className="border-t border-line pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-ink">{nameOf(locale, cat)}</h3>
                  {(editable || visitor) && (
                    <Link href={`/${locale}/choix?categorie=${cat.code}`} className={`${btnGhost} ${btnSmall}`}>
                      {mine.length > 0 ? c.change : c.choose}
                    </Link>
                  )}
                </div>
                {mine.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">{c.noChoice}</p>
                ) : (
                  <ul className="mt-2 grid gap-2">
                    {mine.map((l) => (
                      <li key={l.article_id} className={`grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 rounded-xl border p-2 ${l.available ? 'border-line' : 'border-warn bg-warn-soft'}`}>
                        <span className="block h-14 w-14 overflow-hidden rounded-lg bg-surface-2">
                          {l.cover && (
                            // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص الظهور
                            <img {...fileImage(`/api/files/partner/${l.cover}`, 'thumb')} alt="" loading="lazy" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {l.available ? (
                              <Link href={`/${locale}/choix/${articleSlug(l.ref)}`} className="underline-offset-4 hover:underline">
                                {l.name}
                              </Link>
                            ) : (
                              l.name
                            )}
                          </p>
                          <p className="text-xs text-muted">
                            {c.by}{' '}
                            {l.available && l.partner_ref ? (
                              <Link href={`/${locale}/partenaires/${partnerSlug(l.partner_ref)}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                                {l.company_name}
                              </Link>
                            ) : (
                              l.company_name
                            )}
                          </p>
                          {!l.available ? (
                            <p className="mt-1 text-xs font-semibold text-warn">{c.unavailable}</p>
                          ) : (
                            <p className="mt-1 text-sm text-ink-soft">
                              <span className="num">{formatMoney(l.price, locale)}</span> <span className="text-xs text-muted">{c.unit[l.quantity_mode]}</span>
                              <AmountWords amount={l.price} locale={locale} />
                              {l.quantity_mode !== 'fixed' && (
                                <>
                                  {' '}
                                  × <span className="num">{formatQuantity(l.quantity)}</span>
                                </>
                              )}{' '}
                              = <span className="num font-bold text-brand">{formatMoney(l.amount, locale)}</span>
                              <AmountWords amount={l.amount} locale={locale} />
                            </p>
                          )}
                          {visitor && (
                            <form action={unpickArticleAction} className="mt-2">
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="article_id" value={l.article_id} />
                              <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                {c.remove}
                              </button>
                            </form>
                          )}
                          {editable && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              {l.available && l.quantity_mode !== 'fixed' && (
                                <form action={chooseArticleAction} className="flex items-center gap-1.5">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="article_id" value={l.article_id} />
                                  <input
                                    name="quantity"
                                    inputMode="decimal"
                                    dir="ltr"
                                    required
                                    aria-label={`${c.quantity} — ${l.name}`}
                                    defaultValue={String(l.quantity).replace('.', ',')}
                                    className={`${inputCls} w-24`}
                                  />
                                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                    {c.update}
                                  </button>
                                </form>
                              )}
                              <form action={removeChoiceAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="article_id" value={l.article_id} />
                                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                  {c.remove}
                                </button>
                              </form>
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section id="board-total" className="rounded-2xl border border-gold-light bg-gold-soft p-4 sm:p-5">
        <dl>
          {!amenagement && row(c.baseTitle, totals.base)}
          {row(c.choicesTotal, totals.choices)}
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-gold-light pt-2">
            <dt className="display text-base font-bold text-brand-deep">{amenagement ? t.works.grandTotalShop : c.grandTotal}</dt>
            <dd id="board-grand-total" className="num display text-2xl font-extrabold text-brand">
              {formatMoney(totals.total, locale)}
            </dd>
            <dd className="basis-full text-end">
              <AmountWords amount={totals.total} locale={locale} className="text-sm text-ink-soft" />
            </dd>
          </div>
        </dl>
        <p className="mt-1 text-xs text-ink-soft">
          {taxMode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {t.sim.perM2}: <span className="num font-semibold">{formatMoney(totals.perM2, locale)}</span>
          <AmountWords amount={totals.perM2} locale={locale} />
        </p>
        <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-xs leading-6 text-ink-soft">{c.disclaimer}</p>
      </section>
    </div>
  )
}
