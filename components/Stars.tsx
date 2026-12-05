/**
 * رضا الحريف بالنجوم، مرسومة (السرعة 14، 05/12/2026): الحروف «★☆» يجيبو ملفّ خطّ زايد (Noto «symbols»).
 * `stars()` في lib/story-media.ts يقعد للنصوص (المنشورات)؛ الشاشة ترسم.
 */
const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9Z'

export default function Stars({ rating, className = 'size-[1em]' }: { rating: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-px" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" fill={n <= rating ? 'currentColor' : 'none'} focusable="false" className={`shrink-0 ${className}`}>
          <path d={STAR} />
        </svg>
      ))}
    </span>
  )
}
