import type { Dict } from '@/lib/i18n'

/**
 * قطع الواجهة المشتركة — مكتوبة مرّة واحدة حتّى لا تصير كلّ صفحة بشكل.
 * أبيض للأرضية، أزرق للأفعال، ذهبي للتمييز.
 *
 * الأسلوب الأوروبي (21/11/2026): زوايا أحدّ، خطوط رفيعة، أزرار مسطّحة، وشارات مستطيلة هادئة.
 *
 * لغة التصميم الجديد (07/12/2026، الدفعة 5، allabina-desing): الفضاءات ما عندهاش توأم في التصميم، فتاخو رموزو —
 * أزرار حبّة (999px) بخطّ Readex، خانات 14px بإطار 1.5 وحلقة صفراء، بطاقات بيضاء 22px بظلّ التصميم، العنوان
 * بلبنة صفراء صغيرة فوقو، والعلامات حبّات. نفس الأسامي ونفس الكلاسات اللي تتّبعها الصفحات والاختبارات.
 */

// السرعة (25/11/2026): الحقل وحدو (className="ui-input") يولّي className="ui-input" — نفس الأنماط، معرَّفة مرّة في
// app/globals.css. مع نمط زايد (`${inputCls} w-24`) يقعد كيما هو: الترتيب بين الاثنين يقرّر الشكل، ما نبدّلوش.
// التصميم (auth.css .ax-box): أبيض، زوايا 14، إطار 1.5 بلون الخطّ، يغمق عند المرور، وعند الكتابة حبر + حلقة صفراء (globals.css)
export const inputCls =
  'w-full min-h-11 rounded-[14px] border-[1.5px] border-line bg-white px-3.5 py-2 text-sm font-medium text-ink placeholder:font-normal placeholder:text-[#a3a8ad] transition hover:border-[#cfc8b6] focus:border-ink focus:outline-none'

// الهويّة الصفراء (05/12/2026، لوحة صاحب المشروع): الفعل الأوّل أصفر بكتابة فحمية، والثاني فحمي بكتابة بيضاء،
// وزوايا أنعم كيما زرّ «قدّر كلفة مشروعك» في البوست. الأصفر ما يكونش لون كتابة على خلفية فاتحة: ما يتقراش
// التصميم (style.css .btn): حبّة بخطّ Readex — الفحمي .btn-dark، الأصفر .btn-primary، والخفيف .btn-line
export const btnPrimary =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-transparent bg-ink px-5 font-display text-sm font-medium text-white transition duration-200 hover:bg-black active:translate-y-px disabled:opacity-50'

export const btnGhost =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-ink/20 bg-white/70 px-5 font-display text-sm font-medium text-ink transition duration-200 hover:border-ink hover:bg-white active:translate-y-px'

export const btnGold =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-transparent bg-gold-light px-5 font-display text-sm font-medium text-ink transition duration-200 hover:bg-[#ffd54a] hover:shadow-[0_14px_34px_-12px_rgb(246_195_36/0.75)] active:translate-y-px'

export const btnDanger =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-bad/30 bg-white px-5 font-display text-sm font-medium text-bad transition hover:border-bad hover:bg-bad-soft'

export const btnSmall = 'min-h-9 px-3.5 text-xs'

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
    // التصميم: لبنة صفراء صغيرة (.brick) فوق العنوان الكبير بـReadex، والسطر تحتو رمادي هادئ — بلا خطّ تحت
    <header className="page-head mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <span className="page-brick mb-3 block h-[9px] w-4 rounded-[2px] bg-gold-light" aria-hidden="true" />
        <h1 className="display text-2xl font-bold text-ink">{title}</h1>
        {lede && <p className="mt-1.5 max-w-2xl text-sm text-muted">{lede}</p>}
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
    // التصميم: لوحة بيضاء بزوايا 22 وظلّ التصميم الخفيف (globals.css «.space-shell .card»)، والعنوان بـReadex
    <section className={`card rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5 ${className}`}>
      {title && (
        <div className="mb-4">
          <h2 className="display text-[1.05rem] font-semibold text-ink">{title}</h2>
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
      <span className="mb-1.5 block font-display text-[0.8125rem] font-medium text-ink">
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
  blue: 'bg-[#ece8de] text-ink',
  gold: 'bg-[#fbf3da] text-gold',
  green: 'bg-ok-soft text-ok',
  red: 'bg-bad-soft text-bad',
  gray: 'bg-surface-2 text-muted',
  amber: 'bg-warn-soft text-warn',
}

export function Pill({ tone = 'gray', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`pill pill-${tone} inline-flex items-center rounded-full px-2.5 py-0.5 font-display text-xs font-medium whitespace-nowrap ${TONES[tone]}`}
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
          : 'border-[#f2d77e] bg-gold-soft text-ink'
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={`callout callout-${tone} rounded-[16px] border-[1.5px] px-4 py-3 text-sm font-medium ${cls}`}>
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
    <p className="empty rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-white/60 px-4 py-7 text-center text-sm text-muted">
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
      {/* الأصفر: خطّ تحت الرقم كيما «.po-gold» في التصميم — الأصفر ما يكونش لون كتابة على الأبيض */}
      <span className={`num display block w-fit text-2xl font-bold text-ink sm:text-3xl ${tone === 'gold' ? 'stat-gold' : ''}`}>
        {value}
      </span>
      {sub}
      <span className="mt-1 block text-xs leading-5 text-muted sm:text-sm">{label}</span>
    </>
  )
  const cls = 'stat block h-full rounded-[18px] border border-line bg-surface p-3 transition sm:p-4'
  return href ? (
    <a href={href} className={`${cls} hover:border-ink`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

// وحدهم يوليو className="ui-th" / "ui-td" (app/globals.css)؛ مع نمط زايد يقعدو كيما هوما — كيما inputCls فوق
// التصميم: رأس الجدول على الورق بخطّ Readex هادئ، والأسطر بخطّ رقيق
export const thCls = 'border-b border-line bg-surface-2 px-3 py-2.5 text-start font-display text-xs font-medium text-muted whitespace-nowrap'
export const tdCls = 'border-b border-line px-3 py-3 align-top text-sm'
