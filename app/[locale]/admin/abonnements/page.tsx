import Link from 'next/link'
import ApproveRequestForm, { type ApprovePack } from '@/components/ApproveRequestForm'
import { Empty, MoreItem, Notice, PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Banner, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls } from '@/components/ui'
import { addPartnerFollowupAction, approvePackRequestAction, dismissPackRequestAction, sendPartnerReminderAction } from '@/lib/actions/partners'
import { started } from '@/lib/early-read'
import { requirePartnerMoney } from '@/lib/partner-office-guard'
import { getLastEmails } from '@/lib/emails'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { monthsText } from '@/lib/lbina-text'
import { todayIso } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getBranchCounts, getLaunchOffer, getPackFollowup, getPackSettings, getPacks, getRequestedPayments, getRunningSubscriptions, type FollowupRow } from '@/lib/partner-queries'
import { isPaymentPref } from '@/lib/partner-page'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { FOLLOWUP_KINDS, isTrialCode, annualPriceFor, daysBetween, isPeriod, isTrade, launchOpen, packFits, periodMonths, phoneLabel, proposedStart, tradeHasBranches, upgradesNow } from '@/lib/partners'
import KeepFold from '@/components/admin/kit/KeepFold'
import TrialStart from '@/components/admin/areas/partners/TrialStart'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).subs.title }
}

/**
 * طلبات الباكات (صاحب المشروع، 21/11/2026): «دخل، سجّل، بعث لنا الديتاي، واختار باك … كيفاش انا ماشي نقول
 * له اوكي هذايا؟ … الباك وحدها … والفاكتيراسيون وحدها».
 *
 * من فوق للتحت: الطلبات اللي تستنّى القبول (القبول يفعّل الحساب إذا مازال، يبدا الاشتراك، ويخرّج الفاتورة)،
 * ثمّ من يُتابَع (يقرب من نهايته، ينتظر التفعيل، انتهى، ما خذا شيء)، ثمّ الاشتراكات الجارية.
 * الفواتير في شاشتها (`/admin/factures`)، والأثمان في «الباكات والأثمان» (`/admin/packs`).
 * Admin compact (owner 08/12/2026, part B): no lede; how many requests wait on the title's line; the requests in a box
 * that scrolls; each kind of follow-up, and the running subscriptions, folded behind one line with its count.
 */
