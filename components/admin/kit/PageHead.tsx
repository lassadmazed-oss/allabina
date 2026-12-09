import Link from 'next/link'
import Icon from '@/components/Icon'
import Sheet, { SheetButton } from './Sheet'

/**
 * The top of every admin screen: a small kicker, the title, one line under it, and ONE main action (owner, 07/12/2026:
 * "less hassle"). Anything else the screen can do goes behind "more" (`more`), in the sheet.
 *
 * `back`: for a detail screen (a project, a client), the list it came from.
 */
export default function PageHead({
  title,
  kicker,
  sub,
  back,
  action,
  more,
  moreLabel,
  closeLabel,
  moreId = 'ak-page-more',
  moreOpen,
  children,
}: {
  title: React.ReactNode
  kicker?: React.ReactNode
  sub?: React.ReactNode
  back?: { href: string; label: string }
  /** the one main action: usually a <Btn> */
  action?: React.ReactNode
  /** rare actions, listed in a sheet behind a "more" button */
  more?: React.ReactNode
  moreLabel?: string
  closeLabel?: string
  moreId?: string
  /** a form in the "more" sheet was refused: the sheet opens again, the message at its top; closing it goes to `closeHref` */
  moreOpen?: { closeHref: string; notice?: React.ReactNode }
  /** under the title: chips, steps, a search box */
  children?: React.ReactNode
}) {
  return (
    <header className="ak-head">
      <div className="ak-head-row">
        <div className="ak-head-txt">
          {back ? (
            <Link href={back.href} className="ak-head-back">
              <Icon name="chevron" className="ak-flip" />
              <span>{back.label}</span>
            </Link>
          ) : kicker ? (
            <span className="ak-kicker">{kicker}</span>
          ) : null}
          <h1 className="ak-title">{title}</h1>
          {sub ? <p className="ak-sub">{sub}</p> : null}
        </div>
        {action || more ? (
          <div className="ak-head-act">
            {more ? (
              <SheetButton target={moreId} className="ak-btn ak-btn--line ak-btn--icon" label={moreLabel}>
                <Icon name="more" />
              </SheetButton>
            ) : null}
            {action}
          </div>
        ) : null}
      </div>
      {children ? <div className="ak-head-under">{children}</div> : null}
      {more ? (
        <Sheet
          id={moreId}
          title={moreLabel ?? ''}
          kicker={typeof title === 'string' ? title : undefined}
          closeLabel={closeLabel ?? '×'}
          defaultOpen={!!moreOpen}
          closeHref={moreOpen?.closeHref}
          notice={moreOpen?.notice}
        >
          <div className="ak-more">{more}</div>
        </Sheet>
      ) : null}
    </header>
  )
}

/** a row in the "more" sheet: a link or a button with a 3D icon and one line of help */
export function MoreItem({ href, ai, label, hint, children }: { href?: string; ai?: string; label: string; hint?: string; children?: React.ReactNode }) {
  const body = (
    <>
      {ai ? (
        <span className="ak-more-ic">
          {/* eslint-disable-next-line @next/next/no-img-element -- the design's 3D icons */}
          <img src={`/ds/icons/ai/${ai}-64.webp`} srcSet={`/ds/icons/ai/${ai}-128.webp 2x`} width={26} height={26} alt="" loading="lazy" decoding="async" />
        </span>
      ) : null}
      <span className="ak-more-txt">
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
      </span>
    </>
  )
  if (href)
    return (
      <Link href={href} className="ak-more-item">
        {body}
      </Link>
    )
  return <div className="ak-more-item">{children ?? body}</div>
}
