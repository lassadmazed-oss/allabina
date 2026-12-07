import { RequestTabs } from '@/components/partenaire/PartnerParts'
import { PageHeader } from '@/components/ui'
import { REQUEST_TAB_PATH, requestTabKeys, type RequestTabKey } from '@/lib/esp-partenaire'
import type { PartnerState } from '@/lib/esp-partenaire-queries'
import { formatNumber } from '@/lib/format'
import type { EspPartenaire } from '@/lib/i18n/esp-partenaire'
import { fill } from '@/lib/lbina-text'

/**
 * راس باب «طلبات الحرفاء» (P4): «طلبات الحرفاء (3 جديدة)» والتبويبات — كلّ تبويب شاشة بعددها. تبويب واحد
 * (البنك) = بلا شريط.
 */
export default function RequestsHead({ base, st, current, counts, d, lede }: { base: string; st: PartnerState; current: RequestTabKey; counts: Partial<Record<RequestTabKey, number>>; d: EspPartenaire['req']; lede: string }) {
  const keys = requestTabKeys(st.space)
  return (
    <>
      <PageHeader title={st.newRequests > 0 ? fill(d.title, { n: formatNumber(st.newRequests) }) : d.titleNone} lede={lede} />
      {keys.length > 1 && (
        <RequestTabs
          label={d.tabs.label}
          tabs={keys.map((k) => ({ id: `tab-${k}`, href: `${base}${REQUEST_TAB_PATH[k]}`, label: d.tabs[k], count: counts[k], on: k === current }))}
        />
      )}
    </>
  )
}
