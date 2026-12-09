import 'server-only'
import { addToBasket, removeFromBasket } from '@/lib/basket'
import { ensureDraft } from '@/lib/board-draft'
import { chosenIds, getMyDraft } from '@/lib/board-queries'
import { getCatalogueByIds } from '@/lib/choice-queries'
import { cleanQuantity, defaultQuantity } from '@/lib/choices'
import { sb } from '@/lib/supabase'
import { readBasket, writeBasket } from '@/lib/visitor-basket'

/**
 * «زيد لمشروعي» / «نحّي»: the pick itself, for the catalogue's button that stays on the page (togglePickAction,
 * owner 09/12/2026: «every time I add something I get a refresh and go back to the top») and for the forms that still
 * change page without JS (pickArticleAction, chooseArticleAction…). Outside lib/actions on purpose: everything a
 * 'use server' file exports becomes a call the browser can make, and these take the client's id.
 *
 * The price and the unit always come from the published catalogue, never from the browser.
 */

/** `no_draft`: his board could not be opened (the form path sends him to his board, not back to the catalogue) */
export type PickError = 'no_draft' | 'article_gone' | 'generic' | 'basket_full' | 'project_missing'

/**
 * a client's pick on his cart; `quantity` from a form, else the catalogue's default for his area. `requestId`: the cart
 * of THAT request (the in-space catalogue, one cart per request since 09/12/2026), which must already be open; without
 * it, the cart he works on (opened if he has none).
 */
export async function pickForCitizen(citizenId: string, articleId: string, quantity: unknown, requestId?: string): Promise<PickError | null> {
  const draft = requestId ? await getMyDraft(citizenId, requestId) : await ensureDraft(citizenId)
  if (!draft) return requestId ? 'project_missing' : 'no_draft'
  const [article] = await getCatalogueByIds([articleId])
  if (!article) return 'article_gone'
  const amount = cleanQuantity(article.quantity_mode, quantity, defaultQuantity(article, draft.area_m2))
  const { error } = await sb().from('client_project_choices').upsert({ project_id: draft.id, article_id: articleId, quantity: amount }, { onConflict: 'project_id,article_id' })
  return error ? 'generic' : null
}

export async function unpickForCitizen(citizenId: string, articleId: string, requestId?: string): Promise<PickError | null> {
  const draft = await getMyDraft(citizenId, requestId)
  if (!draft) return 'project_missing'
  const { error } = await sb().from('client_project_choices').delete().eq('project_id', draft.id).eq('article_id', articleId)
  return error ? 'generic' : null
}

/** a visitor's pick, in his browser's basket (lib/basket.ts) until he makes his account */
export async function pickForVisitor(articleId: string): Promise<PickError | null> {
  const [article] = await getCatalogueByIds([articleId])
  if (!article) return 'article_gone'
  const { ids, full } = addToBasket(await readBasket(), article.article_id)
  if (full) return 'basket_full'
  await writeBasket(ids)
  return null
}

export async function unpickForVisitor(articleId: string): Promise<void> {
  await writeBasket(removeFromBasket(await readBasket(), articleId))
}

/** how many pieces he has now: his board, or the visitor's basket */
export async function pickCount(citizenId: string | null): Promise<number> {
  return citizenId ? (await chosenIds(citizenId)).size : (await readBasket()).length
}
