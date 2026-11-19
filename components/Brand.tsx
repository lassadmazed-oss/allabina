/**
 * شعار اللَّبنة — كما بعثه صاحب المشروع (19/11/2026)، مقطوعاً بـ scripts/extract-logo.mjs.
 *
 * - `BrandMark`: الرمز وحده (الدار، العمارات، القوس)، بجانب اسم المنصّة في رأس الصفحات. زينة:
 *   الاسم المكتوب بجانبه هو الذي يُقرأ.
 * - `BrandLogo`: الشعار كاملاً (AL LABINA و«اللبنة للبناء والإعمار»)، حيث يقف وحده: الدخول
 *   والتسجيل، والوثائق المطبوعة.
 *
 * الرمز أزرق وذهبي: على خلفية زرقاء يوضع في مربّع أبيض (`tile`)، وإلّا يختفي نصفه.
 */

/** أبعاد الملفّين في public/brand: المتصفّح يحجز المكان قبل وصول الصورة */
const MARK = { src: '/brand/mark.webp', width: 183, height: 144 }
const LOGO = { src: '/brand/logo.webp', width: 720, height: 208 }

export function BrandMark({ className = 'h-8 w-auto', tile = false }: { className?: string; tile?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة صغيرة؛ لا حاجة لمُحسِّن الصور
  const img = <img src={MARK.src} width={MARK.width} height={MARK.height} alt="" aria-hidden="true" decoding="async" className={tile ? 'size-full object-contain' : className} />
  if (!tile) return img
  return <span className={`grid shrink-0 place-items-center rounded-lg bg-white p-1 ${className}`}>{img}</span>
}

export function BrandLogo({ alt, className = 'h-16 w-auto' }: { alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة؛ لا حاجة لمُحسِّن الصور
  return <img src={LOGO.src} width={LOGO.width} height={LOGO.height} alt={alt} decoding="async" className={className} />
}
