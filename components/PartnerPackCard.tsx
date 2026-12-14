import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { Banner, Card, Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { addPartnerFollowupAction, cancelSubscriptionAction, setPartnerTradeAction, startSubscriptionNowAction, subscribePartnerAction } from '@/lib/actions/partners'
import { formatDate, formatMoney, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { todayIso } from '@/lib/form'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { getBranchCounts, getFollowups, getInvoices, getLaunchOffer, getPackSettings, getPacks, getSubscriptions } from '@/lib/partner-queries'
import { isPeriod, isRunning, launchLeft, launchOpen, packBranches, packFits, partnerSlug, periodMonths, proposedStart, replacedOf, SUBSCRIPTION_MONTHS, tradeHasBranches, TRADES, TRIAL_PACK, trialEligible, upgradesNow } from '@/lib/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import TrialStart from '@/components/admin/areas/partners/TrialStart'

/**
 * بطاقة «الباك والاشتراك» في صفحة الشريك عند الإدارة.
 *
 * من هنا يُشترك للشريك: الباك، تاريخ البدء، المدّة. الاشتراك يُخرج فاتورته في نفس
 * العملية، وتُفتح لتُطبع. «نفوترو باليد من الإدارة، والخلاص موش داخل المنصّة».
 */
export default async function PartnerPackCard({
  supplier,
  rights,
  locale,
  t,
}: {
  supplier: { id: string; ref: string; status: string; trade: string; requested_pack: string | null; requested_period?: string | null }
  /** كلّ عملية بعلامتها (25/11/2026): يبدّل نوع الشريك من يفعّل الحسابات، يشترك له من يسيّر الاشتراكات، ويكتب المتابعة من يتابع */
  rights: { trade: boolean; subscribe: boolean; followup: boolean; /** the invoices (lib/partner-office.ts): not the sales agent's */ money?: boolean }
  locale: Locale
  t: Dict
}) {
  const [packs, subscriptions, invoices, offer, settings, followups, branchCounts] = await Promise.all([
    getPacks(false),
    getSubscriptions(supplier.id),
    rights.money === false ? Promise.resolve([]) : getInvoices({ supplierId: supplier.id }),
    getLaunchOffer(),
    getPackSettings(),
    getFollowups(supplier.id),
    getBranchCounts([supplier.id]),
  ])
  // الفروع الزايدة على الباك (04/12/2026): تتزاد في الفاتورة اللي تخرج من هنا — per pack since 10/12/2026 (owner)
  const branchCount = tradeHasBranches(supplier.trade) ? (branchCounts.get(supplier.id) ?? 0) : 0
  const o = packOfferText(locale)
  // owner 10/12/2026: the welcome months, on a first subscription (none but cancelled ones before)
  const firstPaid = subscriptions.every((s) => s.status === 'cancelled')
  const p = t.partners
  const today = todayIso()
  const running = subscriptions.find((s) => isRunning(s, today)) ?? null
  const packName = (code: string) => nameOf(locale, packs.find((x) => x.code === code)) || code
  // يُشترك في باكٍ مدفوع، معروضٍ لمهنة هذا الشريك. المجّاني لا اشتراك فيه: يُعطى بلا طلب.
  const active = packs.filter((x) => x.is_active && !x.is_free && packFits(x, supplier.trade))
  // each pack bills its own branches: the select cannot follow the choice, so the hint names each pack's monthly cost
  const billed = active.flatMap((x) => {
    const b = packBranches(x, branchCount)
    return b ? [{ pack: x, count: b.count, monthly: Math.round(b.count * b.monthlyPrice * 1000) / 1000 }] : []
  })
  const firstTime = subscriptions.length === 0
  // «التجربة 3 شهور» (14/12/2026): قبل أيّ باك، للمزوّدين برك؛ الحساب اللي يستنّى يتفعّل معاها لمن يفعّل الحسابات
  const trial = trialEligible(supplier.trade, subscriptions, settings.trial_months) && packs.some((x) => x.is_trial) && (supplier.status === 'active' || (supplier.status === 'pending' && rights.trade))
  const invoiceOf = (subscriptionId: string) => invoices.find((i) => i.subscription_id === subscriptionId)
  // a pack an upgrade replaced (09/12/2026): «Remplacé par le pack Premium le 09/12/2026» under its pill
  const replaced = (reason: string | null) => {
    const r = replacedOf(reason)
    return r ? <span className="mt-1 block text-xs text-ink-soft">{p.replacedBy.replace('{pack}', packName(r.pack)).replace('{date}', formatDate(r.date))}</span> : null
  }
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  // a paid upgrade starts today and replaces the running pack (09/12/2026); a renewal waits for its end
  const runningPack = running ? (packs.find((x) => x.code === running.pack_code) ?? null) : null
  const proposedPack = active.find((x) => x.code === supplier.requested_pack) ?? active[0]
  // a renewal starts after the last pack still to run, a queued one included (money walk 09/12/2026: the running pack's end
  // fell on a Premium already waiting, so the proposed date was refused «pack_overlap» on the first press)
  const coveredUntil = subscriptions
    .filter((s) => s.status === 'active' && s.ends_on > today)
    .reduce<string | undefined>((last, s) => (!last || s.ends_on > last ? s.ends_on : last), undefined)
  const start = proposedStart(today, coveredUntil, !!proposedPack && upgradesNow(proposedPack, runningPack))

  return (
    <div id="pack" className="mt-5 scroll-mt-4">
      <Card title={p.subscribeTitle} hint={p.subscribeHint}>
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="grid gap-3">
            <form action={setPartnerTradeAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="supplier_id" value={supplier.id} />
              <div className="min-w-48 flex-1">
                <Field label={p.trade}>
                  <select id="partner-trade" name="trade" defaultValue={supplier.trade} disabled={!rights.trade} className="ui-input">
                    {TRADES.map((x) => (
                      <option key={x} value={x}>
                        {p.trades[x]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {rights.trade && (
                <button type="submit" className={btnGhost}>
                  {t.common.save}
                </button>
              )}
            </form>

            <div className="rounded-lg bg-canvas px-3 py-2 text-sm">
              <p className="text-xs text-muted">{p.currentPack}</p>
              {running ? (
                <p id="running-pack" className="font-semibold text-ink">
                  {packName(running.pack_code)} · {p.until} <span className="num">{formatDate(running.ends_on)}</span>
                </p>
              ) : (
                <p className="text-muted">{p.noPack}</p>
              )}
              {running && supplier.status === 'active' && (
                <Link href={`/${locale}/partenaires/${partnerSlug(supplier.ref)}`} className="text-xs font-semibold text-brand underline underline-offset-4">
                  {p.see}
                </Link>
              )}
            </div>
            {supplier.requested_pack && (
              <Banner tone="info">
                {p.wantsPack} «{packName(supplier.requested_pack)}»{isPeriod(supplier.requested_period) ? ` · ${supplier.requested_period === 'year' ? t.subs.byYear : t.subs.byMonth}` : ''}{' '}
                <Link href={`/${locale}/admin/abonnements#demande-${supplier.id}`} className="font-semibold underline underline-offset-4">
                  {t.subs.title}
                </Link>
              </Banner>
            )}
          </div>

          {rights.subscribe && trial && (
            <TrialStart locale={locale} supplierId={supplier.id} pending={supplier.status === 'pending'} months={settings.trial_months} asked={supplier.requested_pack === TRIAL_PACK} back={`/${locale}/admin/fournisseurs/${supplier.id}?open=pack`} />
          )}
          {rights.subscribe &&
            (supplier.status !== 'active' ? (
              <Banner tone="warn">{t.err.partner_inactive}</Banner>
            ) : (
              <form action={subscribePartnerAction} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="supplier_id" value={supplier.id} />
                <div className="sm:col-span-3">
                  <Field label={p.pack}>
                    <select id="sub-pack" name="pack_code" required defaultValue={supplier.requested_pack ?? active[0]?.code} className="ui-input">
                      {active.map((x) => (
                        <option key={x.code} value={x.code}>
                          {`${nameOf(locale, x)} — ${formatMoney(x.monthly_price, locale)} / ${p.perMonth}${x.sells_annual && x.annual_price !== null ? ` · ${formatMoney(x.annual_price, locale)} / ${t.subs.perYear}` : ''}${firstPaid && (x.welcome_free_months ?? 0) > 0 ? ` · ${o.welcomeTag(x.welcome_free_months ?? 0)}` : ''}`}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label={p.startsOn}>
                    <input id="sub-start" name="starts_on" type="date" dir="ltr" required defaultValue={start} className="ui-input" />
                  </Field>
                </div>
                <Field label={p.months}>
                  <select id="sub-months" name="months" defaultValue={String(isPeriod(supplier.requested_period) ? periodMonths(supplier.requested_period) : 12)} dir="ltr" className="ui-input">
                    {SUBSCRIPTION_MONTHS.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </Field>
                {running && start < running.ends_on && (
                  <p id="sub-replaces" className="text-xs font-semibold text-ink-soft sm:col-span-3">
                    {p.replacesHint.replace('{old}', packName(running.pack_code)).replace('{date}', formatDate(start))}
                  </p>
                )}
                {billed.length > 0 && (
                  <p id="sub-branches" className="text-xs font-semibold text-ink-soft sm:col-span-3">
                    {p.branchesLine}:{' '}
                    {billed.map((b) => (
                      <span key={b.pack.code} className="block">
                        <bdi>{nameOf(locale, b.pack)}</bdi>: <span className="num">{formatQuantity(b.count)}</span> · <span className="num">{formatMoney(b.monthly, locale)}</span> {p.perMonth}
                        <AmountWords amount={b.monthly} locale={locale} />
                      </span>
                    ))}
                  </p>
                )}
                {firstTime && launchOpen(offer) && (
                  <p className="text-xs font-semibold text-gold sm:col-span-3">
                    {p.launchTitle}: {p.launchRate} <span className="num">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num">{formatQuantity(offer.months)}</span> · {p.launchLeft}:{' '}
                    <span className="num">{formatQuantity(launchLeft(offer))}</span>
                  </p>
                )}
                {settings.annual_discount_rate > 0 && (
                  <p id="annual-hint" className="text-xs text-ink-soft sm:col-span-3">
                    {p.annualOffer} <span className="num font-bold">{formatPercent(settings.annual_discount_rate)}</span>
                  </p>
                )}
                <div className="sm:col-span-3">
                  <button type="submit" className={btnPrimary}>
                    {p.subscribe}
                  </button>
                </div>
              </form>
            ))}
        </div>

        <div id="followups" className="mt-5">
          <h3 className="mb-2 text-xs font-semibold text-muted">{p.fuHistory}</h3>
          {rights.followup && (
            <form action={addPartnerFollowupAction} className="mb-2 flex items-center gap-1.5">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="supplier_id" value={supplier.id} />
              <input name="note" required minLength={2} maxLength={500} aria-label={p.fuNote} placeholder={p.fuNote} className={`${inputCls} min-w-0 flex-1`} />
              <button type="submit" className={`${btnPrimary} ${btnSmall} shrink-0`}>
                {p.fuSave}
              </button>
            </form>
          )}
          {followups.length === 0 ? (
            <p className="text-sm text-muted">{p.fuNone}</p>
          ) : (
            <ul className="grid gap-1.5">
              {followups.map((f) => (
                <li key={f.id} className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink">
                  <span className="num text-xs text-muted">{formatDate(f.created_at)}</span>
                  {f.author && <span className="ms-2 text-xs text-muted">{f.author}</span>}
                  <span className="mt-0.5 block">{f.note}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <h3 className="mt-5 mb-2 text-xs font-semibold text-muted">{p.history}</h3>
        {subscriptions.length === 0 ? (
          <Empty>{p.noPack}</Empty>
        ) : (
          <div className="table-wrap">
            <table id="partner-subscriptions">
              <thead>
                <tr>
                  <th className="ui-th">{p.pack}</th>
                  <th className="ui-th">{p.period}</th>
                  {rights.money !== false && <th className="ui-th">{p.invoice}</th>}
                  <th className="ui-th">{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((s) => {
                  const invoice = invoiceOf(s.id)
                  return (
                    <tr key={s.id} className={s.status === 'cancelled' ? 'text-muted' : ''}>
                      <td className={`${tdCls} font-semibold`}>
                        {packName(s.pack_code)}
                        {s.launch_offer && <span className="ms-2 text-xs font-semibold text-gold">{p.launchTitle}</span>}
                      </td>
                      <td className={`${tdCls} num text-xs`}>
                        {formatDate(s.starts_on)} {locale === 'ar' ? '←' : '→'} {formatDate(s.ends_on)}
                      </td>
                      {rights.money !== false && (
                      <td className="ui-td">
                        {invoice ? (
                          <>
                            <Link href={`/${locale}/admin/factures/${invoice.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                              {ltr(invoice.ref)}
                            </Link>{' '}
                            <span className="num text-xs text-muted">{formatMoney(invoice.amount_ttc, locale)}
                            <AmountWords amount={invoice.amount_ttc} locale={locale} /></span> <Pill tone={tone[invoice.status]}>{p.statuses[invoice.status]}</Pill>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      )}
                      <td className="ui-td">
                        {s.status === 'cancelled' ? (
                          <span title={s.cancel_reason ?? ''}>
                            <Pill tone="red">{p.statuses.cancelled}</Pill>
                            {replaced(s.cancel_reason)}
                          </span>
                        ) : rights.subscribe && s.ends_on > today ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {/* a pack approved before 09/12/2026 waits for the running one: «start it today» (not a renewal) */}
                            {s.starts_on > today && running?.pack_code !== s.pack_code && (
                              <form action={startSubscriptionNowAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="subscription_id" value={s.id} />
                                <button type="submit" id={`start-now-${s.id}`} className={`${btnPrimary} ${btnSmall}`}>
                                  {p.startNow}
                                </button>
                              </form>
                            )}
                          <form id={`sub-cancel-${s.id}`} action={cancelSubscriptionAction} className="flex flex-wrap items-center gap-1.5 [&>.ak-field-msg]:basis-full">
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="subscription_id" value={s.id} />
                            <FieldMessages messages={{ reason: t.err.reason_required }} fallback={t.err.generic} />
                            <input name="reason" required minLength={3} aria-label={t.expenses.cancelReason} placeholder={t.expenses.cancelReason} className={`${inputCls} w-40`} />
                            <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                              {p.cancelSubscription}
                            </button>
                          </form>
                          </div>
                        ) : (
                          <Pill tone={isRunning(s, today) ? 'green' : 'gray'}>{isRunning(s, today) ? t.common.active : '—'}</Pill>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
