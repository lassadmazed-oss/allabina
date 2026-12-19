'use client'

import { useState, type ReactNode } from 'react'
import { btnGhost, btnPrimary } from '@/components/ui'
import { formatDate } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { GIFT_MONTHS_DEFAULT, GIFT_MONTHS_MAX, SUBSCRIPTION_MONTHS, monthsLabel, periodPlan } from '@/lib/partners'

type Words = {
  pack: string
  startsOn: string
  months: string
  subscribe: string
  /** «{old} stops on {date}; the new pack starts the same day» (09/12/2026) */
  replaces: string
  periodLine: string
  waitsFor: string
  overlaps: string
  giftTitle: string
  giftMonths: string
  giftButton: string
  giftHint: string
}

/**
 * «نكتب له شهر ويعطيني 2029 … ما فهمتهاش» (Saif 19/12/2026) — the partner file's pack form. The start follows the pack
 * picked (an upgrade starts today and replaces the running pack; the same or a smaller pack waits for the last one bought),
 * and before the press one line says the period and why: «replaces X», «waits for the end of X», or «falls on another
 * pack». Under it, «3 شهور بلاش»: the same pack and start, given with no invoice (gift_partner_months).
 */
export default function PackSubscribeForm({
  subscribe,
  gift,
  locale,
  supplierId,
  packs,
  defaults,
  today,
  subscriptions,
  extra,
  welcome = {},
  w,
}: {
  subscribe: (form: FormData) => Promise<void>
  gift: (form: FormData) => Promise<void>
  locale: Locale
  supplierId: string
  /** `label`: the option text (name, prices, welcome tag); `name`: the pack's name alone */
  packs: { code: string; label: string; name: string }[]
  /** `startFor`: the start proposed for each pack (lib/partners.ts proposedStarts) */
  defaults: { pack: string; months: number; startFor: Record<string, string> }
  today: string
  /** the partner's subscriptions (the cancelled ones are left out by periodPlan) */
  subscriptions: { pack_code: string; status: string; starts_on: string; ends_on: string }[]
  /** the hints the server prints (branches, launch offer, annual discount) */
  extra?: ReactNode
  /** the welcome months of each pack, added after the paid ones on a first subscription (subscribe_partner) */
  welcome?: Record<string, number>
  w: Words
}) {
  const [code, setCode] = useState(packs.some((x) => x.code === defaults.pack) ? defaults.pack : (packs[0]?.code ?? ''))
  const startOf = (c: string) => defaults.startFor[c] ?? today
  const [start, setStart] = useState(() => startOf(code))
  const [months, setMonths] = useState(defaults.months)
  const [giftMonths, setGiftMonths] = useState(GIFT_MONTHS_DEFAULT)
  const nameOf = (c: string) => packs.find((x) => x.code === c)?.name ?? c
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(start)

  const line = (n: number, id: string) => {
    if (!valid || !code) return null
    const plan = periodPlan(today, start, n, code, subscriptions)
    return (
      <p id={id} className="text-xs leading-5 text-ink-soft sm:col-span-3" aria-live="polite">
        <span className="font-semibold text-ink">
          {w.periodLine.split(/(\{from\}|\{to\})/).map((part, i) =>
            part === '{from}' ? (
              <span key={i} className="num">
                {formatDate(start)}
              </span>
            ) : part === '{to}' ? (
              <span key={i} className="num">
                {formatDate(plan.end)}
              </span>
            ) : (
              part
            )
          )}
        </span>
        {plan.overlaps ? (
          <span className="mt-0.5 block font-semibold text-bad">{w.overlaps}</span>
        ) : plan.replaces ? (
          <span className="mt-0.5 block font-semibold">{w.replaces.replace('{old}', nameOf(plan.replaces)).replace('{date}', formatDate(start))}</span>
        ) : plan.waitsFor ? (
          <span className="mt-0.5 block">{w.waitsFor.replace('{pack}', nameOf(plan.waitsFor.code)).replace('{date}', formatDate(plan.waitsFor.endsOn))}</span>
        ) : null}
      </p>
    )
  }

  if (packs.length === 0) return null
  return (
    <form action={subscribe} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="supplier_id" value={supplierId} />
      <label className="grid gap-1.5 text-sm font-medium text-ink sm:col-span-3">
        {w.pack}
        <select
          id="sub-pack"
          name="pack_code"
          required
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setStart(startOf(e.target.value))
          }}
          className="ui-input"
        >
          {packs.map((x) => (
            <option key={x.code} value={x.code}>
              {x.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-ink sm:col-span-2">
        {w.startsOn}
        <input id="sub-start" name="starts_on" type="date" dir="ltr" required value={start} onChange={(e) => setStart(e.target.value)} className="ui-input" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium text-ink">
        {w.months}
        <select id="sub-months" name="months" value={months} onChange={(e) => setMonths(Number(e.target.value))} className="ui-input">
          {SUBSCRIPTION_MONTHS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      {line(months + (welcome[code] ?? 0), 'sub-period')}
      {extra}
      <div className="sm:col-span-3">
        <button type="submit" className={btnPrimary}>
          {w.subscribe}
        </button>
      </div>

      <div id="gift" className="grid gap-2 border-t border-line pt-3 sm:col-span-3 sm:grid-cols-3">
        <p className="text-sm font-semibold text-ink sm:col-span-3">{w.giftTitle}</p>
        <label className="grid gap-1.5 text-sm font-medium text-ink">
          {w.giftMonths}
          <select id="gift-months" name="gift_months" value={giftMonths} onChange={(e) => setGiftMonths(Number(e.target.value))} className="ui-input">
            {Array.from({ length: GIFT_MONTHS_MAX }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end sm:col-span-2">
          <button id="gift-submit" type="submit" formAction={gift} className={btnGhost}>
            {w.giftButton.replace('{months}', monthsLabel(locale, giftMonths))}
          </button>
        </div>
        {line(giftMonths, 'gift-period')}
        <p className="text-xs text-muted sm:col-span-3">{w.giftHint}</p>
      </div>
    </form>
  )
}
