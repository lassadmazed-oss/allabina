'use client'

// «المنزل الاقتصادي السريع» / «Maison Éco Rapide», v3 «Showroom» (agent 1, 14/12/2026): ONE configurator screen.
// The house (Stage) on one side, a panel on the other: intro → size → design → payment → request → done.
// The choice lives in the address (?size=&d=&plan=&step=): a link opens the same choice, and the phone's back
// button walks the steps back. Native history.pushState (synced with Next's router), so no server round trip.
// Every amount goes through ./Amount (HT, logistics not included). The house is delivered semi-finished.
// Mock for now: the request is kept on this phone only (./memory.ts), nothing is written to the database.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { iconHref } from '@/components/ds/sprite-url'
import { DesignFacts, PHASES, phaseDays } from '@/components/maison-eco/plan'
import { AT_CHARGE, INCLUDED } from '@/components/maison-eco/plan/facts'
import { exteriorOf } from '@/lib/maison-eco/images'
import { STYLE_IDS } from '@/lib/maison-eco/types'
import Amount from './Amount'
import {
  PLANS,
  PRICE_PER_M2,
  SIZES,
  bedsOf,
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
  type Size,
} from './data'
import { keepRequest, lastContact } from './memory'
import Photo from './Photo'
import Stage from './Stage'
import { TEXTS, type MeLocale, type MeTexts } from './texts'
import './maison-eco.css'

type Step = 'hero' | 'size' | 'designs' | 'plan' | 'send' | 'done'
const ORDER: Step[] = ['hero', 'size', 'designs', 'plan', 'send', 'done']
const FLOW = ['size', 'designs', 'plan', 'send'] as const
const KEYS = ['size', 'd', 'plan', 'step', 'ref'] as const
type Patch = Partial<Record<(typeof KEYS)[number], string | null>>
type Go = (patch: Patch, how?: 'push' | 'replace') => void

type View = { step: Step; size?: Size; design?: Design; plan?: PaymentPlan; ref: string | null }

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
  return { step, size, design, plan, ref: q.get('ref') }
}

