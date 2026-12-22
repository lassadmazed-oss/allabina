import 'server-only'
import { cookies } from 'next/headers'
import { defaultPlan, houseById, planOf, poolOfHouse, type House } from '@/components/maison-eco/ui/data'
import { MAISON_COOKIE_NAME } from '@/lib/account-hint'
import { isFaciliteParam } from '@/lib/facilite'
import { asShell, poolFromParam, poolToParam, type PoolChoice } from '@/lib/pool/estimate'
import type { PaymentPlan } from '@/components/maison-eco/ui/data'

/**
 * «المنزل الاقتصادي السريع» → «اختار شنوّة تحبّ في دارك» (Saif 16/12/2026: «صنع لها مسار وحدها… ياخذ لافير هذايا
 * ومعاه شنو اختار لدارو… ما يرجعوش للحاسبة الأولى إذا كانوا جا من هونية… إذا كان جا من الحاسبة يكملوا في الحاسبة»).
 * The house he came from, in his own browser (httpOnly, read on the server only): the house, the payment plan and the
 * pool, nothing personal and no price. pool=0: the house's own pool removed (17/12/2026); none: the house as shown. The catalogue shows it on top and sends him back to it; his picks stay in the
 * visitor basket (lib/visitor-basket.ts) and are priced on this house's m². The calculator clears it (board.ts).
 */
export const MAISON_COOKIE = MAISON_COOKIE_NAME
const THIRTY_DAYS = 60 * 60 * 24 * 30

/** fac: his instalment choice as in the link («40-3», 22/12/2026), checked again by the page and the action */
export type CarriedMaison = { house: House; plan: PaymentPlan; pool: PoolChoice | null; fac?: string }

/** The value, read back strictly: an unknown house → nothing. */
export function decodeMaison(raw: string | null | undefined): CarriedMaison | null {
  if (!raw || raw.length > 200) return null
  const p = new URLSearchParams(raw)
  const house = houseById(p.get('d'))
  if (!house) return null
  const rawPool = p.get('pool')
  const pool = rawPool === '0' ? null : poolFromParam(rawPool)
  const fac = p.get('fac')
  return { house, plan: planOf(p.get('plan')) ?? defaultPlan(), pool: pool ? asShell(pool) : rawPool === '0' ? null : poolOfHouse(house), ...(isFaciliteParam(fac) ? { fac } : {}) }
}

/** The link that reopens the house's popup with the same plan and pool: `d=…&plan=…(&pool=…)`. */
export function maisonQuery(m: CarriedMaison): string {
  const q = new URLSearchParams({ d: m.house.id, plan: m.plan.id })
  if (m.pool) q.set('pool', poolToParam(m.pool))
  else if (m.house.pool) q.set('pool', '0')
  if (m.fac) q.set('fac', m.fac)
  return q.toString()
}

export async function readMaisonEco(): Promise<CarriedMaison | null> {
  return decodeMaison((await cookies()).get(MAISON_COOKIE)?.value)
}

export async function writeMaisonEco(m: CarriedMaison): Promise<void> {
  ;(await cookies()).set(MAISON_COOKIE, maisonQuery(m), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: THIRTY_DAYS })
}

export async function clearMaisonEco(): Promise<void> {
  const jar = await cookies()
  if (jar.has(MAISON_COOKIE)) jar.delete(MAISON_COOKIE)
}
