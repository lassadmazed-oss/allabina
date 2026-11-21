import type { Dict } from '@/lib/i18n'

/**
 * الخطوات الأربع — نفس النصّ في الصفحة الأولى وفي «كيف تشتغل».
 * `compact` (الصفحة الأولى): على الهاتف رقم وعنوان في شبكة من عمودين؛ الشرح في صفحة «كيف تشتغل».
 *
 * الشكل (الأسلوب الأوروبي، 21/11/2026): بلا علب — خطّ رفيع فوق كلّ خطوة، رقمها كبيراً بالذهبي
 * («01»، «02»…) ثمّ عنوانها وشرحها، كفهرس كتاب.
 */
export default function Steps({ t, compact = false }: { t: Dict; compact?: boolean }) {
  // الخطوات السبع متاع «ابدأ مشروعك» (21/11/2026): نفس الطريق في الصفحة الأولى، «كيف تشتغل» و«ابدأ مشروعك»
  const steps = t.journey.how.map((s) => [s.title, s.body] as const)
  return (
    <ol className={`steps grid sm:grid-cols-2 sm:gap-x-8 sm:gap-y-9 lg:grid-cols-4 ${compact ? 'grid-cols-2 gap-x-4 gap-y-4' : 'gap-y-6'}`}>
      {steps.map(([title, body], i) => (
        <li key={title} className={`border-t border-line-strong pt-3 sm:pt-4 ${compact ? 'flex items-baseline gap-2.5 sm:block' : ''}`}>
          <span className="num display block shrink-0 text-lg font-extrabold text-gold-light sm:text-3xl">{String(i + 1).padStart(2, '0')}</span>
          <h3 className={`display font-bold text-brand ${compact ? 'text-sm sm:mt-2 sm:text-base' : 'mt-2 text-base'}`}>{title}</h3>
          <p className={`mt-1 text-sm leading-6 text-ink-soft ${compact ? 'hidden sm:block' : ''}`}>{body}</p>
        </li>
      ))}
    </ol>
  )
}
