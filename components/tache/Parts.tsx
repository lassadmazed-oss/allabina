import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import { Ai, type AiName } from '@/components/espaces/Ai'
import { Banner } from '@/components/ui'
import type { Dict, Locale } from '@/lib/i18n'
import type { EquipeDict } from '@/lib/i18n/esp-equipe'
import { formatMoney, ltr } from '@/lib/format'
import type { TaskSite } from '@/lib/tache-access'

/**
 * قطع مشتركة لشاشات المهام (T1 … T8): الرسالة فوق (النتيجة قبل كلّ شيء)، اختيار الورشة، وخطوات الشاشة.
 * لغة التصميم متاع الفضاءات (components/ui.tsx، globals.css)، موش CSS الماكيتة.
 */

/** رسالة ما بعد العملية: كلامنا الأوّل (lib/i18n/esp-equipe.ts)، ومن بعد كلام الموقع العامّ */
export function TacheFlash({ ok, err, w, t }: { ok?: string; err?: string; w: EquipeDict; t: Dict }) {
  if (err) {
    const text = (w.err as Record<string, string>)[err] ?? (t.err as Record<string, string>)[err] ?? t.err.generic
    return (
      <div id="tache-flash" className="mb-4">
        <Banner tone="bad">{text}</Banner>
      </div>
    )
  }
  if (ok) {
    const text = (w.ok as Record<string, string>)[ok] ?? (t.msg as Record<string, string>)[ok]
    if (!text) return null
    return (
      <div id="tache-flash" className="mb-4">
        <Banner tone="ok">{text}</Banner>
      </div>
    )
  }
  return null
}

