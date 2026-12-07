import type { CSSProperties } from 'react'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * قطع صغار متاع التصميم للصفحات اللي فيها جافاسكريبت (الباكات، «أعلن معنا»): نفس Ic3d وIco متاع components/ds/parts.tsx،
 * أما من غير ما يجرّو الشريحة (sprite.generated، 50 كيلو) لحزمة المتصفّح — الشريحة يرسمها الرأس مرّة في كلّ صفحة.
 */

/** أيقونة من الشريحة: `<svg class="i"><use href={iconHref('arrow')}/></svg>` */
export function Ico({ id, className = 'i', style }: { id: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} aria-hidden="true" style={style}>
      <use href={iconHref(id)} />
    </svg>
  )
}

/** الأيقونات ثلاثية الأبعاد (icons/ai) بنسخها الأربعة؛ `eager` لفوق الشاشة (التصميم: sizes بلا auto) */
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

/** السهم اللي يتبدّل بسهم (btn-hero في التصميم) */
export const ArrowSwap = () => (
  <span className="arrow-swap" aria-hidden="true">
    <Ico id="arrow" />
    <Ico id="arrow" />
  </span>
)

/** 1142.4 ← { d: '1 142', m: '400' }: الدينار والمليمات كيما packs-data.js (الفراغ الرفيع ما ينقسمش) */
export function money(v: number): { d: string; m: string } {
  const mill = Math.round((Number.isFinite(v) ? v : 0) * 1000)
  const d = Math.floor(mill / 1000)
  return { d: String(d).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), m: String(mill % 1000).padStart(3, '0') }
}

/** «1 142,400» */
export const fmt = (v: number): string => {
  const m = money(v)
  return `${m.d},${m.m}`
}
