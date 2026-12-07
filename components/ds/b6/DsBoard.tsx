import Link from 'next/link'
import type { ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { unpickArticleAction } from '@/lib/actions/basket'
import type { BoardLine, BoardTotals } from '@/lib/board'
import { articleSlug, type ChoiceCategory } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { formatMoney, formatQuantity } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'

/** أيقونة كلّ صنف (نفس أيقونات التصميم الثلاثية الأبعاد)؛ صنف جديد ياخذ اللوحة */
const CATEGORY_ICONS: Record<string, string> = {
  peinture: 'paint',
  'revetement-sol': 'floor',
  faience: 'wall',
  portes: 'door',
  fenetres: 'house',
  eclairage: 'bulb',
  cuisine: 'faucet',
  sanitaire: 'bathtub',
  mobilier: 'sofa',
  jardin: 'tree',
}
const iconOf = (code: string) => CATEGORY_ICONS[code] ?? 'palette'

/**
 * لوحة «مشروعك» بلبنات التصميم (الدفعة 6، 07/12/2026) — للزائر (/projet) ولرابط المشاركة (/projet/[token]).
 * نفس الحساب ونفس المعطيات اللي في BoardView (components/BoardView.tsx، يبقى للفضاءات والإدارة)، في شكل «ديفي على البلان»:
 * البطاقة البيضاء فيها الدار، «ما لا اختيار فيه» والأصناف صنف صنف (lot)، والبطاقة الغامقة على الجنب فيها المجموع
 * بالأصفر وحروفو، الخليط (الأساس / الاختيارات) والملاحظة — وتحتها `actions` (ابعثلنا، ولّا الكاتالوج).
 *
 * كلّ مبلغ وتحته حروفه (AmountWords). الزائر ينزع قطعة (unpickArticleAction) ويختار/يبدّل صنف؛ رابط المشاركة للقراءة وحدها.
 */
export default function DsBoard({
  lines,
  totals,
  categories,
  taxMode,
  locale,
  t,
  visitor = false,
  amenagement = false,
  top,
  actions,
}: {
  lines: BoardLine[]
  totals: BoardTotals
  categories: ChoiceCategory[]
  taxMode: 'ht' | 'ttc'
  locale: Locale
  t: Dict
  /** الزائر بلا حساب: ينزع ويختار، والكمّيات تُحسب على داره إلى أن يعمل حسابه */
  visitor?: boolean
  /** تهيئة محلّ: لا أشغال كبرى ولا ثانوية — المجموع اختياراته */
  amenagement?: boolean
  /** فوق الأصناف: الدار (والفلاش) */
  top?: ReactNode
  /** تحت المجموع في البطاقة الغامقة */
  actions?: ReactNode
}) {
  const c = t.choices
  const L = pick(locale)
  const shown = categories.filter((cat) => cat.is_active || lines.some((l) => l.category_code === cat.code))
  const chosen = shown.filter((cat) => lines.some((l) => l.category_code === cat.code && l.available)).length
  // المبلغ وحروفه تحتو (خارج `.num`، باش الرقم ما ينكسرش)
  const money = (value: number, cls = '') => (
    <span className={`b6-money ${cls}`}>
      <b className="num">{formatMoney(value, locale)}</b>
      <AmountWords amount={value} locale={locale} />
    </span>
  )

  return (
    <div className="wz-grid b6-board">
      <div className="wz-main">
        <div className="wz-card">
          {top}

          {amenagement ? (
            <section id="board-amenagement" className="lot b6-lot">
              <div className="lot-head">
                <span className="b6-cat-ic" aria-hidden="true">
                  <Ic3d name="shop" size={40} eager />
                </span>
                <h3>
                  {t.works.boardAmenagementTitle}
                  <small>{t.works.boardAmenagementNote}</small>
                </h3>
              </div>
            </section>
          ) : (
            <section className="lot b6-lot" aria-labelledby="board-base-t">
              <div className="lot-head">
                <span className="b6-cat-ic" aria-hidden="true">
                  <Ic3d name="bricks" size={40} eager />
                </span>
                <h3 id="board-base-t">
                  {c.baseTitle}
                  <small>{c.baseNote}</small>
                </h3>
              </div>
              <ul className="b6-rows">
                <li>
                  <span>{t.sim.grosOeuvre}</span>
                  {money(totals.gros_oeuvre)}
                </li>
                <li>
                  <span>{t.sim.secondOeuvre}</span>
                  {money(totals.second_oeuvre)}
                </li>
              </ul>
            </section>
          )}

          <div className="wz-pane-title b6-board-t">
            <h2>{c.myChoices}</h2>
            <p>
              {c.chosenOf}: <b className="num">{formatQuantity(chosen)}</b> / <span className="num">{formatQuantity(shown.length)}</span>
            </p>
          </div>

          <ul id="board-categories" className="b6-cats">
            {shown.map((cat, k) => {
              const mine = lines.filter((l) => l.category_code === cat.code)
              const icon = iconOf(cat.code)
              return (
                <li key={cat.code} className={`lot b6-cat${mine.length > 0 ? ' is-done' : ''}`} style={v({ '--k': k })}>
                  <div className="lot-head">
                    <span className="b6-cat-ic" aria-hidden="true">
                      <Ic3d name={icon} size={40} />
                    </span>
                    <h3>
                      {nameOf(locale, cat)}
                      {mine.length === 0 && <small>{c.noChoice}</small>}
                    </h3>
                    {visitor && (
                      <Link href={`/${locale}/choix?categorie=${cat.code}`} className="recap-edit">
                        {mine.length > 0 ? c.change : c.choose}
                        <Ico id="arrow" className="i b6-flip" />
                      </Link>
                    )}
                  </div>
                  {mine.length > 0 && (
                    <ul className="b6-picks">
                      {mine.map((l) => (
                        <li key={l.article_id} className={`b6-pick${l.available ? '' : ' is-off'}`}>
                          <span className="b6-pick-img">
                            {l.cover ? (
                              // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص الظهور
                              <img {...fileImage(`/api/files/partner/${l.cover}`, 'thumb')} alt="" loading="lazy" />
                            ) : (
                              <Ic3d name={icon} size={44} />
                            )}
                          </span>
                          <div className="b6-pick-b">
                            <p className="b6-pick-n">
                              {l.available ? <Link href={`/${locale}/choix/${articleSlug(l.ref)}`}>{l.name}</Link> : l.name}
                            </p>
                            <p className="b6-pick-by">
                              {c.by}{' '}
                              {l.available && l.partner_ref ? <Link href={`/${locale}/partenaires/${partnerSlug(l.partner_ref)}`}>{l.company_name}</Link> : l.company_name}
                            </p>
                            {l.available ? (
                              <div className="b6-pick-calc">
                                <p>
                                  <span className="num">{formatMoney(l.price, locale)}</span> <small>{c.unit[l.quantity_mode]}</small>
                                  {l.quantity_mode !== 'fixed' && (
                                    <>
                                      {' '}
                                      × <span className="num">{formatQuantity(l.quantity)}</span>
                                    </>
                                  )}
                                </p>
                                <AmountWords amount={l.price} locale={locale} />
                              </div>
                            ) : (
                              <p className="b6-pick-off">
                                <Ico id="eye-off" className="i" />
                                {c.unavailable}
                              </p>
                            )}
                          </div>
                          <div className="b6-pick-end">
                            {l.available && money(l.amount, 'b6-pick-amt')}
                            {visitor && (
                              <form action={unpickArticleAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="article_id" value={l.article_id} />
                                <button type="submit" className="b6-x" aria-label={`${c.remove} — ${l.name}`}>
                                  <Ico id="close" className="i" />
                                  {c.remove}
                                </button>
                              </form>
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
        </div>
      </div>

      <aside className="b6-board-side" aria-label={L('المجموع', 'Le total')}>
        <section id="board-total" className="est">
          <div className="est-head">
            <p className="est-live">
              <i aria-hidden="true"></i>
              {L('مشروعك', 'Votre projet')}
            </p>
            <span className="est-region">
              <Ico id="check" className="ico" />
              <span className="num">
                {formatQuantity(chosen)} / {formatQuantity(shown.length)}
              </span>
            </span>
          </div>
          <p className="est-label">{amenagement ? t.works.grandTotalShop : c.grandTotal}</p>
          <p id="board-grand-total" className="est-total">
            <span className="num">{formatMoney(totals.total, locale)}</span>
          </p>
          <AmountWords amount={totals.total} locale={locale} className="est-words" />
          {!amenagement && (
            <p className="est-unit">
              {t.sim.perM2}: <b className="num">{formatMoney(totals.perM2, locale)}</b>
            </p>
          )}
          {!amenagement && <AmountWords amount={totals.perM2} locale={locale} className="est-words" />}

          <div className="est-mix">
            {!amenagement && (
              <div className="est-bar" aria-hidden="true">
                <span className="c-1" style={{ flexGrow: Math.max(totals.base, 0) }}></span>
                <span className="c-2" style={{ flexGrow: Math.max(totals.choices, 0) }}></span>
              </div>
            )}
            <ul className="est-lots b6-est-rows">
              {!amenagement && (
                <li>
                  <i className="c-1" aria-hidden="true"></i>
                  <span>{c.baseTitle}</span>
                  {money(totals.base)}
                </li>
              )}
              <li>
                <i className="c-2" aria-hidden="true"></i>
                <span>{c.choicesTotal}</span>
                {money(totals.choices)}
              </li>
            </ul>
          </div>
          <p className="est-note">
            {taxMode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {c.disclaimer}
          </p>
          {actions}
        </section>
      </aside>
    </div>
  )
}
