import type { CSSProperties } from 'react'
import type { Locale } from '@/lib/i18n'
import { DS_SPRITE } from '@/components/ds/sprite.generated'

/**
 * قطع التصميم الجديد (06/12/2026، مستودع allabina-desing): نفس الوسوم ونفس الأقسام اللي في صفحاته.
 * الـCSS متاعهم في styles/ds (scripts/ds-sync.mjs) والحركات في lib/ds/runtime.ts.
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

/** شريحة الأيقونات (svg.sprite في كلّ صفحة من التصميم): الرموز i-… والـpattern/gradient */
export function DsSprite() {
  return <svg className="sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: DS_SPRITE }} />
}

/** أيقونة من الشريحة: `<svg class="ico"><use href="#i-house"/></svg>` */
export function Ico({ id, className = 'ico', style }: { id: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} aria-hidden="true" style={style}>
      <use href={`#i-${id}`} />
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
  return (
    // eslint-disable-next-line @next/next/no-img-element -- أيقونات التصميم بنسخها الأربعة، كيما هي
    <img
      className={className}
      src={`${base}.webp`}
      alt=""
      width={256}
      height={256}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`}
      sizes={eager ? `${size}px` : `auto, ${size}px`}
    />
  )
}
