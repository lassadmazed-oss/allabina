import { TabLinks } from '@/components/espaces/kit'
import type { PartnerKind } from '@/app/[locale]/fournisseur/_lib/state'
import type { Dict, Locale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'

export type PageTab = 'page' | 'work' | 'company' | 'designs' | 'card'

/**
 * The tabs of the partner's second door: my page (what clients see), my work (projects in photos: suppliers'
 * reference projects, architects' portfolio; banks have none) and the company file (contacts and papers). Order F
 * (07/12): the door also holds the items (supplier) or the designs (architect), so the first tab goes back to them.
 */
export default function PageTabs({ locale, t, kind, on, counts }: { locale: Locale; t: Dict; kind: PartnerKind; on: PageTab; counts?: Partial<Record<PageTab, number>> }) {
  const base = `/${locale}/fournisseur`
  const g = t.v4espaces.page.tabs
  const work = kind === 'supplier' ? `${base}/projets` : kind === 'architect' ? `${base}/portfolio` : null
  return (
    <TabLinks
      label={t.v4espaces.partner.doors.page}
      id="page-tabs"
      tabs={[
        ...(kind === 'supplier'
          ? [{ href: `${base}/articles`, label: t.v4espaces.home.partner.items, on: false }]
          : kind === 'architect'
            ? [{ href: `${base}/modeles`, label: t.v4espaces.home.partner.designs, count: counts?.designs, on: on === 'designs' }]
            : []),
        { href: `${base}/vitrine`, label: g.page, count: counts?.page, on: on === 'page' },
        ...(work ? [{ href: work, label: g.work, count: counts?.work, on: on === 'work' }] : []),
        { href: `${base}/entreprise`, label: kind === 'architect' ? g.office : g.company, on: on === 'company' },
        // «بطاقة اللّبنة» (11/12/2026): كلّ شريك يحدّد التخفيض اللي يعطيه لحامل البطاقة
        { href: `${base}/carte`, label: carteText(locale).partner.tab, on: on === 'card' },
      ]}
    />
  )
}
