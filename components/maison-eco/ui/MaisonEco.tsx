'use client'

/**
 * «المنزل الاقتصادي السريع» v4 (Saif 15/12/2026: «redesign it completely to match our website, like /modeles; each click
 * shows the details of that house in a separate popup»). The /modeles design as it is (md-* classes, modeles.css):
 * the bar, the grid of houses, and the house in a popup: its build step by step, its finished pictures, its plan, its
 * details, the pool, the price and the payment, and the request, sent from the popup itself (sendMaisonEcoAction →
 * «طلبات الاستشارة» + bell + team e-mail).
 * Saif 17/12/2026, the models by plot size: eight houses (lib/maison-eco/houses.ts), the bar asks «قدّاش قياس أرضك؟»
 * (plot ranges) and the kind (plain-pied, one floor, two floors, villa, palace); a house with a pool opens with it, and
 * the client can remove it.
 *
 * The address: ?terrain= ?type= ?q= (filters), ?d= (the open house), ?plan= ?pool= ?fac= (its choices; fac=30-18: by instalments,
 * 30 % down over 18 months, 30 % only since 24/12/2026; pool=0 = without the
 * pool of its pictures). Old links keep working (?size=&d=&plan=&pool=&step=…): the admin's «افتح الدار في الصفحة»
 * opens the house on its price.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import FacilitePanel from '@/components/FacilitePanel'
import FullCashNote from '@/components/FullCashNote'
import Turnstile from '@/components/Turnstile'
import { iconHref } from '@/components/ds/sprite-url'
import { DesignFacts, FloorPlan, PlanLegend, SectionCut } from '@/components/maison-eco/plan'
import { PoolOption } from '@/components/pool/PoolOption'
import { maisonPicksAction, sendMaisonEcoAction } from '@/lib/actions/maison-eco'
import type { MaisonPicks } from '@/lib/maison-eco/picks'
import { cashTtc, faciliteFromParam, faciliteToParam, firstChoice, lowestMonthly, type FaciliteChoice, type FaciliteSettings } from '@/lib/facilite'
import { formatQuantity } from '@/lib/format'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { rateText, type EcoRates } from '@/lib/maison-eco/rates'
import { amountWords } from '@/lib/amount-words'
import { stagesOf, type AnyStage, type Img } from '@/lib/maison-eco/images'
import { asShell, poolFromParam, poolToParam, type PoolChoice } from '@/lib/pool/estimate'
import { HOUSE_TYPES, HOUSES, PLANS, PLOTS, defaultPlan, formatDays, houseById, houseCost, isHouseType, isPlotId, money, payOf, pctOf, planOf, plotOf, poolOfHouse, poolPart, rateOf, shownPrice, type House, type HouseType, type PaymentPlan, type PlotId } from './data'
import { keepRequest, lastContact } from './memory'
import { matches } from './search'
import { TEXTS, type MeLocale, type MeTexts, type MeView } from './texts'
import './maison-eco.css'

type Filter = { plot: '' | PlotId; type: '' | HouseType; q: string }
type Slide = { v: MeView; img: Img; stage?: AnyStage; out?: boolean }
type Sent = { id: string; ref: string }

/** The houses in the order Saif approved (the example house first, then from the smallest kind to the palace). */
const ALL = HOUSES
const phoneDigits = (v: string) => v.replace(/\D/g, '').replace(/^216(?=\d{8}$)/, '')

/**
 * The pictures of a house, from the unfinished house to the finished one (Saif 15/12/2026: «the house should show
 * the unfinished first, then at the end of the list the final»; «it looks like ads, photoshopped»): the build steps
 * (illustrations, from the trenches to the state he receives), then the finished house from outside and its rooms.
 * The drawings are in the panel (Drawings).
 */
function slidesOf(h: House): Slide[] {
  return [
    ...h.steps.map(({ stage, img }): Slide => ({ v: stage, img, stage })),
    ...h.outside.map(({ v, img }): Slide => ({ v, img, out: true })),
    ...h.inside.map(({ v, img }): Slide => ({ v, img })),
  ]
}

/** Where the finished façade sits among the slides (the pool switch shows it). */
const extIndex = (h: House) => slidesOf(h).findIndex((s) => s.v === 'ext')

/** «12×20» left to right in both languages (a × between two numbers flips in an Arabic line). */
const Plot = ({ h }: { h: House }) => <bdi dir="ltr">{`${h.plot.w}×${h.plot.h}`}</bdi>

function Ic3d({ name, size }: { name: string; size: number }) {
  const b = `/ds/icons/ai/${name}`
  // eslint-disable-next-line @next/next/no-img-element -- the design's icons in their four sizes, as on /modeles
  return <img className="ic3d" src={`${b}.webp`} srcSet={`${b}-64.webp 64w, ${b}-128.webp 128w, ${b}-192.webp 192w, ${b}.webp 256w`} sizes={`auto, ${size}px`} alt="" width={256} height={256} loading="lazy" decoding="async" />
}
const Glyph = ({ id, className = 'i' }: { id: string; className?: string }) => (
  <svg className={className} aria-hidden="true">
    <use href={iconHref(id)} />
  </svg>
)

type Drawing = 'plan' | 'walls' | 'cut' | 'maquette'

