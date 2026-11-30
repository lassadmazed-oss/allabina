import { Pill, type Tone } from '@/components/ui'
import type { Dict } from '@/lib/i18n'

/** حالة المشروع وحالة الديفي — نفس اللون ونفس الكلمة في كلّ صفحة */

const PROJECT_TONE: Record<string, Tone> = { study: 'amber', accepted: 'gold', active: 'blue', done: 'green', archived: 'gray' }

export function ProjectStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={PROJECT_TONE[status] ?? 'gray'}>{(t.projects.status as Record<string, string>)[status] ?? status}</Pill>
}

const ESTIMATE_TONE: Record<string, Tone> = {
  draft: 'gray',
  in_preparation: 'blue',
  pending_validation: 'amber',
  validated: 'green',
  refused: 'red',
  archived: 'gray',
}

export function EstimateStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={ESTIMATE_TONE[status] ?? 'gray'}>{(t.estimates.status as Record<string, string>)[status] ?? status}</Pill>
}

const HOUSING_TONE: Record<string, Tone> = {
  new: 'blue',
  under_study: 'blue',
  missing_documents: 'amber',
  pending_decision: 'amber',
  accepted_conditional: 'green',
  refused: 'red',
  in_progress: 'gold',
  completed: 'gray',
}

export function HousingStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={HOUSING_TONE[status] ?? 'gray'}>{(t.requests.status as Record<string, string>)[status] ?? status}</Pill>
}

const OFFER_TONE: Record<string, Tone> = { draft: 'gray', published: 'green', archived: 'gray' }

export function OfferStatusPill({ status, t }: { status: string; t: Dict }) {
  return <Pill tone={OFFER_TONE[status] ?? 'gray'}>{(t.offers.status as Record<string, string>)[status] ?? status}</Pill>
}

const CLIENT_OFFER_TONE: Record<string, Tone> = { sent: 'gold', accepted: 'green', declined: 'amber', replaced: 'gray', withdrawn: 'gray' }

/** عرض الأشغال للحريف: صياغة الفريق، أو صياغة الحريف في حسابه */
export function ClientOfferPill({ status, t, client = false }: { status: string; t: Dict; client?: boolean }) {
  const labels = (client ? t.clientOffer.statusClient : t.clientOffer.status) as Record<string, string>
  return <Pill tone={CLIENT_OFFER_TONE[status] ?? 'gray'}>{labels[status] ?? status}</Pill>
}
