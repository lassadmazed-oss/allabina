/**
 * شعار اللَّبنة — النهائي (06/12/2026): «اعتمد اللوجو هذاك هو الأساسي والفينال»، و«نحبّ اللوجو يتبدّل في أيّ حاجة
 * موجود فيها» (صاحب المشروع، بتصويرة من ملفّو `al_labina (2).html`).
 *
 * الرسم كيما هو في ملفّو، بلا تبديل: قوس نصف قطرو 38 بسُمك 16، مفتوح من اليمين (القصّة في اتّجاه المركز)، وفي وسطو
 * مربّع 22. الشعار القديم (الدار والعمارات، أزرق وذهبي) ما عادش في حتّى بلاصة.
 *
 * - `BrandMark`: الرمز وحده، بجانب اسم المنصّة في رأس الصفحات. زينة: الاسم المكتوب بجانبه هو الذي يُقرأ. اللون من
 *   `currentColor`: أصفر افتراضياً. `tile`: الرمز في مربّع فحمي، يبان على أيّ خلفية.
 * - `BrandLogo`: الشعار كاملاً (الرمز + «اللّبنة» + AL LABINA، كيما لوحة الهويّة)، حيث يقف وحده: الدخول والتسجيل،
 *   والوثائق المطبوعة. مرسوم SVG والكتيبة بخطّ الموقع (Cairo): يكبر ويصغر بالعلوّ اللي تعطيه (`h-14 w-auto`)، ويتطبع
 *   حادّ. الرمز أصفر والكتيبة بلون النصّ (فحمي على الورق).
 * - أيقونات التطبيق وصورة المشاركة من نفس الرسم: `scripts/make-app-icons.mjs` (`MARK_PATH` و`MARK_SQUARE` هناك لازم
 *   يقعدو كيف هنا — tests/logo.test.ts يقارن).
 */

/** القوس متاع ملفّو: يبدا من (84.6، 35) ويدور لـ(84.6، 65) — يرسمو المتصفّح بخطّ سُمكو 16 */
export const MARK_PATH = 'M 84.6 35 A 38 38 0 1 0 84.6 65'
export const MARK_STROKE = 16
/** المربّع: 22 في الوسط */
export const MARK_SQUARE = { x: 39, y: 39, size: 22 }
/**
 * إطار الرمز: الدائرة الخارجية (مركزها 49.686 ونصف قطرها 46) تعمّر المربّع بالضبط، كيما كان الرمز قبل — في ملفّو
 * الإطار 0 0 100 100 وفيه هامش 4 من كلّ جهة.
 */
const MARK_BOX = '3.686 4 92 92'

function MarkShapes() {
  return (
    <>
      <path d={MARK_PATH} fill="none" stroke="currentColor" strokeWidth={MARK_STROKE} />
      <rect x={MARK_SQUARE.x} y={MARK_SQUARE.y} width={MARK_SQUARE.size} height={MARK_SQUARE.size} fill="currentColor" />
    </>
  )
}

function MarkSvg({ className }: { className: string }) {
  return (
    <svg viewBox={MARK_BOX} width="100" height="100" aria-hidden="true" focusable="false" className={className}>
      <MarkShapes />
    </svg>
  )
}

export function BrandMark({ className = 'h-8 w-auto', tile = false }: { className?: string; tile?: boolean }) {
  if (!tile) return <MarkSvg className={`brand-mark aspect-square shrink-0 text-gold-light ${className}`} />
  return (
    <span className={`brand-tile grid shrink-0 place-items-center rounded-lg bg-brand-deep p-1.5 text-gold-light ${className}`}>
      <MarkSvg className="size-full" />
    </span>
  )
}

/**
 * مقاسات الشعار الكامل، في إطار علوّو 100 (= علوّ الرمز). قيست على خطّ Cairo بوزن 900: «اللّبنة» عرضها 2.479 من قدّ
 * الحرف، و«AL LABINA» 4.629 — الزوز كلمات بنفس العرض كيما في اللوحة.
 * - اللاتينية: `textLength` يشدّ عرضها حتّى في اللحظة اللي الخطّ مازال ما وصلش.
 * - العربية بلا `textLength` (يرسم كلّ حرف وحدو)، وبخطّ رقيق (0.35) من نفس اللون: يسكّر الخيط الرقيق اللي يبان بين
 *   الحروف الملصوقة كي يتكبّر الشعار برشا ولّا يتطبع.
 */
const LOGO = {
  width: 238,
  height: 100,
  ar: { text: 'اللّبنة', x: 108.4, y: 52.2, size: 53.7, seam: 0.35 },
  latin: { text: 'AL LABINA', x: 110, y: 89.5, size: 27.45, length: 127.1 },
}

export function BrandLogo({ alt, className = 'h-16 w-auto' }: { alt: string; className?: string }) {
  const word = { fontFamily: 'var(--font-display)', fontWeight: 900 } as const
  return (
    <svg
      viewBox={`0 0 ${LOGO.width} ${LOGO.height}`}
      width={LOGO.width}
      height={LOGO.height}
      role="img"
      aria-label={alt}
      focusable="false"
      // الشعار تركيبة ثابتة (الرمز على اليسار) في العربية والفرنسية: ما يتقلبش مع اتّجاه الصفحة
      style={{ direction: 'ltr' }}
      className={`brand-logo text-brand ${className}`}
    >
      <svg x="0" y="0" width="100" height="100" viewBox={MARK_BOX} className="text-gold-light">
        <MarkShapes />
      </svg>
      <text x={LOGO.ar.x} y={LOGO.ar.y} fontSize={LOGO.ar.size} fill="currentColor" stroke="currentColor" strokeWidth={LOGO.ar.seam} style={word}>
        {LOGO.ar.text}
      </text>
      <text x={LOGO.latin.x} y={LOGO.latin.y} fontSize={LOGO.latin.size} textLength={LOGO.latin.length} lengthAdjust="spacingAndGlyphs" fill="currentColor" style={word}>
        {LOGO.latin.text}
      </text>
    </svg>
  )
}
