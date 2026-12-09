import type { Tone } from '@/components/ui'

/**
 * The colours of the shared states (components/status.tsx, components/gestion.tsx), in a plain module so the server reads
 * that only need the colour (the admin search, lib/admin-search-queries.ts) take the same ones without the components.
 */

export const PROJECT_TONE: Record<string, Tone> = { study: 'amber', accepted: 'gold', active: 'blue', done: 'green', archived: 'gray' }
export const ESTIMATE_TONE: Record<string, Tone> = {
  draft: 'gray',
  in_preparation: 'blue',
  pending_validation: 'amber',
  validated: 'green',
  refused: 'red',
  archived: 'gray',
}
export const HOUSING_TONE: Record<string, Tone> = {
  new: 'blue',
  under_study: 'blue',
  missing_documents: 'amber',
  pending_decision: 'amber',
  accepted_conditional: 'green',
  refused: 'red',
  in_progress: 'gold',
  completed: 'gray',
}
export const CLIENT_OFFER_TONE: Record<string, Tone> = { sent: 'gold', accepted: 'green', declined: 'amber', replaced: 'gray', withdrawn: 'gray' }
export const REQUEST_TONE: Record<string, Tone> = { draft: 'gray', submitted: 'amber', validated: 'green', refused: 'red', ordered: 'blue', cancelled: 'gray' }
export const ORDER_TONE: Record<string, Tone> = { draft: 'gray', sent: 'blue', partially_received: 'amber', received: 'green', cancelled: 'gray' }
