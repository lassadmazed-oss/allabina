import Link from 'next/link'
import { Ic3d } from './Bits'

/**
 * A white card: optional photo on top (photo-led pages, owner 01/12), a title with one action, and the content.
 * `href`: the whole card is a link (then don't put other links inside).
 */
export function Card({
  title,
  sub,
  action,
  ai,
  photo,
  href,
  tone,
  id,
  children,
}: {
  title?: React.ReactNode
  sub?: React.ReactNode
  action?: React.ReactNode
  ai?: string
  photo?: { src: string; srcSet?: string; sizes?: string; alt?: string; ratio?: string }
  href?: string
  tone?: 'gold' | 'ink' | 'warn'
  id?: string
  children?: React.ReactNode
}) {
  const inner = (
    <>
      {photo ? (
        <span className="ak-card-photo" style={photo.ratio ? ({ '--ratio': photo.ratio } as React.CSSProperties) : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- storage and design photos, lazy with the card's sizes */}
          <img src={photo.src} srcSet={photo.srcSet} sizes={photo.sizes ?? '(min-width: 1024px) 25vw, 50vw'} alt={photo.alt ?? ''} loading="lazy" decoding="async" />
        </span>
      ) : null}
      {title || action || ai ? (
        <span className="ak-card-head">
          {ai ? <Ic3d name={ai} size={32} /> : null}
          <span className="ak-card-ttl">
            {title ? <b>{title}</b> : null}
            {sub ? <small>{sub}</small> : null}
          </span>
          {action && !href ? <span className="ak-card-act">{action}</span> : null}
        </span>
      ) : null}
      {children ? <div className="ak-card-body">{children}</div> : null}
    </>
  )
  const cls = `ak-card${tone ? ` ak-card--${tone}` : ''}${href ? ' ak-card--link' : ''}`
  return href ? (
    <Link href={href} className={cls} id={id}>
      {inner}
    </Link>
  ) : (
    <section className={cls} id={id}>
      {inner}
    </section>
  )
}

/**
 * A grid of cards or tiles: 2 per row on a phone and 4 on a wide screen (owner: "show more per space").
 * `wide`: 1 per row on a phone, 2 on a wide screen (cards with forms or long text). `three`: 3 on a wide screen.
 */
export function Grid({ children, kind = 'tiles', label }: { children: React.ReactNode; kind?: 'tiles' | 'wide' | 'three'; label?: string }) {
  return (
    <div className={`ak-grid ak-grid--${kind}`} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  )
}

/** a titled block of the page, without a card around it */
export function Section({ title, action, id, children }: { title?: React.ReactNode; action?: React.ReactNode; id?: string; children: React.ReactNode }) {
  return (
    <section className="ak-section" id={id}>
      {title || action ? (
        <div className="ak-section-head">
          {title ? <h2>{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/** label → value lines (a project's facts, a client's contact): two columns on wide screens */
export function Facts({ items }: { items: readonly { label: React.ReactNode; value: React.ReactNode; href?: string }[] }) {
  return (
    <dl className="ak-facts">
      {items.map((f, i) => (
        <div key={i}>
          <dt>{f.label}</dt>
          <dd>{f.href ? <Link href={f.href}>{f.value}</Link> : f.value}</dd>
        </div>
      ))}
    </dl>
  )
}
