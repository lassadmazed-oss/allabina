import type { BoardSnapshot } from '@/lib/board'
import { isHousingType } from '@/lib/citizens'
import { AREA_MAX, AREA_MIN, FLOORS_MAX } from '@/lib/simulator'
import { isSpaceKind } from '@/lib/work-kinds'

/**
 * Finishes per project (owner, 08/12/2026): the simulator no longer offers finishes; once a request is sent the client
 * picks them FOR THAT request. Each request has its own cart (one open draft per request since 09/12/2026, the owner's
 * yes: supabase/migrations/20270415090000_one_cart_per_request.sql; the cart with no request stays one per client),
 * tied by `request_id`; «ابعث اختياراتي» freezes it on that request. «بدّل اختياراتك» on a sent set opens a new cart
 * copied from it; the sent sets stay as history and the team reads the newest. No new table.
 */

/** A request takes finishes unless it is a fence, or refused, or finished */
export const finishesOpen = (r: { work_kind: string | null; status: string }): boolean =>
  r.work_kind !== 'cloture' && r.status !== 'refused' && r.status !== 'completed'

export type RequestHouse = {
  housing_type: string
  work_kind: string | null
  space_kind: string | null
  desired_area_m2: number | string | null
  floors: number | string | null
}

/**
 * The cart's house from the request: what the quantities are worked out on. A shop fit-out stays a shop; a type the
 * board does not know is «autre»; an area or floors the request lacks keep the cart's own (and the area stays
 * «suggested», `details_confirmed` untouched, so the cart asks for it before sending).
 */
export function cartHouseOf(r: RequestHouse, keep: { area_m2: number; floors: number }) {
  const shop = r.work_kind === 'amenagement'
  const area = r.desired_area_m2 === null ? NaN : Number(r.desired_area_m2)
  const areaOk = Number.isFinite(area) && area >= AREA_MIN && area <= AREA_MAX
  const floorsRaw = r.floors === null ? NaN : Number(r.floors)
  const type = shop ? 'autre' : isHousingType(r.housing_type) ? r.housing_type : 'autre'
  const floors = shop ? 1 : Number.isInteger(floorsRaw) && floorsRaw >= 1 && floorsRaw <= FLOORS_MAX ? floorsRaw : keep.floors
  return {
    housing_type: type,
    work_kind: shop ? ('amenagement' as const) : ('construction' as const),
    space_kind: shop ? (isSpaceKind(r.space_kind ?? '') ? r.space_kind : 'autre') : null,
    // the duplex has two floors at least, as in the simulator
    floors: type === 'duplex' ? Math.max(2, floors) : floors,
    ...(areaOk ? { area_m2: Math.round(area * 100) / 100, details_confirmed: true } : {}),
  }
}

/** a request's finishes in one line: how many pieces and their amount; `sent` once frozen on it */
export type RequestChoices = { status: 'draft' | 'sent'; pieces: number; amount: number }

/** a sent set reads from what the client saw the day he sent it */
export const sentChoicesOf = (snapshot: Pick<BoardSnapshot, 'lines' | 'totals'> | null): RequestChoices => ({
  status: 'sent',
  pieces: snapshot?.lines.length ?? 0,
  amount: snapshot?.totals.choices ?? 0,
})
