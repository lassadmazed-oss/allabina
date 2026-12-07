import { TabLinks } from '@/components/espaces/kit'
import type { PartnerKind } from '@/app/[locale]/fournisseur/_lib/state'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * The Requests door's first row of tabs: clients for everyone; team quotes and confirmed orders for a supplier;
 * missions for an architect. Each tab is its own page (old addresses kept), so only the open one renders.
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
  on: 'clients' | 'rfq' | 'orders' | 'missions'
  counts: { clients: number; rfq: number; missions: number }
}) {
  if (kind === 'bank') return null
  const r = t.v4espaces.requests
  const base = `/${locale}/fournisseur`
  const tabs = [
    { href: `${base}/contacts`, label: r.clients, count: counts.clients, hot: counts.clients > 0, on: on === 'clients' },
    ...(kind === 'supplier'
      ? [
          { href: `${base}/demandes`, label: r.rfq, count: counts.rfq, hot: counts.rfq > 0, on: on === 'rfq' },
          { href: `${base}/commandes`, label: r.orders, on: on === 'orders' },
        ]
      : [{ href: `${base}/missions`, label: r.missions, count: counts.missions, hot: counts.missions > 0, on: on === 'missions' }]),
  ]
  return <TabLinks tabs={tabs} label={r.tabsLabel} id="requests-tabs" />
}
