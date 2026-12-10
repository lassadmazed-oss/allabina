import Link from 'next/link'
import Icon from '@/components/Icon'
import type { AdminSearchText } from '@/lib/i18n/v4/admin-search'

/**
 * A list searched from the admin search box («شوف الكلّ», ?q=; manager 10/12/2026): «بحث: …» as one chip at the start
 * of the filters' own row (no new row: nothing taller). The chip is the way out: it goes back to the list without the
 * search, its other filters kept (`clear`). Styles: styles/v4/admin-search.css (loaded on every admin page).
 */
export default function SearchChip({ text, clear, w }: { text: string; clear: string; w: AdminSearchText }) {
  return (
    <Link href={clear} scroll={false} className="ak-chip ak-chip--q" aria-label={`${w.chipClear}: ${text}`}>
      <Icon name="search" className="ak-chip-q-i" />
      <span className="ak-chip-q-t">
        {w.chip} <bdi>{text}</bdi>
      </span>
      <Icon name="close" className="ak-chip-q-i" />
    </Link>
  )
}
