import { Pill, type Tone } from '@/components/ui'
import type { Dict } from '@/lib/i18n'
import { CLIENT_OFFER_TONE, ESTIMATE_TONE, HOUSING_TONE, PROJECT_TONE } from '@/lib/status-tones'

/** حالة المشروع وحالة الديفي — نفس اللون ونفس الكلمة في كلّ صفحة */


export function ProjectStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={PROJECT_TONE[status] ?? 'gray'}>{(t.projects.status as Record<string, string>)[status] ?? status}</Pill>
}


export function EstimateStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={ESTIMATE_TONE[status] ?? 'gray'}>{(t.estimates.status as Record<string, string>)[status] ?? status}</Pill>
}


export function HousingStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={HOUSING_TONE[status] ?? 'gray'}>{(t.requests.status as Record<string, string>)[status] ?? status}</Pill>
}

const OFFER_TONE: Record<string, Tone> = { draft: 'gray', published: 'green', archived: 'gray' }

export function OfferStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={OFFER_TONE[status] ?? 'gray'}>{(t.offers.status as Record<string, string>)[status] ?? status}</Pill>
}


/** عرض الأشغال للحريف: صياغة الفريق، أو صياغة الحريف في حسابه */
export function ClientOfferPill({ status, t, client = false }: { status: string; t: Dict; client?: boolean }) {
  const labels = (client ? t.clientOffer.statusClient : t.clientOffer.status) as Record<string, string>
  return <Pill tone={CLIENT_OFFER_TONE[status] ?? 'gray'}>{labels[status] ?? status}</Pill>
}
