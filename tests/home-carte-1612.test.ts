import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARTE_TEXT } from '@/lib/i18n/carte'

/**
 * «بطاقة اللّبنة» في الصفحة الأولى (Saif 16/12/2026: «عملوا لها ديزاين احلى… قاعدة تقول لك كحله في كحله… تتحرك
 * شويه… ظهر كود كير»): لوحة فاتحة بضوء ذهبي، البطاقة الكحلة تطلع وتهبط وتلمع وتتقلب وحدها لظهر فيه رمز QR حقيقي،
 * وبالفأرة تميل؛ «كيفاش تخدم؟» في ثلاث خطوات؛ اللي مسكّر الحركة تقعدلو البطاقة ثابتة.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const HOME = read('components/ds/home/HomeCarte.tsx')
const STAGE = read('components/ds/home/HcStage.tsx')
const FACE = read('components/carte/CardFace.tsx')
const CSS = read('styles/v4/home-carte.css')
const rule = (sel: string) => {
  const at = CSS.indexOf(`${sel} {`)
  expect(at, sel).toBeGreaterThan(-1)
  return CSS.slice(at, CSS.indexOf('}', at))
}

describe('home card section, 16/12', () => {
  it('the panel is light, no more dark on dark', () => {
    const panel = rule(':where(.ds) .hc-panel')
    expect(panel).toContain('color: var(--ink)')
    expect(panel).not.toMatch(/#1B1F23|#14171A|#0E1013/)
    expect(rule(':where(.ds) .hc-h2')).toContain('color: var(--ink)')
    // the second button reads on light
    expect(HOME).toContain('className="btn btn-outline-dark btn-lg" id="hc-ask"')
    expect(HOME).not.toContain('btn-glass')
  })

  it('the card flips by itself to a back with a real QR code to the card page', () => {
    expect(HOME).toContain('<HcStage>')
    expect(HOME).toMatch(/<div className="hc-face hc-face--front">\s*<CardPromo /)
    expect(HOME).toContain('<div className="hc-face hc-face--back" aria-hidden="true">')
    expect(HOME).toContain('<CardPromoBack locale={locale} qr={`${SITE_URL}${page}`} scan={h.scan} id="hc-card-back" />')
    expect(FACE).toContain('export function CardPromoBack(')
    expect(FACE.slice(FACE.indexOf('export function CardPromoBack('))).toMatch(/<QrCode value=\{qr\} label=\{scan\} \/>/)
    expect(rule(':where(.ds) .hc-face--back')).toContain('transform: rotateY(180deg)')
    expect(rule(':where(.ds) .hc-face')).toContain('backface-visibility: hidden')
    expect(CSS).toContain('@keyframes hc-flip')
  })

  it('it moves only while on screen, leans toward the mouse, and stays still for reduced motion', () => {
    expect(STAGE.startsWith("'use client'")).toBe(true)
    expect(STAGE).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
    expect(STAGE).toContain("el.classList.toggle('is-on', en.isIntersecting)")
    expect(STAGE).toContain("matchMedia('(hover: hover) and (pointer: fine)')")
    expect(STAGE).toContain("el.style.setProperty('--rx'")
    expect(CSS).toContain(':where(.ds) .hc-stage.is-on .hc-flip { animation: hc-flip')
    expect(CSS).toContain(':where(.ds) .hc-stage.is-on .hc-float { animation: hc-float')
    const reduce = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduce).toContain('animation: none !important')
  })

  it('three steps «كيفاش تخدم؟» in both languages', () => {
    expect(CARTE_TEXT.ar.home.steps).toEqual(['اطلب البطاقة', 'وريها للشريك', 'خوذ تخفيضك'])
    expect(CARTE_TEXT.fr.home.steps).toHaveLength(3)
    expect(CARTE_TEXT.ar.home.scan).toBe('امسح الرمز بتليفونك')
    expect(HOME).toContain('<ol className="hc-steps" aria-label={h.stepsTitle}>')
  })
})
