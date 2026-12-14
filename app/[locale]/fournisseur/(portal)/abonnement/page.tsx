import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import Link from 'next/link'
import RenewalNotice from '@/components/RenewalNotice'
import CopyLink from '@/components/partenaire/CopyLink'
import { DoorHead } from '@/components/espaces/kit'
import { Card, Empty, Flash, Pill, btnGhost, btnGold, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { requireSupplier } from '@/lib/auth'
import { companyPhoneHref, companyPhoneLabel, companyWhatsappHref } from '@/lib/company'
import { referralPath, whatsappShare } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { formatDate, formatMoney, formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill, monthsText } from '@/lib/lbina-text'
import { isPaymentPref } from '@/lib/partner-page'
import { getInvoices, getPackSettings, getPacks, getRenewalState, getRequestedPayments, getSubscriptions, type PackInvoice } from '@/lib/partner-queries'
import { TRIAL_PACK, isPeriod, packFits, periodPrice } from '@/lib/partners'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { todayIso } from '@/lib/form'
import { withholdingOf } from '@/lib/retenue'
import { SITE_URL } from '@/lib/seo'
import { sb } from '@/lib/supabase'
import { limitText } from '@/lib/pack-limits'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).pack.title }
}

/**
 * P5 «الباك والفواتير» (07/12/2026، «استوديو التصميم»): وضوح تامّ في الاشتراك.
 *   · بطاقة فحمية للباك النشط: الاسم والثمن، مفعّل إلى…، مستعمل x من y قطعة (والتصاور)؛ وأزرار فورية: «ترقية
 *     للباك المميّز» (/abonnement/packs) · «تحميل البروفورما» · «كشف الفواتير».
 *   · طلب باك وصل: «مبروك» بالبروفورما وواتساب الفريق (#merci).
 *   · وثائقي: البروفورما اللي تستنّى، والفواتير بالأداء والخصم من المورد والصافي (نفس حساب الفاتورة).
 *   · الإحالة: رابط شخصي (suppliers.referral_code) للواتساب، والشركات اللي دخلت بيه.
 * لا دفع من هنا: الطلب يوصل الفريق، فيتّصل، يفوتر، ويفعّل.
 */
