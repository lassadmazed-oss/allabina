import { ListSkeleton, Skel, TilesSkeleton } from '@/components/admin/kit/Skeleton'
import { getDict, toLocale } from '@/lib/i18n'

/**
 * V4 (agent 4): the grey shape of each of this track's screens, shown at once on every click (loading.tsx gets no params,
 * so the label carries both languages, like the admin's own loading.tsx). Each shape follows its screen:
 * - `board`: header + search + chips, 4 "to handle" tiles, the step tabs, the list (Partners board, Purchases)
 * - `file`: back link + title, the 5-step strip, 3 blocks (partner file, purchase file, material card)
 * - `money`: 4 big tiles, tabs, a table (Money home, invoices)
 * - `tabs`: header, a row of tabs, a grid of photo cards (Catalogue & prices, Showcase)
 * - `list`: header, chips, the list (settings lists, notifications)
 * - `form`: header and a column of fields (account, calculators' settings)
 * - `doc`: a printable sheet (invoice, purchase order)
 */
export type SkeletonShape = 'board' | 'file' | 'money' | 'tabs' | 'list' | 'form' | 'doc'

const label = () => `${getDict(toLocale('ar')).v4admin.loading} · ${getDict(toLocale('fr')).v4admin.loading}`

function Head({ back = false, action = true }: { back?: boolean; action?: boolean }) {
  return (
    <div className="ak-head" aria-hidden="true">
      <div className="ak-head-row">
        <div className="ak-head-txt">
          <Skel w={back ? '7rem' : '5rem'} h=".7rem" />
          <Skel w="14rem" h="1.6rem" className="ak-skel-title" />
          <Skel w="18rem" h=".75rem" />
        </div>
        {action ? <Skel w="8rem" h="2.5rem" r="999px" /> : null}
      </div>
    </div>
  )
}

function Chips({ n = 4 }: { n?: number }) {
  return (
    <div className="ak-skel-chips" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <Skel key={i} w={`${4.5 + ((i * 1.3) % 2.5)}rem`} h="2.1rem" r="999px" />
      ))}
    </div>
  )
}

function Cards({ n, photo }: { n: number; photo: boolean }) {
  return (
    <div className="ak-grid ak-grid--tiles" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="ak-card">
          {photo ? <Skel h="7rem" r="14px" /> : null}
          <div className="ak-card-body">
            <Skel w="70%" h=".85rem" />
            <Skel w="45%" h=".7rem" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Steps() {
  return (
    <div className="ak-steps" aria-hidden="true" style={{ '--n': 5 } as React.CSSProperties}>
      {Array.from({ length: 5 }, (_, i) => (
        <Skel key={i} h=".9rem" r="6px" />
      ))}
    </div>
  )
}

export default function AreaSkeleton({ shape }: { shape: SkeletonShape }) {
  return (
    <div className="ak-skel-page" role="status" aria-live="polite">
      <span className="sr-only">{label()}</span>
      {shape === 'board' ? (
        <>
          <Head />
          <Chips n={6} />
          <TilesSkeleton />
          <Chips n={6} />
          <ListSkeleton rows={8} />
        </>
      ) : shape === 'file' ? (
        <>
          <Head back />
          <Steps />
          <div className="ak-grid ak-grid--three" aria-hidden="true">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="ak-card">
                <div className="ak-card-body">
                  <Skel w="50%" h=".9rem" />
                  <Skel w="90%" h=".7rem" />
                  <Skel w="75%" h=".7rem" />
                  <Skel w="60%" h=".7rem" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : shape === 'money' ? (
        <>
          <Head />
          <TilesSkeleton />
          <Chips n={3} />
          <ListSkeleton rows={7} />
        </>
      ) : shape === 'tabs' ? (
        <>
          <Head />
          <Chips n={5} />
          <Cards n={8} photo />
        </>
      ) : shape === 'list' ? (
        <>
          <Head />
          <Chips n={3} />
          <ListSkeleton rows={8} />
        </>
      ) : shape === 'form' ? (
        <>
          <Head action={false} />
          <div className="ak-card" aria-hidden="true">
            <div className="ak-card-body">
              {Array.from({ length: 5 }, (_, i) => (
                <Skel key={i} h="2.6rem" r="12px" />
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <Head back />
          <div className="ak-card" aria-hidden="true">
            <div className="ak-card-body">
              <Skel w="40%" h="1.2rem" />
              <Skel h="12rem" r="12px" />
              <Skel w="30%" h="1rem" />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
