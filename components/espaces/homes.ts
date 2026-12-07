import type { FileStage } from '@/lib/project-file'

/**
 * Order F (owner's go, 07/12/2026: "10 or 100 times easier"): what the three homes show, as pure rules (tested in
 * tests/v4-espaces-homes.test.ts). Every home has the same shapes as the admin's (agent 3, rule 9): the house, the 7
 * bars, ONE «الخطوة الجاية» band with ONE gold button, who is with me, «شنوّة صار», 3 doors.
 */

/** the 7 bars: a file stage → 1..7 (an archived file stays on the last bar) */
export const STAGE_BAR: Record<FileStage, number> = { demande: 1, etude: 2, devis: 3, offre: 4, contrat: 5, chantier: 6, livre: 7, archive: 7 }

/** the house photo by the project's kind: the real photos of the design set, never a drawing */
const HOUSE_IMG: Record<string, string> = {
  villa: 'proj-villa',
  maison: 'proj-house',
  duplex: 'proj-house',
  appartement: 'proj-immeuble',
  immeuble: 'proj-immeuble',
  lotissement: 'proj-building',
  extension: 'proj-extension',
  renovation: 'proj-renovation',
  amenagement: 'proj-shop',
}
export const houseImage = (kind: string | null | undefined): string => `/ds/images/${HOUSE_IMG[kind ?? ''] ?? 'proj-villa'}-800.webp`

/** a Tunisian number for the call and WhatsApp links: 8 digits → +216 */
export function phoneLinks(raw: string | null | undefined): { tel: string; wa: string } | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  const local = digits.startsWith('216') && digits.length === 11 ? digits.slice(3) : digits
  if (!/^[0-9]{8}$/.test(local)) return null
  return { tel: `tel:+216${local}`, wa: `https://wa.me/216${local}` }
}

// ── the client ──

export type ClientBand = 'start' | 'send' | 'demande' | 'etude' | 'devis' | 'offre' | 'contrat' | 'chantier' | 'photos' | 'livre'

/**
 * The client's one next step: nothing yet → start (or send the picks already on the board); a request without its
 * project file → «مطلبك وصلنا»; then the file's own stage, new site photos first while the site runs.
 */
export function clientBand(input: { hasRequest: boolean; picks: number; stage: FileStage | null; newPhotos: number }): ClientBand {
  if (!input.hasRequest) return input.picks > 0 ? 'send' : 'start'
  const stage = input.stage ?? 'demande'
  if (stage === 'archive' || stage === 'livre') return 'livre'
  if (stage === 'chantier') return input.newPhotos > 0 ? 'photos' : 'chantier'
  return stage
}

/** where the bars stand for a client: no request → none; a request without a file → 1; else the file's stage */
export const clientBar = (hasRequest: boolean, stage: FileStage | null): number => (!hasRequest ? 0 : STAGE_BAR[stage ?? 'demande'])

// ── the architect ──

/** the mission the architect's home is about: his work in hand first, then what waits for his answer, then the rest */
const FOCUS: readonly string[] = ['accepted', 'sent', 'provisional', 'clarification', 'offered', 'delivered']

export function focusMission<M extends { status: string; created_at: string }>(missions: readonly M[]): M | null {
  let best: M | null = null
  for (const m of missions) {
    const rank = FOCUS.indexOf(m.status)
    if (rank < 0) continue
    if (!best) {
      best = m
      continue
    }
    const bestRank = FOCUS.indexOf(best.status)
    if (rank < bestRank || (rank === bestRank && m.created_at > best.created_at)) best = m
  }
  return best
}

export type ArchitectBand = 'accepted' | 'newMission' | 'offered' | 'delivered'

/** the band for a mission: deliver (gold «ارفع»), answer (gold «جاوب»), or the team has it (a quiet «شوف») */
export function architectBand(status: string): ArchitectBand {
  if (status === 'accepted') return 'accepted'
  if (status === 'offered') return 'offered'
  if (status === 'delivered') return 'delivered'
  return 'newMission'
}

/** a band the partner acts on gets the gold button; one that waits on the team gets a quiet one */
export const bandIsMine = (band: ArchitectBand): boolean => band === 'accepted' || band === 'newMission'

// ── the partner (supplier, bank, an architect without a mission) ──

export type PartnerBand = 'lead' | 'step' | 'items' | 'team' | 'pack' | 'live'

/**
 * The partner's one next step: a client waiting for an answer first (that is the money), then the page's next
 * onboarding step (it opens in its sheet), then the items, then the team's check, then a pack (an active page
 * without one does not show); all done → «صفحتك تخدم».
 */
export function partnerBand(input: { waitingLead: boolean; stepMissing: boolean; itemsMissing: boolean; active: boolean; visible: boolean }): PartnerBand {
  if (input.waitingLead) return 'lead'
  if (input.stepMissing) return 'step'
  if (input.itemsMissing) return 'items'
  if (!input.active) return 'team'
  if (!input.visible) return 'pack'
  return 'live'
}
