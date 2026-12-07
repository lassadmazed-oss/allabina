import { TabLinks } from '@/components/espaces/kit'
import type { PartnerKind } from '@/app/[locale]/fournisseur/_lib/state'
import type { Dict, Locale } from '@/lib/i18n'

export type RequestsTab = 'new' | 'replied' | 'closed' | 'rfq' | 'orders' | 'missions'

/**
 * The Requests door's one row of tabs (compact, 07/12 night: one row, not two): the clients' requests by state
 * (to answer · answered · closed) for everyone; then the team's quote requests and the confirmed orders for a
 * supplier, the missions for an architect. Each tab is its own page or `?onglet=` (old addresses kept), so only the
 * open one renders.
 */
export default function RequestsTabs({
  locale,
  t,
  kind,
  on,
  counts,
}: {
  locale: Locale
  t: Dict
  kind: PartnerKind
  on: RequestsTab
  counts: { new: number; replied?: number; closed?: number; rfq: number; missions: number }
}) {
  const r = t.v4espaces.requests
  const base = `/${locale}/fournisseur`
  const leads = `${base}/contacts`
  const tabs = [
    { href: leads, label: r.sub.new, count: counts.new, hot: counts.new > 0, on: on === 'new' },
    { href: `${leads}?onglet=replied`, label: r.sub.replied, count: counts.replied, on: on === 'replied' },
    { href: `${leads}?onglet=closed`, label: r.sub.closed, count: counts.closed, on: on === 'closed' },
    ...(kind === 'supplier'
      ? [
          { href: `${base}/demandes`, label: r.rfq, count: counts.rfq, hot: counts.rfq > 0, on: on === 'rfq' },
          { href: `${base}/commandes`, label: r.orders, on: on === 'orders' },
        ]
      : kind === 'architect'
        ? [{ href: `${base}/missions`, label: r.missions, count: counts.missions, hot: counts.missions > 0, on: on === 'missions' }]
        : []),
  ]
  return <TabLinks tabs={tabs} label={r.tabsLabel} id="requests-tabs" />
}
