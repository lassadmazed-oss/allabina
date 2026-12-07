import Link from 'next/link'
import { BRAND_AR } from '@/components/ds/parts'

/**
 * قطع صغيرة للصفحات اللي ما صمّمهاش صاحب المشروع (الدفعة 6، 07/12/2026: «اخدم على الصفحات اللي ما صمّمتهاش باش
 * يتماشاو مع الجديد»): نفس لبنات التصميم (contact.html، index.html)، موش شكل جديد.
 * الـCSS في styles/ds-b6.css.
 */

/** الخطّ الأصفر تحت الكلمة الذهبية (pt-swoosh، كيما «نجاوبوك» في contact.html) */
export function Swoosh() {
  return (
    <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
    </svg>
  )
}

/**
 * علامة اللَّبنة مرسومة في الصفحة (رمز i-logo متاع الشريحة بالذهبي متاعو): للصفحات بلا رأس (ما لقيناهاش، ممنوع)،
 * باش ما نحمّلوش الشريحة الكلّ (31 كيلو) على صفحة فيها أيقونتين. `id`: اسم التدرّج، واحد لكلّ علامة في الصفحة.
 */
export function LogoMark({ id, className = '' }: { id: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="8" y1="44" x2="42" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F7CD5C" />
          <stop offset=".55" stopColor="#E8B347" />
          <stop offset="1" stopColor="#C98F2E" />
        </linearGradient>
      </defs>
      <path d="M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z" fill={`url(#${id})`} />
      <circle cx="24" cy="24" r="6.3" fill={`url(#${id})`} />
    </svg>
  )
}

/** العلامة والاسم فوق الصفحات بلا رأس (كيما .ax-top في صفحات الدخول متاع التصميم) */
export function BareBrand({ href, label }: { href: string; label: string }) {
  return (
    <Link className="b6-brand" href={href} aria-label={label}>
      <LogoMark id="b6-brand-gold" className="b6-brand-mark" />
      <span className="b6-brand-text">
        <span className="b6-brand-ar">{BRAND_AR}</span>
        <span className="b6-brand-en">AL LABINA</span>
      </span>
    </Link>
  )
}

/** سهم صغير بلا الشريحة (نفس رسمة i-arrow): يمشي للقدّام — للشمال في العربي، يتقلب في الفرنسي */
export function ArrowGlyph({ className = 'i' }: { className?: string }) {
  return (
    <svg className={`${className} b6-arrow`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}
