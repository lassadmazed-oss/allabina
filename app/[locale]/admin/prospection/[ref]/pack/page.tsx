import { notFound } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { Tag } from '@/components/EspAdminParts'
import { PageHead } from '@/components/admin/kit'
import { btnGhost, btnGold, btnSmall } from '@/components/ui'
import { getAdSpaces } from '@/lib/ad-queries'
import { offerPackAction } from '@/lib/actions/esp-admin'
import { requireStaff } from '@/lib/auth'
import { liveAdsBySpace, offeredPackOf } from '@/lib/esp-admin-queries'
import { formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { fill } from '@/lib/lbina-text'
import { packOfferLines } from '@/lib/i18n/v4/pack-offer'
import { getPackSettings, getPacks } from '@/lib/partner-queries'
import { packFits, periodPrice, type Pack } from '@/lib/partners'
import { getProspectByRef } from '@/lib/prospect-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  return { title: `${espAdmin(toLocale(locale)).pitch.steps.pack} · ${decodeURIComponent(ref)}` }
}

/**
 * «عرض الباك والإشهار» (A2، «استوديو التصميم»، 07/12/2026): الخطوة الثانية في بطاقة الشريك. الباكات ومساحات الإشهار
 * بأسوامها الحقيقية من القاعدة (نفس اللي في /packs وفي العرض)، بالشهر وبالعام، كلّ مبلغ بالحروف. الكوميرسيال يختار
 * الباك اللي عرضو، يتكتب في البطاقة ويدخل في رسالة الواتساب. ما يتبعث شيء.
 * Admin compact (owner 08/12/2026, part B): no lede; back to the partner's card; the packs first in denser cards; the
 * ad spaces folded behind one line with their count.
 */
