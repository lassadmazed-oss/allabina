'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import PartnersMap from '@/components/PartnersMap'
import { Ic3d, Ico, v } from '@/components/ds/light'
import { fits, type DirRow, type DirState } from '@/components/ds/partenaires/filter'
import TopRibbon from '@/components/ds/partenaires/TopRibbon'
import { listHref, normalizeSearch } from '@/lib/catalogue'
import { arCount } from '@/lib/format'
import type { MapPin, MapRegion } from '@/lib/shuraka'

/**
 * قلب «شركاء اللَّبنة» = partenaires.js متاع التصميم بالمعطيات الحقيقية (07/12/2026، إعادة التصميم الكاملة):
 * تبويبات المجموعات بالكبسولة اللي تزلق، البحث والولاية، عمود الأصناف بأعدادها («أصناف أخرى» للفارغين)، البطاقات،
 * الفلاتر المختارة، «شوف أكثر» بالشريط. الفرز يتبدّل في المتصفّح بلا ما تتعاود الصفحة، والعنوان يتبدّل معاه
 * (?groupe · metier · zone · q · avantage · vedette): نفس العنوان يتحضّر ويتخبّى (./f/[key]، الـmiddleware).
 *
 * زدنا (كانت في الصفحة القديمة، بنفس الشكل): «امتياز لحرفاء اللّبنة» و«المميّزون فقط» في عمود الأصناف، «موثّق» على
 * الشعار، الامتياز في البطاقة، الولاية بالفروع («فرع في …»)، المجموعات الأخرى (البيطون، البنوك) كي يكون فيها شركاء،
 * والخريطة (Leaflet، ما تتحمّلش كان كي تختارها) بثلاثة طرق عرض.
 */

export type { DirRow, DirState }
export type DirMetier = { s: string; n: string; g: string; ic: string; o: number }
export type DirLayout = 'grid' | 'split' | 'map'

export type DirWords = {
  tabsLabel: string
  groups: Record<string, string>
  q: string
  zone: string
  anyZone: string
  go: string
  cats: string
  all: string
  zeroTitle: string
  zeroHint: string
  flags: string
  perkOnly: string
  featuredOnly: string
  count: string
  countMany: string
  summary: string
  remove: string
  clearAll: string
  featured: string
  top: string
  verified: string
  inCatalogue: string
  piece: string
  pieceMany: string
  design: string
  designMany: string
  branchIn: string
  emptyTitle: string
  emptyHint: string
  emptyDirectory: string
  clear: string
  signup: string
  shown: string
  of: string
  more: string
  layoutLabel: string
  layouts: Record<DirLayout, string>
  mapTitle: string
  mapHint: string
  map: { open: string; loading: string; empty: string; all: string; regions: Record<MapRegion, string> }
}

const PAGE = 12
const SIZE = (url: string, w: number) => `${url}${url.includes('?') ? '&' : '?'}w=${w}`

