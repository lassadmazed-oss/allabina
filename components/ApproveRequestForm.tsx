'use client'

import AmountWords from '@/components/AmountWords'
import { useState } from 'react'
import { btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { packBranches, quoteSubscription } from '@/lib/partners'

/** owner 10/12/2026: each pack its welcome months and its own branches (included, then so much a month; null = none more) */
export type ApprovePack = { code: string; name: string; monthly: number; annual: number | null; sellsMonthly: boolean; welcome?: number; branchesIncluded?: number; branchPrice?: number | null }

type Words = {
  pack: string
  startsOn: string
  months: string
  quoteTitle: string
  quoteFull: string
  quoteLaunch: string
  quoteAnnual: string
  quoteBranches: string
  totalHT: string
  vat: string
  totalTTC: string
  approve: string
  dismiss: string
  dismissReason: string
  /** «{old} stops on {date}; the new pack starts the same day» (09/12/2026) */
  replaces?: string
}

/** المدد المعروضة: باكٌ يتباع بالعام فقط = سنين كاملة */
const MONTHS = [1, 3, 6, 12, 24] as const
const YEARS = [12, 24, 36] as const

/**
 * «كيفاش نقول له اوكي هذايا؟» (21/11/2026) — قبول طلب باك: الباك، يبدا وقتاش، قدّاش من شهر؛ وتحتهم
 * شنوّة باش يخرج في الفاتورة بالضبط (نفس حساب القاعدة)، يتبدّل مع كلّ اختيار. نقرة وحدة تقبل.
 */
export default function ApproveRequestForm({
  approve,
  dismiss,
  locale,
  supplierId,
  packs,
  defaults,
  vatRate,
  launch,
  annualRate,
  branchCount,
  firstPaid,
  running = null,
  w,
}: {
  approve: (form: FormData) => Promise<void>
  dismiss: (form: FormData) => Promise<void>
  locale: Locale
  supplierId: string
  packs: ApprovePack[]
  /** `startFor`: the start proposed for each pack (09/12/2026): today for an upgrade, else the running pack's end */
  defaults: { pack: string; start: string; months: number; startFor?: Record<string, string> }
  /** the pack running today: another pack starting before its end replaces it that day (lib/actions/partners.ts, makeRoom) */
  running?: { code: string; name: string; endsOn: string } | null
  vatRate: number
  /** عرض الانطلاق إذا يخصّو (أوّل اشتراك، والأماكن ما وفاتش) */
  launch: { rate: number; months: number } | null
  annualRate: number
  /** the partner's branches beyond the main place (0 for the architects); the chosen pack decides what is billed */
  branchCount: number
  /** none but cancelled subscriptions before: the chosen pack's welcome months are his */
  firstPaid: boolean
  w: Words
}) {
  const [code, setCode] = useState(packs.some((x) => x.code === defaults.pack) ? defaults.pack : (packs[0]?.code ?? ''))
  const startOf = (c: string) => defaults.startFor?.[c] ?? defaults.start
  const [start, setStart] = useState(() => startOf(code))
  const replaces = !!running && !!start && code !== running.code && start < running.endsOn
  const [months, setMonths] = useState(defaults.months)
  const pack = packs.find((x) => x.code === code)
  const options: readonly number[] = pack && !pack.sellsMonthly ? YEARS : MONTHS
  // المدّة اللي ما تتباعش بيها (باك بالعام فقط): ترجع لعام
  const chosen = options.includes(months) ? months : 12
  // owner 10/12/2026: the chosen pack's own branches (per month) and its welcome months, as subscribe_partner
  const branches = pack ? packBranches({ branches_included: pack.branchesIncluded ?? 0, branch_monthly_price: pack.branchPrice ?? null }, branchCount) : null
  const quote = pack ? quoteSubscription(pack.monthly, chosen, vatRate, launch, annualRate, pack.annual, branches, firstPaid ? (pack.welcome ?? 0) : 0) : null
  const o = packOfferText(locale)
  const money = (n: number) => formatMoney(n, locale)

  if (packs.length === 0) return null
  return (
    <div className="grid gap-3">
      <form action={approve} className="grid gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="supplier_id" value={supplierId} />
        <div className="grid gap-3 @md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            {w.pack}
            <select
              name="pack_code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setStart(startOf(e.target.value))
              }}
              className="ui-input"
            >
              {packs.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            {w.startsOn}
            <input name="starts_on" type="date" dir="ltr" required value={start} onChange={(e) => setStart(e.target.value)} className="ui-input" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-ink">
            {w.months}
            <select name="months" dir="ltr" value={chosen} onChange={(e) => setMonths(Number(e.target.value))} className="ui-input">
              {options.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        {replaces && running && w.replaces && (
          <p id="approve-replaces" className="text-xs font-semibold leading-5 text-ink-soft" aria-live="polite">
            {w.replaces.replace('{old}', running.name).replace('{date}', formatDate(start))}
          </p>
        )}

        {pack && quote && (
          <div className="rounded-lg bg-canvas px-3 py-2.5 text-sm" aria-live="polite">
            <p className="mb-1.5 text-xs font-semibold text-muted">{w.quoteTitle}</p>
            <dl className="grid gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt className="min-w-0 text-ink-soft">
                  {w.quoteFull}{' '}
                  <span className="num text-xs text-muted">
                    {ltr(`${formatQuantity(chosen)} × ${money(pack.monthly)}`)}
                  </span>
                </dt>
                <dd className="num shrink-0">{money(quote.full)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={quote.full} locale={locale} />
                </dd>
              </div>
              {quote.discount > 0 && (
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-ok">
                  <dt className="min-w-0">{quote.kind === 'launch' ? w.quoteLaunch : w.quoteAnnual}</dt>
                  <dd className="num shrink-0">{ltr(`− ${money(quote.discount)}`)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={quote.discount} locale={locale} />
                </dd>
                </div>
              )}
              {branches && quote.branches > 0 && (
                <div id="quote-branches" className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <dt className="min-w-0 text-ink-soft">
                    {w.quoteBranches}{' '}
                    <span className="num text-xs text-muted">
                      {ltr(`${formatQuantity(branches.count)} × ${formatQuantity(chosen)} × ${money(branches.monthlyPrice)}`)}
                    </span>
                  </dt>
                  <dd className="num shrink-0">{ltr(`+ ${money(quote.branches)}`)}</dd>
                  <dd className="basis-full text-end">
                    <AmountWords amount={quote.branches} locale={locale} />
                  </dd>
                </div>
              )}
              {quote.freeMonths > 0 && (
                <div id="quote-welcome" className="flex flex-wrap items-baseline justify-between gap-x-3 text-ok">
                  <dt className="min-w-0">{o.invoiceFree(quote.freeMonths)}</dt>
                  <dd className="num shrink-0">{money(0)}</dd>
                </div>
              )}
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt className="text-ink-soft">{w.totalHT}</dt>
                <dd className="num shrink-0 font-semibold">{money(quote.ht)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={quote.ht} locale={locale} />
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <dt className="text-ink-soft">
                  {w.vat} <span className="num text-xs text-muted">{ltr(`(${formatQuantity(vatRate)} %)`)}</span>
                </dt>
                <dd className="num shrink-0">{money(quote.vat)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={quote.vat} locale={locale} />
                </dd>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-line pt-1.5">
                <dt className="display font-bold text-brand">{w.totalTTC}</dt>
                <dd className="num display shrink-0 text-lg font-extrabold text-brand">{money(quote.ttc)}</dd>
                <dd className="basis-full text-end">
                  <AmountWords amount={quote.ttc} locale={locale} />
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div>
          <button type="submit" className={btnPrimary}>
            {w.approve}
          </button>
        </div>
      </form>

      <form action={dismiss} className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="supplier_id" value={supplierId} />
        <input name="reason" required minLength={3} maxLength={300} aria-label={w.dismissReason} placeholder={w.dismissReason} className={`${inputCls} min-w-0 flex-1`} />
        <button type="submit" className={`${btnGhost} ${btnSmall} shrink-0`}>
          {w.dismiss}
        </button>
      </form>
    </div>
  )
}
