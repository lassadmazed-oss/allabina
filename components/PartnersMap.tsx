'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker } from 'leaflet'
import { iconMarkup, ICON_NAMES, type IconName } from '@/components/Icon'
import { MAP_REGIONS, MAP_TILES, TUNISIA_VIEW, type MapPin, type MapRegion } from '@/lib/shuraka'

type Labels = {
  /** زرّ النافذة الصغيرة على الدبّوس */
  open: string
  /** قبل ما تتحلّ الخريطة */
  loading: string
  /** أسماء أزرار البلايص (الدليل برك) */
  regions?: Record<MapRegion, string>
  all?: string
  /** الشركات اللي ما حطّتش بلاصتها */
  empty: string
}

const iconOf = (name: string): IconName => ((ICON_NAMES as readonly string[]).includes(name) ? (name as IconName) : 'store')

/**
 * الخريطة التفاعلية («شركاء اللّبنة»، 05/12/2026، قرارو: Leaflet ودبّوس لكلّ شركة).
 *
 * السرعة: Leaflet (JS + CSS) ما يتحمّلش مع الصفحة — يتحمّل كي توصل الخريطة قدّام العين (IntersectionObserver).
 * قبلها، مستطيل بنفس القياس. الخريطة تتبع قياس بلاصتها (ResizeObserver): «خريطة كبيرة» والتبويبات يبدّلوه.
 *
 * الأمان: الاسم والعنوان متاع الشركة يتكتبو نصّاً (textContent) في النافذة الصغيرة — ما يتقراوش HTML.
 * الدبّوس فيه أيقونة الصنف من components/Icon (مسارات ثابتة).
 *
 * `mode`: «directory» = برشا دبابيس وأزرار البلايص، وكي تمرّ على بطاقة فيها `data-pin` دبّوسها يضوي؛
 * «single» = دبّوس واحد (صفحة الشركة) ونافذتو محلولة.
 */
