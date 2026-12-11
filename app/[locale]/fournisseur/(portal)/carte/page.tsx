import Link from 'next/link'
import { DoorHead, Flash, Pill } from '@/components/espaces/kit'
import PageTabs from '@/components/espaces/partner/PageTabs'
import { saveMyCardDiscountAction } from '@/lib/actions/carte'
import { requireSupplier } from '@/lib/auth'
import { CARD_DISCOUNT_MAX, CARD_DISCOUNT_MIN, CARD_TERMS_MAX, cardDiscountLabel, cardDiscountOf } from '@/lib/carte'
import { fillText, formatDate } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { sb } from '@/lib/supabase'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: carteText(toLocale((await params).locale)).partner.title }
}

/** «7.5» ← 7.5 ولّا «7,5» بالفرنسي: كيما يكتبها الشريك */
const asField = (n: number | null, locale: string): string => (n === null ? '' : locale === 'fr' ? String(n).replace('.', ',') : String(n))

/**
 * فضاء الشريك، باب «صفحتي»، تبويب «بطاقة اللّبنة» (القطعة الأولى، 11/12/2026؛ «الشركاء الكل وكل حد قداش يعطي تخفيض»).
 * الشريك يحطّ النسبة اللي يعطيها لحامل البطاقة وشرط قصير، ويشوف كيفاش تبان في صفحة البطاقة. فارغ = ما يشاركش.
 * الفريق ينجم يصلّحها ولّا ينحّيها من ملفّو. تبان كي الشركة تكون ظاهرة في «شركاء اللّبنة».
 */
export default async function PartnerCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = carteText(locale)
  const w = c.partner
  const session = await requireSupplier(locale)
  const [state, { data: row }, { data: listed }] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    sb().from('suppliers').select('company_name, card_discount, card_terms, card_terms_fr, card_updated_at').eq('id', session.supplierId).maybeSingle(),
    sb().from('partner_directory').select('supplier_id').eq('supplier_id', session.supplierId).maybeSingle(),
  ])
  const discount = cardDiscountOf(row?.card_discount)
  const terms = (row?.card_terms as string | null) ?? null
  const termsFr = (row?.card_terms_fr as string | null) ?? null
  const on = discount !== null
  const shownTerms = locale === 'fr' ? (termsFr ?? terms) : (terms ?? termsFr)

  return (
    <>
      <DoorHead title={w.title} lead={w.lead}>
        <span id="card-state">
          <Pill tone={on ? 'ok' : undefined}>{on ? w.on : w.off}</Pill>
        </span>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <PageTabs locale={locale} t={t} kind={state.kind} on="card" />

      <div className="es-split">
        <section className="es-card" aria-labelledby="card-form-title">
          <h2 id="card-form-title" className="sr-only">
            {w.title}
          </h2>
          <form action={saveMyCardDiscountAction} className="es-form" id="card-form">
            <input type="hidden" name="locale" value={locale} />
            <label className="es-field">
              <span>{w.discount}</span>
              <input
                id="card-discount"
                name="card_discount"
                inputMode="decimal"
                dir="ltr"
                maxLength={5}
                pattern="[0-9]{1,2}([.,][0-9])?"
                placeholder={`${CARD_DISCOUNT_MIN}–${CARD_DISCOUNT_MAX}`}
                defaultValue={asField(discount, locale)}
                className="es-input"
              />
              <small>{w.discountHint}</small>
            </label>
            <label className="es-field">
              <span>{w.terms}</span>
              <input id="card-terms" name="card_terms" maxLength={CARD_TERMS_MAX} defaultValue={terms ?? ''} className="es-input" />
              <small>{w.termsHint}</small>
            </label>
            <label className="es-field">
              <span>{w.termsFr}</span>
              <input id="card-terms-fr" name="card_terms_fr" lang="fr" dir="ltr" maxLength={CARD_TERMS_MAX} defaultValue={termsFr ?? ''} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow es-btn-block">
              {t.common.save}
            </button>
          </form>
          {on && (
            <form action={saveMyCardDiscountAction} className="mt-2" id="card-remove">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="clear" value="1" />
              <button type="submit" className="es-btn es-btn-line es-btn-block">
                {w.remove}
              </button>
            </form>
          )}
        </section>

        <div className="es-rows content-start" id="card-preview">
          <div className="es-card es-card-dark">
            <p className="es-words" style={{ color: 'inherit', opacity: 0.75 }}>
              {c.name}
            </p>
            <p className="mt-1 flex items-center justify-between gap-3">
              <b className="truncate">{(row?.company_name as string | null) ?? ''}</b>
              <span className="es-pill is-hot num">{on ? cardDiscountLabel(discount) : '—'}</span>
            </p>
            {on && shownTerms && (
              <p className="es-words mt-1" style={{ color: 'inherit', opacity: 0.85 }}>
                {shownTerms}
              </p>
            )}
          </div>
          {(!listed || on || row?.card_updated_at) && (
            <div className="es-note" id="card-visible">
              {!listed && <b>{w.visible}</b>}
              {listed && on && (
                <Link href={`/${locale}/carte-labina#bq-partners`} className="es-btn es-btn-line es-btn-sm">
                  {w.seePage}
                </Link>
              )}
              {row?.card_updated_at && (
                <span className="es-words">
                  {fillText(w.since, {
                    date: formatDate(row.card_updated_at as string),
                  })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
