'use client'

// «المنزل الاقتصادي السريع» / «Maison Éco Rapide»: the whole experience on ONE page (agent 1, 13/12/2026).
// hero → size → designs (+ full-screen design sheet) → payment → send → done.
// The choice lives in the address (?size=&d=&plan=&step=): a link opens the same choice, and the phone's back
// button walks the steps back. Native history.pushState (synced with Next's router), so no server round trip.
// Mock for now: the request is kept on this phone only (./memory.ts), nothing is written to the database.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { iconHref } from '@/components/ds/sprite-url'
import { HERO, exteriorOf } from '@/lib/maison-eco/images'
import { STYLE_IDS } from '@/lib/maison-eco/types'
import {
  PLANS,
  PRICE_PER_M2,
  SIZES,
  bedsOf,
  daysFrom,
  defaultPlan,
  designById,
  designsOf,
  money,
  planOf,
  priceFrom,
  priceOf,
  scheduleOf,
  sizeOf,
  type Design,
  type PaymentPlan,
  type Schedule,
  type Size,
} from './data'
import DesignSheet from './DesignSheet'
import { keepRequest, lastContact } from './memory'
import Photo from './Photo'
import { TEXTS, type MeLocale, type MeTexts } from './texts'
import './maison-eco.css'

type Step = 'hero' | 'size' | 'designs' | 'plan' | 'send' | 'done'
const ORDER: Step[] = ['hero', 'size', 'designs', 'plan', 'send', 'done']
const KEYS = ['size', 'd', 'plan', 'step', 'ref'] as const
type Patch = Partial<Record<(typeof KEYS)[number], string | null>>

type View = {
  step: Step
  size?: Size
  design?: Design
  plan?: PaymentPlan
  sheet: boolean
  ref: string | null
}

/** The address → what to show. Wrong or partial addresses fall back to the nearest step that makes sense. */
function resolve(q: URLSearchParams): View {
  const size0 = sizeOf(q.get('size'))
  const found = designById(q.get('d'))
  const design = found && (!size0 || found.size === size0) ? found : undefined
  const size = size0 ?? design?.size
  const plan = planOf(q.get('plan'))
  const asked = q.get('step') as Step | null
  let step: Step = asked && ORDER.includes(asked) ? asked : design && plan ? 'plan' : size ? 'designs' : 'hero'
  if (step === 'designs' && !size) step = 'size'
  if ((step === 'plan' || step === 'send') && !design) step = size ? 'designs' : 'size'
  if (step === 'done' && !q.get('ref')) step = design ? 'send' : 'hero'
  return { step, size, design, plan, sheet: step === 'designs' && !!design, ref: q.get('ref') }
}

/** Where «back» goes when there is no page of ours before (the link was opened directly). */
function parentOf(v: View): Patch {
  if (v.sheet) return { d: null }
  switch (v.step) {
    case 'size':
      return { step: null }
    case 'designs':
      return { size: null, step: 'size' }
    case 'plan':
      return { plan: null, step: null }
    case 'send':
      return { step: 'plan' }
    default:
      return { size: null, d: null, plan: null, step: null, ref: null }
  }
}

function newRef(): string {
  const now = new Date()
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  return `ME-${yymm}-${[...bytes].map((b) => abc[b % abc.length]).join('')}`
}

/** Tunisian mobile/landline: 8 digits (an optional +216 / 00216 in front is dropped). */
function phoneOf(raw: string): string | null {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('00216')) d = d.slice(5)
  else if (d.length === 11 && d.startsWith('216')) d = d.slice(3)
  return /^[2-9]\d{7}$/.test(d) ? d : null
}

const toneOf = (d: Design) => Math.max(0, STYLE_IDS.indexOf(d.style))

