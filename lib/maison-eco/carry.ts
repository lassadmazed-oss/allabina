import 'server-only'
import { cookies } from 'next/headers'
import { designById, defaultPlan, planOf } from '@/components/maison-eco/ui/data'
import { MAISON_COOKIE_NAME } from '@/lib/account-hint'
import { asShell, poolFromParam, poolToParam, type PoolChoice } from '@/lib/pool/estimate'
import type { PaymentPlan } from '@/components/maison-eco/ui/data'
import type { Design } from '@/lib/maison-eco/types'

/**
 * «المنزل الاقتصادي السريع» → «اختار شنوّة تحبّ في دارك» (Saif 16/12/2026: «صنع لها مسار وحدها… ياخذ لافير هذايا
 * ومعاه شنو اختار لدارو… ما يرجعوش للحاسبة الأولى إذا كانوا جا من هونية… إذا كان جا من الحاسبة يكملوا في الحاسبة»).
 * The house he came from, in his own browser (httpOnly, read on the server only): the design, the payment plan and the
 * pool, nothing personal and no price. The catalogue shows it on top and sends him back to it; his picks stay in the
 * visitor basket (lib/visitor-basket.ts) and are priced on this house's m². The calculator clears it (board.ts).
 */
export const MAISON_COOKIE = MAISON_COOKIE_NAME
const THIRTY_DAYS = 60 * 60 * 24 * 30

export type CarriedMaison = { design: Design; plan: PaymentPlan; pool: PoolChoice | null }

/** The value, read back strictly: an unknown design → nothing. */
export function decodeMaison(raw: string | null | undefined): CarriedMaison | null {
  if (!raw || raw.length > 200) return null
  const p = new URLSearchParams(raw)
  const design = designById(p.get('d'))
  if (!design) return null
  const pool = poolFromParam(p.get('pool'))
  return { design, plan: planOf(p.get('plan')) ?? defaultPlan(), pool: pool ? asShell(pool) : null }
}

/** The link that reopens the house's popup with the same plan and pool: `d=…&plan=…(&pool=…)`. */
export function maisonQuery(m: CarriedMaison): string {
  const q = new URLSearchParams({ d: m.design.id, plan: m.plan.id })
  if (m.pool) q.set('pool', poolToParam(m.pool))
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