export default function PartnersDirectory({
  locale,
  hero,
  rows,
  metiers,
  groups,
  zones,
  initial,
  page,
  anyPin,
  signupHref,
  w,
}: {
  locale: string
  /** الشارة والعنوان والسطر (من الخادم) */
  hero: ReactNode
  rows: DirRow[]
  metiers: DirMetier[]
  /** المجموعات اللي فيها شركاء (والمختارة) */
  groups: string[]
  zones: { code: string; label: string }[]
  initial: DirState
  page: number
  anyPin: boolean
  signupHref: string
  w: DirWords
}) {
  const path = `/${locale}/partenaires`
  /** الكلمة تتبع الرقم (11/12/2026): «5 شركاء»، «4 قطع»، «12 تصميم» — موش «5 شريك»، «4 قطعة» */
  const nWord = (n: number, one: string, many: string): string => (locale === 'fr' ? (n > 1 ? many : one) : arCount(n, one, many))
  const [F, setF] = useState<DirState>(initial)
  const [shown, setShown] = useState(PAGE * page)
  const [from, setFrom] = useState(0)
  const [qText, setQText] = useState(initial.q)
  const [layout, setLayout] = useState<DirLayout>('grid')
  const tabs = useRef<HTMLElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLElement>(null)
  const qTimer = useRef(0)
  const focusFrom = useRef(-1)

  const met = useMemo(() => new Map(metiers.map((m) => [m.s, m])), [metiers])
  const zoneName = useCallback((code: string | null) => zones.find((z) => z.code === code)?.label ?? '', [zones])
  const groupOf = (trade: string) => met.get(trade)?.g ?? 'fournisseurs'

  const words = useMemo(() => normalizeSearch(F.q).split(' ').filter(Boolean), [F.q])
  const pool = useMemo(() => rows.filter((p) => fits(p, F, words, true)), [rows, F, words])
  const res = useMemo(() => (F.metier ? pool.filter((p) => p.trade === F.metier) : pool), [pool, F.metier])
  const n = Math.min(shown, res.length)

  // ---------- الرابط: نفس الفرز = نفس العنوان (الصفحة المخبّية بالفرز تتحلّ بيه) ----------
  const state = useMemo(
    () => ({ groupe: F.groupe, metier: F.metier, zone: F.zone, q: F.q, avantage: F.avantage ? '1' : '', vedette: F.vedette ? '1' : '' }),
    [F],
  )
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const href = listHref(path, state)
    const now = window.location.pathname + window.location.search
    if (href !== now) window.history.replaceState(window.history.state, '', href + window.location.hash)
  }, [path, state])

  const change = (patch: Partial<DirState>) => {
    setF((f) => {
      const next = { ...f, ...patch }
      // صنف من برّا المجموعة: المجموعة تتنحّى (ولّا الصنف، كي المجموعة هي اللي تبدّلت) — كيف partenaires.js
      if (next.metier && next.groupe && groupOf(next.metier) !== next.groupe) {
        if ('groupe' in patch && !('metier' in patch)) next.metier = ''
        else next.groupe = ''
      }
      return next
    })
    setShown(PAGE)
    setFrom(0)
  }

  // ---------- التبويبات: الكبسولة الغامقة تزلق للمجموعة المختارة ----------
  const placePill = useCallback(
    (instant: boolean) => {
      const nav = tabs.current
      const a = nav?.querySelector<HTMLAnchorElement>(`a[data-groupe="${F.groupe}"]`)
      if (!nav || !a || !pill.current) return
      if (instant) pill.current.style.transition = 'none'
      nav.style.setProperty('--px', `${a.offsetLeft}px`)
      nav.style.setProperty('--pw', `${a.offsetWidth}px`)
      nav.style.setProperty('--ph', `${a.offsetHeight}px`)
      if (instant) {
        void pill.current.offsetWidth
        pill.current.style.transition = ''
      }
    },
    [F.groupe],
  )
  const placed = useRef(false)
  useLayoutEffect(() => {
    placePill(!placed.current)
    placed.current = true
  }, [placePill])
  useEffect(() => {
    const again = () => placePill(true)
    // الخطّ ولّا الـCSS يوصلو بعد: كلّ تبديل في قياس التبويبات يرجّع الكبسولة لبلاصتها
    const sized = new ResizeObserver(again)
    if (tabs.current) sized.observe(tabs.current)
    void document.fonts?.ready.then(again)
    return () => sized.disconnect()
  }, [placePill])

  // ---------- الصنف المختار يقعد قدّام العين في التليفون ----------
  const cats = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const list = cats.current
    const on = list?.querySelector<HTMLElement>('.pp-cat[aria-current="true"]')
    if (list && on && list.scrollWidth > list.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })
  }, [F.metier, F.groupe])

  // ---------- «شوف أكثر»: الضغطة تمشي لأوّل بطاقة جديدة ----------
  useEffect(() => {
    if (focusFrom.current < 0) return
    const li = listRef.current?.children[focusFrom.current]
    focusFrom.current = -1
    li?.querySelector('a')?.focus({ preventScroll: true })
  }, [shown])

  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const pickMetier = (s: string) => {
    change({ metier: s })
    if (window.innerWidth > 1000 && mainRef.current) {
      const top = mainRef.current.getBoundingClientRect().top
      if (top < 0) window.scrollTo({ top: window.scrollY + top - 100, behavior: reduce() ? 'auto' : 'smooth' })
    }
  }
  const onQ = (value: string) => {
    setQText(value)
    window.clearTimeout(qTimer.current)
    qTimer.current = window.setTimeout(() => change({ q: value.trim() }), 220)
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    window.clearTimeout(qTimer.current)
    const zone = (e.currentTarget.elements.namedItem('zone') as HTMLSelectElement | null)?.value ?? F.zone
    change({ q: qText.trim(), zone })
    ;(e.currentTarget.elements.namedItem('q') as HTMLInputElement | null)?.blur()
    if (bodyRef.current) window.scrollTo({ top: window.scrollY + bodyRef.current.getBoundingClientRect().top - 90, behavior: reduce() ? 'auto' : 'smooth' })
  }
  const clearAll = () => {
    setQText('')
    change({ metier: '', zone: '', q: '', groupe: '', avantage: false, vedette: false })
  }
  const unset = (key: keyof DirState) => {
    if (key === 'q') setQText('')
    change({ [key]: key === 'avantage' || key === 'vedette' ? false : '' } as Partial<DirState>)
  }
  const more = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    focusFrom.current = shown
    setFrom(shown)
    setShown((s) => s + PAGE)
  }

  // ---------- الأصناف: اللي فيهم شركاء بأعدادهم، والفارغين في «أصناف أخرى» ----------
  const inGroup = metiers.filter((m) => !F.groupe || m.g === F.groupe)
  const withN = inGroup.map((m) => ({ m, n: pool.filter((p) => p.trade === m.s).length }))
  const full = withN.filter((x) => x.n || x.m.s === F.metier).sort((a, b) => b.n - a.n || a.m.o - b.m.o)
  const zero = withN.filter((x) => !x.n && x.m.s !== F.metier)
  const catItem = (x: { m: DirMetier; n: number }) => (
    <li key={x.m.s}>
      <button className="pp-cat" type="button" data-metier={x.m.s} aria-current={F.metier === x.m.s} onClick={() => pickMetier(x.m.s)}>
        {x.n > 0 && (
          <span className="pp-cat-ic">
            <Ic3d name={x.m.ic} size={48} />
          </span>
        )}
        <span>{x.m.n}</span>
        <em>{x.n}</em>
      </button>
    </li>
  )
  const anyPerk = rows.some((p) => p.perk)
  const anyFeatured = rows.some((p) => p.featured)

  // ---------- الفلاتر المختارة ----------
  const chips: [keyof DirState, string][] = [
    ...(F.metier ? [['metier', met.get(F.metier)?.n ?? F.metier] as [keyof DirState, string]] : []),
    ...(F.zone ? [['zone', zoneName(F.zone)] as [keyof DirState, string]] : []),
    ...(F.avantage ? [['avantage', w.perkOnly] as [keyof DirState, string]] : []),
    ...(F.vedette ? [['vedette', w.featuredOnly] as [keyof DirState, string]] : []),
    ...(F.q ? [['q', `«${F.q}»`] as [keyof DirState, string]] : []),
  ]

  // ---------- الخريطة: كلّ اللي في الفرز وعندو بلاصة (موش الصفحة المعروضة برك) ----------
  const pins: MapPin[] = useMemo(
    () =>
      res
        .filter((p) => p.pin)
        .map((p) => {
          const pin = p.pin as NonNullable<DirRow['pin']>
          return { slug: p.slug, name: p.name, trade: met.get(p.trade)?.n ?? p.trade, icon: pin.icon, lat: pin.lat, lng: pin.lng, place: p.city, address: pin.address, phone: pin.phone, href: `${path}/${p.slug}` }
        }),
    [res, met, path],
  )
  const mapLabels = useMemo(() => ({ open: w.map.open, loading: w.map.loading, empty: w.map.empty, regions: w.map.regions, all: w.map.all }), [w.map])

  const card = (p: DirRow) => {
    const m = met.get(p.trade)
    const where = F.zone && p.hq !== F.zone ? `${w.branchIn} ${zoneName(F.zone)}` : p.city
    const href = `${path}/${p.slug}`
    return (
      <a className={`pc${p.word ? ' pc--real' : ''}${p.top ? ' pc--top' : ''}`} href={href} aria-label={p.word ? p.name : undefined}>
        <span className="pc-cover">
          {p.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- الصورة تتقرا من /api/files بعد فحص الظهور
            <img
              src={SIZE(p.cover, 640)}
              srcSet={`${SIZE(p.cover, 320)} 320w, ${SIZE(p.cover, 640)} 640w`}
              sizes="(max-width: 700px) 48vw, (max-width: 1200px) 36vw, 300px"
              width={640}
              height={400}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="pc-cover-ic">
              <Ic3d name={m?.ic ?? 'handshake'} size={48} />
            </span>
          )}
          <span className="pc-cat">{m?.n ?? p.trade}</span>
          {p.top && <TopRibbon label={w.top} className="pc-top" />}
          {p.featured && !p.top && (
            <span className="pc-star" title={w.featured}>
              <Ico id="star" className="i" />
              <span>{w.featured}</span>
            </span>
          )}
        </span>
        <span className="pc-head">
          <span className="ds-pc-logo-wrap">
            <span className="pc-logo">
              {p.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- الشعار يتقرا من /api/files بعد فحص الظهور
                <img src={SIZE(p.logo, 160)} srcSet={`${SIZE(p.logo, 320)} 2x`} width={160} height={160} alt="" loading="lazy" decoding="async" />
              ) : (
                <Ic3d name={m?.ic ?? 'handshake'} size={48} />
              )}
            </span>
            {p.verified && (
              <span className="ds-pc-ok" title={w.verified}>
                <Ico id="check" className="i" />
                <span className="sr-only">{w.verified}</span>
              </span>
            )}
          </span>
          {p.count > 0 && (
            <span className="pc-n">
              <b>{p.count}</b> {p.kind === 'designs' ? nWord(p.count, w.design, w.designMany) : nWord(p.count, w.piece, w.pieceMany)}
              {p.kind === 'items' && <span className="pc-n-x"> {w.inCatalogue}</span>}
            </span>
          )}
        </span>
        <span className="pc-body">
          {p.word ? (
            <span className="pc-word" lang="en" dir="ltr">
              {p.word[0]}
              {p.word[1] && <small>{p.word[1]}</small>}
            </span>
          ) : (
            <span className="pc-name">
              <bdi>{p.name}</bdi>
              {p.example && <span className="pc-ex">{locale === 'fr' ? 'Exemple' : 'مثال'}</span>}
            </span>
          )}
          {p.line && <span className="pc-desc">{p.line}</span>}
          {p.perk && (
            <span className="ds-pc-perk" dir="auto">
              {p.perk}
            </span>
          )}
        </span>
        <span className="pc-foot">
          <span className="pc-city">
            {where && (
              <>
                <Ic3d name="pin" size={48} />
                {where}
              </>
            )}
          </span>
          <span className="pc-go">
            <Ico id="arrow" className="i" />
          </span>
        </span>
      </a>
    )
  }

  const total = rows.length
  return (
    <>
      <section className="pp-hero" aria-labelledby="pp-title" data-animate>
        <span className="pt-sun" aria-hidden="true" />
        <span className="pt-dotgrid" aria-hidden="true" />
        <span className="pt-hands" aria-hidden="true">
          <Ic3d name="handshake" size={382} eager className="" />
        </span>
        <div className="container pp-hero-in">
          {hero}
          <nav className="pp-tabs" id="partner-groups" aria-label={w.tabsLabel} data-up style={v({ '--d': '.18s' })} ref={tabs}>
            <span className="pp-tabs-pill" aria-hidden="true" ref={pill} />
            {['', ...groups].map((g) => (
              <a
                key={g || 'all'}
                href={listHref(path, { ...state, groupe: g, metier: g && F.metier && groupOf(F.metier) !== g ? '' : state.metier })}
                data-groupe={g}
                aria-current={F.groupe === g}
                onClick={(e) => {
                  e.preventDefault()
                  change({ groupe: g })
                }}
              >
                {w.groups[g || 'all']}
              </a>
            ))}
          </nav>
          <form className="pp-search" role="search" method="get" action={path} data-up style={v({ '--d': '.24s' })} onSubmit={submit}>
            <label className="pp-q">
              <Ico id="search" className="i" />
              <span className="sr-only">{w.q}</span>
              <input type="search" name="q" placeholder={w.q} autoComplete="off" enterKeyHint="search" maxLength={60} value={qText} onChange={(e) => onQ(e.target.value)} />
            </label>
            <label className="pp-w">
              <Ico id="pin" />
              <span className="sr-only">{w.zone}</span>
              <select name="zone" value={F.zone} onChange={(e) => change({ zone: e.target.value })}>
                <option value="">{w.zone}</option>
                {zones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.label}
                  </option>
                ))}
              </select>
              <Ico id="chev" className="i pp-chev" />
            </label>
            <button className="pp-go" type="submit">
              {w.go}
              <Ico id="arrow" className="i" />
            </button>
          </form>
        </div>
      </section>

      <section className="pp-body" aria-label={w.cats} ref={bodyRef}>
        <div className="container pp-grid">
          <aside className="pp-cats" aria-labelledby="pp-cats-title">
            <h2 id="pp-cats-title">{w.cats}</h2>
            <ul className="pp-cat-list" ref={cats}>
              <li>
                <button className="pp-cat pp-cat-all" type="button" data-metier="" aria-current={!F.metier} onClick={() => pickMetier('')}>
                  <span className="pp-cat-ic">
                    <Ico id="handshake" />
                  </span>
                  <span>{w.all}</span>
                  <em>{pool.length}</em>
                </button>
              </li>
              {full.map(catItem)}
            </ul>
            {(anyPerk || anyFeatured) && (
              <ul className="pp-cat-list ds-pp-flags" aria-label={w.flags}>
                {anyPerk && (
                  <li>
                    <button id="f-avantage" className="pp-cat" type="button" aria-pressed={F.avantage} aria-current={F.avantage} onClick={() => change({ avantage: !F.avantage })}>
                      <span className="pp-cat-ic">
                        <Ic3d name="pricetag" size={48} />
                      </span>
                      <span>{w.perkOnly}</span>
                      <em>{rows.filter((p) => fits(p, { ...F, avantage: true }, words)).length}</em>
                    </button>
                  </li>
                )}
                {anyFeatured && (
                  <li>
                    <button id="f-vedette" className="pp-cat" type="button" aria-pressed={F.vedette} aria-current={F.vedette} onClick={() => change({ vedette: !F.vedette })}>
                      <span className="pp-cat-ic">
                        <Ic3d name="medal" size={48} />
                      </span>
                      <span>{w.featuredOnly}</span>
                      <em>{rows.filter((p) => fits(p, { ...F, vedette: true }, words)).length}</em>
                    </button>
                  </li>
                )}
              </ul>
            )}
            <details className="pp-zero" hidden={!zero.length}>
              <summary>
                {w.zeroTitle} <em>{zero.length}</em>
                <Ico id="chev" className="i" />
              </summary>
              <p>{w.zeroHint}</p>
              <ul className="pp-cat-list">{zero.map(catItem)}</ul>
            </details>
          </aside>

          <div className="pp-main" ref={mainRef}>
            <div className="pp-head">
              <h2 className="pp-count">
                <b>{res.length}</b> {nWord(res.length, w.count, w.countMany)} {w.summary}
              </h2>
              <div className="pp-active" id="active-filters">
                {chips.map(([k, t]) => (
                  <button key={k} className="pp-chip" type="button" aria-label={`${w.remove} ${t.replace(/[«»]/g, '')}`} onClick={() => unset(k)}>
                    {t}
                    <i>
                      <Ico id="close" className="i" />
                    </i>
                  </button>
                ))}
                {chips.length > 1 && (
                  <button className="pp-chip pp-chip--clear" type="button" onClick={clearAll}>
                    {w.clearAll}
                  </button>
                )}
              </div>
              {/* طريقة العرض (كانت في الصفحة القديمة): البطاقات، البطاقات والخريطة، ولّا خريطة كبيرة — كي فمّا دبّوس برك */}
              {anyPin && (
                <fieldset className="ds-pp-layout">
                  <legend className="sr-only">{w.layoutLabel}</legend>
                  {(['grid', 'split', 'map'] as const).map((mode) => (
                    <label key={mode}>
                      <input type="radio" name="shuraka-layout" value={mode} checked={layout === mode} onChange={() => setLayout(mode)} className="sr-only" />
                      <Ico id={mode === 'grid' ? 'apartment' : 'pin'} className="i" />
                      <span>{w.layouts[mode]}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </div>

            {anyPin && layout !== 'grid' && (
              <section id="partners-map" className={`ds-pp-map${layout === 'map' ? ' is-big' : ''}`} aria-label={w.mapTitle}>
                <p className="ds-pp-map-k">
                  <Ico id="pin" />
                  {w.mapTitle}
                  <span>{w.mapHint}</span>
                </p>
                <PartnersMap pins={pins} mode="directory" className="ds-pp-map-box" labels={mapLabels} />
              </section>
            )}

            {layout !== 'map' && (
              <>
                <ul className="pp-list" aria-live="polite" ref={listRef}>
                  {res.slice(0, n).map((p, k) => (
                    <li key={p.id} className={k >= from ? 'is-new' : undefined} style={v({ '--i': String(k - from) })} data-pin={p.pin ? p.slug : undefined}>
                      {card(p)}
                    </li>
                  ))}
                </ul>

                <div className="pp-empty" hidden={res.length > 0}>
                  <Ic3d name="addressbook" size={64} />
                  <h3>{total === 0 ? w.emptyDirectory : w.emptyTitle}</h3>
                  {total > 0 && <p>{w.emptyHint}</p>}
                  <div className="pp-empty-acts">
                    {total > 0 && (
                      <button className="btn btn-dark" type="button" onClick={clearAll}>
                        {w.clear}
                      </button>
                    )}
                    <a className="btn btn-outline-dark" href={signupHref}>
                      {w.signup}
                    </a>
                  </div>
                </div>

                <div className="pp-pager" hidden={res.length === 0}>
                  <p>
                    {w.shown} <b>{n}</b> {w.of} <b>{res.length}</b>
                  </p>
                  <span className="pp-pager-bar" aria-hidden="true">
                    <i style={v({ '--p': `${res.length ? (n / res.length) * 100 : 0}%` })} />
                  </span>
                  {n < res.length && (
                    <a className="btn-outline" href={`${listHref(path, state, { p: String(Math.ceil(n / PAGE) + 1) })}`} onClick={more}>
                      {w.more}
                      <Ico id="arrow" className="i pp-down" />
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