export default async function PackRequestsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  // speed (11/12/2026): the page's reads need no session: they start with the session check (a refused session drops
  // them); the follow-up starts as soon as the pack settings arrive, the extra branches as soon as the follow-up does
  const settingsRead = started(getPackSettings())
  const followupRead = started(settingsRead.then((x) => getPackFollowup(x.renewal_notice_days)))
  const reads = started(
    Promise.all([
      getPacks(false),
      settingsRead,
      getLaunchOffer(),
      followupRead,
      getLastEmails(),
      getRunningSubscriptions(),
      getRequestedPayments(),
      // الفروع الزايدة لكلّ طلب (04/12/2026): نفس حساب الفاتورة
      followupRead.then((rows) => getBranchCounts(rows.filter((r) => r.kind === 'requested').map((r) => r.id))),
    ]),
  )
  const session = await requirePartnerMoney(locale)
  // طلبات الباكات مفصّلة (25/11/2026): ملاحظة المتابعة، قبول الطلب، والتذكير بالإيميل — كلٌّ بعلامته
  const canFollow = session.permissions.has('suppliers.followup')
  const canSubscribe = session.permissions.has('suppliers.subscribe')
  const canEmail = session.permissions.has('suppliers.email')
  const p = t.partners
  const s = t.subs

  const [packs, settings, offer, followup, lastEmails, running, payments, branchCounts] = await reads
  const today = todayIso()
  const packName = (code: string | null) => (code ? nameOf(locale, packs.find((x) => x.code === code)) || code : '')
  const emKinds = p.emKinds as Record<string, string>
  const emStatus = p.emStatus as Record<string, string>
  const kindTone = { requested: 'gold', ending: 'amber', pending: 'blue', ended: 'red', never: 'gray' } as const
  const invoiceTone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const
  const requests = followup.filter((r) => r.kind === 'requested')
  // owner 10/12/2026: the branches are billed per pack — the form gets the count, each pack its price
  const branchesOf = (r: FollowupRow) => (tradeHasBranches(r.trade) ? (branchCounts.get(r.id) ?? 0) : 0)
  const others = FOLLOWUP_KINDS.filter((k) => k !== 'requested')

  const since = (iso: string | null) => {
    const days = iso ? daysBetween(iso.slice(0, 10), today) : 0
    return days <= 0 ? (
      p.fuToday
    ) : (
      <>
        {p.fuSince}: <span className="num font-bold">{formatQuantity(days)}</span>
      </>
    )
  }
  const detail = (r: FollowupRow) => {
    if (r.kind === 'ending')
      return (
        <>
          {packName(r.pack_code)} · {p.fuEndsOn} <span className="num">{formatDate(r.date)}</span> · {p.renewDaysLeft}: <span className="num font-bold">{formatQuantity(r.date ? Math.max(0, daysBetween(today, r.date)) : 0)}</span>
        </>
      )
    if (r.kind === 'ended')
      return (
        <>
          {p.fuEndedOn} <span className="num">{formatDate(r.date)}</span>
        </>
      )
    return since(r.created_at)
  }
  /** من هو، وآخر ما صار معاه (ملاحظة الفريق، آخر ميل) */
  const who = (r: FollowupRow) => (
    <p>
      <Link href={`/${locale}/admin/fournisseurs/${r.id}#pack`} className="font-semibold text-brand underline-offset-4 hover:underline">
        {r.company_name}
      </Link>{' '}
      <span className="num text-xs text-muted">{ltr(r.ref)}</span>
      <span className="ms-2 text-xs text-ink-soft">{isTrade(r.trade) ? p.trades[r.trade] : r.trade}</span>
      {r.phone && (
        <a href={`tel:${r.phone}`} className="num ms-2 text-xs font-semibold text-brand underline underline-offset-4">
          {ltr(phoneLabel(r.phone))}
        </a>
      )}
    </p>
  )
  const trail = (r: FollowupRow) => (
    <>
      <p className="mt-0.5 text-xs text-muted">
        {r.lastNote ? (
          <>
            {p.fuLast}: <span className="num">{formatDate(r.lastNote.created_at)}</span> — <span className="text-ink-soft">{r.lastNote.note}</span>
          </>
        ) : (
          p.fuNone
        )}
      </p>
      {lastEmails.get(r.id) && (
        <p className="mt-0.5 text-xs text-muted">
          {p.emLast}: <span className="num">{formatDate(lastEmails.get(r.id)!.created_at)}</span> — {emKinds[lastEmails.get(r.id)!.kind] ?? lastEmails.get(r.id)!.kind} · {emStatus[lastEmails.get(r.id)!.status] ?? lastEmails.get(r.id)!.status}
        </p>
      )}
    </>
  )
  const noteForm = (r: FollowupRow) => (
    <form action={addPartnerFollowupAction} className="flex items-center gap-1.5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="supplier_id" value={r.id} />
      <input type="hidden" name="from" value="packs" />
      <input name="note" required minLength={2} maxLength={500} aria-label={p.fuNote} placeholder={p.fuNote} className={`${inputCls} min-w-0 flex-1`} />
      <button type="submit" className={`${btnPrimary} ${btnSmall} shrink-0`}>
        {p.fuSave}
      </button>
    </form>
  )

  return (
    <>
      <PageHead
        title={s.title}
        sub={`${s.requestsTitle}: ${formatQuantity(requests.length)}`}
        more={
          <>
            <MoreItem href={`/${locale}/admin/factures`} ai="wallet" label={s.toInvoices} />
            <MoreItem href={`/${locale}/admin/packs`} ai="pricetag" label={s.toPacks} />
          </>
        }
        moreLabel={t.v4admin.more}
        closeLabel={t.v4admin.close}
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      <div className="grid grid-cols-[minmax(0,1fr)]">
        {/* ── 1. الطلبات: «اوكي هذايا» ── */}
        {requests.length === 0 ? (
          <div className="mb-2.5">
            <Empty ai="handshake" title={s.requestsEmpty} />
          </div>
        ) : (
          <Fit className="mb-2.5" label={s.requestsTitle} min={300}>
            <ul id="pack-requests" className="grid gap-2">
              {requests.map((r) => {
                // الباكات اللي تتباع لمهنتو؛ والمطلوب أوّلاً
                const offered = packs.filter((x) => x.is_active && !x.is_free && packFits(x, r.trade))
                const choices: ApprovePack[] = offered.map((x) => ({
                  code: x.code,
                  name: `${nameOf(locale, x)} — ${formatMoney(x.monthly_price, locale)} / ${p.perMonth}${x.sells_annual && x.annual_price !== null ? ` · ${formatMoney(x.annual_price, locale)} / ${s.perYear}` : ''}${r.firstPaid && (x.welcome_free_months ?? 0) > 0 ? ` · ${packOfferText(locale).welcomeTag(x.welcome_free_months ?? 0)}` : ''}`,
                  monthly: x.monthly_price,
                  annual: annualPriceFor(x),
                  sellsMonthly: x.sells_monthly,
                  welcome: x.welcome_free_months ?? 0,
                  branchesIncluded: x.branches_included ?? 0,
                  branchPrice: x.branch_monthly_price ?? null,
                }))
                const period = isPeriod(r.requested_period) ? r.requested_period : null
                const pending = r.status === 'pending'
                const payment = payments.get(r.id)
                // a paid upgrade starts today and replaces the running pack (09/12/2026); a renewal waits for its end
                const runningPack = r.pack_code ? (packs.find((x) => x.code === r.pack_code) ?? null) : null
                const startFor = Object.fromEntries(offered.map((x) => [x.code, proposedStart(today, r.date, upgradesNow(x, runningPack))]))
                const asked = r.requested_pack && choices.some((c) => c.code === r.requested_pack) ? r.requested_pack : (choices[0]?.code ?? '')
                // «التجربة 3 شهور» (14/12/2026): طلب التجربة يتقبل بزرّو، والباكات تحتو كان الفريق يحبّ يعطيه باك
                const askedTrial = isTrialCode(r.requested_pack)
                return (
                  <li key={r.id} id={`demande-${r.id}`} className="@container scroll-mt-4 rounded-xl border border-[#f2d77e] bg-surface p-3">
                    <div className="grid gap-3 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @3xl:items-start">
                      <div className="min-w-0 text-sm">
                        {who(r)}
                        <p className="mt-1.5 text-base font-semibold text-ink">
                          {/* التجربة ما عندهاش «بالشهر»: بلا فاتورة (19/12/2026) */}
                          {s.asked}: «{packName(r.requested_pack)}»{askedTrial ? ` · ${packOfferText(locale).trialCardTag}` : period ? ` · ${period === 'year' ? s.byYear : s.byMonth}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-soft">{since(r.pack_requested_at)}</p>
                        {/* «صفحتي للعموم» (05/12/2026): كيفاش يحبّ يخلّص — الفريق يحضّر قبل ما يتّصل */}
                        {isPaymentPref(payment) && (
                          <p id={`paiement-${r.id}`} className="mt-1 text-xs font-semibold text-ink">
                            {s.payment}: {t.safhati.packs.pay[payment]}
                          </p>
                        )}
                        {pending && (
                          <p className="mt-2">
                            <Pill tone="blue">{s.pendingAccount}</Pill>
                          </p>
                        )}
                        {r.date && (
                          <p className="mt-2 text-xs text-ink-soft">
                            {s.renewal} <span className="num font-semibold">{formatDate(r.date)}</span>
                          </p>
                        )}
                        <div className="mt-2">{trail(r)}</div>
                        {canFollow && <div className="mt-3">{noteForm(r)}</div>}
                      </div>
                      {canSubscribe && (
                        <div className="grid gap-2">
                        {askedTrial && <TrialStart locale={locale} supplierId={r.id} pending={pending} months={settings.trial_months} asked back={`/${locale}/admin/abonnements#demande-${r.id}`} />}
                        {choices.length === 0 ? (
                          <Banner tone="warn">{t.err.pack_trade}</Banner>
                        ) : (
                          <ApproveRequestForm
                            approve={approvePackRequestAction}
                            dismiss={dismissPackRequestAction}
                            locale={locale}
                            supplierId={r.id}
                            packs={choices}
                            defaults={{ pack: asked, start: startFor[asked] ?? today, months: periodMonths(period), startFor }}
                            running={runningPack && r.date ? { code: runningPack.code, name: nameOf(locale, runningPack) || runningPack.code, endsOn: r.date } : null}
                            vatRate={settings.vat_rate}
                            launch={r.firstTime && launchOpen(offer) ? { rate: offer.rate, months: offer.months } : null}
                            annualRate={settings.annual_discount_rate}
                            branchCount={branchesOf(r)}
                            firstPaid={r.firstPaid}
                            w={{
                              pack: p.pack,
                              startsOn: p.startsOn,
                              months: p.months,
                              quoteTitle: s.quoteTitle,
                              quoteFull: s.quoteFull,
                              quoteLaunch: s.quoteLaunch,
                              quoteAnnual: s.quoteAnnual,
                              quoteBranches: s.quoteBranches,
                              totalHT: p.totalHT,
                              vat: p.vat,
                              totalTTC: p.totalTTC,
                              approve: pending ? s.approveActivate : s.approve,
                              dismiss: s.dismiss,
                              dismissReason: s.dismissReason,
                              replaces: p.replacesHint,
                            }}
                          />
                        )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Fit>
        )}

        {/* ── 2. المتابعة: «باش ما نضيّعو حدّ» ── */}
        <div id="suivi" className="ak-folds scroll-mt-4">
          {followup.length === requests.length ? (
            <p className="mb-2.5 text-sm text-muted">
              {s.othersTitle}: {p.fuEmpty}
            </p>
          ) : (
            others.map((kind) => {
              const rows = followup.filter((r) => r.kind === kind)
              if (rows.length === 0) return null
              return (
                <details key={kind} id={`suivi-${kind}`} className="ak-fold scroll-mt-4" style={{ marginBottom: 8 }}>
                  <summary>
                    <span className="inline-flex items-center gap-2 align-middle">
                      <Pill tone={kindTone[kind]}>{p.fuKinds[kind]}</Pill>
                      <span className="num text-sm text-muted">{formatQuantity(rows.length)}</span>
                    </span>
                  </summary>
                  <div>
                    <ul className="@container grid gap-2">
                      {rows.map((r) => (
                        <li key={r.id} className="grid gap-2 rounded-lg border border-line p-2.5 text-sm @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @2xl:items-center">
                          <div className="min-w-0">
                            {who(r)}
                            <p className="mt-0.5 text-ink-soft">{detail(r)}</p>
                            {trail(r)}
                          </div>
                          {(canFollow || canEmail) && (
                            <div className="grid gap-1.5">
                              {canFollow && noteForm(r)}
                              {/* الميل مع الهاتف: لمن سجّل وما أخذ باكاً، لمن انتهى، ولمن يقرب من نهايته */}
                              {canEmail && (r.kind === 'never' || r.kind === 'ended' || r.kind === 'ending') && (
                                <form action={sendPartnerReminderAction}>
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="supplier_id" value={r.id} />
                                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                    {p.emSend}
                                  </button>
                                </form>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              )
            })
          )}
        </div>

        {/* ── 3. الاشتراكات الجارية — مطويّة، سطر واحد بعددها ── */}
        <details className="ak-fold" style={{ marginBottom: 0 }}>
          <summary>
            {s.runningTitle} <span className="num text-muted">· {formatQuantity(running.length)}</span>
          </summary>
          <div>
          {running.length === 0 ? (
            <p className="text-sm text-muted">{s.runningEmpty}</p>
          ) : (
            <div className="table-wrap">
              <table id="running-subscriptions">
                <thead>
                  <tr>
                    <th className="ui-th">{s.partner}</th>
                    <th className="ui-th">{p.pack}</th>
                    <th className="ui-th">{p.period}</th>
                    <th className="ui-th">{p.invoice}</th>
                  </tr>
                </thead>
                <tbody>
                  {running.map((x) => (
                    <tr key={x.id}>
                      <td className="ui-td">
                        <Link href={`/${locale}/admin/fournisseurs/${x.supplier_id}#pack`} className="font-semibold text-brand underline-offset-4 hover:underline">
                          {x.company_name}
                        </Link>
                        <span className="num block text-xs text-muted">{ltr(x.ref)}</span>
                      </td>
                      <td className="ui-td">
                        {packName(x.pack_code)}
                        <span className="num block text-xs text-muted">
                          {monthsText(t.lbina, x.months)}
                        </span>
                      </td>
                      <td className={`${tdCls} num text-xs`}>
                        {formatDate(x.starts_on)} {locale === 'ar' ? '←' : '→'} {formatDate(x.ends_on)}
                      </td>
                      <td className="ui-td">
                        {x.invoice ? (
                          <>
                            <Link href={`/${locale}/admin/factures/${x.invoice.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                              {ltr(x.invoice.ref)}
                            </Link>{' '}
                            <Pill tone={invoiceTone[x.invoice.status as keyof typeof invoiceTone] ?? 'gray'}>{(p.statuses as Record<string, string>)[x.invoice.status] ?? x.invoice.status}</Pill>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </details>
      </div>
    </>
  )
}
