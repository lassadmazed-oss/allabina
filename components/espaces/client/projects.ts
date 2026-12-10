import 'server-only'
import { STAGE_BAR } from '@/components/espaces/homes'
import { convertTax } from '@/lib/calc'
import { liveProjectId, REQUEST_PROJECT, type WithRequestProject } from '@/lib/client-bin'
import { projectChiefsOf, type ProjectLead } from '@/lib/client-space'
import { withContractPriced, type FileStage } from '@/lib/project-file'
import { FILE_EMBED, fileEmbedFilters, getFileStepsOf, type FileEmbed } from '@/lib/project-file-queries'
import { contractAmounts } from '@/lib/project-card'
import { sb } from '@/lib/supabase'
import { missingDocuments } from './documents'
import { journeyOf, type Journey } from './journey'

/**
 * «مشروعي» (owner, 08/12/2026: «the first thing he sees is my project progress: can see the projects working on, even if
 * they just submitted, they see their current step … and he can see more about the project details, all compacted in a
 * nice popup»): one card per request of the client, the newest first — a request just sent is a card too.
 *
 * The step is the one the team works with (lib/project-file.ts, the same 7 bars as before): a request without its project
 * file sits on «المطلب»; with a file, the file's own stage. Every read goes by the session's own file id: the requests
 * by `citizen_id`, everything else by the ids of those requests — never an id from the address.
 */

export type CardOffer = { id: string; ref: string; status: string; ttc: number; days: number | null; sentAt: string; validUntil: string | null }
export type CardReply = { company: string; price: number; days: number | null; at: string }
export type CardNews = { date: string; text: string | null; photos: number }
/** what he answered when he started (owner 09/12/2026): only what he answered, never a team field */
export type CardAsked = {
  budget: number | null
  /** the estimate he saw (housing_simulations, his own) */
  estimate: { low: number; high: number } | null
  /** the works he asked for in the estimate (gros_oeuvre, semi_fini…) */
  works: string | null
  model: { ar: string; fr: string } | null
  hasPlan: boolean | null
  hasArchitect: boolean | null
  architect: string | null
  architectId: string | null
  /** first day of a month, or null («ما نعرفش توّا») */
  start: string | null
  note: string | null
}

export type ProjectCard = {
  id: string
  ref: string
  status: string
  createdAt: string
  /** for workLabel (lib/work-kinds.ts) */
  housing_type: string
  work_kind: string | null
  linear_meters: number | null
  space_kind: string | null
  city: string | null
  governorate: string | null
  area: number | null
  floors: number | null
  projectId: string | null
  /** the file's stage; `demande` before the team opens the file */
  stage: FileStage
  /** 1..7 */
  bar: number
  refused: boolean
  /** the client's move: an offer waits for the answer */
  mine: boolean
  /** papers the team asks for and the client has not sent («وثائقي») */
  missing: number
  /** `ref`: the contract's own ref, else the project's (PRJ-…) */
  contract: { ttc: number | null; signedOn: string; ref: string } | null
  offer: CardOffer | null
  replies: CardReply[]
  lead: ProjectLead | null
  news: CardNews | null
  asked: CardAsked
  /** ONE story for every page of his space (journey.ts) */
  journey: Journey
}

type RequestRow = {
  id: string
  ref: string
  status: string
  project_id: string | null
  created_at: string
  housing_type: string
  work_kind: string | null
  linear_meters: number | null
  space_kind: string | null
  city: string | null
  governorate_code: string | null
  desired_area_m2: number | null
  floors: number | null
  budget_amount: number | null
  simulation_id: string | null
  model_id: string | null
  has_plan: boolean | null
  has_architect: boolean | null
  architect_id: string | null
  wanted_start: string | null
  description: string | null
}
type SimRow = { id: string; result: { low?: number; high?: number } | null; completion_stage: string | null }
type SeenReport = { id: string; report_date: string; site_report_entries: { body: string | null }[] | null; site_media: { count: number }[] | null }
type ProjectRow = {
  id: string
  ref: string
  contract_ref: string | null
  status: string
  created_at: string
  contract_signed_on: string | null
  contract_amount: number | null
  contract_tax_mode: string
  contract_vat_rate: number
  lead: { full_name: string; phone: string | null } | null
  /** the last report the team validated (at most one), its lines in the order written, its photos still kept */
  seen: SeenReport[] | null
} & FileEmbed

/**
 * Speed (09/12/2026, report #1 C1): what the cards need about each project comes in ONE read, with the projects: the
 * file's facts (FILE_EMBED, as on the admin list), the lead, and the last validated report with its lines and photo
 * count. Before: the reports came beside the projects, then the steps (8 reads), the lead PER project and the report's
 * lines and photos in a third round.
 * The lead, as projectLeadOf (lib/client-space.ts): the «chef_projet» member (projectChiefsOf, all the projects in one
 * read, same embed), else the project's technical lead (`lead`, embedded here).
 */
