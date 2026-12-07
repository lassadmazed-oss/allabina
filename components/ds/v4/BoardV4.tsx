import Link from 'next/link'
import type { ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import { ArrowGlyph } from '@/components/ds/b6/parts'
import { Ic3d, Ico } from '@/components/ds/light'
import { PhotoHero, SecHead } from '@/components/ds/v4/kit'
import type { PhotoName } from '@/components/ds/v4/photos'
import { unpickArticleAction } from '@/lib/actions/basket'
import type { BoardLine, BoardTotals } from '@/lib/board'
import { articleSlug, type ChoiceCategory } from '@/lib/choices'
import { fileImage } from '@/lib/file-image'
import { formatMoney, formatQuantity } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { partnerSlug } from '@/lib/partners'

/** أيقونة كلّ صنف (أيقونات التصميم الثلاثية الأبعاد)؛ صنف جديد ياخذ اللوحة */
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
export const iconOf = (code: string) => CATEGORY_ICONS[code] ?? 'palette'

/** تصويرة الواجهة حسب نوع الدار (تصاور التصميم في public/ds/images) */
export function boardPhoto(housingType: string | null | undefined, shop: boolean): PhotoName {
  if (shop) return 'proj-shop'
  if (housingType === 'villa') return 'proj-villa'
  if (housingType === 'appartement') return 'proj-immeuble'
  if (housingType === 'autre') return 'proj-extension'
  return 'proj-house'
}

/** المبلغ وحروفه تحتو */
function Money({ value, locale, className = '' }: { value: number; locale: Locale; className?: string }) {
  return (
    <span className={`v4-money ${className}`}>
      <b className="num">{formatMoney(value, locale)}</b>
      <AmountWords amount={value} locale={locale} />
    </span>
  )
}

/**
 * «مشروعك» V4 (07/12/2026، «تبديل كامل») — للزائر (/projet) ولرابط المشاركة (/projet/[token]). نفس الحساب ونفس
 * المعطيات (lib/board.ts)، والصفحة عندها شغلة وحدة: «قدّاش تجيني داري باختياراتي، وابعثها».
 *
 * - الواجهة بتصويرة على قدّ نوع الدار: الدار في سطر، المجموع الكبير بحروفو، والزرّ الوحيد (`actions`).
 * - اختياراتي: بطاقات بتصويرة القطعة (زوز في السطر في التليفون، أربعة في الحاسوب)، كلّ مبلغ وحروفو تحتو؛ الزائر
 *   ينحّي قطعة (unpickArticleAction) ولّا يبدّلها.
 * - «مازال ما اخترتش»: الأصناف الفارغة كأبواب صغار للكاتالوج (للزائر برك).
 * - «كيفاش تتحسب»: الأساس (الكبرى والثانوية) + الاختيارات = المجموع، بالخطّ الملوّن والملاحظة.
 * - التليفون: شريط المجموع والزرّ يقعد لاصق تحت (`send`).
 */
export default function BoardV4({
  lines,
  totals,
  categories,
  taxMode,
  locale,
  t,
  visitor = false,
  amenagement = false,
  photo,
  chip,
  title,
  lead,
  house,
  flash,
  actions,
  send,
  closing,
}: {
  lines: BoardLine[]
  totals: BoardTotals
  categories: ChoiceCategory[]
  taxMode: 'ht' | 'ttc'
  locale: Locale
  t: Dict
  /** الزائر بلا حساب: ينحّي ويختار */
  visitor?: boolean
  /** تهيئة محلّ: لا أشغال كبرى ولا ثانوية — المجموع اختياراته */
  amenagement?: boolean
  photo: PhotoName
  chip: ReactNode
  title: string
  lead?: ReactNode
  /** سطر الدار (النوع، المساحة، الطوابق) */
  house?: ReactNode
  flash?: ReactNode
  /** الزرّ الوحيد في الواجهة وما تحتو */
  actions: ReactNode
  /** شريط التليفون اللاصق: الزرّ نفسو */
  send?: { href: string; label: string }
  /** في الحاسوب، حذا «كيفاش تتحسب»: نفس الزرّ في الآخر */
  closing?: ReactNode
}) {
  const c = t.choices
  const x = t.v4public.projet
  const byCode = new Map(categories.map((cat) => [cat.code, cat]))
  const shown = categories.filter((cat) => cat.is_active || lines.some((l) => l.category_code === cat.code))
  const chosenCodes = new Set(lines.filter((l) => l.available).map((l) => l.category_code))
  const chosen = shown.filter((cat) => chosenCodes.has(cat.code)).length
  const open = shown.filter((cat) => !lines.some((l) => l.category_code === cat.code))
  const totalLabel = amenagement ? t.works.grandTotalShop : c.grandTotal

  return (
    <>
      <PhotoHero photo={photo} labelledBy="pj-title" className="v4-pj-hero">
        <p className="v4-chip">{chip}</p>
        <h1 id="pj-title">{title}</h1>
        {lead && <p className="v4-hero-lead">{lead}</p>}
        {house}
        <div id="board-total" className="v4-pj-total" aria-label={x.totalAria}>
          <span className="v4-pj-total-l">{totalLabel}</span>
          <b id="board-grand-total" className="num">
            {formatMoney(totals.total, locale)}
          </b>
          <AmountWords amount={totals.total} locale={locale} className="v4-pj-words" />
        </div>
        {flash}
        {actions}
      </PhotoHero>

      {/* دار محسوبة بلا قطع: ما فمّاش قائمة فارغة، الأصناف تحت («مازال ما اخترتش») تكفي */}
      {lines.length > 0 && (
        <section className="v4-sec" aria-labelledby="pj-picks">
          <div className="container">
            <SecHead
              id="pj-picks"
              title={
                <>
                  {c.myChoices}{' '}
                  <span className="v4-pj-count num">
                    {formatQuantity(chosen)} / {formatQuantity(shown.length)}
                  </span>
                </>
              }
              sub={x.picksSub}
            />
            <ul id="board-categories" className="v4-picks">
              {lines.map((l) => {
                const cat = byCode.get(l.category_code)
                const icon = iconOf(l.category_code)
                return (
                  <li key={l.article_id} className={`v4-pick${l.available ? '' : ' is-off'}`}>
                    <div className="v4-pick-media">
                      {l.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- تُقرأ من /api/files بعد فحص الظهور
                        <img
                          {...fileImage(`/api/files/partner/${l.cover}`, 'card', '(min-width: 1100px) 270px, (min-width: 700px) 30vw, 46vw')}
                          className="v4-pick-img"
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <Ic3d name={icon} size={64} />
                      )}
                      <span className="v4-pick-cat">
                        <Ic3d name={icon} size={22} />
                        {cat ? nameOf(locale, cat) : l.category_code}
                      </span>
                      {visitor && (
                        <form action={unpickArticleAction} className="v4-pick-x">
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="article_id" value={l.article_id} />
                          <button type="submit" aria-label={`${c.remove} — ${l.name}`} title={c.remove}>
                            <Ico id="close" className="i" />
                          </button>
                        </form>
                      )}
                    </div>
                    <div className="v4-pick-b">
                      <p className="v4-pick-n">{l.available ? <Link href={`/${locale}/choix/${articleSlug(l.ref)}`}>{l.name}</Link> : l.name}</p>
                      <p className="v4-pick-by">
                        {c.by} {l.available && l.partner_ref ? <Link href={`/${locale}/partenaires/${partnerSlug(l.partner_ref)}`}>{l.company_name}</Link> : l.company_name}
                      </p>
                      {l.available ? (
                        <>
                          <Money value={l.amount} locale={locale} className="v4-pick-amt" />
                          <p className="v4-pick-unit">
                            <span className="num">{formatMoney(l.price, locale)}</span> {c.unit[l.quantity_mode]}
                            {l.quantity_mode !== 'fixed' && (
                              <>
                                {' '}
                                × <span className="num">{formatQuantity(l.quantity)}</span>
                              </>
                            )}
                            <AmountWords amount={l.price} locale={locale} />
                          </p>
                        </>
                      ) : (
                        <p className="v4-pick-off">{c.unavailable}</p>
                      )}
                      {visitor && (
                        <Link href={`/${locale}/choix?categorie=${l.category_code}`} className="v4-link v4-pick-change">
                          {c.change}
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}

      {visitor && open.length > 0 && (
        <section className="v4-sec" aria-labelledby="pj-open">
          <div className="container">
            <SecHead id="pj-open" title={x.toChoose} sub={x.toChooseSub} />
            <ul className="v4-cats">
              {open.map((cat) => (
                <li key={cat.code}>
                  <Link href={`/${locale}/choix?categorie=${cat.code}`} className="v4-cat">
                    <Ic3d name={iconOf(cat.code)} size={44} />
                    <b>{nameOf(locale, cat)}</b>
                    <span className="v4-cat-go" aria-hidden="true">
                      <ArrowGlyph className="i" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="v4-sec v4-sec--end" aria-labelledby="pj-detail">
        <div className="container">
          <SecHead id="pj-detail" title={x.detail} />
          <div className="v4-pj-end">
            <div className="v4-sum">
              {amenagement ? (
                <p id="board-amenagement" className="v4-sum-note">
                  <b>{t.works.boardAmenagementTitle}</b> {t.works.boardAmenagementNote}
                </p>
              ) : (
                <div className="v4-sum-bar" aria-hidden="true">
                  <span className="c-1" style={{ flexGrow: Math.max(totals.base, 0) }}></span>
                  <span className="c-2" style={{ flexGrow: Math.max(totals.choices, 0) }}></span>
                </div>
              )}
              <ul className="v4-sum-rows">
                {!amenagement && (
                  <>
                    <li>
                      <i className="c-1" aria-hidden="true"></i>
                      <span>{t.sim.grosOeuvre}</span>
                      <Money value={totals.gros_oeuvre} locale={locale} />
                    </li>
                    <li>
                      <i className="c-1" aria-hidden="true"></i>
                      <span>{t.sim.secondOeuvre}</span>
                      <Money value={totals.second_oeuvre} locale={locale} />
                    </li>
                  </>
                )}
                <li>
                  <i className="c-2" aria-hidden="true"></i>
                  <span>{c.choicesTotal}</span>
                  <Money value={totals.choices} locale={locale} />
                </li>
                <li className="v4-sum-total">
                  <span>{totalLabel}</span>
                  <Money value={totals.total} locale={locale} />
                </li>
                {!amenagement && (
                  <li className="v4-sum-m2">
                    <span>{t.sim.perM2}</span>
                    <Money value={totals.perM2} locale={locale} />
                  </li>
                )}
              </ul>
              <p className="v4-sum-foot">
                {taxMode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt} · {c.disclaimer}
              </p>
            </div>
            {closing}
          </div>
        </div>
      </section>

      {send && (
        <div className="v4-pj-bar">
          <span>
            <small>{totalLabel}</small>
            <b className="num">{formatMoney(totals.total, locale)}</b>
            <AmountWords amount={totals.total} locale={locale} className="v4-pj-bar-w" />
          </span>
          <Link href={send.href} className="btn btn-primary">
            {send.label}
            <ArrowGlyph className="i b6-flip" />
          </Link>
        </div>
      )}
    </>
  )
}
