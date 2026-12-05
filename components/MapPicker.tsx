'use client'

import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap, Marker } from 'leaflet'
import { MAP_TILES, TUNISIA_VIEW, inTunisia } from '@/lib/shuraka'

type Labels = {
  lat: string
  lng: string
  hint: string
  clear: string
  loading: string
  outside: string
}

const round5 = (n: number): number => Math.round(n * 1e5) / 1e5

/** «34.7406, 10.7603» (من Google Maps) ← الزوز أرقام */
function splitPair(text: string): [string, string] | null {
  const m = text.trim().match(/^(-?\d{1,2}[.,]\d+)\s*[,;\s]\s*(-?\d{1,2}[.,]\d+)$/)
  return m ? [m[1].replace(',', '.'), m[2].replace(',', '.')] : null
}

/**
 * «بلاصتك على الخريطة» («شركاء اللّبنة»، 05/12/2026): الشريك في «فضائي» والإدارة في بطاقتو يحطّو دبّوس المقرّ.
 * نقرة على الخريطة ولّا سحب الدبّوس يكتب الزوز خانات (lat / lng)، والخانات تتكتب باليد زادة — نسخ «34.74, 10.76»
 * من Google Maps في خانة وحدة يتقسم وحدو. الخانات هوما اللي يتبعثو مع النموذج: بلا جافاسكريبت تخدم زادة.
 *
 * Leaflet يتحمّل كي توصل الخريطة قدّام العين برك.
 */
export default function MapPicker({ idPrefix, lat: initialLat, lng: initialLng, labels, disabled = false }: { idPrefix: string; lat: number | null; lng: number | null; labels: Labels; disabled?: boolean }) {
  const [lat, setLat] = useState(initialLat === null ? '' : String(initialLat))
  const [lng, setLng] = useState(initialLng === null ? '' : String(initialLng))
  const [ready, setReady] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const marker = useRef<Marker | null>(null)
  const leaflet = useRef<typeof import('leaflet') | null>(null)

  const latNum = Number(lat)
  const lngNum = Number(lng)
  const valid = lat !== '' && lng !== '' && Number.isFinite(latNum) && Number.isFinite(lngNum) && inTunisia(latNum, lngNum)
  const outside = lat !== '' && lng !== '' && !valid

  // الدبّوس يتبع الخانات
  useEffect(() => {
    const L = leaflet.current
    const m = map.current
    if (!L || !m) return
    if (!valid) {
      marker.current?.remove()
      marker.current = null
      return
    }
    if (marker.current) {
      marker.current.setLatLng([latNum, lngNum])
    } else {
      marker.current = makeMarker(L, m, [latNum, lngNum], disabled, (a, b) => {
        setLat(String(a))
        setLng(String(b))
      })
    }
  }, [valid, latNum, lngNum, ready, disabled])

  useEffect(() => {
    const el = box.current
    if (!el) return
    let cancelled = false
    let resize: ResizeObserver | null = null
    const start = async () => {
      const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      if (cancelled || !box.current || map.current) return
      const has = initialLat !== null && initialLng !== null
      const m = L.map(box.current, { center: has ? [initialLat, initialLng] : [TUNISIA_VIEW.lat, TUNISIA_VIEW.lng], zoom: has ? 15 : 6, scrollWheelZoom: false })
      m.attributionControl.setPrefix(false)
      L.tileLayer(MAP_TILES.url, { attribution: MAP_TILES.attribution, maxZoom: MAP_TILES.maxZoom }).addTo(m)
      if (!disabled) {
        m.on('click', (e) => {
          setLat(String(round5(e.latlng.lat)))
          setLng(String(round5(e.latlng.lng)))
        })
      }
      leaflet.current = L
      map.current = m
      resize = new ResizeObserver(() => m.invalidateSize())
      resize.observe(box.current)
      setReady(true)
    }
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          seen.disconnect()
          void start()
        }
      },
      { rootMargin: '200px' },
    )
    seen.observe(el)
    return () => {
      cancelled = true
      seen.disconnect()
      resize?.disconnect()
      map.current?.remove()
      map.current = null
      marker.current = null
    }
  }, [initialLat, initialLng, disabled])

  const typed = (which: 'lat' | 'lng', value: string) => {
    const pair = splitPair(value)
    if (pair) {
      setLat(pair[0])
      setLng(pair[1])
      const [a, b] = pair.map(Number)
      if (inTunisia(a, b)) map.current?.setView([a, b], 16)
      return
    }
    if (which === 'lat') setLat(value)
    else setLng(value)
  }

  return (
    <div className="grid gap-2">
      <div ref={box} className="shuraka-picker relative h-64 overflow-hidden rounded-xl border border-line bg-surface-2 sm:h-72">
        {!ready && <p className="absolute inset-0 grid place-items-center text-sm text-muted">{labels.loading}</p>}
      </div>
      <p className="text-xs leading-5 text-muted">{labels.hint}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-xs font-semibold text-muted">
          {labels.lat}
          <input id={`${idPrefix}-lat`} name="lat" inputMode="decimal" dir="ltr" autoComplete="off" value={lat} onChange={(e) => typed('lat', e.target.value)} disabled={disabled} className="ui-input num" />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-muted">
          {labels.lng}
          <input id={`${idPrefix}-lng`} name="lng" inputMode="decimal" dir="ltr" autoComplete="off" value={lng} onChange={(e) => typed('lng', e.target.value)} disabled={disabled} className="ui-input num" />
        </label>
      </div>
      {outside && (
        <p role="alert" className="text-xs font-semibold text-bad">
          {labels.outside}
        </p>
      )}
      {/* «بلاصتي توّا» (GPS) ما فمّاش: الموقع يمنع geolocation في الصفحات الكلّ (Permissions-Policy، next.config.mjs) */}
      {!disabled && (lat !== '' || lng !== '') && (
        <div>
          <button
            type="button"
            onClick={() => {
              setLat('')
              setLng('')
            }}
            className="shuraka-region"
          >
            {labels.clear}
          </button>
        </div>
      )}
    </div>
  )
}

function makeMarker(L: typeof import('leaflet'), m: LeafletMap, at: [number, number], disabled: boolean, moved: (lat: number, lng: number) => void): Marker {
  const icon = L.divIcon({ className: 'shuraka-pin-wrap', html: '<span class="shuraka-pin is-active"><span class="shuraka-pin-dot"></span></span>', iconSize: [38, 38], iconAnchor: [19, 38] })
  const marker = L.marker(at, { icon, draggable: !disabled, keyboard: false }).addTo(m)
  marker.on('dragend', () => {
    const p = marker.getLatLng()
    moved(round5(p.lat), round5(p.lng))
  })
  return marker
}