/** The plot chips count the houses of the kind and the search; the kind chips, those of the plot and the search. */
const ofType = (h: House, type: Filter['type']) => !type || h.type === type
const ofPlot = (h: House, plot: Filter['plot']) => !plot || plotOf(h) === plot

/**
 * The plan, in the panel; the pictures above go from the unfinished house to the finished one. The example house is
 * drawn by code (plan, bearing walls, cut, the architect's model); the houses of 17/12 have their plan as a picture.
 */
function Drawings({ h, locale, t }: { h: House; locale: MeLocale; t: MeTexts }) {
  if (h.plan || !h.design) {
    const p = h.plan
    return p ? (
      <section className="mx-draws" aria-labelledby="mx-draws-t">
        <p className="md-pi-k" id="mx-draws-t">
          <Ic3d name="blueprint" size={32} />
          {t.view.plan}
        </p>
        <a className="mx-plan-box mx-plan-pic" href={p.srcSet.split(', ').pop()?.split(' ')[0]} target="_blank" rel="noopener">
          {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
          <img src={p.src} srcSet={p.srcSet} sizes="(max-width: 900px) 100vw, 440px" alt={`${h.name[locale]} — ${t.view.plan}`} width={p.w} height={p.h} loading="lazy" decoding="async" />
        </a>
      </section>
    ) : null
  }
  return <CodeDrawings d={h.design} locale={locale} t={t} />
}

function CodeDrawings({ d, locale, t }: { d: NonNullable<House['design']>; locale: MeLocale; t: MeTexts }) {
  const [v, setV] = useState<Drawing>('plan')
  const model = stagesOf(d.style, d.levels)?.find((s) => s.stage === 'maquette')?.img
  const tabs: Drawing[] = model ? ['plan', 'walls', 'cut', 'maquette'] : ['plan', 'walls', 'cut']
  return (
    <section className="mx-draws" aria-labelledby="mx-draws-t">
      <p className="md-pi-k" id="mx-draws-t">
        <Ic3d name="blueprint" size={32} />
        {t.plansTitle}
      </p>
      <div className="mx-seg" role="tablist" aria-labelledby="mx-draws-t">
        {tabs.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={v === k} onClick={() => setV(k)}>
            {t.view[k]}
          </button>
        ))}
      </div>
      <div className="mx-plan-box">
        {v === 'maquette' && model ? (
          // eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths
          <img src={model.src} srcSet={model.srcSet} sizes="(max-width: 900px) 100vw, 440px" alt={`${d.name[locale]} — ${t.view.maquette}`} width={model.w} height={model.h} loading="lazy" decoding="async" />
        ) : v === 'cut' ? (
          <SectionCut design={d} locale={locale} variant="inline" className="mx-svg" />
        ) : (
          <>
            <FloorPlan key={v} design={d} variant="inline" showBearing={v === 'walls'} locale={locale} className="mx-svg" />
            <PlanLegend locale={locale} showBearing={v === 'walls'} className="mx-legend" />
          </>
        )}
      </div>
    </section>
  )
}

/** An amount: «69 000» left to right, then the currency with HT; a main amount adds «HT · بلا لوجستيك». */
function Money({ n, t, main = false, sign = '' }: { n: number; t: MeTexts; main?: boolean; sign?: string }) {
  return (
    <span className="mx-amt">
      <bdi dir="ltr">
        {sign}
        {money(n)}
      </bdi>{' '}
      <small>{main ? t.cur : t.dt}</small>
      {main && <em className="mx-tag">{t.exclTag}</em>}
    </span>
  )
}

