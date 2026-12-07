import { Ic3d } from './Bits'

/**
 * One search box for a list (GET: the server reads `?q=`, so a search can be shared and the back button works).
 * `keep`: the other filters of the page (tab, chips) that the search must not drop.
 */
export function Search({ action, q, placeholder, label, keep = {} }: { action: string; q: string; placeholder: string; label: string; keep?: Record<string, string | undefined> }) {
  return (
    <form action={action} className="ak-search" role="search">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label={label} className="ak-search-in" enterKeyHint="search" />
      <button type="submit" className="ak-search-go" aria-label={label}>
        <Ic3d name="magnifier" size={22} />
      </button>
    </form>
  )
}
