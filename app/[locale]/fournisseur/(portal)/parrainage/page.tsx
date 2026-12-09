import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Pill, Row } from '@/components/espaces/kit'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { referPartnerAction } from '@/lib/actions/referrals'
import { requireSupplier } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPartnerReferrals } from '@/lib/opening-queries'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

const REFER = 'referral-sheet'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).referral.title }
}

/**
 * «كل شريك ينجم يعرّفنا على شريك آخر» (خطّة الشركاء، الأسابيع 4–6). الشريك يكتب شركة يعرفها؛ فريق اللَّبنة يتّصل
 * بيها. ما فمّا حتّى وعد ولا مقابل.
 */
export default async function ReferralPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const r = t.referral
  const session = await requireSupplier(locale)
  const [referrals, governorates] = await Promise.all([getPartnerReferrals(session.supplierId), getGovernorates()])

  return (
    <>
      {/* compact (manager 09/12/2026): one head row with the one action; the form is a sheet, the list stays on the page */}
      <DoorHead title={r.title} lead={referrals.length > 0 ? r.lede : undefined}>
        <SheetOpen target={REFER} id="referral-open" className="es-btn es-btn-yellow es-btn-sm">
          {r.formTitle}
        </SheetOpen>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      {referrals.length === 0 ? (
        <Empty icon="handshake" title={r.none} text={r.lede} id="referral-empty" />
      ) : (
        <section aria-labelledby="referrals-title">
          <div className="es-sec-h">
            <h2 id="referrals-title">{r.mine}</h2>
          </div>
          <div id="my-referrals" className="es-rows">
            {referrals.map((x) => (
              <Row
                key={x.ref}
                icon="handshake"
                title={<bdi>{x.company_name}</bdi>}
                sub={<span className="num">{formatDate(x.created_at)}</span>}
                end={x.active ? <Pill tone="ok">{r.active}</Pill> : <Pill>{r.received}</Pill>}
              />
            ))}
          </div>
        </section>
      )}

      <Sheet id={REFER} title={r.formTitle} kicker={r.hint} closeLabel={t.v4espaces.frame.close}>
        <StayForm id="referral-form" name="refer" stay={stayEspaceAction} action={referPartnerAction} className="es-form">
          <input type="hidden" name="locale" value={locale} />
          <label className="es-field">
            <span>{r.company}</span>
            <input id="ref-company" name="company_name" required minLength={2} maxLength={160} className="es-input" />
          </label>
          <div className="es-form-row">
            <label className="es-field">
              <span>
                {r.trade}
                <small> · {t.common.optional}</small>
              </span>
              <select id="ref-trade" name="trade" defaultValue="" className="es-input">
                <option value="">—</option>
                <optgroup label={t.partners.trades.fournisseur}>
                  {SUPPLIER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.partners.trades[c]}
                    </option>
                  ))}
                </optgroup>
                <option value="architecte">{t.partners.trades.architecte}</option>
                <option value="architecteinterieur">{t.partners.trades.architecteinterieur}</option>
              </select>
            </label>
            <label className="es-field">
              <span>
                {r.governorate}
                <small> · {t.common.optional}</small>
              </span>
              <select name="governorate" defaultValue="" className="es-input">
                <option value="">—</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="es-form-row">
            <label className="es-field">
              <span>
                {r.contact}
                <small> · {t.common.optional}</small>
              </span>
              <input name="contact_name" maxLength={120} className="es-input" />
            </label>
            <label className="es-field">
              <span>{r.phone}</span>
              <input id="ref-phone" name="phone" inputMode="tel" dir="ltr" className="es-input num" />
            </label>
          </div>
          <label className="es-field">
            <span>
              {r.email}
              <small> · {t.common.optional}</small>
            </span>
            <input id="ref-email" name="email" type="email" dir="ltr" className="es-input" />
          </label>
          <label className="es-field">
            <span>
              {r.note}
              <small> · {t.common.optional}</small>
            </span>
            <input name="note" maxLength={500} className="es-input" />
          </label>
          <p className="es-words">{r.noPromise}</p>
          <button type="submit" className="es-btn es-btn-yellow es-btn-block">
            {r.submit}
          </button>
        </StayForm>
      </Sheet>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