export default function MaisonEco({ locale, initial }: { locale: MeLocale; initial: string }) {
  const t = TEXTS[locale]
  const [qs, setQs] = useState(initial)
  const view = useMemo(() => resolve(new URLSearchParams(qs)), [qs])

  // Back / forward of the browser (and the phone's back gesture)
  useEffect(() => {
    const on = () => setQs(window.location.search.replace(/^\?/, ''))
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])

  const go = useCallback((patch: Patch, how: 'push' | 'replace' = 'push') => {
    const now = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === '') now.delete(k)
      else now.set(k, v)
    }
    const next = new URLSearchParams()
    for (const k of KEYS) {
      const v = now.get(k)
      if (v) next.set(k, v)
    }
    const s = next.toString()
    const url = `${window.location.pathname}${s ? `?${s}` : ''}`
    // `me` marks the entries we pushed: «back» may then use the browser's history without leaving the page
    if (how === 'push') window.history.pushState({ me: 1 }, '', url)
    else window.history.replaceState({ me: window.history.state?.me ? 1 : 0 }, '', url)
    setQs(s)
  }, [])

  const back = useCallback(() => {
    if (window.history.state?.me) window.history.back()
    else go(parentOf(view), 'replace')
  }, [go, view])

  // Direction of the move (the new screen slides in from the side we are going to)
  const idx = ORDER.indexOf(view.step)
  const last = useRef(idx)
  const dir = idx >= last.current ? 'fwd' : 'back'
  useEffect(() => {
    if (last.current !== idx) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    last.current = idx
  }, [idx])

  const otherLocale = locale === 'ar' ? 'fr' : 'ar'
  const otherHref = `/${otherLocale}/maison-eco${qs ? `?${qs}` : ''}`

  return (
    <div className="me-root" data-step={view.step} data-sheet={view.sheet ? '' : undefined}>
      <TopBar t={t} view={view} otherHref={otherHref} onBack={back} onHome={() => go({ size: null, d: null, plan: null, step: null, ref: null })} onStep={(s) => jump(s)} />

      <main key={view.step} className="me-step" data-dir={dir}>
        {view.step === 'hero' && <Hero t={t} go={go} />}
        {view.step === 'size' && <SizeStep t={t} go={go} current={view.size} />}
        {view.step === 'designs' && view.size && <DesignsStep t={t} locale={locale} size={view.size} go={go} />}
        {view.step === 'plan' && view.design && <PayStep t={t} locale={locale} design={view.design} plan={view.plan ?? defaultPlan()} go={go} />}
        {view.step === 'send' && view.design && <SendStep t={t} locale={locale} design={view.design} plan={view.plan ?? defaultPlan()} go={go} />}
        {view.step === 'done' && <DoneStep t={t} locale={locale} refCode={view.ref ?? ''} design={view.design} go={go} />}
      </main>

      <BottomBar t={t} locale={locale} view={view} go={go} />

      {view.sheet && view.design && (
        <DesignSheet
          key={view.design.id}
          design={view.design}
          locale={locale}
          t={t}
          onClose={back}
          onChoose={() => go({ step: 'plan' })}
        />
      )}
    </div>
  )

  function jump(s: Step) {
    if (ORDER.indexOf(s) >= idx) return
    if (s === 'size') go({ step: 'size', d: null })
    else if (s === 'designs') go({ d: null, step: null, plan: null })
    else if (s === 'plan') go({ step: 'plan' })
  }
}

/* ───────────────────────── top bar ───────────────────────── */

const FLOW: Exclude<Step, 'hero' | 'done'>[] = ['size', 'designs', 'plan', 'send']

