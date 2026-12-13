'use client'

// The big picture of the configurator (agent 1, v2 14/12/2026): the house as photos or as drawings (plan,
// murs porteurs, coupe), switched by a glass pill on the image. Its state (mode, photo, floor) lives here and
// survives a change of design, so a client comparing plans stays on the plan.
// Photos, in order: the finished look (an illustration), the semi-finished shell the client actually receives
// («عند الاستلام», owner 14/12: «نصف جاهز»), then 4 rooms as finishing ideas. Each one says which it is.

import { useEffect, useRef, useState } from 'react'
import { FloorPlan, PlanLegend, SectionCut } from '@/components/maison-eco/plan'
import { HERO, SHELL, galleryOf, type Img } from '@/lib/maison-eco/images'
import { STYLE_IDS } from '@/lib/maison-eco/types'
import type { Design } from './data'
import Photo from './Photo'
import type { MeLocale, MeTexts, StageMode } from './texts'

const MODES: StageMode[] = ['ext', 'shell', 'int', 'plan', 'walls', 'cut']
const FIRST_ROOM = 3 // 0 = outside, 1–2 = the shell at handover, 3.. = rooms
const modeOf = (n: number): StageMode => (n === 0 ? 'ext' : n < FIRST_ROOM ? 'shell' : 'int')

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
  const [shot, setShot] = useState(0)
  const [level, setLevel] = useState<0 | 1>(0)
  const twoLevels = !!design && design.levels === 2
  const floor: 0 | 1 = twoLevels ? level : 0

  const looks = design ? galleryOf(design.style, design.mood) : [HERO]
  const gallery = design ? [looks[0], SHELL.ext, SHELL.int, ...looks.slice(1)] : looks
  const photoMode = !design || mode === 'ext' || mode === 'shell' || mode === 'int'
  const i = design ? Math.min(shot, gallery.length - 1) : 0
  const caption = !design || i === 0 ? t.afterFinish : i < FIRST_ROOM ? t.badge : t.ideas

  const pick = (m: StageMode) => {
    setMode(m)
    if (m === 'ext') setShot(0)
    if (m === 'shell' && modeOf(shot) !== 'shell') setShot(1)
    if (m === 'int' && modeOf(shot) !== 'int') setShot(FIRST_ROOM)
  }
  const step = (by: number) => {
    const n = (i + by + gallery.length) % gallery.length
    setShot(n)
    setMode(modeOf(n))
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
        <Fade img={gallery[i]} alt={design ? `${design.name[locale]} — ${t.modes[modeOf(i)]}` : ''} tone={design ? STYLE_IDS.indexOf(design.style) : 3} />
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

      {photoMode && (
        <p className="me2-caption" data-kind={design ? modeOf(i) : 'ext'}>
          {caption}
        </p>
      )}

      {design && (
        <>
          <div className="me2-modes" role="tablist" aria-label={design.name[locale]}>
            {MODES.map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => pick(m)} aria-label={t.modes[m]}>
                <span className="me2-long">{t.modes[m]}</span>
                <span className="me2-short" aria-hidden>
                  {t.modesShort[m]}
                </span>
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
