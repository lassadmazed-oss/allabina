'use server'

import { isSearchKind } from '@/lib/admin-search'
import { searchAdmin, type SearchResult } from '@/lib/admin-search-queries'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'

/**
 * The admin search box's one call (owner 10/12/2026). Read-only. A staff account, past its temporary password, like
 * every admin page (the same guard sends anyone else where they belong). No one right here: each group is read only
 * for who holds the right of its list page (SEARCH_RIGHT). `only`: one group read further («زيد»).
 */
export async function adminSearchAction(rawLocale: string, q: string, only?: string): Promise<SearchResult> {
  const locale = toLocale(rawLocale)
  const session = await requireStaff(locale)
  const text = typeof q === 'string' ? q.slice(0, 80) : ''
  return searchAdmin(session, locale, text, isSearchKind(only) ? only : undefined)
}