/** Where «back» goes when there is no page of ours before (the link was opened directly). */
function parentOf(v: View): Patch {
  switch (v.step) {
    case 'designs':
      return { step: 'size', d: null }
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
  const [busy, setBusy] = useState(false)

  // Back / forward of the browser (and the phone's back gesture)
  useEffect(() => {
    const on = () => setQs(window.location.search.replace(/^\?/, ''))
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])

  const go = useCallback<Go>((patch, how = 'push') => {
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

  const onBack = useCallback(() => {
    if (window.history.state?.me) window.history.back()
    else go(parentOf(view), 'replace')
  }, [go, view])

  // A new step starts at the top of the panel
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
    if (view.step !== 'send') setBusy(false)
  }, [view.step])

  const { step, size } = view
  const plan = view.plan ?? defaultPlan()
  const shown: Design | null = view.design ?? (size ? (designsOf(size)[0] ?? null) : null)
  const home = () => go({ size: null, d: null, plan: null, step: null, ref: null })
  const otherLocale = locale === 'ar' ? 'fr' : 'ar'
  const otherHref = `/${otherLocale}/maison-eco${qs ? `?${qs}` : ''}`

  function jump(s: (typeof FLOW)[number]) {
    if (s === 'size') go({ step: 'size', d: null, plan: null })
    else if (s === 'designs') go({ step: null, plan: null })
    else if (s === 'plan') go({ step: 'plan' })
  }

  return (
    <div className="me2" data-step={step}>
      <header className="me2-top">
        {step !== 'hero' ? (
          <button type="button" className="me-back" onClick={onBack} aria-label={t.back}>
            <span aria-hidden className="me2-chev me2-chev-back" />
          </button>
        ) : null}
        <button type="button" className="me2-brand" onClick={home}>
          <svg className="me2-logo" aria-hidden="true">
            <use href={iconHref('logo')} />
          </svg>
          <span>
            <b>{t.brand}</b>
            <small>{t.by}</small>
          </span>
        </button>
        {step !== 'hero' && <Stepper t={t} step={step} onJump={jump} />}
        <a className="me2-lang" href={otherHref} hrefLang={otherLocale} aria-label={t.otherLang}>
          {t.otherLangShort}
        </a>
      </header>

      <div className="me2-body">
        <Stage t={t} locale={locale} design={step === 'hero' ? null : shown} />

        <aside className="me2-panel">
          <div className="me2-scroll" ref={scroller}>
            <div key={step} className="me2-in">
              {step === 'hero' && <IntroPanel t={t} go={go} />}
              {step === 'size' && <SizePanel t={t} locale={locale} size={size} go={go} />}
              {step === 'designs' && size && shown && <DesignsPanel t={t} locale={locale} size={size} shown={shown} go={go} />}
              {step === 'plan' && view.design && <PayPanel t={t} locale={locale} design={view.design} plan={plan} go={go} />}
              {step === 'send' && view.design && (
                <SendPanel t={t} locale={locale} design={view.design} plan={plan} go={go} busy={busy} setBusy={setBusy} />
              )}
              {step === 'done' && <DonePanel t={t} locale={locale} refCode={view.ref ?? ''} design={view.design} plan={plan} />}
            </div>
          </div>
          <PriceBar t={t} locale={locale} view={view} shown={shown} plan={plan} go={go} busy={busy} onRestart={home} />
        </aside>
      </div>
    </div>
  )
}

/* ───────────────────────── top bar: stepper ───────────────────────── */

function Stepper({ t, step, onJump }: { t: MeTexts; step: Step; onJump: (s: (typeof FLOW)[number]) => void }) {
  const at = step === 'done' ? FLOW.length : FLOW.indexOf(step as (typeof FLOW)[number])
  return (
    <ol className="me2-stepper">
      {FLOW.map((s, i) => (
        <li key={s} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
          <button type="button" disabled={i >= at || step === 'done'} onClick={() => onJump(s)} aria-current={i === at ? 'step' : undefined}>
            <i aria-hidden>{i < at ? '✓' : i + 1}</i>
            <span>{t.steps[s]}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/* ───────────────────────── shared bits ───────────────────────── */

function SizeControl({ t, value, onPick }: { t: MeTexts; value?: Size; onPick: (s: Size) => void }) {
  return (
    <div className="me2-sizes" role="radiogroup" aria-label={t.sizeTitle}>
      {SIZES.map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} onClick={() => onPick(s)}>
          <b>{s}</b>
          <small>{t.m2}</small>
        </button>
      ))}
    </div>
  )
}

function Tile({ d, t, locale, on, sizes, onClick }: { d: Design; t: MeTexts; locale: MeLocale; on?: boolean; sizes: string; onClick: () => void }) {
  return (
    <button type="button" className="me2-tile" aria-pressed={on} onClick={onClick}>
      <span className="me2-tile-media">
        <Photo img={exteriorOf(d.style)} alt="" sizes={sizes} className="me2-tile-img" tone={toneOf(d)} label={t.styles[d.style]} />
        {on && (
          <i className="me2-check" aria-hidden>
            ✓
          </i>
        )}
      </span>
      <b>{d.name[locale]}</b>
      <small>
        {t.styles[d.style]} · {t.bedroomsShort(d.bedrooms)}
        {d.levels === 2 ? ' · R+1' : ''}
      </small>
    </button>
  )
}

/** What the price covers (the shell + pre-installations) and what stays at the client's charge (logistics first). */
function Scope({ t, locale }: { t: MeTexts; locale: MeLocale }) {
  return (
    <div className="me2-scope">
      <div>
        <h2>{t.inclTitle}</h2>
        <ul data-kind="in">
          {INCLUDED.map((x) => (
            <li key={x.fr}>{x[locale]}</li>
          ))}
        </ul>
      </div>
      <div>
        <h2>{t.exclTitle}</h2>
        <ul data-kind="out">
          {AT_CHARGE.map((x, i) => (
            <li key={x.fr} data-strong={i === 0 ? '' : undefined}>
              {x[locale]}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/* ───────────────────────── 0. intro ───────────────────────── */

function IntroPanel({ t, go }: { t: MeTexts; go: Go }) {
  return (
    <>
      <p className="me2-badge">{t.badge}</p>
      <h1 className="me2-h1">{t.introTitle}</h1>
      <p className="me2-lead">{t.introLine}</p>
      <dl className="me2-rows">
        <div>
          <dt>{t.rowPerM2}</dt>
          <dd>
            <Amount n={PRICE_PER_M2} t={t} unit="m2" main />
          </dd>
        </div>
        <div>
          <dt>{t.rowDays}</dt>
          <dd>{t.rangeLong}</dd>
        </div>
      </dl>
      <p className="me2-note">{t.taxNote}</p>
      <p className="me2-label">{t.sizeTitle}</p>
      <SizeControl t={t} onPick={(s) => go({ size: String(s), step: 'size' })} />
    </>
  )
}

/* ───────────────────────── 1. size ───────────────────────── */

function SizePanel({ t, locale, size, go }: { t: MeTexts; locale: MeLocale; size?: Size; go: Go }) {
  const list = size ? designsOf(size) : []
  return (
    <>
      <h1 className="me2-h2">{t.sizeTitle}</h1>
      <SizeControl t={t} value={size} onPick={(s) => go({ size: String(s), d: null, plan: null }, 'replace')} />
      {size && (
        <>
          <p className="me2-hint">
            <b dir="ltr">
              {size} {t.m2}
            </b>
            <span>{t.sizeHint[size]}</span>
          </p>
          <dl className="me2-rows">
            <div>
              <dt>{t.rowBeds}</dt>
              <dd>{t.bedroomsShort(bedsOf(size))}</dd>
            </div>
            <div>
              <dt>{t.rowDays}</dt>
              <dd>{t.range}</dd>
            </div>
            <div>
              <dt>{t.rowDesigns}</dt>
              <dd>{list.length}</dd>
            </div>
            <div>
              <dt>{t.rowFrom}</dt>
              <dd>
                <Amount n={priceFrom(size)} t={t} />
              </dd>
            </div>
          </dl>
          <Scope t={t} locale={locale} />
          <div className="me2-tiles">
            {list.slice(0, 4).map((d) => (
              <Tile key={d.id} d={d} t={t} locale={locale} sizes="(min-width: 1024px) 210px, 45vw" onClick={() => go({ size: String(size), d: d.id, step: null })} />
            ))}
          </div>
        </>
      )}
    </>
  )
}

/* ───────────────────────── 2. design ───────────────────────── */

function DesignsPanel({ t, locale, size, shown, go }: { t: MeTexts; locale: MeLocale; size: Size; shown: Design; go: Go }) {
  const all = designsOf(size)
  const [f, setF] = useState<0 | 1 | 2>(0)
  const list = f ? all.filter((d) => d.levels === f) : all
  const both = all.some((d) => d.levels === 1) && all.some((d) => d.levels === 2)
  const filter = (n: 0 | 1 | 2) => {
    setF(n)
    const next = n ? all.filter((d) => d.levels === n) : all
    if (next.length && !next.some((d) => d.id === shown.id)) go({ d: next[0].id }, 'replace')
  }

  return (
    <>
      <p className="me2-eyebrow">
        <span className="me2-badge">{t.badge}</span>
        <span>
          {t.styles[shown.style]} · {t.designsTitle(all.length, size)}
        </span>
      </p>
      <h1 className="me2-h2">{shown.name[locale]}</h1>
      <p className="me2-sub">{shown.tagline[locale]}</p>
      <ul className="me2-tags">
        <li dir="ltr">
          {shown.size} {t.m2}
        </li>
        <li>{t.bedroomsShort(shown.bedrooms)}</li>
        <li>{t.levels(shown.levels)}</li>
        <li>{t.range}</li>
      </ul>

      {both && (
        <div className="me2-seg" role="group">
          {([0, 1, 2] as const).map((n) => (
            <button key={n} type="button" aria-pressed={f === n} onClick={() => filter(n)}>
              {n === 0 ? t.filterAll : n === 1 ? t.filterFlat : t.filterUp}
            </button>
          ))}
        </div>
      )}

      <div className="me2-tiles">
        {list.map((d) => (
          <Tile key={d.id} d={d} t={t} locale={locale} on={d.id === shown.id} sizes="(min-width: 1024px) 210px, 45vw" onClick={() => go({ d: d.id }, 'replace')} />
        ))}
        {!list.length && <p className="me2-empty">{t.noMatch}</p>}
      </div>

      <DesignFacts design={shown} locale={locale} className="me2-dfacts" />
    </>
  )
}

/* ───────────────────────── 3. payment ───────────────────────── */

function PayPanel({ t, locale, design, plan, go }: { t: MeTexts; locale: MeLocale; design: Design; plan: PaymentPlan; go: Go }) {
  const price = priceOf(design)
  const s = scheduleOf(price, plan)
  return (
    <>
      <h1 className="me2-h2">{t.planTitle}</h1>
      <p className="me2-sub">
        <span className="me2-badge">{t.badge}</span>
        {design.name[locale]} · <span dir="ltr">{design.size} {t.m2}</span>
      </p>

      <div className="me2-opts" role="radiogroup" aria-label={t.planTitle}>
        {PLANS.map((p) => {
          const o = scheduleOf(price, p)
          return (
            <button key={p.id} type="button" role="radio" aria-checked={p.id === plan.id} className="me2-opt" onClick={() => go({ plan: p.id }, 'replace')}>
              <i className="me2-radio" aria-hidden />
              <span className="me2-opt-main">
                <b>
                  {p.name[locale]}
                  {p.badge && <em>{p.badge[locale]}</em>}
                </b>
                <small>
                  {o.months ? (
                    <>
                      <Amount n={o.upfront} t={t} /> {t.upfront} · {t.monthsN(o.months)}
                    </>
                  ) : (
                    <>
                      {t.oneShot} · {t.saved(`${money(o.discount)} ${t.dt}`)}
                    </>
                  )}
                </small>
              </span>
              <Amount n={o.months ? o.monthly : o.total} t={t} unit={o.months ? 'month' : 'total'} className="me2-opt-num" />
            </button>
          )
        })}
      </div>

      <table className="me2-sched">
        <tbody>
          <tr>
            <th scope="row">{t.signing}</th>
            <td>
              <Amount n={s.upfront} t={t} />
            </td>
          </tr>
          {s.months > 0 && (
            <tr>
              <th scope="row">
                {t.monthly} × {s.months}
              </th>
              <td>
                <Amount n={s.monthly} t={t} unit="month" />
              </td>
            </tr>
          )}
          {s.fee > 0 && (
            <tr>
              <th scope="row">{t.fee}</th>
              <td>
                <Amount n={s.fee} t={t} sign="+" />
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <p className="me2-note">{t.taxNote}</p>

      <div className="me2-total">
        <span>{t.payTotal}</span>
        <Amount n={s.total} t={t} main />
      </div>

      <Timeline t={t} locale={locale} design={design} upfront={s.upfront} months={s.months} />
    </>
  )
}

/** Signing → handover of the shell (the build phases, same days as DesignFacts: phaseDays) → the last instalment. */
function Timeline({ t, locale, design, upfront, months }: { t: MeTexts; locale: MeLocale; design: Design; upfront: number; months: number }) {
  const days = phaseDays(design.buildDays)
  return (
    <div className="me2-line" data-pay={months > 0 ? '' : undefined}>
      <div className="me2-line-track" aria-hidden>
        <span className="me2-line-build">
          {days.map((d, i) => (
            <i key={i} style={{ flexGrow: PHASES[i].share }} title={`${PHASES[i].name[locale]} · ${t.dayN(d.from)}–${d.to}`} />
          ))}
        </span>
        {months > 0 && <span className="me2-line-pay" />}
      </div>
      <ol>
        <li>
          <b>{t.signing}</b>
          <span>
            <Amount n={upfront} t={t} />
          </span>
        </li>
        <li>
          <b>{t.handover}</b>
          <span>{t.range}</span>
        </li>
        {months > 0 && (
          <li>
            <b>{t.lastPay}</b>
            <span>{t.monthN(months)}</span>
          </li>
        )}
      </ol>
    </div>
  )
}

/* ───────────────────────── 4. request ───────────────────────── */

function SendPanel({
  t,
  locale,
  design,
  plan,
  go,
  busy,
  setBusy,
}: {
  t: MeTexts
  locale: MeLocale
  design: Design
  plan: PaymentPlan
  go: Go
  busy: boolean
  setBusy: (b: boolean) => void
}) {
  const s = scheduleOf(priceOf(design), plan)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [tried, setTried] = useState(false)
  const nameOk = name.trim().length >= 2
  const tel = phoneOf(phone)

  // A visitor who already sent once from this phone gets the name + number back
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
    window.setTimeout(() => go({ step: 'done', ref }), 500)
  }

  return (
    <>
      <h1 className="me2-h2">{t.sendTitle}</h1>
      <p className="me2-sub">{t.sendLine}</p>

      <dl className="me2-recap">
        <div>
          <dt>{t.yourHouse}</dt>
          <dd>
            {design.name[locale]} · <span dir="ltr">{design.size} {t.m2}</span>
          </dd>
          <button type="button" onClick={() => go({ step: null, plan: null })}>
            {t.change}
          </button>
        </div>
        <div>
          <dt>{t.yourPlan}</dt>
          <dd>
            {plan.name[locale]}
            {s.months > 0 && (
              <>
                {' · '}
                <Amount n={s.monthly} t={t} unit="month" />
              </>
            )}
          </dd>
          <button type="button" onClick={() => go({ step: 'plan' })}>
            {t.change}
          </button>
        </div>
        <div>
          <dt>{t.payTotal}</dt>
          <dd>
            <Amount n={s.total} t={t} main />
          </dd>
        </div>
      </dl>

      <p className="me2-note">{t.taxNote}</p>

      <form id="me2-send" className="me2-form" onSubmit={submit} noValidate>
        <label className="me2-field" data-bad={tried && !nameOk ? '' : undefined}>
          <span>{t.name}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.namePh} autoComplete="name" enterKeyHint="next" maxLength={80} />
          {tried && !nameOk && <em>{t.nameErr}</em>}
        </label>
        <label className="me2-field" data-bad={tried && !tel ? '' : undefined}>
          <span>{t.phone}</span>
          <span className="me2-tel">
            <span dir="ltr">+216</span>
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
        <p className="me2-fine">{t.privacy}</p>
      </form>
    </>
  )
}

/* ───────────────────────── 5. done ───────────────────────── */

function DonePanel({ t, locale, refCode, design, plan }: { t: MeTexts; locale: MeLocale; refCode: string; design?: Design; plan: PaymentPlan }) {
  const s = design ? scheduleOf(priceOf(design), plan) : null
  return (
    <div className="me2-done">
      <span className="me2-ok" aria-hidden>
        ✓
      </span>
      <h1 className="me2-h2">{t.doneTitle}</h1>
      <p className="me2-sub">{t.doneLine}</p>
      <div className="me2-ref">
        <small>{t.ref}</small>
        <b dir="ltr">{refCode}</b>
      </div>
      {design && s && (
        <dl className="me2-rows">
          <div>
            <dt>{t.yourHouse}</dt>
            <dd>
              {design.name[locale]} · <span dir="ltr">{design.size} {t.m2}</span>
            </dd>
          </div>
          <div>
            <dt>{t.payTotal}</dt>
            <dd>
              <Amount n={s.total} t={t} main />
            </dd>
          </div>
        </dl>
      )}
      <p className="me2-fine">{t.keepRef}</p>
    </div>
  )
}

/* ───────────────────────── price bar ───────────────────────── */

function PriceBar({
  t,
  locale,
  view,
  shown,
  plan,
  go,
  busy,
  onRestart,
}: {
  t: MeTexts
  locale: MeLocale
  view: View
  shown: Design | null
  plan: PaymentPlan
  go: Go
  busy: boolean
  onRestart: () => void
}) {
  const { step, size } = view
  const def = defaultPlan()
  let lead: string | null = null
  let total = 0
  let sub: string | null = null
  let action: React.ReactNode

  if (step === 'hero' || step === 'size') {
    total = priceFrom(size ?? SIZES[0])
    lead = t.from
    const o = scheduleOf(total, def)
    sub = o.months ? t.orMonthly(money(o.monthly), o.months) : null
    action =
      step === 'hero' ? (
        <button type="button" className="me2-cta" onClick={() => go({ step: 'size', size: '100' })}>
          {t.start}
        </button>
      ) : (
        <button type="button" className="me2-cta" onClick={() => go({ size: String(size ?? 100), step: null })}>
          {t.seeDesigns}
        </button>
      )
  } else if (step === 'designs' && shown) {
    total = priceOf(shown)
    const o = scheduleOf(total, def)
    sub = o.months ? t.orMonthly(money(o.monthly), o.months) : null
    action = (
      <button type="button" className="me2-cta" onClick={() => go({ d: shown.id, step: 'plan' })}>
        {t.choose}
      </button>
    )
  } else if (view.design && step !== 'done') {
    const o = scheduleOf(priceOf(view.design), plan)
    total = o.total
    sub = o.months ? t.orMonthly(money(o.monthly), o.months) : plan.name[locale]
    action =
      step === 'plan' ? (
        <button type="button" className="me2-cta" onClick={() => go({ plan: plan.id, step: 'send' })}>
          {t.continue}
        </button>
      ) : (
        <button type="submit" form="me2-send" className="me2-cta" disabled={busy}>
          {busy ? t.sending : t.submit}
        </button>
      )
  } else {
    action = (
      <button type="button" className="me2-cta me2-cta-wide" onClick={onRestart}>
        {t.restart}
      </button>
    )
  }

  return (
    <div className="me2-bar">
      {total > 0 && (
        <div className="me2-bar-price">
          <div className="me2-bar-num">
            {lead && <span className="me2-bar-lead">{lead}</span>}
            <Amount n={total} t={t} main />
          </div>
          {sub && <span className="me2-bar-sub">{sub}</span>}
        </div>
      )}
      {action}
    </div>
  )
}
