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

/** cards with a photo (worksites, media): 2 per row on a phone, 4 on a wide screen */
export function CardsSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="ak-skel-cards" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="ak-skel-card">
          <Skel h="auto" r="14px" className="ak-skel-photo" />
          <Skel w={`${60 + ((i * 13) % 30)}%`} h=".85rem" />
          <Skel w="45%" h=".7rem" />
        </div>
      ))}
    </div>
  )
}

/** the follow-up board: one column per stage (they scroll sideways on a phone) */
export function BoardSkeleton({ cols = 5 }: { cols?: number }) {
  return (
    <div className="ak-skel-board" aria-hidden="true">
      {Array.from({ length: cols }, (_, c) => (
        <div key={c} className="ak-skel-col">
          <Skel w="60%" h=".8rem" />
          {Array.from({ length: 3 - (c % 2) }, (_, i) => (
            <div key={i} className="ak-skel-mini">
              <Skel w="80%" h=".75rem" />
              <Skel w="50%" h=".65rem" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

/** one file (a project, a site, a request): the steps, the key facts, then two cards */
export function FileSkeleton() {
  return (
    <div className="ak-skel-file" aria-hidden="true">
      <div className="ak-skel-steps">
        {Array.from({ length: 5 }, (_, i) => (
          <Skel key={i} h=".45rem" r="999px" />
        ))}
      </div>
      <div className="ak-skel-facts">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className="ak-skel-lines">
            <Skel w="40%" h=".65rem" />
            <Skel w={`${55 + ((i * 19) % 35)}%`} h=".9rem" />
          </span>
        ))}
      </div>
      <div className="ak-skel-two">
        <ListSkeleton rows={3} />
        <ListSkeleton rows={3} />
      </div>
    </div>
  )
}

/** a worksheet (quantities, a quote, a statement): a header row and lines of numbers */
export function SheetSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <div className="ak-skel-list ak-skel-sheet" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`ak-skel-trow${i === 0 ? ' ak-skel-trow--head' : ''}`}>
          <Skel w={`${50 + ((i * 23) % 40)}%`} h={i === 0 ? '.65rem' : '.8rem'} />
          <Skel w="70%" h=".8rem" />
          <Skel w="60%" h=".8rem" />
          <Skel w="80%" h=".8rem" />
        </div>
      ))}
    </div>
  )
}

export type SkeletonShape = 'list' | 'cards' | 'board' | 'file' | 'sheet'

/**
 * The whole screen while the server works: the head, then the shape of that section's page, so nothing jumps when it lands.
 * list = rows (clients, requests) · cards = photo cards (worksites) · board = stage columns (follow-up) · file = one record
 * (steps, facts, cards) · sheet = a table of numbers (quantities, quote, statement).
 */
export function PageSkeleton({ label, tiles = true, chips = true, shape = 'list', back = false }: { label: string; tiles?: boolean; chips?: boolean; shape?: SkeletonShape; back?: boolean }) {
  return (
    <div className="ak-skel-page" role="status" aria-live="polite" data-shape={shape}>
      <span className="sr-only">{label}</span>
      <div className="ak-head" aria-hidden="true">
        <div className="ak-head-row">
          {back ? <Skel w="2.5rem" h="2.5rem" r="999px" className="ak-skel-back" /> : null}
          <div className="ak-head-txt">
            <Skel w="5rem" h=".7rem" />
            <Skel w="14rem" h="1.6rem" className="ak-skel-title" />
          </div>
          <Skel w="8rem" h="2.5rem" r="999px" />
        </div>
      </div>
      {chips ? (
        <div className="ak-skel-chips" aria-hidden="true">
          <Skel w="4.5rem" h="2.1rem" r="999px" />
          <Skel w="6rem" h="2.1rem" r="999px" />
          <Skel w="5rem" h="2.1rem" r="999px" />
          <Skel w="5.5rem" h="2.1rem" r="999px" />
        </div>
      ) : null}
      {tiles ? <TilesSkeleton /> : null}
      {shape === 'cards' ? <CardsSkeleton /> : shape === 'board' ? <BoardSkeleton /> : shape === 'file' ? <FileSkeleton /> : shape === 'sheet' ? <SheetSkeleton /> : <ListSkeleton />}
    </div>
  )
}
