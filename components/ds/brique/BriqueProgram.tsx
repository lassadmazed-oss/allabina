'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { CitizenLink } from '@/components/HeaderAccount'
import LbinaHouse, { type LbinaHouseTexts } from '@/components/LbinaHouse'
import { amountWords } from '@/lib/amount-words'
import { companyWhatsappHref } from '@/lib/company'
import { bqDays, bqMonths, bqNextSafe, bqPlan, type BqData } from '@/lib/ds/brique-design'
import { nb } from '@/lib/ds/copy'
import { latinRuns } from '@/lib/ds/prix'
import { formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { LBINA_STAGES, lbinaToken, stageNo, stageStatus } from '@/lib/lbina'
import { fill, plain } from '@/lib/lbina-text'
import { iconHref } from '@/components/ds/sprite-url'

/** العرض التلقائي متاع رسم الدار: قدّاش تقعد كلّ لبنة (كيما ملفّو 20.html) */
export const AUTO_MS = 1350

export type BqCompany = { name: string; form: string; rne: string; address: string; phone: string; city: string }
export type BqCopy = {
  /** رسائل واتساب: {area} {cash} {n} {stages} · {stage} {title} {cost} */
  waHead: string
  waStage: string
  bankLink: string
  houseLabel: string
  svg: LbinaHouseTexts
  booklet: { program: string; date: string; phone: string; principle: string; stamp: string }
}

/** سهم الشريحة (#i-arrow): يشير لقدّام في العربي، والفرنسي يتقلب (styles/ds-b3.css) */
const ico = (id: string, className = 'i') => (
  <svg className={className} aria-hidden="true">
    <use href={iconHref(id)} />
  </svg>
)

/** أيقونة ثلاثية الأبعاد كيما ic3d في brique.js (هنا وموش من parts.tsx: ما نجيبوش شريحة الأيقونات للمتصفّح) */
function Ic({ n, size = 48, lazy = true }: { n: string; size?: number; lazy?: boolean }) {
  const base = `/ds/icons/ai/${n}`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- أيقونات التصميم بنسخها الأربعة، كيما هي
    <img
      className="ic3d"
      src={`${base}.webp`}
      srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`}
      sizes={lazy ? `auto, ${size}px` : `${size}px`}
      alt=""
      width={256}
      height={256}
      loading={lazy ? 'lazy' : 'eager'}
      decoding="async"
    />
  )
}

/** الكلام اللاتيني والأرقام وسط العربي في <bdi dir="ltr"> («Derbigum SP4 4mm»، «HRS») — بالفرنسي بلا عزل */
function Latin({ text, fr }: { text: string; fr: boolean }) {
  if (fr) return <>{text}</>
  return (
    <>
      {latinRuns(text).map((r, i) =>
        r.on ? (
          <bdi key={i} dir="ltr">
            {r.text}
          </bdi>
        ) : (
          r.text
        ),
      )}
    </>
  )
}

/** «اللبنات 15 · 16» ← كلّ رقم في <bdi> (CREW في brique.js) */
const digits = (s: string): ReactNode[] => s.split(/(\d+)/).map((x, i) => (i % 2 ? <bdi key={i}>{x}</bdi> : x))

/**
 * «لبنة بلبنة» = brique-par-brique.html + brique.js متاع التصميم (07/12/2026) كيما هوما: الحاسبة بأسئلتها الأربعة والجواب
 * الواحد، اللبنات العشرين حيط بالتفصيل جنبو، الباقات، شكون معاك، والنداء الأخير. الأرقام والنصوص من الإدارة
 * (lib/ds/brique-design.ts)، والحساب حساب lib/lbina.ts (نفس اللي يكتب الملخّص في الطلب).
 *
 * زدنا (قطع ناقصة في التصميم، بشكلو): المبلغ بالحروف تحت كلّ مبلغ وحدو؛ رابط البنوك الشريكة (كي فمّا بنك)؛ رسم الدار
 * اللي تتبنى (المصوّر القديم، في <details> يتحلّ وقت تحبّ) بالعرض التلقائي والمقطع؛ والدفتر المطبوع بهوية الشركة والختم.
 */
export default function BriqueProgram({ locale, data, hasBanks, company, copy }: { locale: Locale; data: BqData; hasBanks: boolean; company: BqCompany; copy: BqCopy }) {
  const fr = locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const dt = L('د.ت', 'DT')
  const colon = fr ? ' : ' : ': '
  const to = (path: string) => `/${locale}${path}`
  const words = (n: number) => amountWords(n, locale)
  const pc = (n: number) => <bdi dir="ltr">{fr ? `${n} %` : `${n}%`}</bdi>
  const taxShort = data.tax === 'ht' ? 'HT' : 'TTC'
  const taxLong = data.tax === 'ht' ? L('بلا أداءات (HT)', 'HT') : L('بالأداءات (TTC)', 'TTC')

  const [area, setArea] = useState(data.defaultArea)
  const [rate, setRate] = useState(data.standings[0]?.rate ?? 1)
  const [cash, setCash] = useState(data.cashStart)
  const [month, setMonth] = useState(data.monthly.start)
  const plan = useMemo(() => bqPlan(data, { area, rate, cash, monthly: month }), [data, area, rate, cash, month])
  // اللبنة المختارة: اللي الفلوس واقفة فيها (calc.next || 20)
  const [sel, setSel] = useState(() => plan.next?.stage ?? LBINA_STAGES)
  const [auto, setAuto] = useState(false)
  const [cutaway, setCutaway] = useState(true)
  const [houseOpen, setHouseOpen] = useState(false)
  const [printing, setPrinting] = useState(false)
  const cashIn = useRef<HTMLInputElement>(null)
  const det = useRef<HTMLElement>(null)
  const bricks = useRef<(HTMLButtonElement | null)[]>([])

  // الدفتر يتحضّر وقت الطباعة برك (Ctrl+P ولا «اطبع الخطّة كاملة»)
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  // العرض التلقائي: لبنة كلّ 1,35 ثانية، ويوقف في العشرين
  useEffect(() => {
    if (!auto) return
    const id = window.setInterval(() => setSel((s) => Math.min(LBINA_STAGES, s + 1)), AUTO_MS)
    return () => window.clearInterval(id)
  }, [auto])
  useEffect(() => {
    if (auto && sel >= LBINA_STAGES) setAuto(false)
  }, [auto, sel])

  const reduce = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const choose = (n: number, scroll = false) => {
    if (n < 1 || n > LBINA_STAGES) return
    setAuto(false)
    setSel(n)
    if (!scroll || !det.current) return
    const r = det.current.getBoundingClientRect()
    // في التليفون التفصيل تحت الحيط: نطلّعوه كي يكون برّا الشاشة
    if (r.top > window.innerHeight * 0.75 || r.bottom < 80) det.current.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' })
  }
  const onWallKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.bq-brick')
    if (!b) return
    const n = Number(b.dataset.b)
    // بالعربي (من اليمين) السهم اليسار للّي بعدها؛ بالفرنسي بالعكس
    const step: Record<string, number> = fr ? { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 } : { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 5, ArrowUp: -5 }
    const go = step[e.key] ? n + step[e.key] : 0
    if (!go || go < 1 || go > LBINA_STAGES) return
    e.preventDefault()
    choose(go)
    bricks.current[go - 1]?.focus()
  }

  const typeCash = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const pos = el.value.length - (el.selectionStart ?? el.value.length)
    const n = Math.min(Number(el.value.replace(/[^\d]/g, '')) || 0, 9999999)
    el.value = nb(n)
    const p = Math.max(0, el.value.length - pos)
    el.setSelectionRange(p, p)
    setCash(n)
  }
  const putCash = (n: number) => {
    setCash(n)
    if (cashIn.current) cashIn.current.value = nb(n)
  }
  // أقلّ مبلغ من الإدارة: يتطبّق كي يخرج من الخانة
  const cashDone = () => {
    if (cash < data.cashMin) putCash(data.cashMin)
  }
  const print = () => {
    flushSync(() => setPrinting(true))
    window.print()
  }

  /* ---------- الحالة متاع كلّ لبنة (statusOf في brique.js) ---------- */
  const fillOf = (pct: number) => Math.min(99, pct)
  const statusOf = (id: number): { k: 'paid' | 'part' | 'plan'; f: number; long: ReactNode; short: string } => {
    const s = stageStatus(plan, id)
    if (s.kind === 'funded') return { k: 'paid', f: 100, long: L('مخلّصة بفلوسك اليوم', 'Payée avec votre argent d’aujourd’hui'), short: L('مخلّصة', 'Payée') }
    if (s.kind === 'partial') {
      const f = fillOf(s.pct)
      return { k: 'part', f, long: fr ? <>{pc(f)} payée</> : <>{pc(f)} منها مخلّصة</>, short: fr ? `${f} % payée` : `${f}% مخلّصة` }
    }
    return {
      k: 'plan',
      f: 0,
      long: fr ? <>À épargner : dans ~<bdi>{s.months}</bdi> mois</> : <>تلمّلها: بعد ~<bdi>{s.months}</bdi> شهر</>,
      short: fr ? `Dans ~${s.months} mois` : `بعد ~${s.months} شهر`,
    }
  }
  // «مسكّرة» و«المفتاح»: قدّاش من شهر حتّى تتخلّص اللبنة كاملة (wait في brique.js)
  const goal = (id: number): ReactNode => {
    const need = plan.cumul[id - 1] - plan.cash
    if (need <= 0) return L('مخلّصة', 'payée')
    const m = Math.ceil(need / Math.max(1, plan.monthly))
    // بالفرنسي بلا «dans»: الخانة ضيّقة («dans ~127 mois» يفيض)
    return fr ? <>~<bdi>{m}</bdi> mois</> : <>بعد ~<bdi>{m}</bdi> شهر</>
  }
  const phaseOf = (code: string) => data.phases.find((p) => p.code === code)?.label ?? ''

  /* ---------- الروابط اللي تهزّ الأرقام ---------- */
  // «نبداو باللبنة الأولى»: استمارة الطلب بالمساحة والفلوس، والملخّص يتكتب في الخادم من lbina (lib/lbina.ts)
  const startHref = `${to('/citoyen/demandes/nouvelle')}?${new URLSearchParams({ travaux: 'construction', surface: String(plan.area), budget: String(plan.cash), lbina: lbinaToken(plan) }).toString()}`
  // الزائر يتعدّى على الدخول ويرجع للاستمارة بنفس الأرقام (الصفحة مخبّية: الحساب يتعرف في المتصفّح)
  const signupHref = `${to('/citoyen/entrer')}?next=${encodeURIComponent(startHref)}`
  const waVars = { area: plan.area, cash: formatNumber(plan.cash), n: plan.unlocked, stages: LBINA_STAGES }
  const waHref = companyWhatsappHref(plain(fill(copy.waHead, waVars)))

  const stage = data.stages[sel - 1]
  const st = statusOf(sel)
  const stop = bqNextSafe(data, sel)
  const waStageHref = companyWhatsappHref(plain(fill(copy.waStage, { ...waVars, stage: sel, title: stage.title, cost: formatNumber(plan.costs[sel - 1]) })))

  // الجواب: لوين توصل فلوس اليوم
  const next = plan.next?.stage ?? null
  const part = plan.next ? fillOf(plan.next.pct) : 100
  const reachN: ReactNode = !next ? (
    <>
      {L('اللبنة', 'Brique')} <bdi>{LBINA_STAGES}</bdi>
    </>
  ) : !plan.unlocked ? (
    <>
      {pc(part)} {L('من اللبنة', 'de la brique')} <bdi>1</bdi>
    </>
  ) : (
    <>
      {L('اللبنة', 'Brique')} <bdi>{plan.unlocked}</bdi>
    </>
  )
  const reachT: ReactNode = !next ? (
    L('الدار كاملة، من قيس الأرض للمفتاح.', 'La maison entière, du relevé du terrain à la clé.')
  ) : !plan.unlocked ? (
    <Latin text={data.stages[0].title} fr={fr} />
  ) : (
    <>
      <Latin text={data.stages[plan.unlocked - 1].title} fr={fr} />
      {plan.remainder > 0 && (
        <small>
          {L('وزيد', 'et')} {pc(part)} {L('من اللبنة', 'de la brique')} <bdi>{next}</bdi>
        </small>
      )}
    </>
  )
  const safeStop = next ? bqNextSafe(data, next) : LBINA_STAGES
  const extra = next ? Math.max(0, plan.cumul[safeStop - 1] - plan.cash) : 0
  const extraMonths = bqMonths(Math.ceil(extra / Math.max(1, plan.monthly)), fr)
  const courses = data.phases.map((ph) => ({ ...ph, list: data.stages.filter((s) => s.phase === ph.code) })).filter((c) => c.list.length > 0)
  const rateLabel = data.standings.find((s) => s.rate === rate)?.label ?? ''
  const monthSpan = Math.max(1, data.monthly.max - data.monthly.min)

  const startBtn = (id: string | undefined, magnetic: boolean) => (
    <CitizenLink id={id} citizenHref={startHref} visitorHref={signupHref} className={`bq-btn bq-btn--y${magnetic ? ' magnetic' : ''}`}>
      <span>{L('نبداو باللبنة الأولى', 'Je commence')}</span>
      <span className="bq-btn-ar" aria-hidden="true">
        {ico('arrow')}
      </span>
    </CitizenLink>
  )

  return (
    <>
      {/* ============ الحاسبة: أربعة أسئلة وجواب واحد ============ */}
      <section className="bq-hero" id="pocket" aria-labelledby="bq-title" data-animate>
        <span className="pt-sun" aria-hidden="true" />
        <span className="pt-dotgrid" aria-hidden="true" />
        <div className="container">
          <header className="bq-head">
            <p className="pt-chip" data-up>
              <Ic n="bricks" size={36} lazy={false} />
              {L('برنامج «لبنة بلبنة»', 'Le programme « Brique par brique »')}
            </p>
            <h1 id="bq-title" data-up style={{ ['--d' as string]: '.06s' }}>
              {L('دارك على ', 'Votre maison en ')}
              {/* الفاصلة تقعد لاصقة في «20 لبنة» (inline-block) كي السطر يتقسم */}
              <span className="bq-nw">
                <span className="pt-gold">
                  {fr ? `${LBINA_STAGES} briques` : `${LBINA_STAGES} لبنة`}
                  <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                  </svg>
                </span>
                {L('،', ',')}
              </span>
              {L(' تخلّصها وقت تنجم', ' payées quand vous pouvez')}
            </h1>
            <p className="bq-lead" data-up style={{ ['--d' as string]: '.12s' }}>
              {L(
                'تبدا بلّي عندك، موش بلّي ناقصك. قلّنا قدّاش عندك اليوم، ونوريوك دارك لوين توصل.',
                'Commencez avec ce que vous avez, pas avec ce qui vous manque. Dites-nous combien vous avez aujourd’hui : on vous montre jusqu’où va votre maison.',
              )}
            </p>
          </header>

          <div className="bq-calc" id="pocket-config" data-up style={{ ['--d' as string]: '.18s' }}>
            <form className="bq-in" onSubmit={(e) => e.preventDefault()} aria-label={L('حاسبة «على قدّ جيبك»', 'Calculatrice « selon vos moyens »')}>
              <fieldset className="bq-q">
                <legend>
                  <i>1</i>
                  {L('قدّاش تحب تكون دارك؟', 'Quelle taille pour votre maison ?')}
                </legend>
                <div className="bq-opts bq-opts--4">
                  {data.areas.map((a) => (
                    <label key={a.m2}>
                      <input type="radio" name="bq-s" value={a.m2} checked={area === a.m2} onChange={() => setArea(a.m2)} />
                      <span>
                        <b>
                          <bdi>{a.m2}</bdi> {L('م²', 'm²')}
                        </b>
                        <small>{a.label}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="bq-q">
                <legend>
                  <i>2</i>
                  {L('أي تشطيب؟', 'Quelle finition ?')}
                </legend>
                <div className="bq-opts bq-opts--3">
                  {data.standings.map((s) => (
                    <label key={s.code}>
                      <input type="radio" name="bq-l" value={s.rate} checked={rate === s.rate} onChange={() => setRate(s.rate)} />
                      <span>
                        <b>{s.label}</b>
                        <small>
                          <bdi>{nb(s.rate)}</bdi> {L('د.ت/م²', 'DT/m²')}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
                <span className="ds-words bq-q-words">
                  {rateLabel}
                  {colon}
                  {words(rate)} {L('للمتر المربّع', 'le m²')}
                </span>
              </fieldset>
              <fieldset className="bq-q">
                <legend>
                  <i>3</i>
                  {L('قدّاش عندك اليوم؟', 'Combien avez-vous aujourd’hui ?')}
                </legend>
                <label className="bq-cash">
                  <span className="sr-only">{L('قدّاش عندك اليوم، بالدينار', 'Combien avez-vous aujourd’hui, en dinars')}</span>
                  <input ref={cashIn} type="text" dir="ltr" inputMode="numeric" autoComplete="off" defaultValue={nb(data.cashStart)} onChange={typeCash} onBlur={cashDone} />
                  <em>{dt}</em>
                </label>
                <span className="ds-words bq-q-words">{words(cash)}</span>
                <div className="bq-quick" role="group" aria-label={L('مبالغ جاهزة', 'Montants rapides')}>
                  {data.quick.map((q) => (
                    <button key={q.amount} type="button" className={cash === q.amount ? 'is-on' : undefined} onClick={() => putCash(q.amount)}>
                      {q.label ? digits(q.label) : <bdi>{nb(q.amount)}</bdi>}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="bq-q">
                <legend>
                  <i>4</i>
                  {L('قدّاش تنجم تلمّ كل شهر؟', 'Combien épargner par mois ?')}
                  <output className="bq-month-v">
                    <bdi>{nb(month)}</bdi> {dt}
                  </output>
                </legend>
                <input
                  className="bq-range"
                  type="range"
                  min={data.monthly.min}
                  max={data.monthly.max}
                  step={data.monthly.step}
                  value={month}
                  onChange={(e) => setMonth(Number(e.currentTarget.value))}
                  aria-label={L('قدّاش تلمّ كل شهر، بالدينار', 'Épargne par mois, en dinars')}
                  style={{ ['--fill' as string]: `${((month - data.monthly.min) / monthSpan) * 100}%` }}
                />
                <p className="bq-range-ends" aria-hidden="true">
                  <span>{nb(data.monthly.min)}</span>
                  <span>
                    <bdi>{nb(data.monthly.max)}</bdi> {dt}
                  </span>
                </p>
                <span className="ds-words bq-q-words">
                  {words(month)} {L('في الشهر', 'par mois')}
                </span>
              </fieldset>
            </form>

            <div className="bq-out" id="lbina-verdict" aria-live="polite">
              <p className="bq-out-k">{L('فلوسك اليوم توصّل دارك لـ', 'Avec votre argent d’aujourd’hui, votre maison arrive à la')}</p>
              <p className="bq-reach">
                <b>{reachN}</b>
                <span>
                  {L('من', 'sur')} {LBINA_STAGES}
                </span>
              </p>
              <p className="bq-reach-t">{reachT}</p>
              <ol className="bq-bar" aria-hidden="true">
                {data.stages.map((s) => {
                  const k = statusOf(s.id)
                  return <li key={s.id} className={`is-${k.k}${s.checkpoint ? ' is-safe' : ''}`} style={k.k === 'part' ? { ['--f' as string]: `${k.f}%` } : undefined} />
                })}
              </ol>
              <p className="bq-bar-ph" aria-hidden="true">
                {data.phases.map((p) => (
                  <span key={p.code}>{p.label}</span>
                ))}
              </p>
              <dl className="bq-stats">
                <div>
                  <dt>{L('من دارك', 'De votre maison')}</dt>
                  <dd>{pc(plan.pctOfHouse)}</dd>
                </div>
                <div>
                  <dt>
                    {L('مسكّرة', 'Fermée')}{' '}
                    <small>
                      ({L('اللبنة', 'brique')} <bdi>{data.lockStage}</bdi>)
                    </small>
                  </dt>
                  <dd>{goal(data.lockStage)}</dd>
                </div>
                <div>
                  <dt>
                    {L('المفتاح', 'Les clés')}{' '}
                    <small>
                      ({L('اللبنة', 'brique')} <bdi>{LBINA_STAGES}</bdi>)
                    </small>
                  </dt>
                  <dd>{goal(LBINA_STAGES)}</dd>
                </div>
              </dl>
              <p className="bq-tip">
                {!next ? (
                  <>
                    <Ic n="trophy" lazy={false} />
                    <span>
                      <b>{L('مبروك!', 'Bravo !')}</b> {L('فلوسك تخلّص الـ', 'Votre argent paie les')} <bdi>{LBINA_STAGES}</bdi> {L('لبنة الكلّ.', 'briques.')}
                    </span>
                  </>
                ) : (
                  <>
                    <Ic n="flag" lazy={false} />
                    <span>
                      {L('أقرب محطة آمنة:', 'Arrêt sûr le plus proche :')}{' '}
                      <b>
                        {L('اللبنة', 'la brique')} <bdi>{safeStop}</bdi>
                      </b>
                      . {L('تلزمك', 'Il vous faut')} <bdi>{nb(extra)}</bdi> {L('د.ت زايدين', 'DT de plus')}
                      {plan.monthly > 0 && (
                        <>
                          {L('، يعني ~', ', soit ~')}
                          {extraMonths.n !== null && <bdi>{extraMonths.n}</bdi>}
                          {extraMonths.n !== null ? ' ' : ''}
                          {extraMonths.w} {L('تلمّ فيهم', 'd’épargne')}
                        </>
                      )}
                      .<small className="ds-words ds-words--dark">{words(extra)}</small>
                    </span>
                  </>
                )}
              </p>
              {hasBanks && plan.monthsToKey > 0 && (
                <Link className="bq-see bq-bank" href={to('/financement')}>
                  {copy.bankLink} {ico('arrow')}
                </Link>
              )}
              <div className="bq-total-w">
                <p className="bq-total">
                  {L('الدار كاملة:', 'La maison entière :')}{' '}
                  <b>
                    <bdi>{nb(plan.total)}</bdi> {dt}
                  </b>{' '}
                  <small id="lbina-tax">{taxLong}</small>
                </p>
                <span className="ds-words ds-words--dark">{words(plan.total)}</span>
              </div>
              <div className="bq-out-acts">
                {startBtn('lbina-start', false)}
                <a className="bq-btn bq-btn--ghost" href={waHref} target="_blank" rel="noopener noreferrer">
                  <Ic n="phone" size={30} lazy={false} />
                  <span>{L('واتساب', 'WhatsApp')}</span>
                </a>
              </div>
              <a className="bq-see" href="#house">
                {L('شوف اللبنات الـ', 'Voir les')} <bdi>{LBINA_STAGES}</bdi> {L('وحدة بوحدة', 'briques une par une')} {ico('arrow')}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ============ الخطّة: حيط العشرين لبنة + شنوّة في اللي تختارها ============ */}
      <section className="bq-plan" id="house" aria-labelledby="bq-plan-t">
        <div className="container">
          <div className="bq-sec-head" data-reveal>
            <h2 id="bq-plan-t">
              {L('الخطّة، ', 'Le plan, ')}
              <span>{L('لبنة بلبنة', 'brique par brique')}</span>
            </h2>
            <p>
              {L(
                'من قيس الأرض للمفتاح. اختار أي لبنة تشوف شنوّة فيها، قدّاش تكلّف وشكون يخدمها.',
                'Du relevé du terrain à la clé. Choisissez une brique pour voir ce qu’elle contient, ce qu’elle coûte et qui la réalise.',
              )}
            </p>
          </div>
          <ul className="bq-legend" aria-label={L('معنى الألوان', 'Signification des couleurs')}>
            <li>
              <i className="is-paid" />
              {L('مخلّصة بفلوسك اليوم', 'Payée avec votre argent d’aujourd’hui')}
            </li>
            <li>
              <i className="is-part" />
              {L('مخلّصة شويّة', 'Payée en partie')}
            </li>
            <li>
              <i className="is-plan" />
              {L('تلمّلها', 'À épargner')}
            </li>
            <li>
              <Ic n="flag" size={64} />
              {L('محطة آمنة: توقف فيها وقت تحب', 'Arrêt sûr : vous pouvez y faire une pause')}
            </li>
          </ul>
          <div className="bq-plan-in" id="roadmap-20">
            <div className="bq-wall" onKeyDown={onWallKey}>
              {courses.map((c) => (
                <div className="bq-course" key={c.code}>
                  <p className="bq-course-t">
                    <b>{c.label}</b>
                    <small>
                      <bdi>{`${c.list[0].id}–${c.list[c.list.length - 1].id}`}</bdi>
                    </small>
                  </p>
                  <ol className="bq-bricks" start={c.list[0].id}>
                    {c.list.map((s) => {
                      const k = statusOf(s.id)
                      const on = s.id === sel
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            ref={(el) => {
                              bricks.current[s.id - 1] = el
                            }}
                            className={`bq-brick${s.checkpoint ? ' is-safe' : ''} is-${k.k}${on ? ' is-sel' : ''}`}
                            data-b={s.id}
                            aria-label={`${L('اللبنة', 'Brique')} ${s.id}${colon}${s.title}`}
                            aria-pressed={on}
                            style={{ ['--f' as string]: `${k.f}%` }}
                            onClick={() => choose(s.id, true)}
                          >
                            <span className="bq-brick-n">{stageNo(s.id)}</span>
                            <span className="bq-brick-ic">
                              <Ic n={s.ic} />
                            </span>
                            <span className="bq-brick-t">
                              <Latin text={s.title} fr={fr} />
                            </span>
                            <span className="bq-brick-c">
                              <bdi>{nb(plan.costs[s.id - 1])}</bdi> {dt}
                            </span>
                            {s.checkpoint && (
                              <span className="bq-brick-flag" title={L('محطة آمنة', 'Arrêt sûr')}>
                                <Ic n="flag" />
                              </span>
                            )}
                            <span className="bq-brick-fill" aria-hidden="true" />
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ))}
            </div>

            <article className="bq-det" id="lbina-spot" ref={det} aria-live="polite">
              <header className="bq-det-head">
                <span className="bq-det-ic">
                  <Ic n={stage.ic} lazy={false} />
                </span>
                <div>
                  <small>
                    {L('اللبنة', 'Brique')} <bdi>{stageNo(sel)}</bdi> {L('من', 'sur')} <bdi>{LBINA_STAGES}</bdi> · {phaseOf(stage.phase)}
                  </small>
                  <h3>
                    <Latin text={stage.title} fr={fr} />
                  </h3>
                </div>
              </header>
              <p className="bq-det-tags">
                <span className={`bq-det-st is-${st.k}`}>{st.long}</span>
                {stage.checkpoint && (
                  <span className="bq-det-safe">
                    <Ic n="flag" lazy={false} />
                    {L('محطة آمنة', 'Arrêt sûr')}
                  </span>
                )}
              </p>
              <dl className="bq-det-nums">
                <div>
                  <dt>{L('تكلّف', 'Coût')}</dt>
                  <dd>
                    <bdi>{nb(plan.costs[sel - 1])}</bdi> <small>{dt}</small>
                  </dd>
                </div>
                <div>
                  <dt>{L('المجموع لهنا', 'Cumul jusqu’ici')}</dt>
                  <dd>
                    <bdi>{nb(plan.cumul[sel - 1])}</bdi> <small>{dt}</small>
                  </dd>
                </div>
                <div>
                  <dt>{L('المدّة', 'Durée')}</dt>
                  <dd>
                    <bdi>{stage.days}</bdi> <small>{bqDays(stage.days, fr)}</small>
                  </dd>
                </div>
              </dl>
              <div id="lbina-spot-words" className="bq-det-words">
                <span className="ds-words">
                  {L('تكلّف', 'Coût')}
                  {colon}
                  {words(plan.costs[sel - 1])}
                </span>
                <span className="ds-words">
                  {L('المجموع لهنا', 'Cumul jusqu’ici')}
                  {colon}
                  {words(plan.cumul[sel - 1])}
                </span>
              </div>
              <p className="bq-det-x">
                <Latin text={stage.desc} fr={fr} />
              </p>
              <div className="bq-det-cols">
                <div>
                  <h4>{L('شنوّة فيها', 'Ce qu’elle contient')}</h4>
                  <ul className="bq-det-m">
                    {stage.materials.map((m, i) => (
                      <li key={i}>
                        {ico('check')}
                        <span>
                          <Latin text={m} fr={fr} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4>{L('شكون يخدم فيها', 'Qui y travaille')}</h4>
                  <ul className="bq-det-who">
                    {[...stage.who, ...stage.cats].map((w) => (
                      <li key={w.href}>
                        <Link href={w.href}>
                          <Ic n={w.ic} />
                          <span>{w.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className={`bq-det-rec is-${stage.checkpoint ? 'safe' : 'go'}`}>
                {stage.checkpoint ? (
                  fr ? (
                    <>
                      <b>Arrêt sûr.</b> Vous pouvez vous arrêter ici <bdi>3</bdi> ou <bdi>6</bdi> mois, voire un an, le temps d’épargner : l’ouvrage ne s’abîme pas et l’acier ne rouille pas.
                    </>
                  ) : (
                    <>
                      <b>محطة آمنة.</b> تنجم توقف هنا <bdi>3</bdi> ولا <bdi>6</bdi> أشهر ولا عام كامل باش تلمّ، والبني ما يتضرّش والحديد ما يصدّيش.
                    </>
                  )
                ) : fr ? (
                  <>
                    <b>Ne vous arrêtez pas longtemps ici.</b> Continuez jusqu’à la brique <bdi>{stop}</bdi>, pour que le travail et les matériaux ne s’abîment pas.
                  </>
                ) : (
                  <>
                    <b>ما توقفش هنا مدّة طويلة.</b> كمّل حتى للّبنة <bdi>{stop}</bdi>، باش الخدمة والموادّ ما يتضرّوش.
                  </>
                )}
              </p>
              <p className="bq-det-why">
                {fr ? '« ' : '«'}
                <Latin text={stage.motivation} fr={fr} />
                {fr ? ' »' : '»'}
              </p>
              <footer className="bq-det-foot">
                <button type="button" className="bq-det-go" disabled={sel <= 1} aria-label={L('اللبنة اللي قبلها', 'Brique précédente')} onClick={() => choose(sel - 1)}>
                  {ico('arrow')}
                </button>
                <a className="bq-det-wa" href={waStageHref} target="_blank" rel="noopener noreferrer">
                  <Ic n="phone" lazy={false} />
                  <span>
                    {L('اسأل على اللبنة', 'Demander pour la brique')} <bdi>{sel}</bdi>
                  </span>
                </a>
                <button type="button" className="bq-det-go bq-det-go--next" disabled={sel >= LBINA_STAGES} aria-label={L('اللبنة اللي بعدها', 'Brique suivante')} onClick={() => choose(sel + 1)}>
                  {ico('arrow')}
                </button>
              </footer>
            </article>
          </div>

          {/* زيادة على التصميم: رسم الدار اللي تتبنى (المصوّر متاع الصفحة القديمة)، يتحلّ وقت تحبّ ويمشي مع اللبنة المختارة */}
          <details className="bq-house" id="visual-simulator" onToggle={(e) => setHouseOpen(e.currentTarget.open)}>
            <summary>
              <Ic n="house" size={40} />
              <span>{L('شوف دارك تطلع من الأرض، لبنة بلبنة', 'Voir votre maison sortir de terre, brique par brique')}</span>
              {ico('arrow')}
            </summary>
            {houseOpen && (
              <div className="bq-house-in">
                <div className="bq-house-bar">
                  <button
                    type="button"
                    aria-pressed={auto}
                    className={auto ? 'is-on' : undefined}
                    onClick={() => {
                      if (!auto && sel >= LBINA_STAGES) setSel(1)
                      setAuto(!auto)
                    }}
                  >
                    {auto ? L('وقّف العرض', 'Arrêter la démonstration') : L('شغّل العرض لبنة بلبنة', 'Lancer la démonstration')}
                  </button>
                  <button type="button" onClick={() => choose(plan.next?.stage ?? LBINA_STAGES)}>
                    {L('ارجع للّبنة متاع فلوسي', 'Revenir à ma brique')}
                  </button>
                  <button type="button" aria-pressed={cutaway} className={cutaway ? 'is-on' : undefined} onClick={() => setCutaway(!cutaway)}>
                    {L('المقطع من داخل', 'Vue en coupe')}
                  </button>
                  <span className="bq-house-n">
                    {L('اللبنة', 'Brique')} <bdi>{stageNo(sel)}</bdi> {L('من', 'sur')} <bdi>{LBINA_STAGES}</bdi>
                  </span>
                </div>
                <div className="lbina-canvas">
                  <LbinaHouse stage={sel} cutaway={cutaway} label={copy.houseLabel} texts={copy.svg} />
                </div>
              </div>
            )}
          </details>
        </div>
      </section>

      {/* ============ باقات الانطلاق ============ */}
      <section className="bq-packs" id="packs" aria-labelledby="bq-packs-t">
        <div className="container">
          <div className="bq-sec-head" data-reveal>
            <h2 id="bq-packs-t">
              {L('عندك شويّة فلوس؟ ', 'Un peu d’argent de côté ? ')}
              <span>{L('ابدأ بباقة', 'Commencez par un pack')}</span>
            </h2>
            <p>
              {L(
                'الفلوس المخبّية تذوب والأسوام تطلع كل عام. حطّهم في لبنات، وكلّ باقة توقف في محطة آمنة.',
                'L’argent qui dort fond, et les prix montent chaque année. Placez-le en briques : chaque pack s’arrête sur un arrêt sûr.',
              )}
            </p>
          </div>
          <ul className="bq-pack-list" id="starter-packs">
            {data.packs.map((p) => {
              const best = !!p.best
              const sum = plan.cumul[p.to - 1] ?? 0
              return (
                <li key={p.to} className={`bq-pack${best ? ' bq-pack--best' : ''}`}>
                  <div className="bq-pack-top">
                    <span className="bq-pack-ic">
                      <Ic n={p.ic} />
                    </span>
                    <p>
                      <small>
                        {L('اللبنات', 'Briques')} <bdi>01</bdi> {ico('arrow')} <bdi>{stageNo(p.to)}</bdi>
                      </small>
                      {p.tag && <b>{p.tag}</b>}
                    </p>
                    {best && <span className="bq-pack-best">{p.best}</span>}
                  </div>
                  <h3>
                    <Latin text={p.title} fr={fr} />
                  </h3>
                  <p className="bq-pack-x">
                    <Latin text={p.desc} fr={fr} />
                  </p>
                  <ol className="bq-pack-bar" aria-hidden="true">
                    {data.stages.map((s) => (
                      <li key={s.id} className={[s.id <= p.to ? 'is-on' : '', s.checkpoint ? 'is-safe' : ''].filter(Boolean).join(' ') || undefined} />
                    ))}
                  </ol>
                  <p className="bq-pack-v">
                    <b>
                      <bdi>{nb(sum)}</bdi>
                    </b>{' '}
                    {dt}{' '}
                    <small>
                      {L('لدار', 'Pour une maison de')} <bdi>{plan.area}</bdi> {L('م²', 'm²')} · {taxShort}
                    </small>
                  </p>
                  <span className={`ds-words${best ? ' ds-words--dark' : ''}`}>{words(sum)}</span>
                  <button
                    type="button"
                    className="bq-pack-go"
                    onClick={() => {
                      choose(p.to)
                      document.getElementById('house')?.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' })
                    }}
                  >
                    {L('شوف لبناتها', 'Voir ses briques')} {ico('arrow')}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* ============ شكون معاك ============ */}
      <section className="bq-crew-sec" id="team" aria-labelledby="bq-crew-t">
        <div className="container">
          <div className="bq-sec-head" data-reveal>
            <h2 id="bq-crew-t">
              {L('شكون معاك ', 'Qui est avec vous ')}
              <span>{L('في كلّ لبنة؟', 'à chaque brique ?')}</span>
            </h2>
            <p>
              {L(
                'اللّبنة تنسّق وتتابع من الأوّل للآخر، وانت تختار المعماري والمزوّدين من نفس المنصّة.',
                'AL LABINA coordonne et suit tout, du début à la fin ; vous choisissez l’architecte et les fournisseurs sur la même plateforme.',
              )}
            </p>
          </div>
          <ul className="bq-crew" id="intervenants">
            {data.crew.map((c) => (
              <li key={c.href}>
                <Link className="bq-crew-c" href={c.href}>
                  <span className="bq-crew-ic">
                    <Ic n={c.ic} />
                  </span>
                  <b>{c.name}</b>
                  <span className="bq-crew-r">{c.role}</span>
                  {c.st && <span className="bq-crew-st">{digits(c.st)}</span>}
                  <span className="bq-crew-go">
                    {c.go} {ico('arrow')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ============ النداء الأخير ============ */}
      <section className="bq-end" aria-labelledby="bq-end-t">
        <div className="container">
          <div className="bq-end-card" data-reveal>
            <span className="bq-end-ic" aria-hidden="true">
              <Ic n="key" size={80} />
            </span>
            <div className="bq-end-txt">
              <h2 id="bq-end-t">
                {fr ? (
                  'Votre maison n’attend pas les 180 000 DT. Elle commence aujourd’hui, avec ce que vous avez.'
                ) : (
                  <>
                    دارك ما تستنّاش الـ <bdi>180</bdi> مليون. تبدا اليوم، بلّي عندك.
                  </>
                )}
              </h2>
              <p>
                {L(
                  'عقد على قدّ كلّ لبنة، خدمة مهندسين، ومتابعة لكلّ مليم تحطّو في دارك.',
                  'Un contrat à la mesure de chaque brique, le travail d’ingénieurs, et le suivi de chaque millime placé dans votre maison.',
                )}
              </p>
              <p className="bq-end-links">
                <button type="button" onClick={print}>
                  {L('اطبع الخطّة كاملة', 'Imprimer le plan complet')}
                </button>
                <Link href={`${to('/simulateur')}?kind=construction`}>{L('الحاسبة المفصّلة', 'La calculatrice détaillée')}</Link>
                <Link href={to('/etapes')}>{L('مراحل البني الكبار', 'Les grandes étapes de la construction')}</Link>
              </p>
            </div>
            <div className="bq-end-acts">
              {startBtn(undefined, true)}
              <a className="bq-btn bq-btn--ghost" href={waHref} target="_blank" rel="noopener noreferrer">
                <Ic n="phone" size={30} />
                <span>{L('كلّمنا على واتساب', 'Écrivez-nous sur WhatsApp')}</span>
              </a>
            </div>
          </div>
          <p className="bq-note">
            {data.tax === 'ht'
              ? L('أرقام تقريبية بلا أداءات (HT)، تتبدّل حسب المساحة والتشطيب. السوم النهائي يتثبّت في الديفي بعد الدراسة.', 'Chiffres indicatifs HT, selon la surface et la finition. Le prix final est fixé dans le devis après étude.')
              : L('أرقام تقريبية بالأداءات (TTC)، تتبدّل حسب المساحة والتشطيب. السوم النهائي يتثبّت في الديفي بعد الدراسة.', 'Chiffres indicatifs TTC, selon la surface et la finition. Le prix final est fixé dans le devis après étude.')}
          </p>
        </div>
      </section>

      {/* الدفتر اللي يتطبع: برّا الصفحة (body)، يتحضّر وقت الطباعة برك */}
      {printing &&
        createPortal(
          <section id="lbina-booklet" className="bq-booklet" dir={fr ? 'ltr' : 'rtl'} lang={locale} aria-hidden="true">
            <header className="bq-booklet-head">
              <div>
                <p className="bq-booklet-co">
                  {company.name} — {copy.booklet.program}
                </p>
                <p>
                  {company.form} — <bdi dir="ltr">RNE : {company.rne}</bdi>
                </p>
                <p>
                  {company.address} · {copy.booklet.phone} <bdi dir="ltr">{company.phone}</bdi>
                </p>
              </div>
              <div className="bq-booklet-date">
                <h2>{L(`خطّة الـ ${LBINA_STAGES} لبنة — «لبنة بلبنة»`, `Le plan des ${LBINA_STAGES} briques — « Brique par brique »`)}</h2>
                <p>
                  {copy.booklet.date} <bdi dir="ltr">{new Date().toLocaleDateString('fr-FR')}</bdi>
                </p>
              </div>
            </header>
            <p>
              {L('الدار:', 'Maison :')} <bdi>{plan.area}</bdi> {L('م²', 'm²')} · {L('التشطيب:', 'Finition :')} {rateLabel} (<bdi>{nb(plan.rate)}</bdi> {L('د.ت/م²', 'DT/m²')}) · {L('الكلّ:', 'Total :')} <bdi>{nb(plan.total)}</bdi> {dt}{' '}
              {taxShort} · {L('عندك اليوم:', 'Aujourd’hui :')} <bdi>{nb(plan.cash)}</bdi> {dt} · {L('كل شهر:', 'Par mois :')} <bdi>{nb(plan.monthly)}</bdi> {dt}
            </p>
            <p className="bq-booklet-words">
              {L('الكلّ', 'Total')}
              {colon}
              {words(plan.total)} — {L('عندك اليوم', 'Aujourd’hui')}
              {colon}
              {words(plan.cash)}
            </p>
            <table>
              <thead>
                <tr>
                  <th>{L('اللبنة', 'Brique')}</th>
                  <th>{L('شنوّة', 'Contenu')}</th>
                  <th>{L('الكلفة', 'Coût')}</th>
                  <th>{L('المجموع', 'Cumul')}</th>
                  <th>{L('المدّة', 'Durée')}</th>
                  <th>{L('وين وصلت', 'Où vous en êtes')}</th>
                </tr>
              </thead>
              <tbody>
                {data.stages.map((s) => (
                  <tr key={s.id} className={s.checkpoint ? 'is-safe' : undefined}>
                    <td>{stageNo(s.id)}</td>
                    <td>
                      {s.title}
                      {s.checkpoint ? L(' — محطة آمنة', ' — arrêt sûr') : ''}
                    </td>
                    <td>
                      <bdi>{nb(plan.costs[s.id - 1])}</bdi> {dt}
                    </td>
                    <td>
                      <bdi>{nb(plan.cumul[s.id - 1])}</bdi> {dt}
                    </td>
                    <td>
                      <bdi>{s.days}</bdi> {bqDays(s.days, fr)}
                    </td>
                    <td>{statusOf(s.id).short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              {data.tax === 'ht'
                ? L('أرقام تقريبية بلا أداءات (HT)، تتبدّل حسب المساحة والتشطيب. السوم النهائي يتثبّت في الديفي بعد الدراسة.', 'Chiffres indicatifs HT, selon la surface et la finition. Le prix final est fixé dans le devis après étude.')
                : L('أرقام تقريبية بالأداءات (TTC)، تتبدّل حسب المساحة والتشطيب. السوم النهائي يتثبّت في الديفي بعد الدراسة.', 'Chiffres indicatifs TTC, selon la surface et la finition. Le prix final est fixé dans le devis après étude.')}
            </p>
            <footer className="bq-booklet-foot">
              <p>{copy.booklet.principle}</p>
              <div>
                <strong>{copy.booklet.stamp}</strong>
                <bdi dir="ltr">
                  RNE : {company.rne} — {company.city}
                </bdi>
              </div>
            </footer>
          </section>,
          document.body,
        )}
    </>
  )
}
