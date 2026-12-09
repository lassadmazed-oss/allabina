import { cache } from 'react'
import { articleAllowance } from '@/lib/choices'
import { getPackSettings, getRunningPack, type RunningPack } from '@/lib/partner-queries'
import { daysBetween, partnerSpaceOf, photoAllowance } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { countRfqsAwaiting } from '@/lib/supplier-rfq'
import { countMissionsAwaiting } from '@/lib/mission-queries'

/**
 * The partner space in one read (V4): who the partner is, how complete the page is, and the five doors' counters.
 * `cache`: the layout and the page of the same request share it.
 */

export type PartnerKind = 'supplier' | 'architect' | 'bank'

/** What makes a page complete, in the order the partner is asked for it */
export const CHECKS = ['name', 'phone', 'presentation', 'logo', 'governorate', 'hours', 'location', 'photos', 'items', 'active'] as const
export type Check = (typeof CHECKS)[number]

/** The three onboarding steps: details + logo → hours + location → photos of work */
export const STEP_CHECKS: Record<'details' | 'place' | 'work', readonly Check[]> = {
  details: ['name', 'phone', 'presentation', 'logo'],
  place: ['governorate', 'hours', 'location'],
  work: ['photos'],
}

/** A page counts as showing its work from three photos */
export const MIN_PHOTOS = 3
/** work photos sent in one go */
export const PHOTOS_AT_ONCE = 12

export type PartnerState = {
  supplierId: string
  kind: PartnerKind
  trade: string
  ref: string
  name: string
  status: string | null
  rejectionReason: string | null
  whatsapp: string | null
  phone: string | null
  /** what the step sheets show in their fields */
  profile: { presentation: string; governorate: string; address: string; hours: string; maps: string; lat: number | null; lng: number | null }
  checks: Record<Check, boolean>
  /** checks that apply to this kind (items only for a supplier) */
  applies: Check[]
  percent: number
  /** the first missing check, or null when all is done */
  next: Check | null
  pack: (RunningPack & { daysLeft: number | null }) | null
  counts: {
    leadsNew: number
    rfqAwaiting: number
    missionsAwaiting: number
    /** new + waiting, on the Requests door */
    waiting: number
    items: number
    itemsMax: number
    designs: number
    clients: number
    photos: number
    photosMax: number
    works: number
  }
}

const today = () => new Date().toISOString().slice(0, 10)

/** completeness and the next thing to do, from the checks (pure: tested) */
export function progressOf(checks: Record<Check, boolean>, kind: PartnerKind): { applies: Check[]; percent: number; next: Check | null } {
  const applies = CHECKS.filter((c) => c !== 'items' || kind === 'supplier')
  const done = applies.filter((c) => checks[c]).length
  // `active` is the team's part: the partner's own next step skips it
  const next = applies.find((c) => !checks[c] && c !== 'active') ?? null
  return { applies, percent: Math.round((done / applies.length) * 100), next }
}

export const getPartnerState = cache(async (supplierId: string, status: string | null): Promise<PartnerState> => {
  const db = sb()
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0)
  const [{ data: s }, pack, settings, logo, photos, items, designs, works, leadsNew, clients, { data: cover }] = await Promise.all([
    // every column: `whatsapp` comes with this track's migration, and an older database still answers
    db.from('suppliers').select('*').eq('id', supplierId).maybeSingle(),
    getRunningPack(supplierId),
    getPackSettings(),
    count(db.from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('is_logo', true)),
    count(db.from('partner_media').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).is('article_id', null).is('project_id', null).eq('is_logo', false)),
    count(db.from('partner_articles').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).neq('status', 'archived')),
    count(db.from('house_models').select('id', { count: 'exact', head: true }).eq('architect_id', supplierId)),
    count(db.from('partner_projects').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId)),
    count(db.from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'new')),
    // a bank's «my clients»: the requests it answered (the live statuses have no «went ahead»)
    count(db.from('partner_leads').select('id', { count: 'exact', head: true }).eq('supplier_id', supplierId).eq('status', 'answered')),
    // the last day paid for: a pack waiting after the running one counts (09/12/2026), so «renew soon» waits too
    db.from('partner_subscriptions').select('ends_on').eq('supplier_id', supplierId).eq('status', 'active').gt('ends_on', today()).order('ends_on', { ascending: false }).limit(1),
  ])
  const row = (s ?? {}) as Record<string, unknown>
  const trade = (row.trade as string | null) ?? 'fournisseur'
  const kind = partnerSpaceOf(trade)
  const [rfqAwaiting, missionsAwaiting] = await Promise.all([
    kind === 'supplier' ? countRfqsAwaiting(supplierId) : Promise.resolve(0),
    kind === 'architect' ? countMissionsAwaiting(supplierId) : Promise.resolve(0),
  ])
  const str = (k: string) => ((row[k] as string | null | undefined) ?? '').trim()

  const checks: Record<Check, boolean> = {
    name: str('company_name').length >= 2,
    phone: /^[0-9]{8}$/.test(str('phone')),
    presentation: str('presentation').length >= 10,
    logo: logo > 0,
    governorate: !!str('governorate_code'),
    hours: str('opening_hours').length >= 3,
    location: (row.lat !== null && row.lat !== undefined) || !!str('maps_url'),
    photos: photos >= MIN_PHOTOS,
    items: items > 0,
    active: status === 'active',
  }
  const { applies, percent, next } = progressOf(checks, kind)
  const coveredUntil = ((cover ?? []) as { ends_on: string }[])[0]?.ends_on ?? pack?.ends_on ?? null
  const daysLeft = pack?.ends_on && coveredUntil ? daysBetween(today(), coveredUntil) : null

  return {
    supplierId,
    kind,
    trade,
    ref: str('ref'),
    name: str('company_name'),
    status,
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    whatsapp: (row.whatsapp as string | null | undefined) ?? null,
    phone: (row.phone as string | null) ?? null,
    profile: {
      presentation: str('presentation'),
      governorate: str('governorate_code'),
      address: str('address'),
      hours: str('opening_hours'),
      maps: str('maps_url'),
      lat: row.lat === null || row.lat === undefined ? null : Number(row.lat),
      lng: row.lng === null || row.lng === undefined ? null : Number(row.lng),
    },
    checks,
    applies,
    percent,
    next,
    pack: pack ? { ...pack, daysLeft } : null,
    counts: {
      leadsNew,
      rfqAwaiting,
      missionsAwaiting,
      waiting: leadsNew + rfqAwaiting + missionsAwaiting,
      items,
      itemsMax: articleAllowance(pack, settings.free_articles),
      designs,
      clients,
      photos,
      photosMax: photoAllowance(pack, settings.free_photos),
      works,
    },
  }
})
