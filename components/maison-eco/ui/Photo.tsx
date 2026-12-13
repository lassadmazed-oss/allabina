'use client'

import { useEffect, useRef, useState } from 'react'
import type { Img } from '@/lib/maison-eco/images'

/**
 * One render with its 3 widths. Until the AI file exists (or if it fails), a soft warm gradient stands in, with the
 * optional label in big light type — never a broken-image box, never a drawn icon (owner rule).
 * The parent keys it by src when the picture can change.
 */
export default function Photo({
  img,
  alt,
  sizes,
  eager = false,
  className = '',
  label,
  tone = 0,
}: {
  img: Img
  alt: string
  sizes: string
  eager?: boolean
  className?: string
  label?: string
  /** 0..11: shifts the placeholder's hue a little so a grid of placeholders doesn't look copy-pasted */
  tone?: number
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [bad, setBad] = useState(false)
  const [ready, setReady] = useState(false)

  // The server-rendered <img> can fail (or finish) before React attaches its handlers: read its state once mounted.
  useEffect(() => {
    const el = ref.current
    if (!el || !el.complete) return
    if (el.naturalWidth === 0) setBad(true)
    else setReady(true)
  }, [])

  return (
    <span
      className={`me2-photo ${className}`}
      data-bad={bad ? '' : undefined}
      data-ready={ready ? '' : undefined}
      style={{ '--tone': tone } as React.CSSProperties}
    >
      {bad && label ? <span className="me2-photo-label">{label}</span> : null}
      {!bad && (
        // eslint-disable-next-line @next/next/no-img-element -- the renders already come in 3 WebP widths (images.ts)
        <img
          ref={ref}
          src={img.src}
          srcSet={img.srcSet}
          sizes={sizes}
          width={img.w}
          height={img.h}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding="async"
          draggable={false}
          onLoad={() => setReady(true)}
          onError={() => setBad(true)}
        />
      )}
    </span>
  )
}
