import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import Icon from '@/components/Icon'
import { fileImage } from '@/lib/file-image'
import { formatMoney } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { Ai, type AiName } from './Ai'

/**
 * The small kit of the V4 spaces (styles/v4/espaces.css): a page head with one main action, cards, numbers,
 * the completeness meter, the onboarding steps, link tabs (a hidden tab never renders), photo cards, rows, empty states.
 * Server components: no JavaScript is sent for them.
 */

/** The head of a door's screen: the door as kicker, the title, one line, the main action */
export function DoorHead({ title, lead, children, id }: { title: string; lead?: React.ReactNode; children?: React.ReactNode; id?: string }) {
  // compact (owner, 07/12 night): the door's name is already in the door bar, so no kicker; the title and the main
  // action share one row; at most one short line under it
  return (
    <header className="es-head" id={id}>
      <div className="es-head-txt">
        <h1>{title}</h1>
        {lead ? <p>{lead}</p> : null}
      </div>
      {children ? <div className="es-head-act">{children}</div> : null}
    </header>
  )
}

export function Card({
  title,
  icon,
  more,
  tone,
  id,
  className = '',
  children,
}: {
  title?: React.ReactNode
  icon?: AiName
  more?: { href: string; label: string }
  tone?: 'dark' | 'yellow'
  id?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className={`es-card${tone ? ` es-card-${tone}` : ''} ${className}`}>
      {(title || more) && (
        <div className="es-card-h">
          {title ? (
            <h2>
              {icon && <Ai name={icon} size={26} />}
              {title}
            </h2>
          ) : (
            <span />
          )}
          {more && <Link href={more.href}>{more.label}</Link>}
        </div>
      )}
      {children}
    </section>
  )
}

/** A number with its label; `href` makes it a door to its list */
export function Stat({ value, label, hot = false, href, id, words }: { value: React.ReactNode; label: string; hot?: boolean; href?: string; id?: string; words?: React.ReactNode }) {
  const body = (
    <>
      <b>{value}</b>
      {words}
      <span>{label}</span>
    </>
  )
  const cls = `es-stat${hot ? ' is-hot' : ''}`
  return href ? (
    <Link href={href} className={cls} id={id}>
      {body}
    </Link>
  ) : (
    <div className={cls} id={id}>
      {body}
    </div>
  )
}

/** An amount in dinars, with the amount in words under it (always) */
export function Money({ amount, locale, className = 'es-price' }: { amount: number; locale: Locale; className?: string }) {
  return (
    <span className="grid">
      <span className={className}>{formatMoney(amount, locale)}</span>
      <AmountWords amount={amount} locale={locale} className="es-words" />
    </span>
  )
}

export function Meter({ value, label, hint, id }: { value: number; label: string; hint?: React.ReactNode; id?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="es-meter" id={id}>
      <div className="es-meter-row">
        <b>{v}%</b>
        <span className="es-kicker">{label}</span>
      </div>
      <div className="es-meter-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
        <i style={{ width: `${v}%` }} />
      </div>
      {hint ? <p>{hint}</p> : null}
    </div>
  )
}

export type Step = { title: string; text: string; done: boolean; href?: string; sheet?: string }

