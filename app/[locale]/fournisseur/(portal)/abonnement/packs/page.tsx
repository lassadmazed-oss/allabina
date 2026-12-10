import PackBenefits from '@/components/PackBenefits'
import PackPrice from '@/components/PackPrice'
import { StayForm, StayToast } from '@/components/PartnerPageLive'
import { DoorHead } from '@/components/espaces/kit'
import { Banner, Flash, btnPrimary, btnSmall } from '@/components/ui'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { requestPackAction } from '@/lib/actions/partners'
import { requireSupplier } from '@/lib/auth'
import { formatDate, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { getLaunchOffer, getPackSettings, getPacks, getRunningPack, getSubscriptions } from '@/lib/partner-queries'
import { launchLeft, launchOpen, packAudience, packFits, packPeriods } from '@/lib/partners'
import { fill } from '@/lib/lbina-text'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).pack.choiceTitle }
}

const COLUMNS: Record<number, string> = { 1: '', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' }

/**
 * P5 — «ترقية» / «اختار باك» (07/12/2026): الباكات المعروضة لمهنتو، بلغتها، من الإدارة (الأثمان والحدود موش
 * مكتوبة هنا). يختار الباك والمدّة (بالشهر ولّا بالعام، من الطرق اللي يتباع بيها) ويطلبو: الطلب يوصل الفريق،
 * يتّصل، يفوتر ويفعّل — لا دفع من هنا. النتيجة في راس «الباك والفواتير».
 */
export default async function PackChoicePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const s = t.subs
  const e = ep(locale).pack
  const session = await requireSupplier(locale)

  const [allPacks, running, subscriptions, offer, settings, { data: supplier }] = await Promise.all([
    getPacks(),
    getRunningPack(session.supplierId),
    getSubscriptions(session.supplierId),
    getLaunchOffer(),
    getPackSettings(),
    sb().from('suppliers').select('requested_pack, requested_period, trade').eq('id', session.supplierId).maybeSingle(),
  ])
  const trade = (supplier?.trade as string | undefined) ?? null
  const audience = packAudience(trade)
  const packs = allPacks.filter((x) => packFits(x, trade))
  const firstTime = subscriptions.length === 0
  // owner 10/12/2026: the welcome months are for a first paid subscription (none before but cancelled ones)
  const welcomed = subscriptions.every((s) => s.status === 'cancelled')
  // the running pack says so; a pack paid for that starts later says when (09/12/2026), instead of «ask for it»
  const today = todayIso()
  const next = subscriptions.filter((x) => x.status === 'active' && x.starts_on > today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0] ?? null

  return (
    <>
      {/* compact (manager 09/12/2026): the one-row head; on a phone the packs sit side by side and swipe (one card at a
          time), what a pack gives folds under one line (open from 1024px); the period is two chips: its two prices, with
          their words, are just above in the card. On a short desktop screen a pack shows its first 6 lines and «all it
          gives» under them (styles/v4/company-space.css, #pack-choices) */}
      <DoorHead title={e.choiceTitle} lead={e.choiceLede} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      {firstTime && launchOpen(offer) && (
        <div className="mb-3">
          <Banner tone="ok">
            {p.launchTitle}: {p.launchRate} <span className="num font-bold">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num font-bold">{formatQuantity(offer.months)}</span> · {p.launchLeft}:{' '}
            <span className="num font-bold">{formatQuantity(launchLeft(offer))}</span>
          </Banner>
        </div>
      )}
      {settings.annual_discount_rate > 0 && (
        <p id="annual-offer" className="mb-3 rounded-[18px] border border-line bg-surface px-4 py-3 text-sm text-ink">
          {p.annualOffer} <span className="num font-bold text-gold">{formatPercent(settings.annual_discount_rate)}</span>
        </p>
      )}

      {/* id="packs": غلطة طلب الباك (pack_required، pack_trade) تركّز هنا (lib/partner-page.ts STAY_FIELDS) */}
      <section id="packs" className="scroll-mt-28">
      <ul id="pack-choices" className={`grid gap-3 scroll-mt-28 ${COLUMNS[packs.length] ?? 'md:grid-cols-3'}`}>
        {packs.map((pack) => (
          <li key={pack.code} className={`flex flex-col rounded-[22px] border-[1.5px] bg-surface p-4 shadow-xs ${running?.pack_code === pack.code ? 'border-ink' : pack.featured ? 'border-gold-light' : 'border-line'}`}>
            <h2 className="display text-lg font-semibold text-ink">
              {nameOf(locale, pack)}
              {running?.pack_code === pack.code && (
                <span id="pack-current" className="ms-2 align-middle text-xs font-semibold text-ok">
                  · {e.active}
                </span>
              )}
            </h2>
            {pack.is_free ? (
              <>
                <p className="mt-1">
                  <span className="display text-2xl font-extrabold text-ok">{p.freeTag}</span>
                </p>
                <p className="text-xs text-muted">{p.freeNote}</p>
              </>
            ) : (
              <PackPrice pack={pack} annualRate={settings.annual_discount_rate} locale={locale} t={t} />
            )}
            <details className="cs-perks is-wide-open mt-2">
              <summary>
                <span className="cs-perks-head">{e.choicePerks}</span>
                <span className="cs-perks-all">{e.choicePerksAll}</span>
              </summary>
              {packPeriods(pack).includes('year') && packPeriods(pack).length > 1 ? (
                <>
                  <div className="pk-when-month">
                    <PackBenefits pack={pack} audience={audience} t={t} dense locale={locale} welcomed={welcomed} />
                  </div>
                  <div className="pk-when-year">
                    <PackBenefits pack={pack} audience={audience} t={t} dense locale={locale} welcomed={welcomed} year />
                  </div>
                </>
              ) : (
                <PackBenefits pack={pack} audience={audience} t={t} dense locale={locale} welcomed={welcomed} year={packPeriods(pack)[0] === 'year'} />
              )}
            </details>
            <div className="mt-auto pt-3">
              {pack.is_free ? null : next?.pack_code === pack.code ? (
                <p id="pack-next" className="text-sm font-semibold text-ok">
                  {fill(e.next, { pack: nameOf(locale, pack), date: formatDate(next.starts_on) })}
                </p>
              ) : supplier?.requested_pack === pack.code ? (
                <p className="text-sm font-semibold text-ok">{supplier.requested_period === 'year' ? s.askedYear : supplier.requested_period === 'month' ? s.askedMonth : p.requested}</p>
              ) : (
                <StayForm name="pack_request" stay={stayEspaceAction} action={requestPackAction} className="grid gap-2.5">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="pack_code" value={pack.code} />
                  {/* «هو يختار»: بالشهر ولّا بالعام — كان الباك يتباع بالاثنين */}
                  {packPeriods(pack).length > 1 ? (
                    <fieldset className="cs-periods">
                      <legend>{s.choose}</legend>
                      {packPeriods(pack).map((period, index) => (
                        <label key={period}>
                          <input id={`period-${pack.code}-${period}`} type="radio" name="period" value={period} defaultChecked={index === 0} className="accent-brand" />
                          {period === 'year' ? s.byYear : s.byMonth}
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <input type="hidden" name="period" value={packPeriods(pack)[0] ?? 'month'} />
                  )}
                  <div>
                    <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                      {p.requestPack}
                    </button>
                  </div>
                </StayForm>
              )}
            </div>
          </li>
        ))}
      </ul>
      </section>
      <p className="mt-2 text-xs leading-5 text-muted">{p.howBody}</p>
      <StayToast close={t.safhati.packs.close} />
    </>
  )
}