function TopBar({
  t,
  view,
  otherHref,
  onBack,
  onHome,
  onStep,
}: {
  t: MeTexts
  view: View
  otherHref: string
  onBack: () => void
  onHome: () => void
  onStep: (s: Step) => void
}) {
  const at = FLOW.indexOf(view.step as (typeof FLOW)[number])
  return (
    <header className="me-top" data-over={view.step === 'hero' ? '' : undefined}>
      <div className="me-top-in">
        {view.step !== 'hero' ? (
          <button type="button" className="me-back" onClick={onBack} aria-label={t.back}>
            <span aria-hidden className="me-arrow" />
            <span className="me-back-txt">{t.back}</span>
          </button>
        ) : (
          <span className="me-top-spacer" />
        )}
        <button type="button" className="me-brand" onClick={onHome}>
          <svg className="me-brand-mark" aria-hidden="true">
            <use href={iconHref('logo')} />
          </svg>
          <span className="me-brand-txt">
            <b>{t.brand}</b>
            <small>{t.by}</small>
          </span>
        </button>
        <a className="me-lang" href={otherHref} hrefLang={t.otherLang === 'Français' ? 'fr' : 'ar'} aria-label={t.otherLang}>
          <span className="me-lang-long">{t.otherLang}</span>
          <span className="me-lang-short" aria-hidden>
            {t.otherLangShort}
          </span>
        </a>
      </div>
      {at >= 0 && (
        <ol className="me-progress" aria-label={t.stepOf(at + 1, FLOW.length)}>
          {FLOW.map((s, i) => (
            <li key={s} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
              <button type="button" disabled={i >= at} onClick={() => onStep(s)}>
                <span className="me-progress-n">{i + 1}</span>
                <span className="me-progress-l">{t.steps[s]}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </header>
  )
}

/* ───────────────────────── 0. hero ───────────────────────── */

function Hero({ t, go }: { t: MeTexts; go: (p: Patch, how?: 'push' | 'replace') => void }) {
  const fastest = Math.min(...SIZES.map(daysFrom))
  return (
    <section className="me-hero">
      <Photo img={HERO} alt="" sizes="100vw" eager className="me-hero-img" tone={3} />
      <div className="me-hero-shade" aria-hidden />
      <div className="me-hero-in">
        <p className="me-kicker">{t.heroKicker}</p>
        <h1 className="me-hero-title">{t.heroTitle}</h1>
        <p className="me-hero-sub">{t.heroSub}</p>
        <div className="me-hero-figs">
          <div className="me-fig">
            <small>{t.from}</small>
            <b>{money(priceFrom(SIZES[0]))}</b>
            <span>{t.dt}</span>
          </div>
          <div className="me-fig">
            <b>{PRICE_PER_M2}</b>
            <span>{t.perM2}</span>
          </div>
          <div className="me-fig me-fig-gold">
            <b>{t.readyIn(fastest)}</b>
          </div>
        </div>
        <button type="button" className="me-cta me-cta-xl" onClick={() => go({ step: 'size' })}>
          {t.heroCta}
          <span aria-hidden className="me-arrow" />
        </button>
        <div className="me-hero-quick">
          <span>{t.heroQuick}</span>
          <div className="me-hero-sizes">
            {SIZES.map((s) => (
              <button key={s} type="button" onClick={() => go({ size: String(s), step: null })}>
                {s}
                <small>m²</small>
              </button>
            ))}
          </div>
        </div>
        <ul className="me-hero-facts">
          {t.facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────────────────── 1. size ───────────────────────── */

function SizeStep({ t, go, current }: { t: MeTexts; go: (p: Patch) => void; current?: Size }) {
  const [hover, setHover] = useState<Size | undefined>(current)
  const pick = (s: Size) => go({ size: String(s), d: null, plan: null, step: null })
  return (
    <section className="me-wrap">
      <Head eyebrow={t.stepOf(1, 4)} title={t.sizeTitle} sub={t.sizeSub} />
      <div className="me-scale" aria-label={t.sizeScale}>
        {SIZES.map((s) => (
          <button
            key={s}
            type="button"
            className="me-scale-b"
            data-on={hover === s ? '' : undefined}
            style={{ '--s': Math.sqrt(s / 250) } as React.CSSProperties}
            onMouseEnter={() => setHover(s)}
            onFocus={() => setHover(s)}
            onClick={() => pick(s)}
          >
            <i aria-hidden />
            <span>{s}</span>
          </button>
        ))}
      </div>
      <div className="me-sizes">
        {SIZES.map((s, i) => (
          <button
            key={s}
            type="button"
            className="me-size"
            data-pop={s === 100 ? '' : undefined}
            data-on={hover === s ? '' : undefined}
            style={{ '--i': i } as React.CSSProperties}
            onMouseEnter={() => setHover(s)}
            onFocus={() => setHover(s)}
            onClick={() => pick(s)}
          >
            <span className="me-size-top">
              <span className="me-size-m2">
                <b>{s}</b>
                <small>{t.m2}</small>
              </span>
              <span className="me-size-block" aria-hidden style={{ '--s': Math.sqrt(s / 250) } as React.CSSProperties} />
            </span>
            <span className="me-size-hint">{t.sizeHint[s]}</span>
            <span className="me-size-meta">
              <span>{t.bedroomsShort(bedsOf(s))}</span>
              <span>{t.days(daysFrom(s))}</span>
            </span>
            <span className="me-size-price">
              <small>{t.from}</small> <b>{money(priceFrom(s))}</b> <small>{t.dt}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

/* ───────────────────────── 2. designs ───────────────────────── */

function DesignsStep({ t, locale, size, go }: { t: MeTexts; locale: MeLocale; size: Size; go: (p: Patch) => void }) {
  const all = useMemo(() => designsOf(size), [size])
  const [levels, setLevels] = useState<0 | 1 | 2>(0)
  const [beds, setBeds] = useState(0)
  const bedOptions = useMemo(() => [...new Set(all.map((d) => d.bedrooms))].sort((a, b) => a - b), [all])
  const hasLevels = all.some((d) => d.levels === 1) && all.some((d) => d.levels === 2)
  const shown = all.filter((d) => (!levels || d.levels === levels) && (!beds || d.bedrooms === beds))

  return (
    <section className="me-wrap">
      <Head eyebrow={t.stepOf(2, 4)} title={t.designsTitle(all.length, size)} sub={t.designsSub} />
      {(hasLevels || bedOptions.length > 1) && (
        <div className="me-filters" role="toolbar">
          <Chip on={!levels && !beds} onClick={() => (setLevels(0), setBeds(0))}>
            {t.filterAll}
          </Chip>
          {hasLevels && (
            <>
              <Chip on={levels === 1} onClick={() => setLevels(levels === 1 ? 0 : 1)}>
                {t.filterFlat}
              </Chip>
              <Chip on={levels === 2} onClick={() => setLevels(levels === 2 ? 0 : 2)}>
                {t.filterUp}
              </Chip>
            </>
          )}
          {bedOptions.length > 1 && <span className="me-filters-sep" aria-hidden />}
          {bedOptions.length > 1 &&
            bedOptions.map((n) => (
              <Chip key={n} on={beds === n} onClick={() => setBeds(beds === n ? 0 : n)}>
                {t.filterBeds(n)}
              </Chip>
            ))}
        </div>
      )}
      {shown.length === 0 ? (
        <div className="me-empty">
          <p>{t.noMatch}</p>
          <button type="button" className="me-ghost" onClick={() => (setLevels(0), setBeds(0))}>
            {t.showAll}
          </button>
        </div>
      ) : (
        <div className="me-grid">
          {shown.map((d, i) => (
            <button
              key={d.id}
              type="button"
              className="me-card"
              style={{ '--i': i } as React.CSSProperties}
              onClick={() => go({ d: d.id })}
              aria-label={`${d.name[locale]} — ${t.seeHouse}`}
            >
              <span className="me-card-media">
                <Photo
                  img={exteriorOf(d.style)}
                  alt={d.name[locale]}
                  sizes="(min-width: 1100px) 290px, (min-width: 720px) 33vw, 50vw"
                  eager={i < 4}
                  label={d.name[locale]}
                  tone={toneOf(d)}
                />
                <span className="me-chip me-chip-on-img">{t.styles[d.style]}</span>
                <span className="me-card-days">{t.days(d.buildDays)}</span>
              </span>
              <span className="me-card-body">
                <b className="me-card-name">{d.name[locale]}</b>
                <span className="me-card-meta">
                  {t.bedroomsShort(d.bedrooms)} · {t.levels(d.levels)}
                </span>
                <span className="me-card-price">
                  {money(priceOf(d))} <small>{t.dt}</small>
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

/* ───────────────────────── 3. payment ───────────────────────── */

function PayStep({
  t,
  locale,
  design,
  plan,
  go,
}: {
  t: MeTexts
  locale: MeLocale
  design: Design
  plan: PaymentPlan
  go: (p: Patch, how?: 'push' | 'replace') => void
}) {
  const price = priceOf(design)
  const s = scheduleOf(price, plan)
  return (
    <section className="me-wrap">
      <Head eyebrow={t.stepOf(3, 4)} title={t.planTitle} sub={t.planSub} />
      <div className="me-pay">
        <div className="me-plans" role="radiogroup" aria-label={t.planTitle}>
          {PLANS.map((p, i) => {
            const ps = scheduleOf(price, p)
            const on = p.id === plan.id
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                className="me-plan"
                data-on={on ? '' : undefined}
                style={{ '--i': i } as React.CSSProperties}
                onClick={() => go({ plan: p.id }, 'replace')}
              >
                {p.badge && <span className="me-badge">{p.badge[locale]}</span>}
                <span className="me-plan-name">{p.name[locale]}</span>
                {ps.months ? (
                  <span className="me-plan-fig">
                    <b>{money(ps.monthly)}</b>
                    <small>
                      {t.perMonth} × {ps.months}
                    </small>
                  </span>
                ) : (
                  <span className="me-plan-fig">
                    <b>{money(ps.total)}</b>
                    <small>{t.dt}</small>
                  </span>
                )}
                <span className="me-plan-sub">
                  {ps.months ? `${t.upfront}: ${money(ps.upfront)} ${t.dt}` : ps.discount ? t.saved(`${money(ps.discount)} ${t.dt}`) : t.oneShot}
                </span>
              </button>
            )
          })}
        </div>
        <ScheduleCard t={t} s={s} design={design} locale={locale} />
      </div>
    </section>
  )
}

function ScheduleCard({ t, s, design, locale }: { t: MeTexts; s: Schedule; design: Design; locale: MeLocale }) {
  // Keys at buildDays: shown on the months track (you live in it long before the last instalment)
  const keysAt = s.months ? Math.min(1, design.buildDays / 30 / s.months) : 0
  const ticks = Math.min(s.months, 36)
  return (
    <div className="me-sched" aria-live="polite">
      <p className="me-sched-house">
        {design.name[locale]} · {design.size} {t.m2}
      </p>
      <div className="me-sched-figs">
        <div>
          <small>{t.upfront}</small>
          <b>{money(s.upfront)}</b>
          <span>{t.dt}</span>
        </div>
        {s.months > 0 && (
          <div>
            <small>{t.monthly}</small>
            <b>{money(s.monthly)}</b>
            <span>
              {t.dt} × {t.monthsN(s.months)}
            </span>
          </div>
        )}
        <div className="me-sched-total">
          <small>{t.payTotal}</small>
          <b>{money(s.total)}</b>
          <span>{t.dt}</span>
        </div>
      </div>
      <div className="me-tl" aria-hidden>
        <div className="me-tl-up" style={{ flexGrow: Math.max(s.upfront, 1) }}>
          <span>{money(s.upfront)}</span>
        </div>
        {s.months > 0 && (
          <div className="me-tl-months" style={{ flexGrow: s.monthly * s.months }}>
            {Array.from({ length: ticks }, (_, i) => (
              <i key={`${s.months}-${i}`} style={{ '--k': i } as React.CSSProperties} />
            ))}
            <em className="me-tl-keys" style={{ '--at': keysAt } as React.CSSProperties}>
              {t.keys}
            </em>
          </div>
        )}
      </div>
      <div className="me-tl-legend">
        <span>{t.signing}</span>
        {s.months > 0 && <span>{t.monthN(s.months)}</span>}
      </div>
      {(s.discount > 0 || s.fee > 0) && (
        <p className="me-sched-note">
          {s.discount > 0 ? t.saved(`${money(s.discount)} ${t.dt}`) : t.feeNote(`${money(s.fee)} ${t.dt}`)}
        </p>
      )}
    </div>
  )
}

/* ───────────────────────── 4. send ───────────────────────── */

function SendStep({
  t,
  locale,
  design,
  plan,
  go,
}: {
  t: MeTexts
  locale: MeLocale
  design: Design
  plan: PaymentPlan
  go: (p: Patch, how?: 'push' | 'replace') => void
}) {
  const s = scheduleOf(priceOf(design), plan)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const nameOk = name.trim().length >= 2
  const tel = phoneOf(phone)

  // A visitor who already sent once from this phone gets his name + number back
  useEffect(() => {
    const last = lastContact()
    if (last?.name) setName(last.name)
    if (last?.phone) setPhone(last.phone)
  }, [])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!nameOk || !tel || busy) return
    setBusy(true)
    const ref = newRef()
    keepRequest({ ref, at: new Date().toISOString(), size: design.size, design: design.id, plan: plan.id, total: s.total, name: name.trim(), phone: tel })
    // a short beat so «sending» is felt (mock: nothing leaves the phone yet)
    window.setTimeout(() => go({ step: 'done', ref }), 650)
  }

  return (
    <section className="me-wrap me-send">
      <Head eyebrow={t.stepOf(4, 4)} title={t.sendTitle} sub={t.sendSub} />
      <div className="me-send-grid">
        <div className="me-recap">
          <div className="me-recap-media">
            <Photo img={exteriorOf(design.style)} alt={design.name[locale]} sizes="(min-width: 900px) 420px, 100vw" eager label={design.name[locale]} tone={toneOf(design)} />
          </div>
          <div className="me-recap-rows">
            <div className="me-recap-row">
              <small>{t.yourHouse}</small>
              <b>{design.name[locale]}</b>
              <span>
                {design.size} {t.m2} · {t.bedroomsShort(design.bedrooms)} · {t.levels(design.levels)}
              </span>
              <button type="button" className="me-link" onClick={() => go({ step: null, plan: null })}>
                {t.change}
              </button>
            </div>
            <div className="me-recap-row">
              <small>{t.yourPlan}</small>
              <b>{plan.name[locale]}</b>
              <span>
                {s.months ? `${money(s.upfront)} ${t.dt} ${t.upfront} · ${money(s.monthly)} ${t.perMonth} × ${s.months}` : `${money(s.total)} ${t.dt}`}
              </span>
              <button type="button" className="me-link" onClick={() => go({ step: 'plan' })}>
                {t.change}
              </button>
            </div>
            <div className="me-recap-total">
              <small>{t.payTotal}</small>
              <b>
                {money(s.total)} <small>{t.dt}</small>
              </b>
            </div>
          </div>
        </div>
        <form id="me-send" className="me-form" onSubmit={submit} noValidate>
          <label className="me-field" data-bad={tried && !nameOk ? '' : undefined}>
            <span>{t.name}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} autoComplete="name" enterKeyHint="next" maxLength={80} />
            {tried && !nameOk && <em>{t.nameErr}</em>}
          </label>
          <label className="me-field" data-bad={tried && !tel ? '' : undefined}>
            <span>{t.phone}</span>
            <span className="me-tel">
              <span className="me-tel-cc" dir="ltr">
                +216
              </span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.phonePh}
                inputMode="tel"
                autoComplete="tel-national"
                dir="ltr"
                enterKeyHint="send"
                maxLength={16}
              />
            </span>
            {tried && !tel && <em>{t.phoneErr}</em>}
          </label>
          <button type="submit" className="me-cta me-cta-block" disabled={busy}>
            {busy ? t.sending : t.submit}
            {!busy && <span aria-hidden className="me-arrow" />}
          </button>
          <p className="me-fine">{t.privacy}</p>
        </form>
      </div>
    </section>
  )
}

/* ───────────────────────── 5. done ───────────────────────── */

function DoneStep({ t, locale, refCode, design, go }: { t: MeTexts; locale: MeLocale; refCode: string; design?: Design; go: (p: Patch) => void }) {
  return (
    <section className="me-done">
      {design && <Photo img={exteriorOf(design.style)} alt="" sizes="100vw" eager className="me-done-bg" tone={toneOf(design)} />}
      <div className="me-done-shade" aria-hidden />
      <div className="me-done-card">
        <span className="me-done-ring" aria-hidden>
          <span />
        </span>
        <h1>{t.doneTitle}</h1>
        <p>{t.doneSub}</p>
        <div className="me-ref">
          <small>{t.ref}</small>
          <b dir="ltr">{refCode}</b>
        </div>
        {design && (
          <p className="me-done-house">
            {design.name[locale]} · {design.size} {t.m2}
          </p>
        )}
        <p className="me-fine">{t.keepRef}</p>
        <div className="me-done-actions">
          <button type="button" className="me-cta" onClick={() => go({ size: null, d: null, plan: null, step: null, ref: null })}>
            {t.restart}
          </button>
          {design && (
            <button type="button" className="me-ghost" onClick={() => go({ size: String(design.size), d: null, plan: null, step: null, ref: null })}>
              {t.seeOthers}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── sticky bar ───────────────────────── */

function BottomBar({ t, locale, view, go }: { t: MeTexts; locale: MeLocale; view: View; go: (p: Patch, how?: 'push' | 'replace') => void }) {
  if (view.sheet || view.step === 'hero' || view.step === 'done' || view.step === 'size') return null
  const { size, design } = view
  const plan = view.plan ?? defaultPlan()
  const s = design ? scheduleOf(priceOf(design), plan) : null

  let main: React.ReactNode
  let action: React.ReactNode = null
  if (view.step === 'designs' && size) {
    main = (
      <>
        <b>
          {size} {t.m2}
        </b>
        <span>
          {t.from} {money(priceFrom(size))} {t.dt}
        </span>
      </>
    )
    action = <span className="me-bar-hint">{t.barPick}</span>
  } else if (design && s) {
    main = (
      <>
        <b>{design.name[locale]}</b>
        <span>
          {s.months ? (
            <>
              {money(s.monthly)} {t.perMonth} · {money(s.upfront)} {t.dt} {t.upfront}
            </>
          ) : (
            <>
              {money(s.total)} {t.dt}
            </>
          )}
        </span>
      </>
    )
    action =
      view.step === 'plan' ? (
        <button type="button" className="me-cta" onClick={() => go({ plan: plan.id, step: 'send' })}>
          {t.continue}
          <span aria-hidden className="me-arrow" />
        </button>
      ) : (
        <span className="me-bar-total">
          <small>{t.payTotal}</small>
          <b>
            {money(s.total)} <span>{t.dt}</span>
          </b>
        </span>
      )
  }

  return (
    <div className="me-bar" role="region" aria-label={t.yourHouse}>
      <div className="me-bar-in">
        <div className="me-bar-main">{main}</div>
        {action}
      </div>
    </div>
  )
}

/* ───────────────────────── bits ───────────────────────── */

function Head({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <header className="me-head">
      <p className="me-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p>{sub}</p>
    </header>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="me-chip me-chip-btn" aria-pressed={on} data-on={on ? '' : undefined} onClick={onClick}>
      {children}
    </button>
  )
}
