import type { Dict } from '@/lib/i18n'

/** الخطوات الأربع — نفس النصّ في الصفحة الأولى وفي «كيف تشتغل» */
export default function Steps({ t }: { t: Dict }) {
  const steps = [
    [t.site.step1Title, t.site.step1Body],
    [t.site.step2Title, t.site.step2Body],
    [t.site.step3Title, t.site.step3Body],
    [t.site.step4Title, t.site.step4Body],
  ] as const
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map(([title, body], i) => (
        <li key={title} className="rounded-2xl border border-line bg-surface p-5">
          <span className="num display grid size-9 place-items-center rounded-full bg-gold-soft text-base font-extrabold text-gold">{i + 1}</span>
          <h3 className="display mt-3 text-base font-bold text-brand">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-ink-soft">{body}</p>
        </li>
      ))}
    </ol>
  )
}
