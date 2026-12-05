/**
 * شعار اللَّبنة.
 *
 * - `BrandMark`: الرمز وحده، بجانب اسم المنصّة في رأس الصفحات. زينة: الاسم المكتوب بجانبه هو الذي يُقرأ.
 *   الهويّة الصفراء (05/12/2026، اللوحة اللي بعثها صاحب المشروع): حلقة صفراء مفتوحة من اليمين وفيها مربّع —
 *   مرسومة هنا بـSVG (موش صورة)، فتبان حادّة في كلّ قدّ وما تتحمّلش. اللون من `currentColor`: أصفر افتراضياً.
 *   `tile`: الرمز في مربّع فحمي، يبان على أيّ خلفية.
 * - `BrandLogo`: الشعار القديم كاملاً (AL LABINA و«اللبنة للبناء والإعمار»)، حيث يقف وحده: الدخول والتسجيل،
 *   والوثائق المطبوعة — يتبدّل كي يقول صاحب المشروع (الوثائق الرسمية ما تتبدّلش بلا كلمتو).
 */

/** الحلقة: دائرة (نصف قطر 50) ناقصة دائرة (32.9)، مقصوصة بخطّين أفقيين على ±9.3 من الوسط في جهة اليمين — قيست
 *  على اللوحة (حلقة 193 بكسل، الفتحة 72، المربّع 98) */
const RING = 'M99.13 40.7A50 50 0 1 0 99.13 59.3H81.56A32.9 32.9 0 1 1 81.56 40.7Z'

function MarkSvg({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 100 100" width="100" height="100" fill="currentColor" aria-hidden="true" focusable="false" className={className}>
      <path d={RING} />
      <rect x="37.3" y="37.3" width="25.4" height="25.4" />
    </svg>
  )
}

/** أبعاد الشعار الكامل في public/brand: المتصفّح يحجز المكان قبل وصول الصورة */
const LOGO = { src: '/brand/logo.webp', width: 720, height: 208 }

export function BrandMark({ className = 'h-8 w-auto', tile = false }: { className?: string; tile?: boolean }) {
  if (!tile) return <MarkSvg className={`brand-mark aspect-square shrink-0 text-gold-light ${className}`} />
  return (
    <span className={`brand-tile grid shrink-0 place-items-center rounded-lg bg-brand-deep p-1.5 text-gold-light ${className}`}>
      <MarkSvg className="size-full" />
    </span>
  )
}

export function BrandLogo({ alt, className = 'h-16 w-auto' }: { alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة؛ لا حاجة لمُحسِّن الصور
  return <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt={alt} decoding="async" className={className} />
}
