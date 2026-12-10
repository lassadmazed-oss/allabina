'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Icon from '@/components/Icon'
import { btnGold } from '@/components/ui'
import '@/styles/v4/story-legacy.css'
import { ltr } from '@/lib/format'
import type { Dict } from '@/lib/i18n'
import type { ShowSlide, ShowStory } from '@/lib/story-show'

/** كم تقعد كلّ تصويرة قبل ما تتبدّل */
export const SLIDE_MS = 4500

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, k: string) => (typeof values[k] === 'number' ? ltr(String(values[k])) : String(values[k] ?? '')))

/**
 * «قصص النجاح» في الصفحة الأولى (05/12/2026، سيف): لوحة فحمية بالأصفر، التصاور تدور وحدها وعلى كلّ وحدة اسم مرحلتها
 * بلونها، وعلى جنب «تقدّم الأشغال» بلون كلّ مرحلة. برشا قصص ← القصص تدور هي زادة (اللوحة تتبدّل مع التصويرة).
 *
 * - تدور كلّ SLIDE_MS؛ توقف كي الفأرة فوقها، كي يكون فيها التركيز، كي الصبع عليها، وكي ما تبانش في الشاشة.
 * - لمن طلب «حركة أقلّ» في جهازو: ما تدورش وحدها، والأزرار والشريط يخدمو.
 * - زرّ «وقّف» ظاهر (الحركة اللي تفوت 5 ثواني لازم توقف بيد الزائر).
 * - الصور: الأولى برك في الـHTML؛ اللي بعدها تتحمّل كي تقرب نوبتها (السرعة).
 */