/** `windowOnly`: the list stays out of sight, only the window of the house in the address opens (EcoHouse.tsx) */
export default function MaisonEco({ locale, rates, vat, facilite, windowOnly = false }: { locale: MeLocale; rates: EcoRates; vat: number; facilite: FaciliteSettings; windowOnly?: boolean }) {
  const t = TEXTS[locale]
  const ft = FACILITE_TEXTS[locale]
  const fr = locale === 'fr'
  const words = (n: number) => amountWords(n, locale)

  /* ---------- the list ---------- */
  const [F, setF] = useState<Filter>({ plot: '', type: '', q: '' })
  const [paint, setPaint] = useState(0)
  const listRef = useRef<HTMLElement>(null)
  const searched = useMemo(() => ALL.filter((h) => matches(h, F.q)), [F.q])
  const shown = useMemo(() => searched.filter((h) => ofType(h, F.type) && ofPlot(h, F.plot)), [searched, F.type, F.plot])

  const writeUrl = useCallback((f: Filter, open: { h: House; plan: PaymentPlan; pool: PoolChoice | null; fac: FaciliteChoice | null } | null) => {
    const u = new URL(window.location.href)
    for (const k of ['size', 'lv', 'style', 'terrain', 'type', 'q', 'd', 'plan', 'pool', 'fac', 'step', 'ref']) u.searchParams.delete(k)
    if (f.plot) u.searchParams.set('terrain', f.plot)
    if (f.type) u.searchParams.set('type', f.type)
    if (f.q.trim()) u.searchParams.set('q', f.q.trim())
    if (open) {
      u.searchParams.set('d', open.h.id)
      if (open.plan.id !== defaultPlan().id) u.searchParams.set('plan', open.plan.id)
      if (open.fac) u.searchParams.set('fac', faciliteToParam(open.fac))
      // a house shown with its pool: «0» keeps it removed when the link is opened again
      if (open.pool) u.searchParams.set('pool', poolToParam(open.pool))
      else if (open.h.pool) u.searchParams.set('pool', '0')
    }
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
  }, [])

  /* ---------- the popup ---------- */
  const [cur, setCur] = useState<{ h: House; n: number; at: 'top' | 'price' } | null>(null)
  const [plan, setPlan] = useState<PaymentPlan>(defaultPlan())
  const [pool, setPool] = useState<PoolChoice | null>(null)
  // «بالتقسيط» (Saif 22/12/2026): null = the ordinary payment, by progress of the works
  const [fac, setFac] = useState<FaciliteChoice | null>(null)
  const [hidden, setHidden] = useState(true)
  const [isOpen, setIsOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [sent, setSent] = useState<Sent | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<'' | 'human' | 'generic'>('')
  const [errs, setErrs] = useState<{ name?: boolean; phone?: boolean }>({})
  const [contact, setContact] = useState({ name: '', phone: '' })
  // what he chose in the catalogue for this house, priced on its m² (16/12/2026), read from his browser's basket
  const [picks, setPicks] = useState<MaisonPicks | null>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const infoRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const priceRef = useRef<HTMLDivElement>(null)
  const fromRef = useRef<Element | null>(null)
  const closeT = useRef(0)
  const live = useRef({ F, shown, cur, at, hidden, plan, pool, fac })
  live.current = { F, shown, cur, at, hidden, plan, pool, fac }
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const update = (patch: Partial<Filter>) => {
    const next = { ...F, ...patch }
    setF(next)
    setPaint((n) => n + 1)
    writeUrl(next, null)
  }
  // typing: the cards follow each letter without replaying their entrance (no new paint)
  const search = (q: string) => {
    const next = { ...F, q: q.slice(0, 60) }
    setF(next)
    writeUrl(next, null)
  }

  const slides = useMemo(() => (cur ? slidesOf(cur.h) : []), [cur])
  const now: Slide | undefined = slides[at]
  const dir = () => (trackRef.current && getComputedStyle(trackRef.current).direction === 'rtl' ? -1 : 1)
  const go = useCallback((n: number, smooth = true) => {
    const track = trackRef.current
    if (!track || !track.children.length) return
    n = Math.max(0, Math.min(track.children.length - 1, n))
    track.scrollTo({ left: dir() * n * track.clientWidth, behavior: smooth && !reduce() ? 'smooth' : 'auto' })
    setAt(n)
  }, [])

  // withPool: the pool of the link (null = removed); left out, the house opens with the pool of its pictures (or none)
  const open = useCallback((id: string, opener: Element | null = null, where: 'top' | 'price' = 'top', withPool?: PoolChoice | null) => {
    const h = houseById(id)
    if (!h) return
    window.clearTimeout(closeT.current)
    fromRef.current = opener ?? document.activeElement
    setPool(withPool !== undefined ? withPool : poolOfHouse(h))
    setCur((c) => ({ h, n: (c?.n ?? 0) + 1, at: where }))
    setFailed('')
    setErrs({})
    setHidden(false)
    document.documentElement.classList.add('md-lock')
    requestAnimationFrame(() => requestAnimationFrame(() => setIsOpen(true)))
  }, [])

  const close = useCallback(() => {
    if (live.current.hidden) return
    setIsOpen(false)
    writeUrl(live.current.F, null)
    window.clearTimeout(closeT.current)
    closeT.current = window.setTimeout(() => {
      setHidden(true)
      if (panelRef.current) panelRef.current.style.translate = ''
      document.documentElement.classList.remove('md-lock')
      const c = live.current.cur
      const back = fromRef.current && document.contains(fromRef.current) ? fromRef.current : c ? document.querySelector(`.md-grid [data-d="${c.h.id}"]`) : null
      ;(back as HTMLElement | null)?.focus?.({ preventScroll: true })
    }, reduce() ? 0 : 380)
  }, [writeUrl])

  // a new house: back to the top (or to its price), first picture, address follows
  useLayoutEffect(() => {
    if (!cur) return
    if (infoRef.current) infoRef.current.scrollTop = 0
    if (bodyRef.current) bodyRef.current.scrollTop = 0
    go(0, false)
    panelRef.current?.focus({ preventScroll: true })
    if (cur.at === 'price') requestAnimationFrame(() => priceRef.current?.scrollIntoView({ block: 'start' }))
  }, [cur, go])
  useEffect(() => {
    if (cur && !hidden) writeUrl(live.current.F, { h: cur.h, plan, pool, fac })
  }, [cur, plan, pool, fac, hidden, writeUrl])

  // the chosen picture stays visible in the row of small pictures
  useEffect(() => {
    const tabs = tabsRef.current
    const el = tabs?.querySelectorAll('[role="tab"]')[at] as HTMLElement | undefined
    if (!tabs || !el) return
    const a = el.getBoundingClientRect()
    const b = tabs.getBoundingClientRect()
    if (a.left < b.left) tabs.scrollBy({ left: a.left - b.left - 12, behavior: reduce() ? 'auto' : 'smooth' })
    else if (a.right > b.right) tabs.scrollBy({ left: a.right - b.right + 12, behavior: reduce() ? 'auto' : 'smooth' })
  }, [at, cur])

  // swiping the big pictures
  useEffect(() => {
    const track = trackRef.current
    if (!track || hidden) return
    let timer = 0
    const onScroll = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const n = Math.round(Math.abs(track.scrollLeft) / Math.max(1, track.clientWidth))
        if (n !== live.current.at && n < track.children.length) setAt(n)
      }, 80)
    }
    track.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(timer)
      track.removeEventListener('scroll', onScroll)
    }
  }, [hidden, cur])

  // keys: Escape closes, arrows change the picture, Tab stays inside the popup
  useEffect(() => {
    if (hidden) return
    const onKey = (e: KeyboardEvent) => {
      const panel = panelRef.current
      if (!panel) return
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      const target = e.target as Element | null
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !target?.closest('input, select, textarea')) {
        e.preventDefault()
        const rtl = getComputedStyle(panel).direction === 'rtl'
        go(live.current.at + ((e.key === 'ArrowLeft') === rtl ? 1 : -1))
        return
      }
      if (e.key === 'Tab') {
        const f = [...panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, summary, [tabindex="0"]')].filter((x) => x.offsetParent !== null)
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hidden, close, go])

  // phone: drag the sheet down by its grip to close it
  const drag = useRef<{ y0: number | null; dy: number }>({ y0: null, dy: 0 })
  const gripDown = (e: React.PointerEvent<HTMLDivElement>) => {
    drag.current = { y0: e.clientY, dy: 0 }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* a pointer that is already gone */
    }
    popRef.current?.classList.add('is-drag')
  }
  const gripMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d.y0 === null) return
    d.dy = Math.max(0, e.clientY - d.y0)
    if (panelRef.current) panelRef.current.style.translate = `0 ${d.dy}px`
  }
  const gripUp = () => {
    const d = drag.current
    if (d.y0 === null) return
    d.y0 = null
    popRef.current?.classList.remove('is-drag')
    if (panelRef.current) panelRef.current.style.translate = ''
    if (d.dy > 110) close()
  }

  // a click on a card (or on the hero's pictures) opens the house in the popup; Ctrl/⌘ opens the link itself
  useEffect(() => {
    const main = listRef.current?.closest('main')
    if (!main) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('[data-d]') as HTMLElement | null
      if (!a?.dataset.d) return
      e.preventDefault()
      // the hero's instalment example (`data-fac`, Saif 22/12/2026): its own choice, straight to the calculation
      const example = faciliteFromParam(a.dataset.fac, facilite)
      if (example) setFac(example)
      open(a.dataset.d, a, example ? 'price' : 'top')
    }
    main.addEventListener('click', onClick)
    return () => main.removeEventListener('click', onClick)
  }, [open, facilite])

  // the address, once: the filters, the open house and its choices (old links: ?step=plan|send → its price)
  useEffect(() => {
    const p = new URL(window.location.href).searchParams
    const plot = p.get('terrain')
    const type = p.get('type')
    const next: Filter = { plot: isPlotId(plot) ? plot : '', type: isHouseType(type) ? type : '', q: (p.get('q') ?? '').slice(0, 60) }
    if (next.plot || next.type || next.q) setF(next)
    const kept = lastContact()
    if (kept) setContact(kept)
    const h = houseById(p.get('d'))
    if (h) {
      setPlan(planOf(p.get('plan')) ?? defaultPlan())
      setFac(faciliteFromParam(p.get('fac'), facilite))
      const raw = p.get('pool')
      const fromLink = poolFromParam(raw)
      const step = p.get('step')
      open(h.id, null, step === 'plan' || step === 'send' || step === 'done' || p.get('choix') === '1' ? 'price' : 'top', raw === '0' ? null : fromLink ? asShell(fromLink) : undefined)
    }
    return () => {
      window.clearTimeout(closeT.current)
      document.documentElement.classList.remove('md-lock')
    }
    // once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // his picks, each time a house opens (the catalogue sends him back here with ?choix=1)
  const openId = cur?.h.id ?? ''
  useEffect(() => {
    if (!openId) return
    let on = true
    maisonPicksAction(openId)
      .then((p) => on && setPicks(p))
      .catch(() => on && setPicks(null))
    return () => {
      on = false
    }
  }, [openId])

  /* ---------- the request ---------- */
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!cur || busy) return
    const name = contact.name.trim()
    const phone = phoneDigits(contact.phone)
    const bad = { name: name.length < 2, phone: phone.length !== 8 }
    setErrs(bad)
    if (bad.name || bad.phone) return
    setBusy(true)
    setFailed('')
    const form = new FormData(e.currentTarget)
    form.set('locale', locale)
    form.set('full_name', name)
    form.set('phone', phone)
    form.set('size', String(cur.h.size))
    form.set('d', cur.h.id)
    form.set('plan', plan.id)
    if (fac) form.set('fac', faciliteToParam(fac))
    if (pool) form.set('pool', poolToParam(pool))
    try {
      const answer = await sendMaisonEcoAction(form)
      if (answer.ok) {
        keepRequest({ ref: answer.ref, at: new Date().toISOString(), size: cur.h.size, design: cur.h.id, plan: plan.id, total: payOf(cur.h, pool, plan, rates).total, pool: pool ? poolToParam(pool) : undefined, name, phone })
        setSent({ id: cur.h.id, ref: answer.ref })
      } else if (answer.error === 'name' || answer.error === 'phone') {
        setErrs({ [answer.error]: true })
      } else {
        setFailed(answer.error === 'human' ? 'human' : 'generic')
      }
    } catch {
      setFailed('generic')
    }
    setBusy(false)
  }

  /* ---------- a card ---------- */
  // Saif 17/12/2026: its picture, its name, its m², its floors and rooms, its plot, its price and its delivery
  const card = (h: House, i: number) => {
    const ext = h.cover
    const price = shownPrice(h, rates)
    return (
      <li key={h.id} className="md-card is-new" style={{ '--k': Math.min(i, 12) } as CSSProperties}>
        <a className="md-open" href={`/${locale}/maison-eco?d=${h.id}`} data-d={h.id}>
          <span className="md-ph">
            {/* eslint-disable-next-line @next/next/no-img-element -- static WebP in three widths */}
            <img className="md-ph-a" src={ext.src} srcSet={ext.srcSet} sizes="(max-width: 640px) 46vw, (max-width: 1100px) 31vw, 290px" alt={h.name[locale]} width={ext.w} height={ext.h} loading={i < 8 ? 'eager' : 'lazy'} decoding="async" />
            <span className="md-m2">
              <bdi>{h.size}</bdi>
              <small>{t.m2}</small>
            </span>
          </span>
          <span className="md-body">
            <span className="md-by">
              <span className="md-av" aria-hidden="true">
                {t.mark}
              </span>
              <span>{h.look[locale]}</span>
              <em className="md-tag">{t.types[h.type]}</em>
            </span>
            <b>{h.name[locale]}</b>
            <span className="md-specs">
              <span>
                <bdi dir="ltr">{h.units > 1 ? `${h.units} × ${t.bedsShort(h.bedrooms / h.units)}` : t.bedsShort(h.bedrooms)}</bdi>
              </span>
              {(h.type === 'villa' || h.type === 'palais') && <span>{t.levels(h.levels)}</span>}
              <span>
                {t.plotWord} <Plot h={h} />
              </span>
              <span>{formatDays(h.days, locale, true)}</span>
            </span>
            <span className="mx-card-price">
              <Money n={price} t={t} />
              {h.pool && <em className="mx-card-pool">{t.withPool}</em>}
            </span>
            <span className="ds-words">{words(price)}</span>
          </span>
        </a>
      </li>
    )
  }

  /** «اختار شنوّة تحبّ في دارك»: remembers this house (plan, pool) and opens the catalogue (maison-eco/choisir). */
  const chooseHref = (h: House) => {
    const q = new URLSearchParams({ d: h.id, plan: plan.id })
    if (fac) q.set('fac', faciliteToParam(fac))
    if (pool) q.set('pool', poolToParam(pool))
    else if (h.pool) q.set('pool', '0')
    return `/${locale}/maison-eco/choisir?${q.toString()}`
  }

  /* ---------- the popup: the house ---------- */
  const info = (h: House) => {
    const i = shown.indexOf(h)
    const pay = payOf(h, pool, plan, rates)
    const rate = rateOf(h, rates)
    // whole dinars, and the two lines always add up to the house's cost
    const cost = houseCost(h, rates)
    const house = h.annex ? Math.round(h.size * rate) : cost
    const annex = cost - house
    // the instalments are counted on what he really pays, taxes included (the pool is its concrete structure: gros œuvre)
    const cash = Math.round(cashTtc(pay.total, 'ht', vat))
    const monthlyFrom = lowestMonthly(cash, facilite)
    const poolAmt = poolPart(pool)
    const done = sent?.id === h.id ? sent : null
    const myPicks = picks?.lines ?? []
    return (
      <>
        <p className="md-pi-by">
          <span className="md-av" aria-hidden="true">
            {t.mark}
          </span>
          <span>
            {t.design} <b>{t.by}</b> · {h.look[locale]}
          </span>
          <em className="md-tag">{t.badge}</em>
        </p>
        <h2 id="mx-pop-title">{h.name[locale]}</h2>
        <p className="md-pi-desc">{h.tagline[locale]}</p>
        <ul className="md-pi-specs">
          <li>
            <Ic3d name="blueprint" size={34} />
            <b>
              <bdi>{h.size}</bdi> {t.m2}
            </b>
            <small>{t.specM2}</small>
          </li>
          <li>
            <Ic3d name="pin" size={34} />
            <b>
              <Plot h={h} /> {fr ? 'm' : 'م'}
            </b>
            <small>{t.specPlot}</small>
          </li>
          <li>
            <Ic3d name="extension" size={34} />
            <b>{t.levels(h.levels)}</b>
            <small>{t.levelsSub(h.levels)}</small>
          </li>
          <li>
            <Ic3d name="door" size={34} />
            <b>{h.units > 1 ? <bdi dir="ltr">{`${h.units} × ${h.bedrooms / h.units}`}</bdi> : h.bedrooms}</b>
            <small>{h.units > 1 ? t.specUnits : t.specBeds}</small>
          </li>
          <li>
            <Ic3d name="bathtub" size={34} />
            <b>{h.bathrooms}</b>
            <small>{t.specBaths}</small>
          </li>
          <li>
            <Ic3d name="stopwatch" size={34} />
            {/* a word between the numbers, as everywhere on the site: «120 لـ180 يوم», never a dash range (Saif: never a flipped number) */}
            <b>{formatDays(h.days, locale, true)}</b>
            <small>{t.specDaysSub}</small>
          </li>
        </ul>
        {h.highlights.length > 0 && (
          <ul className="mx-hl">
            {h.highlights.map((x) => (
              <li key={x.fr}>
                <Glyph id="star" />
                {x[locale]}
              </li>
            ))}
          </ul>
        )}

        <Drawings key={h.id} h={h} locale={locale} t={t} />

        {h.design && (
          <div className="mx-facts">
            <DesignFacts design={h.design} locale={locale} open={['rooms']} />
          </div>
        )}

        <section className="mx-pool" aria-labelledby="mx-pool-t">
          <p className="md-pi-k" id="mx-pool-t">
            <Ic3d name="faucet" size={32} />
            {t.poolTitle}
          </p>
          <p className="mx-line">{t.poolLine}</p>
          <PoolOption
            locale={locale}
            value={pool}
            compact
            shell
            onChange={(p) => {
              setPool(p ? asShell(p) : null)
              go(extIndex(h))
            }}
          />
        </section>

        <div className="md-pi-cost mx-cost" ref={priceRef}>
          <p className="md-pi-k">
            <Ic3d name="calculator" size={32} />
            {t.priceTitle}
          </p>
          <div className="mx-row">
            <span>{t.houseRow(h.size, rateText(rate))}</span>
            <Money n={house} t={t} />
          </div>
          <span className="ds-words ds-words--dark">{words(house)}</span>
          {h.annex && (
            <>
              <div className="mx-row">
                <span>{t.annexRow(h.annex.name[locale], h.annex.m2, rateText(rate))}</span>
                <Money n={annex} t={t} />
              </div>
              <span className="ds-words ds-words--dark">{words(annex)}</span>
            </>
          )}
          {pool && (
            <>
              <div className="mx-row">
                <span>{t.poolRow}</span>
                <Money n={poolAmt} t={t} />
              </div>
              <span className="ds-words ds-words--dark">{words(poolAmt)}</span>
            </>
          )}

          <p className="mx-sub">{facilite.enabled ? ft.title : t.planTitle}</p>
          {facilite.enabled ? (
            // the two ways to pay (Saif 22/12/2026): by progress of the works, or by instalments like a bank
            <div className="mx-plans" role="radiogroup" aria-label={ft.title}>
              <button type="button" role="radio" aria-checked={!fac} className="mx-plan" onClick={() => setFac(null)}>
                <b>{ft.cash}</b>
                <span>{plan.name[locale]}</span>
              </button>
              <button type="button" role="radio" aria-checked={!!fac} className="mx-plan" id="mx-fac" onClick={() => setFac((c) => c ?? firstChoice(facilite))}>
                <b>{ft.name}</b>
                <span>{ft.nameLine(Math.min(...facilite.months), Math.max(...facilite.months))}</span>
                {monthlyFrom !== null && (
                  <em>
                    {ft.fromShort} <bdi dir="ltr">{money(monthlyFrom)}</bdi> {t.curTtc} {ft.perMonth}
                  </em>
                )}
                {monthlyFrom !== null && <small className="mx-plan-words">{words(monthlyFrom)}</small>}
              </button>
            </div>
          ) : PLANS.length > 1 ? (
            <div className="mx-plans" role="radiogroup" aria-label={t.planTitle}>
              {PLANS.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={plan.id === p.id} className="mx-plan" onClick={() => setPlan(p)}>
                  <span>{p.name[locale]}</span>
                  {p.badge && <em>{p.badge[locale]}</em>}
                </button>
              ))}
            </div>
          ) : (
            // one plan since 16/12/2026 (the cash −4 % is gone): said, not chosen
            <p className="mx-plan-one">{plan.name[locale]}</p>
          )}
          {fac ? (
            <FacilitePanel locale={locale} cash={cash} vat={vat} settings={facilite} value={fac} onChange={setFac} tone="dark" />
          ) : (
            <>
              <div className="mx-row">
                <span>{t.advanceRow(pctOf(plan))}</span>
                <Money n={pay.upfront} t={t} />
              </div>
              <span className="ds-words ds-words--dark">{words(pay.upfront)}</span>
              <div className="mx-row">
                <span>{t.restRow(100 - pctOf(plan))}</span>
                <Money n={pay.rest} t={t} />
              </div>
              <span className="ds-words ds-words--dark">{words(pay.rest)}</span>
              <div className="mx-row mx-total">
                <span>{t.payTotal}</span>
                <Money n={pay.total} t={t} main />
              </div>
              <span className="ds-words ds-words--dark">{words(pay.total)}</span>
              <FullCashNote locale={locale} price={cash} settings={facilite} tone="dark" />
            </>
          )}
          <p className="md-pi-fine">
            <bdi dir="ltr">{rateText(rate)}</bdi> {t.perM2} · {fac ? ft.ecoTax : t.taxNote}
          </p>
        </div>

        <section className="mx-choose" id="mx-choose" aria-labelledby="mx-choose-t">
          <p className="md-pi-k" id="mx-choose-t">
            <Ic3d name="palette" size={32} />
            {myPicks.length ? t.picksTitle : t.chooseTitle}
          </p>
          {myPicks.length ? (
            <>
              <ul className="mx-picks">
                {myPicks.map((l) => (
                  <li key={l.ref}>
                    <span>
                      <b>{l.name}</b>
                      <small>
                        {l.company}
                        {l.mode !== 'fixed' && (
                          <>
                            {' · '}
                            <bdi dir="ltr">{formatQuantity(l.quantity)}</bdi> {t.pickUnit[l.mode]}
                          </>
                        )}
                      </small>
                    </span>
                    <span className="mx-pick-amt">
                      <Money n={l.amount} t={t} />
                      <span className="ds-words">{words(l.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mx-row mx-picks-sum">
                <span>{t.picksTotal}</span>
                <Money n={picks?.total ?? 0} t={t} />
              </div>
              <span className="ds-words">{words(picks?.total ?? 0)}</span>
              <a className="md-btn mx-choose-more" href={chooseHref(h)}>
                {t.picksMore}
              </a>
            </>
          ) : (
            <>
              <p className="mx-line">{t.chooseLine(h.size)}</p>
              <a className="md-btn md-btn--y mx-choose-go" href={chooseHref(h)}>
                {t.finishGo}
                <svg className="i b6-flip" aria-hidden="true">
                  <use href={iconHref('arrow')} />
                </svg>
              </a>
            </>
          )}
          <p className="mx-fine">{t.picksNote}</p>
        </section>

        {done ? (
          <div className="mx-done" role="status">
            <Ic3d name="key-gold" size={56} />
            <b>{t.doneTitle}</b>
            <p>{t.doneLine}</p>
            <p className="mx-ref">
              {t.ref}: <bdi dir="ltr">{done.ref}</bdi>
            </p>
            <small>{t.keepRef}</small>
          </div>
        ) : (
          <form className="mx-send" onSubmit={submit} noValidate>
            <p className="md-pi-k">
              <Ic3d name="phone" size={32} />
              {t.sendTitle}
            </p>
            <p className="mx-line">{t.sendLine}</p>
            <label className="mx-field">
              <span>{t.name}</span>
              <input name="full_name" autoComplete="name" placeholder={t.namePh} value={contact.name} onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))} aria-invalid={errs.name || undefined} aria-describedby={errs.name ? 'mx-name-err' : undefined} />
              {errs.name && (
                <em className="mx-err" id="mx-name-err">
                  {t.nameErr}
                </em>
              )}
            </label>
            <label className="mx-field">
              <span>{t.phone}</span>
              <input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder={t.phonePh} value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} aria-invalid={errs.phone || undefined} aria-describedby={errs.phone ? 'mx-phone-err' : undefined} />
              {errs.phone && (
                <em className="mx-err" id="mx-phone-err">
                  {t.phoneErr}
                </em>
              )}
            </label>
            <input name="company_url" tabIndex={-1} autoComplete="off" aria-hidden className="mx-hp" />
            <Turnstile />
            {failed && (
              <p className="mx-err" role="alert">
                {failed === 'human' ? t.sendHumanErr : t.sendErr}
              </p>
            )}
            <button className="md-btn md-btn--y mx-go" type="submit" disabled={busy}>
              {busy ? t.sending : t.submit}
            </button>
            <small className="mx-fine">{t.privacy}</small>
          </form>
        )}

        <div className="md-pi-more">
          <button type="button" disabled={i <= 0} onClick={() => i > 0 && open(shown[i - 1].id)}>
            <Glyph id="arrow" />
            {t.prevHouse}
          </button>
          <span>{i >= 0 && <bdi>{`${i + 1} / ${shown.length}`}</bdi>}</span>
          <button type="button" disabled={i < 0 || i >= shown.length - 1} onClick={() => i >= 0 && i < shown.length - 1 && open(shown[i + 1].id)}>
            {t.nextHouse}
            <Glyph id="arrow" />
          </button>
        </div>
      </>
    )
  }


  return (
    <>
      <section className="md-list" id="md-list" aria-labelledby="md-list-t" ref={listRef} hidden={windowOnly}>
        <div className="container">
          <div className="md-bar">
            <label className="mx-search" role="search">
              <Glyph id="search" />
              <span className="sr-only">{t.searchLabel}</span>
              <input id="mx-q" type="search" value={F.q} placeholder={t.searchHint} autoComplete="off" enterKeyHint="search" maxLength={60} onChange={(e) => search(e.target.value)} />
            </label>
            <h2 id="md-list-t">
              {t.listTitle}{' '}
              <span className="md-count" aria-live="polite">
                {shown.length}
              </span>
            </h2>
            {/* Saif 17/12/2026: «قدّاش قياس أرضك؟», then the kind of house */}
            <div className="mx-filter">
              <p className="mx-filter-t" id="mx-plot-t">
                <Ic3d name="pin" size={28} />
                {t.plotLabel}
              </p>
              <div className="md-chips" role="group" aria-labelledby="mx-plot-t">
                {(['', ...PLOTS.map((p) => p.id)] as Filter['plot'][]).map((x) => {
                  const n = searched.filter((h) => ofType(h, F.type) && ofPlot(h, x)).length
                  return (
                    <button key={x || 'all'} className="md-chip tap" type="button" aria-pressed={F.plot === x} disabled={!n && !!x} onClick={() => update({ plot: x })}>
                      {x ? t.plots[x] : t.plotAll}
                      <small>{n}</small>
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="mx-filter">
              <p className="mx-filter-t" id="mx-type-t">
                <Ic3d name="house" size={28} />
                {t.typeLabel}
              </p>
              <div className="md-chips" role="group" aria-labelledby="mx-type-t">
                {(['', ...HOUSE_TYPES] as Filter['type'][]).map((x) => {
                  const n = searched.filter((h) => ofPlot(h, F.plot) && ofType(h, x)).length
                  return (
                    <button key={x || 'all'} className="md-chip tap" type="button" aria-pressed={F.type === x} disabled={!n && !!x} onClick={() => update({ type: x })}>
                      {x ? t.types[x] : t.typeAll}
                      <small>{n}</small>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <ul key={paint} id="mx-list" className="md-grid">
            {shown.map(card)}
          </ul>

          <div className="md-empty" hidden={shown.length > 0}>
            <Ic3d name="magnifier" size={64} />
            <b>{t.noMatch}</b>
            <p>{t.noMatchLine}</p>
            <button className="md-btn md-btn--line" type="button" onClick={() => update({ plot: '', type: '', q: '' })}>
              {t.showAll}
            </button>
          </div>
        </div>
      </section>

      {/* the house in a popup (as /modeles) */}
      <div className={`md-pop mx-pop${isOpen ? ' is-open' : ''}`} ref={popRef} hidden={hidden}>
        <div className="md-pop-scrim" onClick={close}></div>
        <div className="md-pop-panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="mx-pop-title" tabIndex={-1}>
          <div className="md-pop-grip" aria-hidden="true" onPointerDown={gripDown} onPointerMove={gripMove} onPointerUp={gripUp} onPointerCancel={gripUp}></div>
          <button className="md-pop-x" type="button" aria-label={t.close} onClick={close}>
            <Glyph id="close" />
          </button>
          <div className="md-pop-body" ref={bodyRef}>
            <div className="md-pop-gal">
              <ul className="md-pop-track" ref={trackRef} aria-label={t.gallery}>
                {cur &&
                  slides.map((s, n) => (
                    <li key={`${cur.n}-${s.v}`} role="group" aria-roledescription={fr ? 'image' : 'تصويرة'} aria-label={`${t.view[s.v]} (${n + 1} / ${slides.length})`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- loads only when the popup opens */}
                      <img key={s.img.src} src={s.img.src} srcSet={s.img.srcSet} sizes="(max-width: 900px) 100vw, 680px" alt={`${cur.h.name[locale]} — ${t.view[s.v]}`} width={s.img.w} height={s.img.h} decoding="async" loading={n ? 'lazy' : undefined} />
                    </li>
                  ))}
              </ul>
              <button className="md-pop-nav md-pop-nav--prev" type="button" aria-label={t.prev} disabled={at <= 0} onClick={() => go(at - 1)}>
                <Glyph id="arrow" />
              </button>
              <button className="md-pop-nav md-pop-nav--next" type="button" aria-label={t.next} disabled={at >= slides.length - 1} onClick={() => go(at + 1)}>
                <Glyph id="arrow" />
              </button>
              <div className="mx-bar">
                {cur && now && (
                  <p className="mx-now" aria-live="polite">
                    <i className="mx-tab-n">{at + 1}</i>
                    <b>{t.view[now.v]}</b>
                    {now.stage === cur.h.delivered && <em className="mx-here">{t.deliveredHere}</em>}
                    <span className="mx-now-l">{now.stage ? t.stageCap[now.stage] : now.out ? t.afterFinish : t.ideas}</span>
                  </p>
                )}
                <div className="mx-rail" ref={tabsRef} role="tablist" aria-label={t.views}>
                  {cur &&
                    [true, false].map((building) => {
                      const group = slides.map((s, n) => ({ s, n })).filter(({ s }) => !!s.stage === building)
                      return group.length ? (
                        <div key={`${cur.n}-${building}`} className="mx-grp" role="presentation">
                          <span className="mx-grp-t" aria-hidden="true">
                            {building ? t.groupBuild : t.groupFinal}
                          </span>
                          <span className="mx-grp-row" role="presentation">
                            {group.map(({ s, n }) => (
                              <button key={s.v} className="mx-thumb" type="button" role="tab" aria-selected={n === at} aria-label={`${n + 1}. ${t.view[s.v]}`} onClick={() => go(n)}>
                                {/* eslint-disable-next-line @next/next/no-img-element -- a small picture */}
                                <img src={s.img.srcSet.split(' ')[0]} alt="" width={480} height={270} loading="lazy" decoding="async" />
                                <i className="mx-tab-n">{n + 1}</i>
                              </button>
                            ))}
                          </span>
                        </div>
                      ) : null
                    })}
                </div>
              </div>
            </div>
            <div className="md-pop-info" ref={infoRef}>
              {cur && info(cur.h)}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
