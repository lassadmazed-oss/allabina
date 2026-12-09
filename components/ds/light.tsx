import type { CSSProperties } from 'react'
import type { Locale } from '@/lib/i18n'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * قطع التصميم الخفاف (pick، v، Ico، Ic3d): بلا شريحة الأيقونات (32 KB)، باش ملفّات المتصفّح ('use client') تنجّم تستعملهم.
 * الصفحات (السيرفر) تستورد من components/ds/parts — نفس الأسامي، وزيادة DsSprite.
 */

/** الكلام بلغة الصفحة: العربية كيما في التصميم، والفرنسية جنبها */
export const pick =
  (locale: Locale) =>
  (ar: string, fr: string): string =>
    locale === 'fr' ? fr : ar

/** `style={v({ '--k': 2 })}`: متغيّرات CSS في style كيما في التصميم */
/** العلامة كيما في اللوغو: «اللَّبنة» فوق «AL LABINA» في اللغتين (في الفرنسي ما تتكتبش AL LABINA مرّتين) */
export const BRAND_AR = 'اللَّبنة'

export const v = (vars: Record<string, string | number>): CSSProperties => vars as CSSProperties

/** أيقونة من الشريحة: `<svg class="ico"><use href={iconHref('house')}/></svg>` */
export function Ico({ id, className = 'ico', style }: { id: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} aria-hidden="true" style={style}>
      <use href={iconHref(id)} />
    </svg>
  )
}

/** سهم صغير (`.i`) */
export const Arrow = ({ className = 'i' }: { className?: string }) => <Ico id="arrow" className={className} />

/**
 * الأيقونات ثلاثية الأبعاد (icons/ai/*.webp) بنفس الأحجام: 64، 128، 192 و256.
 * `size`: العرض المعروض بالبكسل؛ `eager` للرأس (التصميم: loading="eager" و sizes بلا auto).
 */
export function Ic3d({ name, size, eager = false, className = 'ic3d' }: { name: string; size: number; eager?: boolean; className?: string }) {
  const base = `/ds/icons/ai/${name}`
  // Speed (10/12/2026, page-weight #5): an icon shown at 35 px or less never needs more than the 128 file, even on a 3×
  // screen (the browser already picks it), so its markup lists only 64 and 128: shorter HTML and RSC payload
  const small = size <= 35
  return (
    // eslint-disable-next-line @next/next/no-img-element -- أيقونات التصميم بنسخها الأربعة، كيما هي
    <img
      className={className}
      src={small ? `${base}-128.webp` : `${base}.webp`}
      alt=""
      width={256}
      height={256}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      srcSet={small ? `${base}-64.webp 64w, ${base}-128.webp 128w` : `${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`}
      sizes={eager ? `${size}px` : `auto, ${size}px`}
    />
  )
}