/** The onboarding steps: done in green, the next one marked */
/** Numbered steps. `compact`: one row of small cells (number + title); the page says the next step's detail once, under it */
export function Steps({ steps, doneLabel, id, render, compact }: { steps: Step[]; doneLabel: string; id?: string; render?: (step: Step, index: number, body: React.ReactNode, className: string) => React.ReactNode; compact?: boolean }) {
  const next = steps.findIndex((s) => !s.done)
  return (
    <ol className={compact ? 'es-steps is-compact' : 'es-steps'} id={id}>
      {steps.map((step, index) => {
        const cls = `es-step${step.done ? ' is-done' : ''}${index === next ? ' is-next' : ''}`
        const body = (
          <>
            <span className="es-step-n" aria-hidden="true">
              {step.done ? <Icon name="check" className="size-4" /> : index + 1}
            </span>
            <span>
              <b>{step.title}</b>
              {compact ? step.done && <small className="sr-only">{doneLabel}</small> : <small>{step.done ? doneLabel : step.text}</small>}
            </span>
          </>
        )
        return (
          <li key={step.title} className="contents">
            {render ? (
              render(step, index, body, cls)
            ) : step.href ? (
              <Link href={step.href} className={cls}>
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export type TabItem = { href: string; label: string; count?: number; on: boolean; hot?: boolean }

/** Tabs are links: the page renders only the open tab */
export function TabLinks({ tabs, label, id }: { tabs: TabItem[]; label: string; id?: string }) {
  return (
    <nav className="es-tabsbar" aria-label={label} id={id}>
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.on ? 'page' : undefined} scroll={false}>
          {tab.label}
          {tab.count ? <span className={`es-count${tab.hot ? ' is-hot' : ''}`}>{tab.count}</span> : null}
        </Link>
      ))}
    </nav>
  )
}

/** The message a saved form comes back with (`?ok=` / `?err=`): this track's words first, then the shared ones */
export function Flash({ ok, err, t }: { ok?: string; err?: string; t: Dict }) {
  const own = t.v4espaces.flash as Record<string, string>
  if (err) {
    const text = own[err] ?? (t.err as Record<string, string>)[err] ?? t.err.generic
    return (
      <p className="es-note is-bad" role="alert">
        {text}
      </p>
    )
  }
  const text = ok ? (own[ok] ?? (t.msg as Record<string, string>)[ok]) : null
  return text ? (
    <p className="es-note is-ok" role="status">
      {text}
    </p>
  ) : null
}

export function Pill({ tone, children }: { tone?: 'hot' | 'ok' | 'bad' | 'ink'; children: React.ReactNode }) {
  return <span className={`es-pill${tone ? ` is-${tone}` : ''}`}>{children}</span>
}

export function Empty({ icon, title, text, children, id }: { icon: AiName; title: string; text?: string; children?: React.ReactNode; id?: string }) {
  return (
    <div className="es-empty" id={id}>
      <Ai name={icon} size={64} />
      <b>{title}</b>
      {text ? <p>{text}</p> : null}
      {children}
    </div>
  )
}

/** A photo card (2 per row on phones, 4 on computers in `.es-grid`) */
export function PhotoCard({
  src,
  title,
  sub,
  badge,
  href,
  fallback = 'bricks',
  keepScroll = false,
  children,
}: {
  src?: string | null
  title: string
  sub?: React.ReactNode
  badge?: React.ReactNode
  href?: string
  fallback?: AiName
  /** the link only opens a sheet of this page (`?param=`): the page must not jump to the top */
  keepScroll?: boolean
  children?: React.ReactNode
}) {
  const body = (
    <>
      <span className="es-photo-img">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- stored photos come in their own sizes (/api/files)
          <img {...fileImage(src, 'card', '(min-width: 900px) 25vw, 50vw')} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className="es-photo-empty">
            <Ai name={fallback} size={56} />
          </span>
        )}
        {badge}
      </span>
      <span className="es-photo-body">
        <b>{title}</b>
        {sub ? <small>{sub}</small> : null}
        {children}
      </span>
    </>
  )
  return href ? (
    <Link href={href} className="es-photo" scroll={keepScroll ? false : undefined}>
      {body}
    </Link>
  ) : (
    <div className="es-photo">{body}</div>
  )
}

/** A row in a list: icon or thumbnail, two lines, something at the end */
export function Row({ href, icon, img, title, sub, end, id, keepScroll = false }: { href?: string; icon?: AiName; img?: string | null; title: React.ReactNode; sub?: React.ReactNode; end?: React.ReactNode; id?: string; /** the link only opens a sheet of this page (`?param=`) */ keepScroll?: boolean }) {
  const body = (
    <>
      <span className="es-row-ic">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element -- small stored thumbnail
          <img {...fileImage(img, 'thumb')} alt="" loading="lazy" decoding="async" width={44} height={44} />
        ) : icon ? (
          <Ai name={icon} size={30} />
        ) : null}
      </span>
      <span className="es-row-txt">
        <b>{title}</b>
        {sub ? <small>{sub}</small> : null}
      </span>
      <span className="es-row-end">{end}</span>
    </>
  )
  return href ? (
    <Link href={href} className="es-row" id={id} scroll={keepScroll ? false : undefined}>
      {body}
    </Link>
  ) : (
    <div className="es-row" id={id}>
      {body}
    </div>
  )
}
