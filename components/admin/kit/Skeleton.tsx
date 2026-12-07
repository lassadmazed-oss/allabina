/**
 * Skeletons: grey shapes shown at once while the server works (every admin click answers in < 100 ms).
 * `loading.tsx` files use <PageSkeleton>; a slow block inside a page uses <Skel> in a <Suspense fallback>.
 */

export function Skel({ w = '100%', h = '1rem', r, className = '' }: { w?: string; h?: string; r?: string; className?: string }) {
  return <span className={`ak-skel ${className}`} style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="ak-skel-list" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ak-skel-row">
          <Skel w="2.25rem" h="2.25rem" r="12px" />
          <span className="ak-skel-lines">
            <Skel w={`${55 + ((i * 17) % 35)}%`} h=".85rem" />
            <Skel w={`${30 + ((i * 11) % 25)}%`} h=".7rem" />
          </span>
          <Skel w="4.5rem" h="1.75rem" r="999px" />
        </div>
      ))}
    </div>
  )
}

export function TilesSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="ak-stats" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="ak-stat ak-stat--skel">
          <Skel w="45%" h="1.5rem" />
          <Skel w="70%" h=".7rem" />
        </div>
      ))}
    </div>
  )
}

/** the whole screen: title, one row of chips, 4 tiles, a list */
export function PageSkeleton({ label, tiles = true }: { label: string; tiles?: boolean }) {
  return (
    <div className="ak-skel-page" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="ak-head" aria-hidden="true">
        <div className="ak-head-row">
          <div className="ak-head-txt">
            <Skel w="5rem" h=".7rem" />
            <Skel w="14rem" h="1.6rem" className="ak-skel-title" />
          </div>
          <Skel w="8rem" h="2.5rem" r="999px" />
        </div>
      </div>
      <div className="ak-skel-chips" aria-hidden="true">
        <Skel w="4.5rem" h="2.1rem" r="999px" />
        <Skel w="6rem" h="2.1rem" r="999px" />
        <Skel w="5rem" h="2.1rem" r="999px" />
        <Skel w="5.5rem" h="2.1rem" r="999px" />
      </div>
      {tiles ? <TilesSkeleton /> : null}
      <ListSkeleton />
    </div>
  )
}
