import type { CSSProperties } from 'react'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * قطع صغار يرجعو في برشا صفحات من التصميم (allabina-desing، 07/12/2026): السهمين اللي يتبادلو، زرّ «انسخ»، وتصاور
 * images/px بنسخها. نفس الوسوم ونفس الكلاسات اللي في الـHTML — الحركة متاعهم في الـruntime متاع كلّ صفحة.
 */

/** `<span class="arrow-swap">` بسهمين: الأوّل يخرج والثاني يدخل كي تحطّ الفارة */
export function ArrowSwap() {
  return (
    <span className="arrow-swap" aria-hidden="true">
      <svg className="i" aria-hidden="true">
        <use href={iconHref('arrow')} />
      </svg>
      <svg className="i" aria-hidden="true">
        <use href={iconHref('arrow')} />
      </svg>
    </span>
  )
}

/** سهم وحدو (`<svg class="i"><use href={iconHref('arrow')}/></svg>`) */
export function ArrowI({ className = 'i' }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href={iconHref('arrow')} />
    </svg>
  )
}

/**
 * زرّ «انسخ» متاع التصميم (`.ct-copy` في الصفحات القانونية، `.ap-copy` في «من نحن»): أيقونتين، النسخ والصحّ.
 * الضغطة في الـruntime (legal.js / presentation.js).
 */
export function CopyBtn({ value, label, prefix = 'ct' }: { value: string; label: string; prefix?: 'ct' | 'ap' }) {
  return (
    <button className={`${prefix}-copy`} type="button" data-copy={value} aria-label={label}>
      <svg className={`ico ${prefix}-copy-a`} aria-hidden="true">
        <use href={iconHref('copy')} />
      </svg>
      <svg className={`ico ${prefix}-copy-b`} aria-hidden="true">
        <use href={iconHref('check')} />
      </svg>
    </button>
  )
}

/** صورة من public/ds/images/px (نسخ webp بعروض مختلفة، كيما التصميم) */
export function Px({
  name,
  w,
  h,
  widths,
  sizes,
  alt = '',
  eager = false,
  high = false,
  className,
  style,
}: {
  name: string
  /** عرض الملفّ اللي في src */
  w: number
  h: number
  /** النسخ الموجودة للـsrcset (بلاها: src وحدو) */
  widths?: number[]
  sizes?: string
  alt?: string
  eager?: boolean
  high?: boolean
  className?: string
  style?: CSSProperties
}) {
  const at = (n: number) => `/ds/images/px/${name}-${n}.webp`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- تصاور التصميم بنسخها، كيما هي
    <img
      className={className}
      style={style}
      src={at(w)}
      srcSet={widths ? widths.map((n) => `${at(n)} ${n}w`).join(', ') : undefined}
      sizes={widths ? sizes : undefined}
      alt={alt}
      width={w}
      height={h}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={high ? 'high' : undefined}
    />
  )
}

/** «اللّبنة» كيما تتكتب في نصوص التصميم، و«Al Labina» في الفرنسي */
export const brandIn = (fr: boolean): string => (fr ? 'Al Labina' : 'اللّبنة')
