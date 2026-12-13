'use client'

// The big picture of the configurator (agent 1, v2 14/12/2026): the house as photos (outside + 4 rooms) or as
// drawings (plan, murs porteurs, coupe), switched by a glass pill on the image. Its state (mode, photo, floor)
// lives here and survives a change of design, so a client comparing plans stays on the plan.

import { useEffect, useRef, useState } from 'react'
import { FloorPlan, PlanLegend, SectionCut } from '@/components/maison-eco/plan'
import { HERO, galleryOf, type Img } from '@/lib/maison-eco/images'
import { STYLE_IDS } from '@/lib/maison-eco/types'
import type { Design } from './data'
import Photo from './Photo'
import type { MeLocale, MeTexts, StageMode } from './texts'

const MODES: StageMode[] = ['ext', 'int', 'plan', 'walls', 'cut']

export default function Stage({
  t,
  locale,
  design,
}: {
  t: MeTexts
  locale: MeLocale
  /** null = the intro: the wide hero shot, no controls */
  design: Design | null
}) {
  const [mode, setMode] = useState<StageMode>('ext')
  const [shot, setShot] = useState(0) // 0 = outside, 1..4 = rooms
  const [level, setLevel] = useState<0 | 1>(0)
  const twoLevels = !!design && design.levels === 2
  const floor: 0 | 1 = twoLevels ? level : 0

  const gallery = design ? galleryOf(design.style, design.mood) : [HERO]
  const photoMode = !design || mode === 'ext' || mode === 'int'
  const i = design ? Math.min(shot, gallery.length - 1) : 0

  const pick = (m: StageMode) => {
    setMode(m)
    if (m === 'ext') setShot(0)
    if (m === 'int' && shot === 0) setShot(1)
  }
  const step = (by: number) => {
    const n = (i + by + gallery.length) % gallery.length
    setShot(n)
    setMode(n === 0 ? 'ext' : 'int')
  }

  // swipe between photos on phones
  const x0 = useRef<number | null>(null)

  return (
    <section
      className="me2-stage"
      data-mode={design ? mode : 'hero'}
      data-hero={design ? undefined : ''}
      aria-label={design ? design.name[locale] : t.brand}
      onPointerDown={(e) => {
        if (design && photoMode && e.pointerType !== 'mouse') x0.current = e.clientX
      }}
      onPointerUp={(e) => {
        if (x0.current == null) return
        const dx = e.clientX - x0.current
        x0.current = null
        if (Math.abs(dx) > 40) step((dx < 0 ? 1 : -1) * (locale === 'ar' ? -1 : 1))
      }}
    >
      {photoMode ? (
        <Fade img={gallery[i]} alt={design ? `${design.name[locale]} — ${i === 0 ? t.modes.ext : t.modes.int}` : ''} tone={design ? STYLE_IDS.indexOf(design.style) : 3} />
      ) : (
        design && (
          <div className="me2-draw" data-mode={mode}>
            {mode === 'cut' ? (
              <SectionCut design={design} locale={locale} variant="stage" className="me2-svg" />
            ) : (
              <FloorPlan
                key={`${design.id}-${floor}`}
                design={design}
                variant="stage"
                level={floor}
                onLevelChange={setLevel}
                levelToggle={false}
                showBearing={mode === 'walls'}
                locale={locale}
                className="me2-svg"
              />
            )}
            {mode !== 'cut' && <PlanLegend locale={locale} showBearing={mode === 'walls'} className="me2-legend" />}
          </div>
        )
      )}

      {design && (
        <>
          <div className="me2-modes" role="tablist" aria-label={design.name[locale]}>
            {MODES.map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => pick(m)}>
                {t.modes[m]}
              </button>
            ))}
          </div>

          {photoMode && (
            <div className="me2-nav">
              <button type="button" onClick={() => step(-1)} aria-label={t.prev}>
                <span aria-hidden className="me2-chev me2-chev-back" />
              </button>
              <span className="me2-count" dir="ltr">
                {t.photo(i + 1, gallery.length)}
              </span>
              <button type="button" onClick={() => step(1)} aria-label={t.next}>
                <span aria-hidden className="me2-chev" />
              </button>
            </div>
          )}

          {!photoMode && mode !== 'cut' && twoLevels && (
            <div className="me2-levels" role="group">
              {([0, 1] as const).map((l) => (
                <button key={l} type="button" aria-pressed={floor === l} onClick={() => setLevel(l)}>
                  {l ? t.level1 : t.level0}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** Two stacked photos: the new one fades in over the old one, then the old one goes. */
function Fade({ img, alt, tone }: { img: Img; alt: string; tone: number }) {
  const [layers, setLayers] = useState<Img[]>([img])
  useEffect(() => {
    setLayers((l) => (l[l.length - 1].src === img.src ? l : [...l.slice(-1), img]))
  }, [img])
  return (
    <div className="me2-shots">
      {layers.map((l, n) => (
        <Photo
          key={l.src}
          img={l}
          alt={n === layers.length - 1 ? alt : ''}
          sizes="(min-width: 1024px) calc(100vw - 420px), 100vw"
          eager
          className="me2-shot"
          tone={tone}
        />
      ))}
    </div>
  )
}