export default function PartnersMap({ pins, labels, mode, className = '' }: { pins: readonly MapPin[]; labels: Labels; mode: 'directory' | 'single'; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const markers = useRef(new Map<string, Marker>())
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el || pins.length === 0) return
    let cancelled = false
    let resize: ResizeObserver | null = null

    const start = async () => {
      try {
        const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
        if (cancelled || !box.current || map.current) return
        const single = mode === 'single'
        const m = L.map(box.current, {
          center: [pins[0]?.lat ?? TUNISIA_VIEW.lat, pins[0]?.lng ?? TUNISIA_VIEW.lng],
          zoom: single ? 14 : TUNISIA_VIEW.zoom,
          scrollWheelZoom: false,
          attributionControl: true,
        })
        m.attributionControl.setPrefix(false)
        L.tileLayer(MAP_TILES.url, { attribution: MAP_TILES.attribution, maxZoom: MAP_TILES.maxZoom }).addTo(m)

        for (const pin of pins) {
          const icon = L.divIcon({
            className: 'shuraka-pin-wrap',
            html: `<span class="shuraka-pin${single ? ' is-active' : ''}"><span class="shuraka-pin-icon">${iconMarkup(iconOf(pin.icon), 17)}</span></span>`,
            iconSize: [38, 38],
            iconAnchor: [19, 38],
            popupAnchor: [0, -36],
          })
          const marker = L.marker([pin.lat, pin.lng], { icon, title: pin.name, alt: pin.name, keyboard: true }).addTo(m)
          marker.bindPopup(() => popupOf(pin, labels.open), { className: 'shuraka-popup', maxWidth: 280, minWidth: 220 })
          markers.current.set(pin.slug, marker)
        }

        if (single) {
          markers.current.get(pins[0].slug)?.openPopup()
        } else {
          fit(L, m, pins)
        }
        map.current = m
        resize = new ResizeObserver(() => m.invalidateSize())
        resize.observe(box.current)
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    }

    // تتحلّ كي تقرب للعين (300px قبل)، وإلّا ما تتحمّلش أصلاً
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen.disconnect()
          void start()
        }
      },
      { rootMargin: '300px' },
    )
    seen.observe(el)

    return () => {
      cancelled = true
      seen.disconnect()
      resize?.disconnect()
      map.current?.remove()
      map.current = null
      markers.current.clear()
    }
  }, [pins, labels.open, mode])

  // الدليل: البطاقة اللي فيها data-pin تضوّي دبّوسها (الماوس ولّا التاب)
  useEffect(() => {
    if (mode !== 'directory' || !ready) return
    const toggle = (target: EventTarget | null, on: boolean) => {
      const card = target instanceof Element ? target.closest<HTMLElement>('[data-pin]') : null
      const marker = card?.dataset.pin ? markers.current.get(card.dataset.pin) : undefined
      marker?.getElement()?.querySelector('.shuraka-pin')?.classList.toggle('is-active', on)
      if (on) marker?.setZIndexOffset(1000)
      else marker?.setZIndexOffset(0)
    }
    const over = (e: Event) => toggle(e.target, true)
    const out = (e: Event) => toggle(e.target, false)
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('focusin', over)
    document.addEventListener('focusout', out)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('focusin', over)
      document.removeEventListener('focusout', out)
    }
  }, [mode, ready])

  const go = (region: (typeof MAP_REGIONS)[number]) => map.current?.setView([region.lat, region.lng], region.zoom, { animate: true })
  const all = async () => {
    if (!map.current) return
    const { default: L } = await import('leaflet')
    fit(L, map.current, pins)
  }

  if (pins.length === 0) {
    return (
      <div className={`shuraka-map-empty grid place-items-center rounded-2xl border border-dashed border-line-strong bg-surface-2 p-6 text-center text-sm text-muted ${className}`}>
        <p>{labels.empty}</p>
      </div>
    )
  }

  return (
    <div className="grid gap-2">
      {mode === 'directory' && labels.regions && (
        <div className="flex flex-wrap items-center gap-1.5" role="group">
          {MAP_REGIONS.map((r) => (
            <button key={r.code} type="button" onClick={() => go(r)} disabled={!ready} className="shuraka-region">
              {labels.regions?.[r.code]}
            </button>
          ))}
          <button type="button" onClick={() => void all()} disabled={!ready} className="shuraka-region is-dark">
            {labels.all}
          </button>
        </div>
      )}
      <div ref={box} className={`shuraka-map relative overflow-hidden rounded-2xl border border-line bg-surface-2 ${className}`}>
        {!ready && <p className="absolute inset-0 grid place-items-center text-sm text-muted">{failed ? labels.empty : labels.loading}</p>}
      </div>
    </div>
  )
}

/** وسّع على قدّ الدبابيس — دبّوس واحد: تقريب 13 */
function fit(L: typeof import('leaflet'), m: LeafletMap, pins: readonly MapPin[]) {
  if (pins.length === 1) {
    m.setView([pins[0].lat, pins[0].lng], 13)
    return
  }
  m.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number])), { padding: [35, 35], maxZoom: 12 })
}

/** النافذة الصغيرة: كلّها نصوص (textContent)، والرابط لصفحة الشركة متاعنا */
function popupOf(pin: MapPin, open: string): HTMLElement {
  const root = document.createElement('div')
  root.className = 'shuraka-popup-body'
  const top = document.createElement('div')
  top.className = 'shuraka-popup-top'
  const trade = document.createElement('span')
  trade.className = 'shuraka-popup-trade'
  trade.textContent = pin.trade
  top.append(trade)
  if (pin.phone) {
    const phone = document.createElement('a')
    phone.className = 'shuraka-popup-phone num'
    phone.dir = 'ltr'
    phone.href = `tel:+216${pin.phone.replace(/\D/g, '').slice(-8)}`
    phone.textContent = pin.phone
    top.append(phone)
  }
  const name = document.createElement('p')
  name.className = 'shuraka-popup-name'
  name.textContent = pin.name
  const where = document.createElement('p')
  where.className = 'shuraka-popup-where'
  where.textContent = [pin.place, pin.address].filter(Boolean).join(' — ')
  const link = document.createElement('a')
  link.className = 'shuraka-popup-open'
  link.href = pin.href
  if (/^https?:\/\//.test(pin.href)) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer nofollow'
  }
  link.textContent = open
  root.append(top, name, where, link)
  return root
}
