import ApproveRequestForm, { type ApprovePack } from '@/components/ApproveRequestForm'
import { Notice, Sheet } from '@/components/admin/kit'
import { approvePackRequestAction, dismissPackRequestAction } from '@/lib/actions/partners'
import { formatMoney } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { isPaymentPref } from '@/lib/partner-page'
import { getBranchCounts, getLaunchOffer, getPackSettings, getRequestedPayments, type Subscription } from '@/lib/partner-queries'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { TRIAL_PACK, annualPriceFor, isPeriod, isRunning, launchOpen, packFits, periodMonths, proposedStart, tradeHasBranches, trialEligible, upgradesNow, type Pack } from '@/lib/partners'
import { tunisToday } from '@/lib/sites'
import type { Account } from './file-data'
import TrialStart from './TrialStart'

/**
 * V4 (agent 4), screen 2: "approve the pack" in the partner file, the same form and the same rules as the pack
 * requests list had (/admin/abonnements): the packs this trade can buy, the asked one first, the launch offer the
 * first time, the extra branches, the price with VAT. One click: the account opens, the pack starts, the invoice goes out.
 */
export default async function ApproveSheet({ locale, t, account, subs, packs }: { locale: Locale; t: Dict; account: Account; subs: readonly Subscription[]; packs: readonly Pack[] }) {
  const p = t.partners
  const s = t.subs
  const w = t.v4adminAreas.file
  const [settings, offer, branchCounts, payments] = await Promise.all([getPackSettings(), getLaunchOffer(), getBranchCounts([account.id]), getRequestedPayments(account.id)])
  const today = tunisToday()
  const trade = account.trade ?? 'materiaux'
  const offered = packs.filter((x) => x.is_active && !x.is_free && packFits(x, trade))
  // owner 10/12/2026: none but cancelled subscriptions before — the welcome months are his
  const firstPaid = subs.every((x) => x.status === 'cancelled')
  const choices: ApprovePack[] = offered.map((x) => ({
    code: x.code,
    name: `${nameOf(locale, x)} — ${formatMoney(x.monthly_price, locale)} / ${p.perMonth}${x.sells_annual && x.annual_price !== null ? ` · ${formatMoney(x.annual_price, locale)} / ${s.perYear}` : ''}${firstPaid && (x.welcome_free_months ?? 0) > 0 ? ` · ${packOfferText(locale).welcomeTag(x.welcome_free_months ?? 0)}` : ''}`,
    monthly: x.monthly_price,
    annual: annualPriceFor(x),
    sellsMonthly: x.sells_monthly,
    welcome: x.welcome_free_months ?? 0,
    branchesIncluded: x.branches_included ?? 0,
    branchPrice: x.branch_monthly_price ?? null,
  }))
  const period = isPeriod(account.requested_period) ? account.requested_period : null
  const pending = account.status === 'pending'
  const running = subs.find((x) => isRunning(x, today)) ?? null
  // a paid upgrade starts today and replaces the running pack (09/12/2026); a renewal waits for its end
  const runningPack = running ? (packs.find((x) => x.code === running.pack_code) ?? null) : null
  const startFor = Object.fromEntries(offered.map((x) => [x.code, proposedStart(today, running?.ends_on, upgradesNow(x, runningPack))]))
  const asked = account.requested_pack && choices.some((c) => c.code === account.requested_pack) ? account.requested_pack : (choices[0]?.code ?? '')
  // «التجربة 3 شهور» (14/12/2026): قبل أيّ باك، للمزوّدين برك — والشركة اللي طلبتها تلقاها الأولى
  const trial = trialEligible(account.trade, subs, settings.trial_months) && packs.some((x) => x.is_trial)
  // owner 10/12/2026: the branches are billed per pack — the form gets the count, each pack its price
  const branchCount = tradeHasBranches(trade) ? (branchCounts.get(account.id) ?? 0) : 0
  const payment = payments.get(account.id)

  return (
    <Sheet id="approve" title={w.sheets.approve} kicker={account.company_name} closeLabel={t.v4admin.close} size="wide">
      <p className="ak-sub">{w.sheets.approveHint}</p>
      {isPaymentPref(payment) ? (
        <p id={`paiement-${account.id}`}>
          <b>{s.payment}:</b> {t.safhati.packs.pay[payment]}
        </p>
      ) : null}
      {trial && (
        <div className="mb-3">
          <TrialStart locale={locale} supplierId={account.id} pending={pending} months={settings.trial_months} asked={account.requested_pack === TRIAL_PACK} back={`/${locale}/admin/fournisseurs/${account.id}`} />
        </div>
      )}
      {choices.length === 0 ? (
        <Notice err="pack_trade" t={t} />
      ) : (
        <ApproveRequestForm
          approve={approvePackRequestAction}
          dismiss={dismissPackRequestAction}
          locale={locale}
          supplierId={account.id}
          packs={choices}
          defaults={{ pack: asked, start: startFor[asked] ?? today, months: periodMonths(period), startFor }}
          running={running ? { code: running.pack_code, name: nameOf(locale, runningPack) || running.pack_code, endsOn: running.ends_on } : null}
          vatRate={settings.vat_rate}
          launch={subs.length === 0 && launchOpen(offer) ? { rate: offer.rate, months: offer.months } : null}
          annualRate={settings.annual_discount_rate}
          branchCount={branchCount}
          firstPaid={firstPaid}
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
    </Sheet>
  )
}
