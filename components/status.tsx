import { Pill, type Tone } from '@/components/ui'
import type { Dict } from '@/lib/i18n'

/** حالة المشروع وحالة الديفي — نفس اللون ونفس الكلمة في كلّ صفحة */

const PROJECT_TONE: Record<string, Tone> = { study: 'amber', active: 'blue', done: 'green', archived: 'gray' }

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
