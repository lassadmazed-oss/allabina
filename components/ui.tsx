import type { Dict } from '@/lib/i18n'

/**
 * قطع الواجهة المشتركة — مكتوبة مرّة واحدة حتّى لا تصير كلّ صفحة بشكل.
 * أبيض للأرضية، أزرق للأفعال، ذهبي للتمييز.
 *
 * الأسلوب الأوروبي (21/11/2026): زوايا أحدّ، خطوط رفيعة، أزرار مسطّحة، وشارات مستطيلة هادئة.
 */

// السرعة (25/11/2026): الحقل وحدو (className="ui-input") يولّي className="ui-input" — نفس الأنماط، معرَّفة مرّة في
// app/globals.css. مع نمط زايد (`${inputCls} w-24`) يقعد كيما هو: الترتيب بين الاثنين يقرّر الشكل، ما نبدّلوش.
export const inputCls =
  'w-full min-h-11 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-faint transition focus:border-brand focus:outline-none'

// الهويّة الصفراء (05/12/2026، لوحة صاحب المشروع): الفعل الأوّل أصفر بكتابة فحمية، والثاني فحمي بكتابة بيضاء،
// وزوايا أنعم كيما زرّ «قدّر كلفة مشروعك» في البوست. الأصفر ما يكونش لون كتابة على خلفية فاتحة: ما يتقراش
export const btnPrimary =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-brand px-4 text-sm font-bold text-white transition duration-200 hover:bg-[#363b40] active:translate-y-px disabled:opacity-50'

export const btnGhost =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-line-strong bg-transparent px-4 text-sm font-semibold text-ink transition duration-200 hover:border-ink hover:bg-brand-soft active:translate-y-px'

export const btnGold =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-gold-light px-4 text-sm font-bold text-ink transition duration-200 hover:bg-[#ffd24a] active:translate-y-px'

export const btnDanger =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-bad/30 bg-surface px-4 text-sm font-semibold text-bad transition hover:bg-bad-soft'

export const btnSmall = 'min-h-9 px-3 text-xs'

export function PageHeader({
  title,
  lede,
  action,
}: {
  title: string
  lede?: string
  action?: React.ReactNode
}) {
  return (
    <header className="page-head mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
      <div className="min-w-0">
        <h1 className="display text-2xl font-bold text-ink">{title}</h1>
        {lede && <p className="mt-1 max-w-2xl text-sm text-muted">{lede}</p>}
      </div>
      {action}
    </header>
  )
}

export function Card({
  title,
  hint,
  children,
  className = '',
}: {
  title?: string
  hint?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`card rounded-2xl border border-line bg-surface p-4 shadow-xs sm:p-5 ${className}`}>
      {title && (
        <div className="mb-4">
          <h2 className="display text-base font-bold text-brand">{title}</h2>
          {hint && <p className="mt-0.5 text-xs leading-6 text-muted">{hint}</p>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Field({
  label,
  hint,
  optional,
  children,
}: {
  label: string
  hint?: string
  /** نصّ «اختياري» بلغة الواجهة */
  optional?: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-ink-soft">
        {label}
        {optional && <span className="ms-1 font-normal text-faint">({optional})</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs leading-5 text-faint">{hint}</span>}
    </label>
  )
}

export type Tone = 'blue' | 'gold' | 'green' | 'red' | 'gray' | 'amber'

const TONES: Record<Tone, string> = {
  blue: 'bg-brand-soft text-brand',
  gold: 'bg-gold-soft text-gold',
  green: 'bg-ok-soft text-ok',
  red: 'bg-bad-soft text-bad',
  gray: 'bg-surface-2 text-muted',
  amber: 'bg-warn-soft text-warn',
}

export function Pill({ tone = 'gray', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`pill pill-${tone} inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  )
}

export function Banner({ tone, children }: { tone: 'ok' | 'bad' | 'warn' | 'info'; children: React.ReactNode }) {
  const cls =
    tone === 'ok'
      ? 'border-ok/25 bg-ok-soft text-ok'
      : tone === 'bad'
        ? 'border-bad/25 bg-bad-soft text-bad'
        : tone === 'warn'
          ? 'border-warn/25 bg-warn-soft text-warn'
          : 'border-brand/15 bg-brand-soft text-brand'
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={`callout callout-${tone} rounded-2xl border px-4 py-3 text-sm font-semibold ${cls}`}>
      {children}
    </p>
  )
}

/** رسالة ما بعد العملية: الصفحة تُعاد بـ?ok=… أو ?err=… */
export function Flash({ ok, err, t }: { ok?: string; err?: string; t: Dict }) {
  if (err) {
    const text = (t.err as Record<string, string>)[err] ?? t.err.generic
    return (
      <div className="mb-4">
        <Banner tone="bad">{text}</Banner>
      </div>
    )
  }
  if (ok) {
    const text = (t.msg as Record<string, string>)[ok]
    if (!text) return null
    return (
      <div className="mb-4">
        <Banner tone="ok">{text}</Banner>
      </div>
    )
  }
  return null
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-line-strong bg-canvas px-4 py-6 text-center text-sm text-muted">
      {children}
    </p>
  )
}

export function Stat({
  value,
  label,
  tone = 'blue',
  href,
  sub,
}: {
  value: string
  label: string
  tone?: 'blue' | 'gold'
  href?: string
  /** تحت الرقم، خارج `.num`: المبلغ بالحروف («بلسان القلم»، 21/11/2026) */
  sub?: React.ReactNode
}) {
  const body = (
    <>
      <span className={`num display block text-2xl font-extrabold sm:text-3xl ${tone === 'gold' ? 'text-gold' : 'text-brand'}`}>
        {value}
      </span>
      {sub}
      <span className="mt-1 block text-xs leading-5 text-muted sm:text-sm">{label}</span>
    </>
  )
  const cls = 'stat block h-full rounded-xl border border-line bg-surface p-3 transition sm:p-4'
  return href ? (
    <a href={href} className={`${cls} hover:border-brand`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

// وحدهم يوليو className="ui-th" / "ui-td" (app/globals.css)؛ مع نمط زايد يقعدو كيما هوما — كيما inputCls فوق
export const thCls = 'border-b border-line-strong px-3 py-2 text-start text-xs font-semibold text-muted whitespace-nowrap'
export const tdCls = 'border-b border-line px-3 py-2.5 align-top text-sm'
