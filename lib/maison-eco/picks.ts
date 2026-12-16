import 'server-only'
import { boardLineAmount } from '@/lib/board'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { defaultQuantity, sumAmounts, type QuantityMode } from '@/lib/choices'
import { readBasket } from '@/lib/visitor-basket'

/** One thing he chose for his fast house, priced on its m² (catalogue prices, HT). */
export type MaisonPick = { ref: string; name: string; company: string; quantity: number; mode: QuantityMode; price: number; amount: number }
export type MaisonPicks = { lines: MaisonPick[]; total: number }

/** The most lines a request keeps (a basket is a few dozen at most). */
const MAX_LINES = 80

/**
 * His picks from the catalogue (the visitor basket), each counted on the fast house's own surface, the same rule as the
 * client board (defaultQuantity × catalogue price, lib/board.ts). An article no longer listed drops out.
 */
export async function maisonPicks(areaM2: number): Promise<MaisonPicks> {
  const ids = await readBasket()
  if (ids.length === 0) return { lines: [], total: 0 }
  const listed = await getCatalogueByIds(ids)
  const byId = new Map(listed.map((a) => [a.article_id, a]))
  const lines = ids.flatMap((id): MaisonPick[] => {
    const a = byId.get(id)
    if (!a) return []
    const quantity = defaultQuantity(a, areaM2)
    return [{ ref: a.ref, name: a.name, company: a.company_name, quantity, mode: a.quantity_mode, price: a.price, amount: boardLineAmount(a.price, quantity) }]
  }).slice(0, MAX_LINES)
  return { lines, total: sumAmounts(lines.map((l) => l.amount)) }
}
