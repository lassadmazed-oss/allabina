import type { Dict } from '@/lib/i18n'

/**
 * الخطوات الأربع — نفس النصّ في الصفحة الأولى وفي «كيف تشتغل».
 * `compact` (الصفحة الأولى): على الهاتف رقم وعنوان في شبكة من عمودين؛ الشرح في صفحة «كيف تشتغل».
 */
export default function Steps({ t, compact = false }: { t: Dict; compact?: boolean }) {
  const steps = [
    [t.site.step1Title, t.site.step1Body],
    [t.site.step2Title, t.site.step2Body],
    [t.site.step3Title, t.site.step3Body],
    [t.site.step4Title, t.site.step4Body],
  ] as const
  return (
    <ol className={`grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4 ${compact ? 'grid-cols-2 gap-2.5' : 'gap-4'}`}>
      {steps.map(([title, body], i) => (
        <li key={title} className={`rounded-2xl border border-line bg-surface ${compact ? 'flex items-center gap-2.5 p-3 sm:block sm:p-5' : 'p-5'}`}>
          <span className="num display grid size-9 shrink-0 place-items-center rounded-full bg-gold-soft text-base font-extrabold text-gold">{i + 1}</span>
          <h3 className={`display font-bold text-brand ${compact ? 'text-sm sm:mt-3 sm:text-base' : 'mt-3 text-base'}`}>{title}</h3>
          <p className={`mt-1 text-sm leading-6 text-ink-soft ${compact ? 'hidden sm:block' : ''}`}>{body}</p>
        </li>
      ))}
    </ol>
  )
}
