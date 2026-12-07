import { Card, Empty, Field, Flash, PageHeader, Pill, btnPrimary, inputCls } from '@/components/ui'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { referPartnerAction } from '@/lib/actions/referrals'
import { requireSupplier } from '@/lib/auth'
import { formatDate } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getPartnerReferrals } from '@/lib/opening-queries'
import { SUPPLIER_CATEGORIES } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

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
      <PageHeader title={r.title} lede={r.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:items-start">
        <Card title={r.formTitle} hint={r.hint}>
          <StayForm id="referral-form" name="refer" stay={stayEspaceAction} action={referPartnerAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <div className="sm:col-span-2">
              <Field label={r.company}>
                <input id="ref-company" name="company_name" required minLength={2} maxLength={160} className="ui-input" />
              </Field>
            </div>
            <Field label={r.trade} optional={t.common.optional}>
              <select id="ref-trade" name="trade" defaultValue="" className="ui-input">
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
            </Field>
            <Field label={r.governorate} optional={t.common.optional}>
              <select name="governorate" defaultValue="" className="ui-input">
                <option value="">—</option>
                {governorates.map((g) => (
                  <option key={g.code} value={g.code}>
                    {nameOf(locale, g)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={r.contact} optional={t.common.optional}>
              <input name="contact_name" maxLength={120} className="ui-input" />
            </Field>
            <Field label={r.phone}>
              <input id="ref-phone" name="phone" inputMode="tel" dir="ltr" className={`${inputCls} num`} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={r.email} optional={t.common.optional}>
                <input id="ref-email" name="email" type="email" dir="ltr" className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={r.note} optional={t.common.optional}>
                <input name="note" maxLength={500} className="ui-input" />
              </Field>
            </div>
            <p className="text-xs text-muted sm:col-span-2">{r.noPromise}</p>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {r.submit}
              </button>
            </div>
          </StayForm>
        </Card>

        <Card title={r.mine}>
          {referrals.length === 0 ? (
            <Empty>{r.none}</Empty>
          ) : (
            <ul id="my-referrals" className="grid gap-2 text-sm">
              {referrals.map((x) => (
                <li key={x.ref} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                  <bdi className="font-semibold text-ink">{x.company_name}</bdi>
                  <span className="flex items-center gap-2 text-xs text-muted">
                    <span className="num">{formatDate(x.created_at)}</span>
                    {x.active ? <Pill tone="green">{r.active}</Pill> : <Pill tone="gray">{r.received}</Pill>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
