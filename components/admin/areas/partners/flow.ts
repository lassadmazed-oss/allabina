/**
 * V4 (agent 4): الشريك في خمس خطوات — مترشّح ← تكلّمنا معاه ← وريناه الباك ← يخلّص ← ظاهر.
 * candidate → contacted → pack shown → paying → live, plus the exits.
 *
 * The step is never typed by the team: it is read from what is already stored.
 * - the CRM card (`partner_prospects.status`, 10 stages, and the pack shown `offered_pack`, the live «عرض الباك»);
 * - the company (`suppliers.status` and `requested_pack`);
 * - its subscriptions and their invoices.
 * The 10 stored stages stay as they are (no data change, manager's decision of 07/12).
 *
 * Owner's rule kept as it is today: an active company is live even on the free pack, before any invoice is paid.
 *
 * Pure functions, no database: the board and the partner file both call `partnerFlowOf`.
 */

export const FLOW_STEPS = ['candidate', 'contacted', 'shown', 'paying', 'live'] as const
export type FlowStep = (typeof FLOW_STEPS)[number]

export const FLOW_EXITS = ['postponed', 'refused', 'rejected', 'suspended'] as const
export type FlowExit = (typeof FLOW_EXITS)[number]

/** 1…5, for the strip and for sorting */
export const stepNumber = (step: FlowStep): number => FLOW_STEPS.indexOf(step) + 1

/** The CRM card's stage, as stored (`lib/prospects.ts` PROSPECT_STATUSES) */
export type ProspectInput = { status: string; offered_at?: string | null }

/** The company's account (`supplier_status`: pending, active, suspended, rejected) */
export type SupplierInput = { status: string; requested_pack: string | null }

/** One subscription with its invoice (`pack_invoices.status`: issued, paid, cancelled; null = no invoice) */
export type SubscriptionInput = {
  status: string
  starts_on: string
  ends_on: string
  is_free?: boolean
  invoice_status?: string | null
}

export type PartnerFlow = {
  /** where the company stands; null when it left the flow */
  step: FlowStep | null
  /** why it left the flow; null while it is in it */
  exit: FlowExit | null
  /** the team has something to do now */
  waiting: 'pack_request' | 'invoice' | null
  /** visible to the public (active account, any pack, free included) */
  visible: boolean
  /** live without a paid running pack: free pack, or the paid one ended */
  free: boolean
  /** the running pack ends within the notice days, with nothing booked after it */
  renewal: string | null
}

/**
 * CRM stage → step. `active` needs a linked company, so it only says "live" through the company.
 * The view `v4_partner_flow` (migration 20270409090004) carries the same table; a test keeps them equal.
 */
export const PROSPECT_STEP: Record<string, FlowStep> = {
  new: 'candidate',
  qualified: 'candidate',
  contacted: 'contacted',
  meeting: 'contacted',
  agreed: 'shown',
  invited: 'shown',
  review: 'shown',
  active: 'shown',
}

const later = (a: FlowStep | null, b: FlowStep | null): FlowStep | null => {
  if (a === null) return b
  if (b === null) return a
  return stepNumber(a) >= stepNumber(b) ? a : b
}

/** Days from `from` to `to` (ISO dates); negative when `to` is before `from` */
const daysBetween = (from: string, to: string): number => {
  const day = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
  return Math.round((day(to) - day(from)) / 86_400_000)
}

/**
 * Where a company stands in the 5 steps.
 * - `prospect`: its CRM card, or null if it signed up on its own.
 * - `supplier`: its account, or null if it is only a CRM card so far.
 * - `today`: ISO date. `noticeDays`: renewal notice (pack settings).
 */
export function partnerFlowOf(
  prospect: ProspectInput | null,
  supplier: SupplierInput | null,
  subscriptions: readonly SubscriptionInput[],
  today: string,
  noticeDays: number
): PartnerFlow {
  const out = (step: FlowStep | null, exit: FlowExit | null, extra: Partial<PartnerFlow> = {}): PartnerFlow => ({
    step,
    exit,
    waiting: null,
    visible: false,
    free: false,
    renewal: null,
    ...extra,
  })

  // ── the company's account decides first: it is what the public sees ──
  if (supplier) {
    if (supplier.status === 'rejected') return out(null, 'rejected')
    if (supplier.status === 'suspended') return out(null, 'suspended')

    const fromCard = prospect ? (PROSPECT_STEP[prospect.status] ?? null) : null
    const shown = prospect?.offered_at ? 'shown' : null

    if (supplier.status === 'pending') {
      // signed up, waiting for the team: a pack asked for = the team shows/approves it now
      const own: FlowStep = supplier.requested_pack ? 'shown' : 'candidate'
      return out(later(later(own, fromCard), shown), null, { waiting: supplier.requested_pack ? 'pack_request' : null })
    }

    // active: visible, on its pack or on the free one
    const running = subscriptions.filter((s) => s.status === 'active' && s.ends_on > today)
    const unpaid = running.some((s) => s.invoice_status === 'issued')
    const paidRunning = running.filter((s) => !s.is_free && s.invoice_status === 'paid' && s.starts_on <= today)
    const coveredUntil = running.reduce<string | null>((max, s) => (max === null || s.ends_on > max ? s.ends_on : max), null)
    const renewal = coveredUntil && daysBetween(today, coveredUntil) <= noticeDays ? coveredUntil : null
    const waiting = supplier.requested_pack ? 'pack_request' : unpaid ? 'invoice' : null

    if (unpaid) return out('paying', null, { waiting, visible: true, renewal })
    return out('live', null, { waiting, visible: true, free: paidRunning.length === 0, renewal })
  }

  // ── only a CRM card ──
  if (!prospect) return out('candidate', null)
  if (prospect.status === 'postponed') return out(null, 'postponed')
  if (prospect.status === 'refused') return out(null, 'refused')
  const step = later(PROSPECT_STEP[prospect.status] ?? 'candidate', prospect.offered_at ? 'shown' : null)
  return out(step, null)
}