export default async function ProspectPackPage({ params, searchParams }: { params: Promise<{ locale: string; ref: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale: raw, ref } = await params
  const locale = toLocale(raw)
  const sp = await searchParams
  const t = getDict(locale)
  const pt = espAdmin(locale).pitch
  const pp = pt.packPage
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const prospectRead = getProspectByRef(decodeURIComponent(ref))
  const [prospect, packs, settings, spaces, live, offered] = await Promise.all([
    prospectRead,
    getPacks(true),
    getPackSettings(),
    getAdSpaces(true),
    liveAdsBySpace(tunisToday()),
    prospectRead.then((p) => (p ? offeredPackOf(p.id) : null)),
  ])
  if (!prospect) notFound()
  const rate = settings.annual_discount_rate

  // الباكات اللي تناسب مهنتو قبل، والباقي بعدها
  const fits = (p: Pack) => packFits(p, prospect.trade)
  const groups = [
    { key: 'suppliers', title: pp.suppliers, list: packs.filter((p) => p.audience !== 'architect') },
    { key: 'architects', title: pp.architects, list: packs.filter((p) => p.audience === 'architect' || p.audience === 'all' || !p.audience) },
  ]
    .map((g) => ({ ...g, list: g.list.filter((p, i, all) => all.findIndex((x) => x.code === p.code) === i) }))
    .filter((g) => g.list.length > 0)
    .sort((a, b) => Number(b.list.some(fits)) - Number(a.list.some(fits)))

  // المبلغ وبحذاه «/ الشهر»، والحروف تحتو
  const money = (v: number, per: string, id?: string) => (
    <div>
      <span id={id} className="num display text-xl font-bold text-ink">
        {formatMoney(v, locale)}
      </span>{' '}
      <span className="text-sm text-muted">{per}</span>
      <AmountWords amount={v} locale={locale} className="text-xs text-ink-soft" />
    </div>
  )

  return (
    <>
      <PageHead
        title={fill(pp.title, { company: prospect.company_name })}
        sub={ltr(prospect.ref)}
        back={{ href: `/${locale}/admin/prospection/${encodeURIComponent(prospect.ref)}`, label: t.admin3.commercial.backToCard }}
      />
      {sp.err && (
        <p role="alert" className="mb-2.5 rounded-[14px] border border-bad/30 bg-bad-soft px-4 py-2.5 text-sm font-semibold text-bad">
          {t.err.generic}
        </p>
      )}

      <div id="offer-packs" className="grid gap-3">
        {groups.map((g) => (
          <section key={g.key} aria-label={g.title}>
            <h2 className="mb-1.5 text-sm font-bold text-ink">
              {g.title}
              {rate > 0 && <span className="ms-2 text-xs font-normal text-muted">{fill(pp.yearRule, { rate: formatQuantity(rate) })}</span>}
            </h2>
            <ul className="grid grid-cols-2 gap-2 @2xl:grid-cols-3 @5xl:grid-cols-4">
              {g.list.map((p) => {
                const on = p.code === offered
                const year = p.sells_annual && !p.is_free && !p.price_on_request ? periodPrice(p, 'year', rate) : null
                return (
                  <li key={p.code} data-pack={p.code} className={`flex flex-col gap-1.5 rounded-[18px] border-[1.5px] p-3 ${on ? 'border-gold-light bg-[#fffaf0]' : 'border-line bg-white'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="display text-base text-ink">{nameOf(locale, p)}</strong>
                      {p.has_banner && <Tag tone="gold">{pp.banner}</Tag>}
                    </div>
                    {p.price_on_request ? (
                      <p className="font-display font-semibold text-ink">{pp.onRequest}</p>
                    ) : p.is_free ? (
                      <p className="font-display font-semibold text-ink">{pp.free}</p>
                    ) : (
                      <div className="grid gap-1">
                        {money(p.monthly_price, pp.perMonth, `pack-${p.code}-month`)}
                        {year !== null && (
                          <div className="text-sm">
                            <span className="num font-semibold text-ink">{formatMoney(year, locale)}</span> <span className="text-muted">{pp.perYear}</span>
                            <AmountWords amount={year} locale={locale} className="text-xs text-ink-soft" />
                          </div>
                        )}
                      </div>
                    )}
                    {/* owner 10/12/2026: the welcome months, the agencies and the unlimited photos, as /packs says them */}
                    {packOfferLines(locale, p, undefined, { bank: prospect.trade === 'banque' }).map((line) => (
                      <p key={line} className="text-xs leading-5 text-ink-soft" data-offer>
                        {line}
                      </p>
                    ))}
                    <div className="mt-auto pt-1">
                      {on ? (
                        <Tag tone="ok">✓ {pp.chosen}</Tag>
                      ) : (
                        canManage && (
                          <form action={offerPackAction}>
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={prospect.id} />
                            <input type="hidden" name="pack" value={p.code} />
                            <button type="submit" className={`${fits(p) ? btnGold : btnGhost} ${btnSmall}`}>
                              {pp.choose}
                            </button>
                          </form>
                        )
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        <details className="ak-fold" style={{ marginBottom: 0 }}>
          <summary>
            {pp.ads} <span className="num text-muted">· {formatQuantity(spaces.length)}</span>
          </summary>
          <div>
          <ul id="offer-ads" className="grid gap-2 @2xl:grid-cols-2">
            {spaces.map((s) => {
              const n = live.get(s.code) ?? 0
              return (
                <li key={s.code} data-space={s.code} className="grid gap-1 rounded-[18px] border border-line bg-white p-3">
                  <strong className="display text-ink">{nameOf(locale, s)}</strong>
                  <span className="text-sm leading-6 text-muted">{locale === 'fr' ? s.summary_fr : s.summary_ar}</span>
                  {s.monthly_price > 0 ? (
                    money(s.monthly_price, pp.perMonth)
                  ) : (
                    <p className="font-display font-semibold text-ink">{pp.adContact}</p>
                  )}
                  {n > 0 && <Tag tone="gray">{fill(pp.adActive, { n })}</Tag>}
                </li>
              )
            })}
          </ul>
          </div>
        </details>

        {canManage && offered && (
          <form action={offerPackAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={prospect.id} />
            <input type="hidden" name="pack" value="" />
            <button id="offer-clear" type="submit" className={`${btnGhost} ${btnSmall}`}>
              {pp.clear}
            </button>
          </form>
        )}
      </div>
    </>
  )
}