export default function StoryShow({ slides, stories, t }: { slides: ShowSlide[]; stories: ShowStory[]; t: Dict['stories'] }) {
  const count = slides.length
  const [active, setActive] = useState(0)
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set([0]))
  const [stopped, setStopped] = useState(false)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [finger, setFinger] = useState(false)
  const [visible, setVisible] = useState(false)
  const [still, setStill] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const running = count > 1 && !stopped && !hover && !focus && !finger && visible && !still
  // كلّ مرّة يرجع يدور، الشريط يبدا من الصفر مع الوقت
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (running) setRun((r) => r + 1)
  }, [running, active])

  const go = (i: number) => setActive(((i % count) + count) % count)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '200px 0px' })
    io.observe(el)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setStill(reduce.matches)
    sync()
    reduce.addEventListener('change', sync)
    return () => {
      io.disconnect()
      reduce.removeEventListener('change', sync)
    }
  }, [])

  // التصويرة الظاهرة واللي بعدها تتحمّلو، والباقي يستنّى نوبتو
  useEffect(() => {
    if (!visible) return
    setShown((s) => (s.has(active) && s.has((active + 1) % count) ? s : new Set([...s, active, (active + 1) % count])))
  }, [visible, active, count])

  useEffect(() => {
    if (!running) return
    const id = window.setTimeout(() => setActive((a) => (a + 1) % count), SLIDE_MS)
    return () => window.clearTimeout(id)
  }, [running, active, count, run])

  if (count === 0) return null
  const cur = slides[active]
  const story = stories[cur.story]
  const reachedName = story.reached >= 0 ? story.phases[story.reached]?.name : null

  return (
    <div
      ref={box}
      className="story-show"
      role="region"
      aria-roledescription="carousel"
      aria-label={t.showRegion}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(false)}
      // التركيز بالكلافيي برك يوقّفها: النقرة بالفأرة على «خلّيها تدور» ما تخلّيهاش واقفة
      onFocus={(e) => setFocus(e.target instanceof Element && e.target.matches(':focus-visible'))}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setFocus(false)}
    >
      <div
        className="story-media"
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
          setFinger(true)
        }}
        onTouchEnd={(e) => {
          const from = touch.current
          touch.current = null
          setFinger(false)
          if (!from || count < 2) return
          const dx = e.changedTouches[0].clientX - from.x
          const dy = e.changedTouches[0].clientY - from.y
          if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return
          // بالعربي اللي بعدها تجي من اليسار: تسحب لليمين باش تجيبها
          go(active + ((dx > 0) === (document.documentElement.dir === 'rtl') ? 1 : -1))
        }}
        onTouchCancel={() => {
          touch.current = null
          setFinger(false)
        }}
      >
        {slides.map((s, i) => (
          <div key={s.key} className={`story-slide${i === active ? ' is-on' : ''}`} role="group" aria-roledescription="slide" aria-label={fill(t.showSlide, { n: i + 1, total: count })} aria-hidden={i !== active}>
            {shown.has(i) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...s.img} alt={s.alt} loading={i === 0 ? 'lazy' : 'eager'} decoding="async" />
            )}
          </div>
        ))}
        <span className="story-shade" aria-hidden="true" />

        {count > 1 && (
          <div className="story-bars">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                className="story-bar"
                data-next-story={i > 0 && s.story !== slides[i - 1].story ? '' : undefined}
                aria-label={fill(t.showSlide, { n: i + 1, total: count })}
                aria-current={i === active ? 'true' : undefined}
                onClick={() => go(i)}
              >
                <span className="story-bar-track">
                  <span
                    key={i === active ? `on-${run}` : 'off'}
                    className="story-bar-fill"
                    data-state={i < active ? 'done' : i > active ? 'todo' : running ? 'run' : 'full'}
                    style={{ '--ms': `${SLIDE_MS}ms` } as CSSProperties}
                  />
                </span>
              </button>
            ))}
          </div>
        )}

        {count > 1 && (
          <>
            <button type="button" className="story-nav story-prev" aria-label={t.showPrev} onClick={() => go(active - 1)}>
              <Icon name="chevron" className="size-5 ltr:-scale-x-100" />
            </button>
            <button type="button" className="story-nav story-next" aria-label={t.showNext} onClick={() => go(active + 1)}>
              <Icon name="chevron" className="size-5 rtl:-scale-x-100" />
            </button>
            <button type="button" className="story-pause" aria-label={stopped ? t.showPlay : t.showPause} aria-pressed={stopped} onClick={() => setStopped((v) => !v)}>
              {stopped ? <Icon name="play" className="size-4" /> : <span className="story-pause-bars" aria-hidden="true" />}
            </button>
          </>
        )}

        <div className="story-caption" aria-live={running ? 'off' : 'polite'}>
          {cur.found && <span className="story-found">{t.showFound}</span>}
          {cur.phase && (
            <span className="story-chip" style={{ '--c': cur.color } as CSSProperties}>
              {cur.phase}
            </span>
          )}
          {cur.date && <span className="story-date">{cur.date}</span>}
          {count > 1 && <span className="story-count">{ltr(`${active + 1} / ${count}`)}</span>}
        </div>
      </div>

      <div className="story-panel">
        <p className="story-eyebrow">{t.showEyebrow}</p>
        <h3 className="story-title display">
          <Link href={story.href}>{story.title}</Link>
        </h3>
        {story.summary && <p className="story-summary">{story.summary}</p>}
        {story.facts.length > 0 && (
          <ul className="story-facts">
            {story.facts.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}

        <div className="story-progress">
          <p className="story-progress-head">
            <span>{t.showProgress}</span>
            {story.reached >= 0 && <span className="story-step">{fill(t.showStep, { n: story.reached + 1, total: story.phases.length })}</span>}
          </p>
          <ol className="story-track" style={{ '--n': story.phases.length } as CSSProperties} aria-label={reachedName ? `${t.showProgress}: ${reachedName}` : t.showProgress}>
            {story.phases.map((p) => (
              <li key={p.code} style={{ '--c': p.color } as CSSProperties} data-state={p.reached ? 'done' : 'todo'} data-on={p.code === cur.code ? '' : undefined} title={p.name}>
                <span className="sr-only">{p.name}</span>
              </li>
            ))}
          </ol>
          <ul className="story-legend">
            {story.phases
              .filter((p) => p.count > 0)
              .map((p) => {
                const body = (
                  <>
                    <span>{p.name}</span>
                    <span className="story-key-count">{ltr(String(p.count))}</span>
                  </>
                )
                return (
                  <li key={p.code}>
                    {p.first >= 0 ? (
                      <button
                        type="button"
                        className="story-key"
                        style={{ '--c': p.color } as CSSProperties}
                        aria-current={p.code === cur.code ? 'true' : undefined}
                        aria-label={fill(t.showPhase, { name: p.name })}
                        onClick={() => go(p.first)}
                      >
                        {body}
                      </button>
                    ) : (
                      <span className="story-key" style={{ '--c': p.color } as CSSProperties}>
                        {body}
                      </span>
                    )}
                  </li>
                )
              })}
          </ul>
        </div>

        <Link href={story.href} className={`${btnGold} story-cta`}>
          {t.see}
        </Link>
      </div>
    </div>
  )
}