const PROJECT_COLUMNS = `id, ref, contract_ref, status, created_at, contract_signed_on, contract_amount, contract_tax_mode, contract_vat_rate, lead:users!projects_technical_lead_id_fkey(full_name, phone), seen:site_reports(id, report_date, site_report_entries(body), site_media(count)), ${FILE_EMBED}`
type OfferRow = { id: string; ref: string; request_id: string; status: string; amount_ht: number; duration_days: number | null; sent_at: string; valid_until: string | null; version: { vat_rate: number; estimate?: { project?: { deleted_at: string | null } | null } | null } | null }
type ReplyRow = { request_id: string; reply_price: number | null; reply_days: number | null; replied_at: string | null; supplier: { company_name: string } | null }

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v))

/** the client's requests as cards, the newest first (the request page, «الديفي والعقد» and the chooser read the same) */
export async function getProjectCards(citizenId: string): Promise<ProjectCard[]> {
  const { data } = await sb()
    .from('housing_requests')
    .select(`id, ref, status, project_id, created_at, housing_type, work_kind, linear_meters, space_kind, city, governorate_code, desired_area_m2, floors, budget_amount, simulation_id, model_id, has_plan, has_architect, architect_id, wanted_start, description, ${REQUEST_PROJECT}`)
    .eq('citizen_id', citizenId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
  // a binned project counts as none: no contract, no lead, no news, no step from it (lib/client-bin.ts)
  const requests = ((data ?? []) as unknown as (RequestRow & WithRequestProject)[]).map(({ request_project, ...r }): RequestRow => ({ ...r, project_id: liveProjectId({ project_id: r.project_id, request_project }) }))
  if (requests.length === 0) return []
  const rids = requests.map((r) => r.id)
  const missingP = missingDocuments(citizenId)
  const pids = [...new Set(requests.map((r) => r.project_id).filter((id): id is string => !!id))]
  const ids = (key: 'simulation_id' | 'model_id' | 'architect_id') => [...new Set(requests.map((r) => r[key]).filter((id): id is string => !!id))]
  const [simIds, modelIds, architectIds] = [ids('simulation_id'), ids('model_id'), ids('architect_id')]

  const [{ data: projectData }, { data: offerData }, { data: replyData }, { data: simData }, { data: modelData }, { data: architectData }, chiefs] = await Promise.all([
    // the last report the team validated, per project (the client never sees the others): `seen`, one per project
    pids.length
      ? fileEmbedFilters(sb().from('projects').select(PROJECT_COLUMNS).in('id', pids))
          .eq('seen.status', 'validated')
          .order('report_date', { referencedTable: 'seen', ascending: false })
          .limit(1, { referencedTable: 'seen' })
          .order('created_at', { referencedTable: 'seen.site_report_entries' })
          .is('seen.site_media.discarded_at', null)
      : Promise.resolve({ data: [] }),
    sb()
      .from('client_offers')
      .select('id, ref, request_id, status, amount_ht, duration_days, sent_at, valid_until, version:estimate_versions(vat_rate, estimate:cost_estimates(project:projects!cost_estimates_project_id_fkey(deleted_at)))')
      .in('request_id', rids)
      .order('sent_at', { ascending: false }),
    // a partner's price on the request (V4, «جاك ردّ على مطلبك»): the client already got it in a notification
    sb().from('partner_leads').select('request_id, reply_price, reply_days, replied_at, supplier:suppliers(company_name)').in('request_id', rids).eq('status', 'answered').order('replied_at', { ascending: false }),
    // what he saw and chose when he started: his own estimates only (citizen_id), the model's and the architect's names
    simIds.length ? sb().from('housing_simulations').select('id, result, completion_stage').in('id', simIds).eq('citizen_id', citizenId) : Promise.resolve({ data: [] }),
    modelIds.length ? sb().from('house_models').select('id, title_ar, title_fr').in('id', modelIds) : Promise.resolve({ data: [] }),
    architectIds.length ? sb().from('suppliers').select('id, company_name').in('id', architectIds) : Promise.resolve({ data: [] }),
    projectChiefsOf(pids),
  ])
  const simOf = new Map(((simData ?? []) as SimRow[]).map((x) => [x.id, x]))
  const modelOf = new Map(((modelData ?? []) as { id: string; title_ar: string; title_fr: string }[]).map((m) => [m.id, { ar: m.title_ar, fr: m.title_fr }]))
  const architectOf = new Map(((architectData ?? []) as { id: string; company_name: string }[]).map((a) => [a.id, a.company_name]))
  const projects = ((projectData ?? []) as unknown as ProjectRow[]).map((p) => ({ ...p, contract_amount: num(p.contract_amount), contract_vat_rate: Number(p.contract_vat_rate) }))

  // the card's news: the last validated report, its first line that says something (in the order written), its photos
  const lastReport = new Map<string, CardNews>()
  for (const p of projects) {
    const r = p.seen?.[0]
    if (r) lastReport.set(p.id, { date: r.report_date, text: (r.site_report_entries ?? []).map((e) => e.body?.trim()).find((b): b is string => !!b) ?? null, photos: r.site_media?.[0]?.count ?? 0 })
  }
  // the lead, as projectLeadOf: the «chef_projet» member, else the technical lead
  const leadOf = new Map(
    projects.map((p) => {
      const chief = chiefs.get(p.id)
      const lead = chief?.full_name ? chief : p.lead
      return [p.id, lead?.full_name ? { name: lead.full_name, phone: lead.phone ?? null } : null] as const
    }),
  )

  const [steps, missing] = await Promise.all([getFileStepsOf(projects.map((p) => withContractPriced(p))), missingP])

  // an offer whose quote hangs off a binned project is gone with it (offerShown, lib/client-offer-queries.ts)
  const offers = ((offerData ?? []) as unknown as OfferRow[]).filter((o) => !o.version?.estimate?.project?.deleted_at).map((o) => ({ ...o, amount_ht: Number(o.amount_ht), duration_days: num(o.duration_days) }))
  const replies = (replyData ?? []) as unknown as ReplyRow[]
  const projectOf = new Map(projects.map((p) => [p.id, p]))

  return requests.map((r): ProjectCard => {
    const project = r.project_id ? (projectOf.get(r.project_id) ?? null) : null
    const step = project ? (steps.get(project.id) ?? null) : null
    const stage: FileStage = step?.stage ?? 'demande'
    // the newest offer that still counts (a withdrawn one is history)
    const o = offers.find((x) => x.request_id === r.id && x.status !== 'withdrawn') ?? null
    const contract = project?.contract_signed_on
      ? {
          ttc: contractAmounts({ amount: project.contract_amount, mode: project.contract_tax_mode, vatRate: project.contract_vat_rate })?.ttc ?? null,
          signedOn: project.contract_signed_on,
          ref: project.contract_ref ?? project.ref,
        }
      : null
    const report = project ? lastReport.get(project.id) : undefined
    const sim = r.simulation_id ? simOf.get(r.simulation_id) : undefined
    const low = num(sim?.result?.low)
    const high = num(sim?.result?.high)
    const asked: CardAsked = {
      budget: num(r.budget_amount),
      estimate: low !== null && high !== null ? { low, high } : null,
      works: sim?.completion_stage ?? null,
      model: r.model_id ? (modelOf.get(r.model_id) ?? null) : null,
      hasPlan: r.has_plan,
      hasArchitect: r.has_architect,
      architect: r.architect_id ? (architectOf.get(r.architect_id) ?? null) : null,
      architectId: r.architect_id,
      start: r.wanted_start,
      note: r.description?.trim() || null,
    }
    const missingN = missing.get(r.id) ?? 0
    return {
      id: r.id,
      ref: r.ref,
      status: r.status,
      createdAt: r.created_at,
      housing_type: r.housing_type,
      work_kind: r.work_kind,
      linear_meters: num(r.linear_meters),
      space_kind: r.space_kind,
      city: r.city?.trim() || null,
      governorate: r.governorate_code,
      area: num(r.desired_area_m2),
      floors: num(r.floors),
      projectId: project?.id ?? null,
      stage,
      bar: STAGE_BAR[stage],
      refused: r.status === 'refused',
      mine: step?.who === 'client',
      missing: missingN,
      contract,
      offer: o
        ? {
            id: o.id,
            ref: o.ref,
            status: o.status,
            ttc: o.version ? convertTax(o.amount_ht, 'HT', 'TTC', Number(o.version.vat_rate)) : o.amount_ht,
            days: o.duration_days,
            sentAt: o.sent_at,
            validUntil: o.valid_until,
          }
        : null,
      replies: replies
        .filter((x) => x.request_id === r.id && x.reply_price !== null)
        .map((x) => ({ company: x.supplier?.company_name ?? '', price: Number(x.reply_price), days: num(x.reply_days), at: x.replied_at ?? '' })),
      lead: project ? (leadOf.get(project.id) ?? null) : null,
      news: report ?? null,
      asked,
      journey: journeyOf({
        status: r.status,
        stage: project ? stage : null,
        budget: asked.budget,
        hasPlan: r.has_plan,
        hasArchitect: r.has_architect,
        architectId: r.architect_id,
        offer: o ? { status: o.status } : null,
        signed: !!contract,
        missing: missingN,
      }),
    }
  })
}
