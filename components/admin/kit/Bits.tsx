import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import type { Dict, Locale } from '@/lib/i18n'
import { fillText, formatMoney } from '@/lib/format'
import { SheetButton } from './Sheet'

/** Small shared pieces of the admin kit (server components unless said otherwise). */

/** A 3D icon of the design set (public/ds/icons/ai): decoration next to its label, so alt="" */
export function Ic3d({ name, size = 28, className = '' }: { name: string; size?: number; className?: string }) {
  const base = `/ds/icons/ai/${name}`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the design's four sizes, like SpaceIcon
    <img
      className={`ak-ic3d ${className}`}
      src={`${base}-128.webp`}
      srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w`}
      sizes={`${size}px`}
      width={size}
      height={size}
      alt=""
      loading="lazy"
      decoding="async"
    />
  )
}

export type BtnKind = 'primary' | 'gold' | 'line' | 'quiet' | 'danger'

/** classes of a kit button, for the rare case a raw <button>/<Link> is needed */
export const btn = (kind: BtnKind = 'primary', size: 'sm' | 'md' = 'md'): string => `ak-btn ak-btn--${kind}${size === 'sm' ? ' ak-btn--sm' : ''}`

/**
 * One button for every case: a link (`href`), a sheet opener (`sheet`) or a form button (`type`, `formAction`).
 * `ai`: a 3D icon before the label.
 */
export function Btn({
  href,
  sheet,
  kind = 'primary',
  size = 'md',
  ai,
  type = 'button',
  name,
  value,
  form,
  formAction,
  disabled,
  prefetch,
  children,
}: {
  href?: string
  sheet?: string
  kind?: BtnKind
  size?: 'sm' | 'md'
  ai?: string
  type?: 'button' | 'submit'
  name?: string
  value?: string
  form?: string
  formAction?: (formData: FormData) => void | Promise<void>
  disabled?: boolean
  prefetch?: boolean
  children: React.ReactNode
}) {
  const cls = btn(kind, size)
  const inner = (
    <>
      {ai ? <Ic3d name={ai} size={size === 'sm' ? 18 : 22} /> : null}
      <span>{children}</span>
    </>
  )
  if (href)
    return (
      <Link href={href} className={cls} prefetch={prefetch}>
        {inner}
      </Link>
    )
  if (sheet)
    return (
      <SheetButton target={sheet} className={cls}>
        {inner}
      </SheetButton>
    )
  return (
    <button type={type} className={cls} name={name} value={value} form={form} formAction={formAction} disabled={disabled}>
      {inner}
    </button>
  )
}

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'gold' | 'dim'

/** a status, as a quiet pill */
export function Pill({ tone = 'dim', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`ak-pill ak-pill--${tone}`}>{children}</span>
}

/** a dinar amount, with the amount in words under it (owner, 21/11/2026: every amount) */
export function Money({ value, locale, words = true, size = 'md' }: { value: number | null | undefined; locale: Locale; words?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  if (value === null || value === undefined) return <span className="ak-money ak-money--none">—</span>
  return (
    <span className={`ak-money ak-money--${size}`}>
      <bdi className="num" dir="ltr">
        {formatMoney(Number(value), locale)}
      </bdi>
      {words ? <AmountWords amount={Number(value)} locale={locale} className="ak-words" /> : null}
    </span>
  )
}

/** a counter in a pill; nothing when 0 */
export function Count({ n, tone = 'gold' }: { n: number | string | null | undefined; tone?: 'gold' | 'ink' }) {
  if (!n) return null
  return <b className={`ak-count ak-count--${tone} num`}>{typeof n === 'number' && n > 99 ? '99+' : n}</b>
}

/** what a server action left in the URL (`?ok=…` / `?err=…`), with the shared message texts */
export function Notice({ ok, err, t }: { ok?: string; err?: string; t: Dict }) {
  if (err) {
    const text = (t.err as Record<string, string>)[err] ?? t.err.generic
    return (
      <p className="ak-notice ak-notice--bad" role="alert">
        {text}
      </p>
    )
  }
  if (ok) {
    const text = (t.msg as Record<string, string>)[ok]
    if (!text) return null
    return (
      <p className="ak-notice ak-notice--ok" role="status">
        {text}
      </p>
    )
  }
  return null
}

export type Step = { label: string; state: 'done' | 'now' | 'next'; href?: string; hint?: string }

/**
 * a short step strip (a partner's 5 steps, a client file's 5 steps): where the job is, at a glance.
 * `bars`: on a narrow screen only the bars show (the names go to screen readers): for 6+ steps, say the current one elsewhere.
 */
export function Steps({ steps, label, words, bars = false }: { steps: readonly Step[]; label: string; words: { stepDone: string; stepNow: string; stepNext: string }; bars?: boolean }) {
  return (
    <ol className={`ak-steps${bars ? ' ak-steps--bars' : ''}`} aria-label={label} style={{ '--n': steps.length } as React.CSSProperties}>
      {steps.map((s, i) => {
        const state = s.state === 'done' ? words.stepDone : s.state === 'now' ? words.stepNow : words.stepNext
        const body = (
          <>
            <span className="ak-step-dot num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="ak-step-txt">
              <b>{s.label}</b>
              {s.hint ? <small>{s.hint}</small> : <small className="sr-only">{state}</small>}
            </span>
          </>
        )
        return (
          <li key={s.label} className={`ak-step ak-step--${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}>
            {s.href ? <Link href={s.href}>{body}</Link> : <span>{body}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** pages for long lists: previous / "page n" / next, as links (the server reads `?page=`) */
export function Pager({ page, hasNext, hrefOf, words }: { page: number; hasNext: boolean; hrefOf: (page: number) => string; words: { prev: string; next: string; page: string } }) {
  if (page <= 1 && !hasNext) return null
  return (
    <nav className="ak-pager" aria-label={words.page.replace('{n}', String(page))}>
      {page > 1 ? (
        <Link className={btn('line', 'sm')} href={hrefOf(page - 1)} rel="prev">
          {words.prev}
        </Link>
      ) : (
        <span />
      )}
      <span className="ak-pager-n num">{words.page.replace('{n}', String(page))}</span>
      {hasNext ? (
        <Link className={btn('line', 'sm')} href={hrefOf(page + 1)} rel="next">
          {words.next}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}

/** `{n}` in a kit text → the number */
/** {n} and its counted noun {n|مفرد|جمع} (10/12/2026) */
export const withN = (text: string, n: number | string): string => fillText(text, { n })
