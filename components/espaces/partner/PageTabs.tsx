import { TabLinks } from '@/components/espaces/kit'
import type { PartnerKind } from '@/app/[locale]/fournisseur/_lib/state'
import type { Dict, Locale } from '@/lib/i18n'

export type PageTab = 'page' | 'work' | 'company'

/**
 * The tabs of the partner's «My page» door: my page (what clients see), my work (projects in photos: suppliers'
 * reference projects, architects' portfolio; banks have none) and the company file (contacts and papers).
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
        { href: `${base}/vitrine`, label: g.page, count: counts?.page, on: on === 'page' },
        ...(work ? [{ href: work, label: g.work, count: counts?.work, on: on === 'work' }] : []),
        { href: `${base}/entreprise`, label: g.company, on: on === 'company' },
      ]}
    />
  )
}