export default async function PartnerSubscriptionPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.safhati
  const e = ep(locale).pack
  const session = await requireSupplier(locale)
  const portal = `/${locale}/fournisseur`

  const [st, allPacks, invoices, settings, renewal, payments, { data: supplier }, { data: joined }, subscriptions] = await Promise.all([
    getPartnerState(session.supplierId, portal),
    getPacks(),
    getInvoices({ supplierId: session.supplierId }),
    getPackSettings(),
    getRenewalState(session.supplierId),
    getRequestedPayments(session.supplierId),
    sb().from('suppliers').select('requested_pack, requested_period, pack_requested_at').eq('id', session.supplierId).maybeSingle(),
    sb().from('suppliers').select('ref, company_name, status, created_at').eq('referred_by', session.supplierId).order('created_at', { ascending: false }).limit(50),
    getSubscriptions(session.supplierId),
  ])
  // الخصم من المورد والصافي (04/12/2026، «زيد الخصم والصافي في فضاء الشريك زادة»): بنفس حساب الفاتورة
  const rsOf = (i: PackInvoice) => (i.status === 'cancelled' ? null : withholdingOf(i.amount_ttc, settings.withholding_rate, settings.withholding_threshold))
  const anyWithholding = invoices.some((i) => rsOf(i) !== null)
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  // the trial pack is not sold (is_active false): its name comes from the running pack row
  // the trial pack is not sold (is_active false): its row comes from the running pack (st.packRow)
  const packName = (code: string) => {
    const row = allPacks.find((x) => x.code === code) ?? (st.packRow?.code === code ? st.packRow : undefined)
    return row ? nameOf(locale, row) : code
  }

  const running = st.pack
  // a pack paid for that starts later (a renewal, or one approved before 09/12/2026): «Premium à partir du 09/01/2027»
  const today = todayIso()
  const next = subscriptions.filter((x) => x.status === 'active' && x.starts_on > today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0] ?? null
  const runningRow = st.packRow
  // the subscription running today: a year one says «اشتراك 12 شهر» next to the monthly price (10/12/2026)
  const current = running ? (subscriptions.find((x) => x.status === 'active' && x.pack_code === running.pack_code && x.starts_on <= today && x.ends_on >= today) ?? null) : null
  // «التجربة 3 شهور» (14/12/2026): ببلاش وبلا فاتورة — موش «باك نشط» بسوم 0
  const onTrial = running?.pack_code === TRIAL_PACK
  const paid = !!running && !running.is_free && !onTrial
  // «ترقية للباك المميّز» برك كي يكون فما باك أغلى يناسب مهنتو؛ اللي عندو الأعلى يقرا «بدّل الباك»
  // a dearer pack already paid for and waiting (09/12/2026) counts: on the top pack, «change» instead of «upgrade»
  const nextRow = next ? (allPacks.find((x) => x.code === next.pack_code) ?? null) : null
  const highest = nextRow && runningRow && (nextRow.price_on_request || nextRow.monthly_price > runningRow.monthly_price) ? nextRow : runningRow
  const canUpgrade =
    paid &&
    !!highest &&
    !highest.price_on_request &&
    allPacks.some((x) => x.code !== highest.code && !x.is_free && packFits(x, st.trade) && (x.price_on_request || x.monthly_price > highest.monthly_price))
  const requested = allPacks.find((x) => x.code === supplier?.requested_pack && !x.is_free) ?? null
  const requestedPeriod = isPeriod(supplier?.requested_period as string | null) ? (supplier?.requested_period as 'month' | 'year') : null
  const requestedPayment = payments.get(session.supplierId)
  const cycle = requestedPeriod === 'year' ? k.packs.byYear : k.packs.byMonth
  const proformaAmount = requested && !requested.price_on_request ? periodPrice(requested, requestedPeriod ?? 'month', settings.annual_discount_rate) : null

  // «مستعمل x من y»: القطع (المزوّد)، النماذج (المعماري)، مشاريع ملفّ الأعمال (المعماري الداخلي)، والتصاور
  const used =
    st.space === 'supplier'
      ? st.itemsMax === null
        ? fill(e.usedItems, { x: formatNumber(st.items), y: '∞' })
        : fill(e.usedItems, { x: formatNumber(st.items), y: formatNumber(st.itemsMax) })
      : st.space === 'architect'
        ? st.trade === 'architecte'
          ? fill(e.usedModels, { x: formatNumber(st.items) })
          : fill(e.usedProjects, { x: formatNumber(st.items), y: formatNumber(st.itemsMax ?? st.items) })
        : null
  const photos = fill(e.usedPhotos, { x: formatNumber(st.photos), y: limitText(st.photosAllowed, '∞', formatNumber) })

  const referral = st.referralCode ? `${SITE_URL}${referralPath(locale, st.referralCode)}` : null
  const referred = (joined ?? []) as { ref: string; company_name: string; status: string; created_at: string }[]

  return (
    <>
      {/* compact (manager 09/12/2026): the one-row head; the invoices fold under one line on a phone (open as a card from
          1024px); the referral box folds under one line with its count (styles/v4/company-space.css, .cs-fold) */}
      <DoorHead title={e.title} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      <RenewalNotice state={renewal} locale={locale} t={t} />

      {/* بعد الطلب: «مبروك» بالملخّص، الفاتورة الأولية، وواتساب الفريق — الطلب نفسو عند الإدارة في «طلبات الباكات» */}
      {requested && (
        <section id="merci" className="safhati-thanks mb-5 scroll-mt-28">
          <span className="safhati-thanks-icon">
            <Icon name="check" className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="display text-lg font-extrabold text-ink">{fill(k.thanks.title, { pack: nameOf(locale, requested) ?? requested.code })}</h2>
            <p className="mt-1 text-sm leading-7 text-ink-soft">
              {k.thanks.text} {k.thanks.call}{' '}
              <a href={companyPhoneHref()} className="num font-bold text-ink underline underline-offset-4">
                {ltr(companyPhoneLabel())}
              </a>
            </p>
            <p className="mt-1 text-xs font-semibold text-ink-soft">
              {cycle}
              {isPaymentPref(requestedPayment) && (
                <>
                  {' · '}
                  {k.thanks.payment}: {k.packs.pay[requestedPayment]}
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                id="whatsapp-team"
                href={companyWhatsappHref(fill(k.thanks.waText, { company: st.company, pack: nameOf(locale, requested) ?? requested.code, cycle }))}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className={btnGhost}
              >
                <Icon name="chat" className="size-4" />
                {k.thanks.whatsapp}
              </a>
            </div>
          </div>
        </section>
      )}

      {/* بطاقة فحمية للباك النشط */}
      <section id="pack-active" className="mb-3 flex flex-wrap items-center justify-between gap-4 rounded-[22px] bg-ink p-5 text-white shadow-[0_18px_40px_-18px_rgb(20_23_26/0.45)] sm:p-6">
        <div className="min-w-0">
          <span className="inline-flex rounded-full border border-gold-light/40 bg-gold-light/15 px-2.5 py-0.5 font-display text-xs font-medium text-gold-light">{onTrial ? packOfferText(locale).trialTag : paid ? e.active : running ? e.free : e.none}</span>
          {running ? (
            <>
              <h2 id="my-pack" className="display mt-2 text-xl font-bold sm:text-2xl">
                {packName(running.pack_code)}
                {paid && runningRow && !runningRow.price_on_request && (
                  <span className="num ms-2 text-base font-semibold text-white/85">
                    · {formatMoney(runningRow.monthly_price, locale)} {e.perMonth}
                  </span>
                )}
              </h2>
              {paid && runningRow && !runningRow.price_on_request && (
                <span className="text-white/70 [&_*]:!text-white/70">
                  <AmountWords amount={runningRow.monthly_price} locale={locale} />
                </span>
              )}
              <p className="mt-1 text-xs leading-6 text-white/75">
                {paid && running.ends_on && (
                  <>
                    {fill(e.until, { date: formatDate(running.ends_on) })}
                    {' · '}
                    {current && current.months > 1 && (
                      <>
                        <span id="pack-term">{fill(e.term, { months: monthsText(t.lbina, current.months) })}</span>
                        {' · '}
                      </>
                    )}
                  </>
                )}
                {used && (
                  <>
                    <span id="pack-used">{used}</span>
                    {' · '}
                  </>
                )}
                <span id="pack-photos">{photos}</span>
              </p>
              {next && (
                <p id="pack-next" className="mt-1 text-sm font-semibold text-gold-light">
                  {fill(e.next, { pack: packName(next.pack_code), date: formatDate(next.starts_on) })}
                </p>
              )}
            </>
          ) : (
            <>
              <h2 id="my-pack" className="display mt-2 text-xl font-bold">
                {e.none}
              </h2>
              {next ? (
                <p id="pack-next" className="mt-1 text-sm font-semibold text-gold-light">
                  {fill(e.next, { pack: packName(next.pack_code), date: formatDate(next.starts_on) })}
                </p>
              ) : (
                <p className="mt-1 text-xs leading-6 text-white/75">{e.noneHint}</p>
              )}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link id="pack-upgrade" href={`${portal}/abonnement/packs`} className={btnGold}>
            {paid ? (canUpgrade ? e.upgrade : e.change) : e.choose} <span aria-hidden="true">{locale === 'ar' ? '←' : '→'}</span>
          </Link>
          {requested && (
            <Link id="proforma-link" href={`${portal}/abonnement/proforma`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 font-display text-sm font-medium text-white transition hover:bg-white/10">
              <Icon name="file" className="size-4" />
              {e.proforma}
            </Link>
          )}
          {invoices.length > 0 && (
            <Link id="pack-statement" href={`${portal}/abonnement/kashf`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/30 px-4 font-display text-sm font-medium text-white transition hover:bg-white/10">
              {e.statement}
            </Link>
          )}
        </div>
      </section>

      {/* البروفورما اللي تستنّى */}
      {requested && (
        <Card title={e.docs} className="mb-3">
          <div className="table-wrap">
            <table id="my-proforma">
              <thead>
                <tr>
                  <th className="ui-th">{e.colDoc}</th>
                  <th className="ui-th">{e.colDate}</th>
                  <th className="ui-th">{e.colAmount}</th>
                  <th className="ui-th">{e.colState}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="ui-td">
                    <Link href={`${portal}/abonnement/proforma`} className="font-semibold text-ink underline-offset-4 hover:underline">
                      {fill(e.proformaRow, { pack: nameOf(locale, requested) ?? requested.code })}
                    </Link>
                    <span className="block text-xs text-muted">{cycle}</span>
                  </td>
                  <td className={`${tdCls} num text-muted`}>{formatDate(supplier?.pack_requested_at as string | null)}</td>
                  <td className={`${tdCls} num font-semibold`}>
                    {proformaAmount === null ? (
                      e.onRequest
                    ) : (
                      <>
                        {formatMoney(proformaAmount, locale)}
                        <AmountWords amount={proformaAmount} locale={locale} />
                      </>
                    )}
                  </td>
                  <td className="ui-td">
                    <Pill tone="amber">{e.waiting}</Pill>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <details id="invoices-fold" className="cs-fold is-wide-open">
        <summary>
          <span>
            {p.invoices} <small className="num">({formatNumber(invoices.length)})</small>
          </span>
        </summary>
        <div className="cs-fold-body">
          {invoices.length === 0 ? (
            <Empty>{p.noInvoices}</Empty>
          ) : (
            <>
            {/* a phone or a tablet (manager 09/12/2026, the owner: «the table scrolls sideways, the amount in words 5 lines
                tall»): one row per invoice, ref + pack + amount + state + «Imprimer»; the words are on the invoice itself.
                The full table (HT, VAT, withholding, net, in words) from 1600px (company-space.css, #my-invoice-rows) */}
            <ul id="my-invoice-rows" className="cs-inv-rows">
              {invoices.map((i) => {
                const rs = rsOf(i)
                const due = i.status === 'cancelled' || !rs ? i.amount_ttc : rs.net
                return (
                  <li key={i.id} className={i.status === 'cancelled' ? 'is-off' : undefined}>
                    <span className="cs-inv-what">
                      <b className="num">{ltr(i.ref)}</b>
                      <small>
                        {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr} · {monthsText(t.lbina, i.months)} ·{' '}
                        <span className="num">{formatDate(i.issued_on)}</span>
                      </small>
                    </span>
                    <span className="cs-inv-due">
                      <b className="num">{formatMoney(due, locale)}</b>
                      {rs && i.status !== 'cancelled' && <small>{p.netToPay}</small>}
                    </span>
                    <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                    <Link href={`/${locale}/fournisseur/abonnement/facture/${i.id}`} className={`${btnGhost} ${btnSmall}`}>
                      {p.print}
                    </Link>
                  </li>
                )
              })}
            </ul>
            <div className="table-wrap">
              <table id="my-invoices">
                <thead>
                  <tr>
                    <th className="ui-th">{p.invoice}</th>
                    <th className="ui-th">{p.pack}</th>
                    <th className="ui-th">{p.totalHT}</th>
                    <th className="ui-th">{p.vat}</th>
                    <th className="ui-th">{p.totalTTC}</th>
                    <th className="ui-th">{p.withholding}</th>
                    <th className="ui-th">{p.netToPay}</th>
                    <th className="ui-th">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => {
                    const rs = rsOf(i)
                    // الملغاة بلا صافي؛ تحت السقف الصافي = بالأداء
                    const net = i.status === 'cancelled' ? null : rs ? rs.net : i.amount_ttc
                    return (
                      <tr key={i.id}>
                        <td className="ui-td">
                          <span className="num font-semibold">{ltr(i.ref)}</span>
                          <span className="block text-xs text-muted">{formatDate(i.issued_on)}</span>
                        </td>
                        <td className="ui-td">
                          {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                          <span className="num block text-xs text-muted">
                            {monthsText(t.lbina, i.months)}
                          </span>
                        </td>
                        <td className={`${tdCls} num`}>
                          {formatMoney(i.amount_ht, locale)}
                          <AmountWords amount={i.amount_ht} locale={locale} />
                        </td>
                        <td className={`${tdCls} num text-muted`}>
                          {formatMoney(i.amount_vat, locale)}
                          <AmountWords amount={i.amount_vat} locale={locale} />
                        </td>
                        <td className={`${tdCls} num font-semibold`}>
                          {formatMoney(i.amount_ttc, locale)}
                          <AmountWords amount={i.amount_ttc} locale={locale} />
                        </td>
                        <td className={`${tdCls} num text-muted`}>
                          {rs ? (
                            <>
                              {ltr(`− ${formatMoney(rs.amount, locale)}`)}
                              <AmountWords amount={rs.amount} locale={locale} />
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={`${tdCls} num font-semibold`}>
                          {net === null ? (
                            '—'
                          ) : (
                            <>
                              {formatMoney(net, locale)}
                              <AmountWords amount={net} locale={locale} />
                            </>
                          )}
                        </td>
                        <td className="ui-td">
                          <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                          <Link href={`/${locale}/fournisseur/abonnement/facture/${i.id}`} className={`${btnGhost} ${btnSmall} ms-2`}>
                            {p.print}
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
          {anyWithholding && <p id="my-invoices-withholding" className="mt-3 text-xs leading-6 text-muted">{p.withholdingPartnerNote}</p>}
          {/* «كشف حسابي» (04/12/2026): فواتيرو إلى غاية نهار، بالأداء والخصم والصافي، ويتطبع */}
          {invoices.length > 0 && (
            <Link id="my-statement-link" href={`/${locale}/fournisseur/abonnement/kashf`} className={`${btnGhost} ${btnSmall} mt-3`}>
              {t.kashf.myTitle}
            </Link>
          )}
        </div>
      </details>

      {/* الإحالة: رابط خاصّ لمشاركة اللَّبنة مع شركاء آخرين */}
      <details id="parrainage" className="cs-fold mt-3 scroll-mt-28">
        <summary>
          <span>
            {e.referTitle} <small>{fill(e.referJoined, { n: formatNumber(referred.length) })}</small>
          </span>
        </summary>
        <div className="cs-fold-body grid gap-3">
          <p className="text-sm leading-6 text-muted">{e.referLede}</p>
          {referral && (
            <>
              <p className="text-xs font-semibold text-ink-soft">{e.referLink}</p>
              <CopyLink id="referral-link" url={referral} label={ep(locale).dash.copy} done={ep(locale).dash.copied} />
              <div>
                <a id="referral-share" href={whatsappShare(fill(e.referText, { url: referral }))} target="_blank" rel="noopener noreferrer nofollow" className={`${btnPrimary} ${btnSmall}`}>
                  <Icon name="chat" className="size-4" />
                  {e.referShare}
                </a>
              </div>
            </>
          )}
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-xs font-semibold text-ink-soft">{fill(e.referJoined, { n: formatNumber(referred.length) })}</p>
            {referred.length === 0 ? (
              <p className="text-sm text-muted">{e.referNone}</p>
            ) : (
              <ul id="referred" className="grid gap-1.5 text-sm">
                {referred.map((x) => (
                  <li key={x.ref} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line px-3 py-2">
                    <bdi className="font-semibold text-ink">{x.company_name}</bdi>
                    <span className="flex items-center gap-2 text-xs text-muted">
                      <span className="num">{formatDate(x.created_at)}</span>
                      {x.status === 'active' ? <Pill tone="green">{t.referral.active}</Pill> : <Pill tone="gray">{t.referral.received}</Pill>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>{e.noPromise}</span>
            <Link id="to-referral-form" href={`${portal}/parrainage`} className="font-semibold text-ink underline underline-offset-4">
              {e.referForm}
            </Link>
          </p>
        </div>
      </details>
    </>
  )
}
