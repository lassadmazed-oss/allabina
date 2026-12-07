import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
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
    <ol className="mb-4 flex flex-wrap gap-2" aria-label="steps">
      {steps.map((s, i) => {
        const done = i < at
        const now = i === at
        return (
          <li
            key={s}
            data-step={i + 1}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full border-[1.5px] px-3 font-display text-xs font-medium ${
              now ? 'border-gold-light bg-gold-soft text-ink' : done ? 'border-ok/30 bg-ok-soft text-ok' : 'border-line bg-white text-muted'
            }`}
          >
            <span className={`num grid size-5 place-items-center rounded-full text-[11px] ${now ? 'bg-ink text-gold-light' : done ? 'bg-ok text-white' : 'bg-ground text-ink'}`}>
              {done ? '✓' : i + 1}
            </span>
            {s}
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
    <nav aria-label={w.site.pick} className="mb-4">
      <p className="mb-2 font-display text-xs font-medium text-muted">{w.site.pick}</p>
      <ul className="flex flex-wrap gap-2">
        {sites.map((s) => (
          <li key={s.id}>
            <Link
              href={href(s.id)}
              aria-current={s.id === current ? 'true' : undefined}
              data-site={s.id}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 font-display text-xs font-medium transition ${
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

/** رأس الشاشة: رمز المهمّة واسمها، وسطر صغير تحتو */
export function TaskHead({ code, title, lede, children }: { code: string; title: string; lede?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <span className="num mb-1 inline-block rounded-full bg-ink px-2 py-0.5 font-display text-[11px] font-medium text-white" dir="ltr">
          {code}
        </span>
        <h1 className="display text-2xl font-extrabold text-ink sm:text-3xl">{title}</h1>
        {lede && <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-soft">{lede}</p>}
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
