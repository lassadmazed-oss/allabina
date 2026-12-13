'use client'

// The design, full screen, in the page (owner rule: side trips open in a sheet, never a page change).
// Swipeable gallery (exterior + 4 interiors), Plan / Murs porteurs / Coupe économique, rooms with m², what's
// included, the build timeline, the price and «اختار الدار هذي». Esc, the close button and the phone's back
// gesture all close it (the parent owns the address).

import { useEffect, useRef, useState } from 'react'
import { galleryOf } from '@/lib/maison-eco/images'
import { STYLE_IDS } from '@/lib/maison-eco/types'
import { PRICE_PER_M2, areaOf, money, priceOf, type Design } from './data'
import Photo from './Photo'
import PlanView, { type PlanTab } from './PlanView'
import type { MeLocale, MeTexts } from './texts'

/** Share of the build time per phase: foundations, structure, roof, finishes, keys. */
const PHASES = [0.15, 0.35, 0.15, 0.3, 0.05]

export default function DesignSheet({
  design,
  locale,
  t,
  onClose,
  onChoose,
}: {
  design: Design
  locale: MeLocale
  t: MeTexts
  onClose: () => void
  onChoose: () => void
}) {
  const gallery = galleryOf(design.style, design.mood)
  const tone = Math.max(0, STYLE_IDS.indexOf(design.style))
  const [shot, setShot] = useState(0)
  const [tab, setTab] = useState<PlanTab>('plan')
  const [level, setLevel] = useState<0 | 1>(0)
  const [hot, setHot] = useState<string | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const price = priceOf(design)

  // The page behind stays still; Esc closes; focus goes into the sheet
  useEffect(() => {
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = 'hidden'
    panel.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const fwd = (e.key === 'ArrowLeft') === (locale === 'ar')
        goTo(shotRef.current + (fwd ? 1 : -1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      root.style.overflow = before
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, locale])

  const shotRef = useRef(0)
  shotRef.current = shot

  function onScroll() {
    const el = track.current
    if (!el || !el.clientWidth) return
    setShot(Math.round(Math.abs(el.scrollLeft) / el.clientWidth))
  }
  function goTo(i: number) {
    const el = track.current
    if (!el) return
    const n = (i + gallery.length) % gallery.length
    const rtl = getComputedStyle(el).direction === 'rtl'
    el.scrollTo({ left: (rtl ? -1 : 1) * n * el.clientWidth, behavior: 'smooth' })
  }

  const levels: (0 | 1)[] = design.levels === 2 ? [0, 1] : [0]
  const rooms = [...design.rooms].sort((a, b) => a.level - b.level || areaOf(b) - areaOf(a))
  const biggest = Math.max(...rooms.map(areaOf), 1)
  const inside = rooms.filter((r) => r.kind !== 'terrasse' && r.kind !== 'patio').reduce((sum, r) => sum + areaOf(r), 0)

  let day = 0
  const phases = PHASES.map((share, i) => {
    const from = day
    day = i === PHASES.length - 1 ? design.buildDays : Math.round(day + share * design.buildDays)
    return { name: t.phases[i], from, to: day }
  })

  return (
    <div className="me-sheet" role="dialog" aria-modal="true" aria-label={design.name[locale]}>
      <div className="me-sheet-scrim" onClick={onClose} aria-hidden />
      <div className="me-sheet-panel" ref={panel} tabIndex={-1}>
        <button type="button" className="me-sheet-close" onClick={onClose}>
          <span aria-hidden className="me-x" />
          <span className="me-sr">{t.close}</span>
        </button>

        <div className="me-sheet-grid">
          {/* gallery */}
          <div className="me-sheet-media">
            <div className="me-gallery-wrap">
            <div className="me-gallery" ref={track} onScroll={onScroll}>
              {gallery.map((g, i) => (
                <div className="me-gallery-slide" key={g.src}>
                  <Photo img={g} alt={i === 0 ? design.name[locale] : ''} sizes="(min-width: 1000px) 58vw, 100vw" eager={i === 0} label={i === 0 ? design.name[locale] : undefined} tone={(tone + i * 2) % 12} />
                </div>
              ))}
            </div>
            <div className="me-gallery-ui">
              <button type="button" className="me-gallery-nav" data-side="prev" onClick={() => goTo(shot - 1)} aria-label={t.gallery(((shot - 1 + gallery.length) % gallery.length) + 1, gallery.length)}>
                <span aria-hidden className="me-arrow" />
              </button>
              <span className="me-gallery-count" dir="ltr">
                {t.gallery(shot + 1, gallery.length)}
              </span>
              <button type="button" className="me-gallery-nav" data-side="next" onClick={() => goTo(shot + 1)} aria-label={t.gallery(((shot + 1) % gallery.length) + 1, gallery.length)}>
                <span aria-hidden className="me-arrow" />
              </button>
            </div>
            </div>
            <div className="me-thumbs">
              {gallery.map((g, i) => (
                <button key={g.src} type="button" data-on={i === shot ? '' : undefined} onClick={() => goTo(i)} aria-label={t.gallery(i + 1, gallery.length)}>
                  <Photo img={g} alt="" sizes="120px" tone={(tone + i * 2) % 12} />
                </button>
              ))}
            </div>
          </div>

          {/* who it is + price + choose */}
          <div className="me-sheet-info">
            <span className="me-chip">{t.styles[design.style]}</span>
            <h2 className="me-sheet-title">{design.name[locale]}</h2>
            <p className="me-sheet-tag">{design.tagline[locale]}</p>
            <dl className="me-facts">
              <div>
                <dt>{t.m2}</dt>
                <dd>{design.size}</dd>
              </div>
              <div>
                <dt>{t.bedrooms(design.bedrooms).replace(/^\d+\s*/, '')}</dt>
                <dd>{t.bedroomsShort(design.bedrooms)}</dd>
              </div>
              <div>
                <dt>{t.bathrooms(design.bathrooms).replace(/^\d+\s*/, '')}</dt>
                <dd>{design.bathrooms}</dd>
              </div>
              <div>
                <dt>{t.levels(design.levels)}</dt>
                <dd>{design.levels === 2 ? 'R+1' : 'RDC'}</dd>
              </div>
            </dl>
            {design.highlights.length > 0 && (
              <ul className="me-highlights">
                {design.highlights.map((h) => (
                  <li key={h[locale]}>{h[locale]}</li>
                ))}
              </ul>
            )}
            <div className="me-price">
              <small>{t.total}</small>
              <b>
                {money(price)} <span>{t.dt}</span>
              </b>
              <em>
                {PRICE_PER_M2} {t.perM2} · {t.readyIn(design.buildDays)}
              </em>
            </div>
            <button type="button" className="me-cta me-cta-block me-sheet-choose" onClick={onChoose}>
              {t.choose}
              <span aria-hidden className="me-arrow" />
            </button>
          </div>

          {/* plan tabs */}
          <div className="me-sheet-block me-sheet-plan">
            <div className="me-tabs" role="tablist">
              {(
                [
                  ['plan', t.tabPlan],
                  ['walls', t.tabWalls],
                  ['cut', t.tabCut],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} data-on={tab === id ? '' : undefined} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
            {tab !== 'cut' && levels.length > 1 && (
              <div className="me-levels">
                {levels.map((lv) => (
                  <button key={lv} type="button" aria-pressed={level === lv} data-on={level === lv ? '' : undefined} onClick={() => setLevel(lv)}>
                    {lv === 0 ? t.level0 : t.level1}
                  </button>
                ))}
              </div>
            )}
            <div className="me-plan-box" key={`${tab}-${level}`}>
              <PlanView design={design} tab={tab} level={level} locale={locale} hot={hot} onHot={setHot} />
            </div>
            {tab === 'walls' && <p className="me-note">{t.wallsNote}</p>}
            {tab === 'cut' && <p className="me-note">{t.cutNote}</p>}
          </div>

          {/* rooms */}
          <div className="me-sheet-block me-sheet-rooms">
            <h3>
              {t.rooms}
              <span>
                {Math.round(inside)} {t.m2}
              </span>
            </h3>
            {levels.map((lv) => (
              <div key={lv} className="me-rooms">
                {levels.length > 1 && <p className="me-rooms-level">{lv === 0 ? t.level0 : t.level1}</p>}
                <ul>
                  {rooms
                    .filter((r) => r.level === lv)
                    .map((r) => (
                      <li
                        key={r.id}
                        data-hot={hot === r.id ? '' : undefined}
                        onMouseEnter={() => {
                          setHot(r.id)
                          if (tab === 'cut') setTab('plan')
                          if (r.level !== level) setLevel(r.level)
                        }}
                        onMouseLeave={() => setHot(null)}
                      >
                        <span className="me-room-name">{r.name[locale]}</span>
                        <span className="me-room-bar" style={{ '--w': areaOf(r) / biggest } as React.CSSProperties} aria-hidden />
                        <span className="me-room-m2">
                          {areaOf(r).toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US')} {t.m2}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>

          {/* included */}
          <div className="me-sheet-block me-sheet-incl">
            <h3>{t.included}</h3>
            <ul className="me-incl">
              {t.includedList.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>

          {/* timeline */}
          <div className="me-sheet-block me-sheet-time">
            <h3>
              {t.timeline}
              <span>{t.days(design.buildDays)}</span>
            </h3>
            <ol className="me-gantt">
              {phases.map((p, i) => (
                <li key={p.name} style={{ '--from': p.from / design.buildDays, '--to': p.to / design.buildDays, '--i': i } as React.CSSProperties}>
                  <span className="me-gantt-name">{p.name}</span>
                  <span className="me-gantt-track" aria-hidden>
                    <i />
                  </span>
                  <span className="me-gantt-day">{t.dayN(p.to)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* phones: the choice stays under the thumb */}
        <div className="me-sheet-bar">
          <div>
            <small>{t.total}</small>
            <b>
              {money(price)} <span>{t.dt}</span>
            </b>
          </div>
          <button type="button" className="me-cta" onClick={onChoose}>
            {t.choose}
          </button>
        </div>
      </div>
    </div>
  )
}