/** «1 اختار الورشة · 2 … · 3 …»: الخطوة اللي وصلتلها صفراء، اللي فاتت بعلامة */
export function Steps({ steps, at }: { steps: readonly string[]; at: number }) {
  return (
    <ol className="mb-3 flex gap-1.5 sm:mb-4 sm:flex-wrap sm:gap-2" aria-label="steps">
      {steps.map((s, i) => {
        const done = i < at
        const now = i === at
        return (
          <li
            key={s}
            data-step={i + 1}
            className={`inline-flex min-h-8 min-w-0 items-center gap-2 rounded-full border-[1.5px] px-3 font-display text-xs font-medium sm:min-h-9 ${
              now ? 'border-gold-light bg-gold-soft text-ink' : done ? 'border-ok/30 bg-ok-soft text-ok' : 'border-line bg-white text-muted'
            }`}
          >
            <span className={`num grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${now ? 'bg-ink text-gold-light' : done ? 'bg-ok text-white' : 'bg-ground text-ink'}`}>
              {done ? '✓' : i + 1}
            </span>
            {/* on a phone only the step he is on keeps its words: one line (compact, 09/12/2026) */}
            <span className={now ? 'max-sm:truncate' : 'max-sm:sr-only'}>{s}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** الورشات كحبّات: الورشة المختارة فحمية، والباقي روابط لنفس الشاشة على ورشة أخرى */
export function SitePicker({ sites, current, href, w }: { sites: readonly TaskSite[]; current: string | null; href: (id: string) => string; w: EquipeDict }) {
  if (sites.length <= 1) return null
  return (
    // compact (09/12/2026): its name beside the sites; on a phone they are one line that scrolls sideways
    <nav aria-label={w.site.pick} className="mb-3 flex items-center gap-2 sm:mb-4 sm:gap-3">
      <p className="shrink-0 font-display text-xs font-medium text-muted">{w.site.pick}</p>
      <ul className="flex min-w-0 gap-2 max-sm:overflow-x-auto max-sm:pb-1 sm:flex-wrap">
        {sites.map((s) => (
          <li key={s.id}>
            <Link
              href={href(s.id)}
              aria-current={s.id === current ? 'true' : undefined}
              data-site={s.id}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 font-display text-xs font-medium whitespace-nowrap transition ${
                s.id === current ? 'bg-ink text-white' : 'border-[1.5px] border-line bg-white text-ink hover:border-ink'
              }`}
            >
              <span className="num opacity-70">{ltr(s.ref)}</span>
              <span className="max-w-[14rem] truncate">{s.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * a box folded on a phone under its name and how many, always open from 1024px (styles/v4/tache.css): the page stays
 * one screen whatever it holds (compact, 09/12/2026). `keep`: folded on a computer as well (a side tool)
 */
export function Fold({
  id,
  title,
  count,
  hint,
  keep,
  className = '',
  children,
}: {
  id?: string
  title: string
  count?: number
  hint?: string
  keep?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <details id={id} data-keep={keep ? '' : undefined} className={`tc-fold card scroll-mt-4 rounded-[22px] border border-line bg-surface shadow-xs ${className}`}>
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 py-2 sm:px-5 lg:pt-4">
        <h2 className="display min-w-0 flex-1 text-[1.05rem] font-semibold text-ink max-sm:truncate">{title}</h2>
        {count !== undefined && <span className="num rounded-full bg-ground px-2 py-0.5 font-display text-xs font-medium text-ink">{count}</span>}
      </summary>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        {hint && <p className="mb-3 text-xs text-muted">{hint}</p>}
        {children}
      </div>
    </details>
  )
}

/**
 * nothing here yet (empty states, manager 10/12/2026): a 3D icon of the design set, what is missing, then who or what
 * fills it. A page's own: centred inside a dashed line, in place of its box; `small`: one quiet row inside its box.
 */
export function TaskEmpty({ icon, title, text, id, small, className = '' }: { icon: AiName; title: string; text?: string; id?: string; small?: boolean; className?: string }) {
  if (small)
    return (
      // 40px on one line: the box stays on its screen (the old words-only line was 20px)
      <p id={id} data-empty="" className={`flex items-center gap-2.5 rounded-[12px] bg-ground px-3 py-1.5 text-sm leading-5 text-ink-soft ${className}`}>
        <Ai name={icon} size={28} />
        <span className="min-w-0">{title}</span>
      </p>
    )
  return (
    <section id={id} data-empty="" className={`grid justify-items-center gap-1 rounded-[22px] border-[1.5px] border-dashed border-line-strong bg-white/60 px-5 py-6 text-center sm:py-8 ${className}`}>
      <Ai name={icon} size={72} />
      <h2 className="display mt-2 text-base font-bold text-ink sm:text-lg">{title}</h2>
      {text && <p className="max-w-md text-sm leading-6 text-muted">{text}</p>}
    </section>
  )
}

/** the task has no site for this person yet: the director gives them (T1, T2, T4, T5, T6) */
export const NoSite = ({ w }: { w: EquipeDict }) => <TaskEmpty id="tache-no-site" icon="site-mini" title={w.site.none} text={w.site.noneText} />

/** رأس الشاشة: رمز المهمّة واسمها، وسطر صغير تحتو */
export function TaskHead({ code, title, lede, children }: { code: string; title: string; lede?: string; children?: React.ReactNode }) {
  return (
    // compact (09/12/2026): the task's code beside its name, one size smaller on a phone
    <header className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:mb-4 sm:gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="num shrink-0 rounded-full bg-ink px-2 py-0.5 font-display text-[11px] font-medium text-white" dir="ltr">
            {code}
          </span>
          <h1 className="display text-lg leading-snug font-extrabold text-ink sm:text-2xl">{title}</h1>
        </div>
        {/* the task's line: from 640px (on a phone its name says it) */}
        {lede && <p className="mt-0.5 max-w-3xl text-sm leading-6 text-ink-soft max-sm:hidden">{lede}</p>}
      </div>
      {children}
    </header>
  )
}

/** مبلغ بالدينار وتحتو بالحروف (كلّ مبلغ يبان، «AmountWords») */
export function Amount({ n, locale, id, className = '' }: { n: number; locale: Locale; id?: string; className?: string }) {
  return (
    <span className={`block ${className}`}>
      <span id={id} className="num font-display font-bold whitespace-nowrap">
        {formatMoney(n, locale)}
      </span>
      <AmountWords amount={n} locale={locale} />
    </span>
  )
}
