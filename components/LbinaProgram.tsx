'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import AmountWords from '@/components/AmountWords'
import { CitizenLink } from '@/components/HeaderAccount'
import Icon, { type IconName } from '@/components/Icon'
import LbinaHouse from '@/components/LbinaHouse'
import { btnGhost, btnGold } from '@/components/ui'
import { companyWhatsappHref } from '@/lib/company'
import { formatNumber, formatPercent, isolateNumbers, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import {
  LBINA_PHASES,
  LBINA_STAGES,
  LBINA_WHO,
  LBINA_WHO_PATH,
  checkpointCount,
  filterStages,
  lbinaPlan,
  lbinaToken,
  nextSafe,
  stageNo,
  stageStatus,
  type LbinaFilter,
  type LbinaParams,
  type LbinaStandingCode,
  type LbinaWho,
} from '@/lib/lbina'
import { labelOf, lbinaStageWaText, lbinaWaText, monthsText, stageList, stageText, tpl } from '@/lib/lbina-text'

/** العرض التلقائي: قدّاش تقعد كلّ مرحلة (كيما ملفّو) */
export const AUTO_MS = 1350

const WHO_ICONS: Record<LbinaWho, IconName> = { equipe: 'helmet', architecte: 'architect', annuaire: 'building', fournisseurs: 'store', banque: 'bank' }
const PACK_ICONS: IconName[] = ['route', 'shield', 'roof']

export type LbinaCompany = { name: string; form: string; rne: string; address: string; phone: string; city: string }

/**
 * برنامج «لبنة بلبنة» (05/12/2026) — ملفّ صاحب المشروع 20.html «كيف ما هو»، بشكل المنصّة: حاسبة «حسب جيبك» (المساحة،
 * المستوى، الفلوس الحاضرة، الادخار الشهري)، النتيجة الفورية، رسم الدار اللي تتبنى في 20 مرحلة، خارطة العشرين، المتدخّلين
 * في كلّ مرحلة، باقات الانطلاق، ودفتر يتطبع. الأرقام والنصوص من الإدارة (/admin/lbina)، والحساب في lib/lbina.ts.
 *
 * كلّ رقم معزول (formatNumber، tpl) باش ما ينقلبش وسط العربي، وما فمّاش إيموجي ولا أسهم بالحروف: رسوم (Icon).
 */
export default function LbinaProgram({
  locale,
  t,
  params,
  hasBanks,
  cats,
  company,
}: {
  locale: Locale
  t: Dict['lbina']
  params: LbinaParams
  /** فمّا بنك شريك في الدليل؟ بلاش، «البنوك الشريكة» ورابط التمويل ما يبانوش (أوديت 06/12/2026) */
  hasBanks: boolean
  /** أصناف الكاتالوج الظاهرة: الرمز ← الاسم */
  cats: Record<string, string>
  company: LbinaCompany
}) {
  const stops = checkpointCount(params.stages)
  const base = { stages: LBINA_STAGES, stops }
  const rateOf = (code: LbinaStandingCode) => params.standings.find((s) => s.code === code)?.rate ?? params.standings[0].rate

  const [area, setArea] = useState(params.defaultArea)
  const [standing, setStanding] = useState<LbinaStandingCode>(params.standings[0].code)
  const [cash, setCash] = useState(params.cash.start)
  const [cashText, setCashText] = useState(String(params.cash.start))
  const [monthly, setMonthly] = useState(params.monthly.start)
  const planOf = (next: { area?: number; standing?: LbinaStandingCode; cash?: number; monthly?: number }) =>
    lbinaPlan(params, { area: next.area ?? area, rate: rateOf(next.standing ?? standing), cash: next.cash ?? cash, monthly: next.monthly ?? monthly })
  const plan = useMemo(() => planOf({}), [params, area, standing, cash, monthly]) // eslint-disable-line react-hooks/exhaustive-deps

  const [selected, setSelected] = useState(() => Math.max(1, plan.unlocked))
  const [auto, setAuto] = useState(false)
  const [cutaway, setCutaway] = useState(true)
  const [filter, setFilter] = useState<LbinaFilter>('all')
  const [printDate, setPrintDate] = useState('')
  const visual = useRef<HTMLElement>(null)

  // تاريخ الدفتر: في المتصفّح برك (الصفحة محفوظة عند الخادم)
  useEffect(() => {
    const now = new Date()
    setPrintDate([now.getDate(), now.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') + `/${now.getFullYear()}`)
  }, [])

  // العرض التلقائي: مرحلة كلّ 1,35 ثانية، ويوقف في العشرين
  useEffect(() => {
    if (!auto) return
    const id = window.setInterval(() => setSelected((s) => Math.min(LBINA_STAGES, s + 1)), AUTO_MS)
    return () => window.clearInterval(id)
  }, [auto])
  useEffect(() => {
    if (auto && selected >= LBINA_STAGES) setAuto(false)
  }, [auto, selected])

  /** المساحة، المستوى ولّا الفلوس تبدّلو: المصوّر يمشي للمرحلة اللي توصلّها فلوسو (كيما ملفّو) */
  const change = (next: { area?: number; standing?: LbinaStandingCode; cash?: number }) => {
    const total = (next.area ?? area) * rateOf(next.standing ?? standing)
    const money = Math.max(0, Math.min(total, next.cash ?? cash))
    if (next.area !== undefined) setArea(next.area)
    if (next.standing !== undefined) setStanding(next.standing)
    setCash(money)
    setCashText(String(money))
    setAuto(false)
    setSelected(Math.max(1, planOf({ ...next, cash: money }).unlocked))
  }
  const typeCash = (raw: string) => {
    const digits = raw.replace(/[^\d]/g, '').slice(0, 8)
    setCashText(digits)
    if (!digits) return
    const money = Math.max(params.cash.min, Math.min(plan.total, Number(digits)))
    setCash(money)
    setAuto(false)
    setSelected(Math.max(1, planOf({ cash: money }).unlocked))
  }
  const pick = (id: number) => {
    setAuto(false)
    setSelected(Math.max(1, Math.min(LBINA_STAGES, id)))
  }
  const preview = (id: number) => {
    pick(id)
    visual.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const toggleAuto = () => {
    if (!auto && selected >= LBINA_STAGES) setSelected(1)
    setAuto(!auto)
  }

  const money = (n: number) => formatNumber(n)
  const dt = locale === 'fr' ? 'DT' : 'د.ت'
  // أوديت 05/12/2026 العشية (المشكل 4): الأسوام بالأداء ولّا بلاه — صاحب المشروع: «بالأداء TTC»
  const taxLabel = params.tax === 'ht' ? t.taxHt : t.taxTtc
  // «كلفة هذه اللبنة: …» — الفرنسي فيه فراغ قبل النقطتين
  const colon = locale === 'fr' ? ' : ' : ': '
  const stage = params.stages[selected - 1]
  // البنوك (أوديت 06/12/2026): ما نوعدوش بـ«البنوك الشريكة» قبل ما يمضي أوّل بنك
  const whoShown = (list: readonly LbinaWho[]): LbinaWho[] => list.filter((w) => hasBanks || w !== 'banque')
  const text = stageText(stage, locale)
  const status = stageStatus(plan, selected)
  const phaseOf = (code: string) => {
    const phase = params.phases.find((p) => p.code === code)
    return phase ? isolateNumbers(labelOf(phase, locale)) : ''
  }
  const reached = plan.unlocked > 0 ? params.stages[plan.unlocked - 1] : null
  const standingLabel = labelOf(params.standings.find((s) => s.code === standing) ?? params.standings[0], locale)
  const to = (path: string) => `/${locale}${path}`
  // «ابدأ بأوّل لبنة»: استمارة الطلب، بالمساحة والفلوس معبّيين والملخّص في الوصف (الإدارة تقراه في الدوسي)
  const startHref = `${to('/citoyen/demandes/nouvelle')}?${new URLSearchParams({ travaux: 'construction', surface: String(plan.area), budget: String(plan.cash), lbina: lbinaToken(plan) }).toString()}`
  // الزائر (ولّا حساب بلا فضاء حريف) يتعدّى على التسجيل ويرجع للاستمارة بنفس الأرقام: الصفحة مخبّية، والحساب يتعرف في المتصفّح
  const signupHref = `${to('/citoyen/entrer')}?next=${encodeURIComponent(startHref)}`
  const waHref = companyWhatsappHref(lbinaWaText(t, plan))
  const shown = filterStages(params, plan, filter)
  const filters: [LbinaFilter, string][] = [
    ['all', tpl(t.filterAll, base)],
    ['affordable', t.filterAffordable],
    ['checkpoints', tpl(t.filterCheckpoints, base)],
    ...LBINA_PHASES.map((code): [LbinaFilter, string] => {
      const ids = params.stages.filter((s) => s.phase === code).map((s) => s.id)
      return [code, `${phaseOf(code)}${ids.length > 0 ? ` ${ltr(`(${ids[0]}–${ids[ids.length - 1]})`)}` : ''}`]
    }),
  ]
  const statusPill = (id: number) => {
    const s = stageStatus(plan, id)
    if (s.kind === 'funded') return { cls: 'lbina-pill-ok', icon: 'check' as IconName, label: t.cardFunded }
    if (s.kind === 'partial') return { cls: 'lbina-pill-part', icon: 'clock' as IconName, label: tpl(t.cardPartial, { pct: formatPercent(s.pct) }) }
    return { cls: 'lbina-pill-wait', icon: 'lock' as IconName, label: t.cardWait }
  }
  const anchors: [string, string][] = [
    ['pocket-config', t.anchors.pocket],
    ['visual-simulator', tpl(t.anchors.visual, base)],
    ['roadmap-20', tpl(t.anchors.roadmap, base)],
    ['intervenants', t.anchors.who],
    ['starter-packs', t.anchors.packs],
  ]
  const stepHead = (n: number, title: string) => (
    <h3 className="flex items-center gap-2.5 text-base font-bold text-ink">
      <span className="sim-step-num num" aria-hidden="true">
        {n}
      </span>
      {title}
    </h3>
  )

  return (
    <>
      {/* ══ الدفتر اللي يتطبع (A4): يبان على الورقة برك ══ */}
      <section id="lbina-booklet" className="lbina-booklet print-doc" aria-hidden="true">
        <header className="flex items-start justify-between gap-4 border-b-2 border-ink pb-3">
          <div>
            <p className="display text-lg font-extrabold text-ink">
              {company.name} — {t.booklet.program}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              {company.form} — {ltr(`RNE : ${company.rne}`)}
            </p>
            <p className="text-[11px] text-ink-soft">
              {company.address} · {t.booklet.phone} {ltr(company.phone)}
            </p>
          </div>
          <div className="text-end">
            <p className="display text-base font-extrabold text-ink">{tpl(t.booklet.title, base)}</p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              {t.booklet.date} <span className="num">{ltr(printDate)}</span>
            </p>
          </div>
        </header>
        <dl className="mt-3 grid grid-cols-4 gap-3 rounded-lg border border-line-strong p-3 text-sm">
          <div>
            <dt className="text-[10px] text-muted">{t.booklet.model}</dt>
            <dd className="font-bold">{tpl(t.booklet.modelValue, { area: money(plan.area), standing: standingLabel })}</dd>
          </div>
          <div>
            <dt className="text-[10px] text-muted">{t.booklet.cash}</dt>
            <dd className="font-bold">
              <span className="num">
                {money(plan.cash)} {dt}
              </span>
              <AmountWords amount={plan.cash} locale={locale} className="text-[10px] leading-4" />
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-muted">{t.booklet.unlocked}</dt>
            <dd className="font-bold">{tpl(t.booklet.unlockedValue, { n: ltr(String(plan.unlocked)), stages: LBINA_STAGES })}</dd>
          </div>
          <div>
            <dt className="text-[10px] text-muted">{tpl(t.booklet.total, base)}</dt>
            <dd className="font-bold">
              <span className="num">
                {money(plan.total)} {dt}
              </span>
              <AmountWords amount={plan.total} locale={locale} className="text-[10px] leading-4" />
              <span className="block text-[10px] font-semibold">{taxLabel}</span>
            </dd>
          </div>
        </dl>
        <table className="lbina-booklet-table mt-3 w-full text-start text-[11px]">
          <thead>
            <tr>
              <th>{t.booklet.thNo}</th>
              <th>{t.booklet.thStage}</th>
              <th>{t.booklet.thPhase}</th>
              <th>{t.booklet.thCost}</th>
              <th>{t.booklet.thCumul}</th>
              <th>{t.booklet.thStop}</th>
              <th>{t.booklet.thStatus}</th>
            </tr>
          </thead>
          <tbody>
            {params.stages.map((s) => {
              const st = stageStatus(plan, s.id)
              return (
                <tr key={s.id} className={st.kind === 'funded' ? 'is-funded' : undefined}>
                  <td className="num text-center font-bold">{ltr(stageNo(s.id))}</td>
                  <td className="font-bold">{isolateNumbers(stageText(s, locale).title)}</td>
                  <td>{phaseOf(s.phase)}</td>
                  <td className="num font-bold">{money(plan.costs[s.id - 1])}</td>
                  <td className="num">{money(plan.cumul[s.id - 1])}</td>
                  <td className="text-center">{s.checkpoint ? t.booklet.stopYes : '—'}</td>
                  <td className="font-bold">{st.kind === 'funded' ? t.booklet.statusFunded : st.kind === 'partial' ? t.booklet.statusPartial : t.booklet.statusNext}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="avoid-break mt-4 flex items-center justify-between gap-4 border-t border-line-strong pt-3 text-[11px] text-ink-soft">
          <p className="max-w-xl leading-5">{t.booklet.principle}</p>
          <div className="rounded-lg border border-ink px-5 py-2.5 text-center">
            <strong className="block text-ink">{t.booklet.stamp}</strong>
            <span className="num text-[10px]">{ltr(`RNE : ${company.rne} — ${company.city}`)}</span>
          </div>
        </div>
      </section>

      {/* ══ الواجهة ══ */}
      <section id="lbina-hero" className="lbina-hero no-print">
        <div className="mx-auto max-w-6xl px-4 py-9 sm:py-14">
          <p className="lbina-eyebrow">
            <Icon name="bricks" className="size-4" />
            {tpl(t.eyebrow)}
          </p>
          <h1 className="display mt-4 max-w-4xl text-3xl leading-[1.3] font-extrabold text-white sm:text-5xl sm:leading-[1.25]">
            {t.h1a}
            <span className="hero-hl block">{tpl(t.h1b, base)}</span>
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-white/80 sm:text-lg">{tpl(t.lede, base)}</p>
          <div className="mt-6 grid gap-2 sm:flex sm:flex-wrap">
            <CitizenLink id="lbina-start" citizenHref={startHref} visitorHref={signupHref} className={`${btnGold} min-h-12 gap-2`}>
              <Icon name="bricks" className="size-5" />
              {t.start}
            </CitizenLink>
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="lbina-btn-dark">
              <Icon name="chat" className="size-5" />
              {t.whatsapp}
            </a>
            <button type="button" onClick={() => window.print()} className="lbina-btn-dark">
              <Icon name="file" className="size-5" />
              {tpl(t.print, base)}
            </button>
          </div>
          <nav aria-label={t.anchorsLabel} className="mt-6 flex flex-wrap gap-2">
            {anchors.map(([id, label]) => (
              <a key={id} href={`#${id}`} className="lbina-anchor">
                {label}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <div className="no-print mx-auto max-w-6xl px-4">
        {/* ══ حاسبة «حسب جيبك» + النتيجة ══ */}
        <section id="pocket-config" className="lbina-section grid gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-line bg-surface p-4 sm:p-6 lg:col-span-7">
            <h2 className="display text-xl font-extrabold text-brand-deep sm:text-2xl">{t.anchors.pocket}</h2>

            <fieldset className="mt-5 min-w-0 border-0 p-0">
              <legend className="mb-3 p-0">{stepHead(1, t.areaStep)}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {params.areas.map((a) => (
                  <label key={a.m2} className="sim-choice sim-choice-tile">
                    <input type="radio" name="lbina-area" value={a.m2} checked={area === a.m2} onChange={() => change({ area: a.m2 })} className="sr-only" />
                    <span className="sim-tick" aria-hidden="true">
                      <Icon name="check" className="size-3.5" />
                    </span>
                    <span className="num text-lg leading-none font-extrabold">
                      {money(a.m2)} <span className="text-xs font-bold">{t.m2}</span>
                    </span>
                    <span className="text-xs text-muted">{isolateNumbers(labelOf(a, locale))}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6 min-w-0 border-0 p-0">
              <legend className="mb-3 p-0">{stepHead(2, t.standingStep)}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {params.standings.map((s) => (
                  <label key={s.code} className="sim-choice sim-choice-tile">
                    <input type="radio" name="lbina-standing" value={s.code} checked={standing === s.code} onChange={() => change({ standing: s.code })} className="sr-only" />
                    <span className="sim-tick" aria-hidden="true">
                      <Icon name="check" className="size-3.5" />
                    </span>
                    <span className="pe-6 text-sm leading-6 font-bold">{labelOf(s, locale)}</span>
                    <span className="text-xs text-muted">{tpl(t.rateHint, { rate: money(s.rate) })}</span>
                    <AmountWords amount={s.rate} locale={locale} className="text-[11px]" />
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-6">
              <div className="mb-0 flex flex-wrap items-center justify-between gap-2">
                {stepHead(3, t.cashStep)}
                <label className="sim-area-value">
                  <span className="sr-only">{t.cashLabel}</span>
                  <input
                    id="lbina-cash"
                    inputMode="numeric"
                    dir="ltr"
                    value={cashText}
                    onChange={(e) => typeCash(e.target.value)}
                    onBlur={() => setCashText(String(plan.cash))}
                    className="lbina-cash-input num"
                  />
                  <span className="text-xs font-bold">{dt}</span>
                </label>
              </div>
              <input
                type="range"
                min={Math.min(params.cash.min, plan.total)}
                max={plan.total}
                step={params.cash.step}
                value={plan.cash}
                onChange={(e) => change({ cash: Number(e.target.value) })}
                aria-label={t.cashLabel}
                className="sim-range lbina-range"
              />
              <AmountWords amount={plan.cash} locale={locale} />
              <div className="mt-3 flex flex-wrap gap-2">
                {params.cash.quick.map((q) => (
                  <button key={q.amount} type="button" aria-pressed={plan.cash === q.amount} onClick={() => change({ cash: q.amount })} className="sim-preset">
                    {isolateNumbers(labelOf(q, locale)) || money(q.amount)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-0 flex flex-wrap items-center justify-between gap-2">
                {stepHead(4, t.monthlyStep)}
                <output htmlFor="lbina-monthly" className="sim-area-value" aria-live="polite">
                  <span className="num">{money(monthly)}</span>
                  <span className="text-xs font-bold">{t.perMonth}</span>
                </output>
              </div>
              <input
                id="lbina-monthly"
                type="range"
                min={params.monthly.min}
                max={params.monthly.max}
                step={params.monthly.step}
                value={monthly}
                onChange={(e) => setMonthly(Number(e.target.value))}
                aria-label={t.monthlyStep}
                className="sim-range lbina-range"
              />
              <AmountWords amount={monthly} locale={locale} />
            </div>
          </div>

          {/* النتيجة: بطاقة فحمية */}
          <div id="lbina-verdict" className="sim-dark flex flex-col gap-4 rounded-2xl p-4 sm:p-6 lg:col-span-5" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="sim-dark-eyebrow">{t.verdictTitle}</p>
              <span className="sim-dark-badge">
                {tpl(t.totalBadge, { area: money(plan.area) })} <span className="num">{money(plan.total)}</span> {dt}
              </span>
            </div>
            <AmountWords amount={plan.total} locale={locale} className="-mt-3 text-end" />
            <p id="lbina-tax" className="-mt-3 text-end text-xs font-semibold text-gold-light">
              {taxLabel}
            </p>

            <div>
              <p className="text-sm text-white/75">{t.canDo}</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span id="lbina-unlocked" className="num display text-6xl leading-none font-extrabold text-gold-light">
                  {ltr(String(plan.unlocked))}
                </span>
                <span className="display text-lg font-bold text-white">{tpl(t.fullStages, base)}</span>
                <span className="sim-dark-badge">{tpl(t.ofHouse, { pct: formatPercent(plan.pctOfHouse) })}</span>
              </p>
            </div>

            <div className="sim-dark-box rounded-xl p-3.5">
              {plan.next === null ? (
                <p className="flex items-center gap-2 text-sm leading-7 font-bold text-[#7ee2a8]">
                  <Icon name="key" className="size-5" />
                  {tpl(t.reachAll, base)}
                </p>
              ) : reached ? (
                <p className="text-sm leading-7 text-white">
                  {t.reach} <strong className="text-gold-light">{tpl(t.reachStage, { no: ltr(stageNo(reached.id)), title: isolateNumbers(stageText(reached, locale).title) })}</strong>
                </p>
              ) : (
                <p className="text-sm leading-7 text-white">{tpl(t.reachNone, { pct: formatPercent(plan.next.pct), title: isolateNumbers(stageText(params.stages[0], locale).title) })}</p>
              )}
              {plan.next && (
                <div className="mt-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                    <span className="text-white/75">
                      {reached
                        ? tpl(t.left, { amount: money(plan.remainder), pct: formatPercent(plan.next.pct), n: ltr(String(plan.next.stage)) })
                        : tpl(t.progressFirst, { n: ltr(String(plan.next.stage)) })}
                    </span>
                    <strong className="text-gold-light">
                      {reached ? tpl(t.missing, { amount: money(plan.next.missing), n: ltr(String(plan.next.stage)) }) : tpl(t.missingFirst, { amount: money(plan.next.missing) })}
                    </strong>
                  </div>
                  <div className="lbina-bar mt-2" role="presentation">
                    <span style={{ inlineSize: `${Math.min(100, plan.next.pct)}%` }} />
                  </div>
                </div>
              )}
            </div>

            <p id="lbina-safe" className={`lbina-safe ${plan.safe.kind === 'next' ? 'is-tip' : ''}`}>
              <Icon name={plan.safe.kind === 'next' ? 'info' : 'shield'} className="mt-0.5 size-5" />
              <span>
                {plan.safe.kind === 'full' && (
                  <>
                    <strong>{t.safeFullTitle}</strong> {tpl(t.safeFull, base)}
                  </>
                )}
                {plan.safe.kind === 'here' && (
                  <>
                    <strong>{tpl(t.safeHereTitle, { n: ltr(String(plan.safe.stage)) })}</strong> {tpl(t.safeHere)}
                  </>
                )}
                {plan.safe.kind === 'next' && (
                  <>
                    <strong>{t.safeNextTitle}</strong> {tpl(t.safeNext, { n: ltr(String(plan.safe.stage)), amount: money(plan.safe.cost), duration: monthsText(t, plan.safe.months) })}
                  </>
                )}
              </span>
            </p>

            <dl className="grid grid-cols-2 gap-3">
              <div className="sim-dark-box rounded-xl p-3">
                <dt className="flex items-center gap-1.5 text-xs text-white/70">
                  <Icon name="lock" className="size-4" />
                  {tpl(t.toLock, { n: ltr(String(params.lockStage)) })}
                </dt>
                <dd className="mt-1 text-sm font-bold text-white">{plan.monthsToLock === 0 ? t.fundedLock : tpl(t.afterMonths, { months: ltr(String(plan.monthsToLock)) })}</dd>
              </div>
              <div className="sim-dark-box rounded-xl p-3">
                <dt className="flex items-center gap-1.5 text-xs text-white/70">
                  <Icon name="key" className="size-4" />
                  {tpl(t.toKey, { n: ltr(String(LBINA_STAGES)) })}
                </dt>
                <dd className="mt-1 text-sm font-bold text-white">{plan.monthsToKey === 0 ? tpl(t.fundedKey) : tpl(t.overMonths, { months: ltr(String(plan.monthsToKey)) })}</dd>
              </div>
            </dl>
            {plan.monthsToKey > 0 && hasBanks && (
              <Link href={to('/financement')} className="-mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-gold-light underline underline-offset-4">
                <Icon name="bank" className="size-4" />
                {t.bankLink}
              </Link>
            )}

            <div className="mt-auto grid gap-2">
              <a href="#visual-simulator" className={`${btnGold} min-h-12 gap-2`}>
                <Icon name="play" className="size-5" />
                {t.seeBuild}
              </a>
              <CitizenLink citizenHref={startHref} visitorHref={signupHref} className="lbina-btn-dark">
                <Icon name="bricks" className="size-5" />
                {t.start}
              </CitizenLink>
            </div>
          </div>
        </section>

        {/* ══ المصوّر: الدار تتبنى مرحلة بمرحلة ══ */}
        <section id="visual-simulator" ref={visual} className="lbina-section scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="lbina-kicker">{tpl(t.visualEyebrow, base)}</p>
              <h2 className="display mt-1 text-2xl font-extrabold text-brand-deep sm:text-3xl">{t.visualTitle}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-ink-soft">{t.visualLede}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button id="lbina-auto" type="button" onClick={toggleAuto} aria-pressed={auto} className={`${auto ? btnGold : btnGhost} min-h-11 gap-2 text-sm`}>
                <Icon name={auto ? 'pause' : 'play'} className="size-4" />
                {auto ? t.autostop : tpl(t.autoplay, base)}
              </button>
              <button id="lbina-mine" type="button" onClick={() => pick(Math.max(1, plan.unlocked))} className={`${btnGhost} min-h-11 gap-2 text-sm`}>
                <Icon name="coins" className="size-4" />
                {t.myStage}
              </button>
              <button id="lbina-cutaway" type="button" onClick={() => setCutaway(!cutaway)} aria-pressed={cutaway} className={`${btnGhost} min-h-11 gap-2 text-sm`}>
                <Icon name="layers" className="size-4" />
                {cutaway ? t.cutawayOn : t.cutawayOff}
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-line bg-surface p-3 sm:p-5 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span id="lbina-brick" className="lbina-brick num">
                    {tpl(t.brick, { no: ltr(stageNo(selected)), stages: ltr(String(LBINA_STAGES)) })}
                  </span>
                  <span className="rounded-lg bg-surface-2 px-2.5 py-1 text-xs font-bold text-ink">{phaseOf(stage.phase)}</span>
                </div>
                {stage.checkpoint && (
                  <span className="lbina-pill lbina-pill-ok">
                    <Icon name="shield" className="size-4" />
                    {tpl(t.safeBadge)}
                  </span>
                )}
              </div>

              <div className="lbina-canvas">
                <LbinaHouse
                  stage={selected}
                  cutaway={cutaway}
                  label={tpl(t.houseLabel, base)}
                  texts={{ soil: t.svg.soil, permit: t.svg.permit, plans: t.svg.plans, congrats: t.svg.congrats, done: tpl(t.svg.done, { stages: ltr(String(LBINA_STAGES)) }) }}
                />
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => pick(selected - 1)} disabled={selected <= 1} className={`${btnGhost} min-h-11 gap-1.5 px-3 text-xs`}>
                  <Icon name="chevron" className="size-4 rtl:rotate-0 ltr:rotate-180" />
                  {t.prev}
                </button>
                <p className="min-w-0 text-center text-xs text-muted">
                  <span className="hidden sm:inline">{t.scrub} </span>
                  <strong id="lbina-stage-of" className="text-ink">
                    {tpl(t.stageOf, { n: ltr(String(selected)), stages: LBINA_STAGES })}
                  </strong>
                </p>
                <button type="button" onClick={() => pick(selected + 1)} disabled={selected >= LBINA_STAGES} className={`${btnGhost} min-h-11 gap-1.5 px-3 text-xs`}>
                  {t.next}
                  <Icon name="chevron" className="size-4 rtl:rotate-180" />
                </button>
              </div>
              <input
                id="lbina-scrubber"
                type="range"
                min={1}
                max={LBINA_STAGES}
                step={1}
                value={selected}
                onChange={(e) => pick(Number(e.target.value))}
                aria-label={t.scrub}
                className="sim-range lbina-range"
              />
              <div className="lbina-dots" role="group" aria-label={t.dots}>
                {params.stages.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => pick(s.id)}
                    aria-current={s.id === selected ? 'step' : undefined}
                    aria-label={tpl(t.stageTitle, { n: s.id, title: stageText(s, locale).title })}
                    title={stageText(s, locale).title}
                    className={`lbina-dot num ${s.id === selected ? 'is-selected' : s.id <= plan.unlocked ? 'is-funded' : ''} ${s.checkpoint ? 'is-safe' : ''}`}
                  >
                    {s.id}
                  </button>
                ))}
              </div>
            </div>

            {/* تفصيل المرحلة المختارة */}
            <div id="lbina-spot" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 lg:col-span-5">
              <div className="flex items-start gap-3">
                <span className="lbina-spot-num num" aria-hidden="true">
                  {ltr(stageNo(selected))}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-muted">{phaseOf(stage.phase)}</p>
                  <h3 id="lbina-spot-title" className="display mt-0.5 text-lg leading-snug font-extrabold text-brand-deep">
                    {isolateNumbers(text.title)}
                  </h3>
                </div>
              </div>
              <span className={`lbina-pill self-start ${status.kind === 'funded' ? 'lbina-pill-ok' : status.kind === 'partial' ? 'lbina-pill-part' : 'lbina-pill-wait'}`}>
                <Icon name={status.kind === 'funded' ? 'check' : 'clock'} className="size-4" />
                {status.kind === 'funded' ? t.funded : status.kind === 'partial' ? t.partial : tpl(t.wait, { months: ltr(String(status.months)) })}
              </span>

              <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                  <dt className="text-[11px] text-muted">{t.stageCost}</dt>
                  <dd className="mt-0.5 text-sm font-extrabold text-ink">
                    <span className="num">{money(plan.costs[selected - 1])}</span> <span className="text-[11px]">{dt}</span>
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                  <dt className="text-[11px] text-muted">{t.cumul}</dt>
                  <dd className="mt-0.5 text-sm font-extrabold text-ink">
                    <span className="num">{money(plan.cumul[selected - 1])}</span> <span className="text-[11px]">{dt}</span>
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                  <dt className="text-[11px] text-muted">{t.duration}</dt>
                  <dd className="mt-0.5 text-sm font-extrabold text-ink">{tpl(t.days, { n: ltr(String(stage.days)) })}</dd>
                </div>
              </dl>
              <div id="lbina-spot-words" className="-mt-2 grid gap-1 text-xs leading-5 text-muted">
                <p>
                  {t.stageCost}
                  {colon}
                  <AmountWords amount={plan.costs[selected - 1]} locale={locale} block={false} />
                </p>
                <p>
                  {t.cumul}
                  {colon}
                  <AmountWords amount={plan.cumul[selected - 1]} locale={locale} block={false} />
                </p>
              </div>

              <p className="text-sm leading-7 text-ink-soft">{isolateNumbers(text.desc)}</p>

              {text.materials.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-ink">{t.materials}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {text.materials.map((m) => (
                      <li key={m} className="rounded-lg border border-line bg-ground px-2.5 py-1 text-xs font-semibold text-ink">
                        {isolateNumbers(m)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* tous les intervenants: كلّ مرحلة بناسها، وكلّ واحد بصفحتو في المنصّة */}
              {whoShown(stage.who).length > 0 && (
                <div id="lbina-spot-who">
                  <p className="text-xs font-bold text-ink">{t.whoTitle}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {whoShown(stage.who).map((w) => (
                      <li key={w}>
                        <Link href={to(LBINA_WHO_PATH[w])} className="lbina-chip">
                          <Icon name={WHO_ICONS[w]} className="size-4" />
                          {t.who[w].name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {stage.cats.some((c) => cats[c]) && (
                <div id="lbina-spot-cats">
                  <p className="text-xs font-bold text-ink">{t.catsTitle}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {stage.cats
                      .filter((c) => cats[c])
                      .map((c) => (
                        <li key={c}>
                          <Link href={`${to('/choix')}?categorie=${c}`} className="lbina-chip">
                            <Icon name="choices" className="size-4" />
                            {cats[c]}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              <p className={`lbina-pause ${stage.checkpoint ? 'is-safe' : ''}`}>
                <Icon name={stage.checkpoint ? 'shield' : 'info'} className="mt-0.5 size-5" />
                <span>
                  <strong className="block">{stage.checkpoint ? t.pauseSafeTitle : t.pauseTipTitle}</strong>
                  {stage.checkpoint ? tpl(t.pauseSafe) : tpl(t.pauseTip, { n: ltr(String(nextSafe(params.stages, stage.id))) })}
                </span>
              </p>

              <div className="rounded-xl border border-gold-light bg-gold-soft/60 px-3.5 py-2.5 text-sm leading-7 text-ink">
                <p className="flex items-center gap-2 text-xs font-bold text-ink-soft">
                  <Icon name="sun" className="size-4" />
                  {t.motivation}
                </p>
                <p className="mt-1">{isolateNumbers(text.motivation)}</p>
              </div>

              <a
                id="lbina-ask"
                href={companyWhatsappHref(lbinaStageWaText(t, locale, plan, stage))}
                target="_blank"
                rel="noopener noreferrer"
                className={`${btnGold} mt-auto min-h-12 gap-2 text-center`}
              >
                <Icon name="chat" className="size-5" />
                {tpl(t.askStage, { n: ltr(String(selected)) })}
              </a>
            </div>
          </div>
        </section>

        {/* ══ خارطة العشرين لبنة ══ */}
        <section id="roadmap-20" className="lbina-section scroll-mt-20">
          <p className="lbina-kicker">{tpl(t.roadmapEyebrow, { stages: ltr(String(LBINA_STAGES)) })}</p>
          <h2 className="display mt-1 text-2xl font-extrabold text-brand-deep sm:text-3xl">{tpl(t.roadmapTitle, base)}</h2>
          <p className="mt-2 text-sm leading-7 text-ink-soft">{t.roadmapHint}</p>

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t.filtersLabel}>
            {filters.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className="sim-preset min-h-10">
                {label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-line-strong p-8 text-center text-sm font-semibold text-muted">{t.empty}</p>
          ) : (
            <ol id="lbina-cards" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {shown.map((s) => {
                const pill = statusPill(s.id)
                const kind = stageStatus(plan, s.id).kind
                return (
                  <li key={s.id}>
                    <button type="button" onClick={() => preview(s.id)} aria-current={s.id === selected ? 'step' : undefined} className={`lbina-card is-${kind}`}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="sim-step-num num" aria-hidden="true">
                          {ltr(stageNo(s.id))}
                        </span>
                        <span className={`lbina-pill ${pill.cls}`}>
                          <Icon name={pill.icon} className="size-3.5" />
                          {pill.label}
                        </span>
                      </span>
                      <span className="display mt-3 block text-sm leading-6 font-bold text-ink">{isolateNumbers(stageText(s, locale).title)}</span>
                      {s.checkpoint && (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-ok">
                          <Icon name="shield" className="size-3.5" />
                          {t.safeStop}
                        </span>
                      )}
                      <span className="mt-auto block border-t border-line pt-2.5 text-xs">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-muted">{t.costOfStage}</span>
                          <strong className="text-sm text-ink">
                            <span className="num">{money(plan.costs[s.id - 1])}</span> {dt}
                          </strong>
                        </span>
                        <AmountWords amount={plan.costs[s.id - 1]} locale={locale} className="text-end text-[11px]" />
                        <span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted">
                          <span>
                            {t.cumulShort} <strong className="num text-ink-soft">{money(plan.cumul[s.id - 1])}</strong> {dt}
                          </span>
                          <span>{tpl(t.days, { n: ltr(String(s.days)) })}</span>
                        </span>
                        <AmountWords amount={plan.cumul[s.id - 1]} locale={locale} className="text-[11px]" />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        {/* ══ tous les intervenants: شكون يخدم معاك ══ */}
        <section id="intervenants" className="lbina-section scroll-mt-20">
          <p className="lbina-kicker">{t.whoEyebrow}</p>
          <h2 className="display mt-1 text-2xl font-extrabold text-brand-deep sm:text-3xl">{t.whoHeading}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-7 text-ink-soft">{t.whoLede}</p>
          <ul className={`mt-5 grid gap-3 sm:grid-cols-2 ${hasBanks ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
            {whoShown(LBINA_WHO).map((w) => {
              const ids = params.stages.filter((s) => s.who.includes(w)).map((s) => s.id)
              return (
                <li key={w}>
                  <Link href={to(LBINA_WHO_PATH[w])} className="lbina-who">
                    <span className="lbina-who-icon">
                      <Icon name={WHO_ICONS[w]} className="size-6" />
                    </span>
                    <span className="display mt-3 block text-base font-bold text-ink">{t.who[w].name}</span>
                    <span className="mt-1 block text-xs leading-6 text-ink-soft">{t.who[w].role}</span>
                    {ids.length > 0 && (
                      <span className="mt-2 block text-[11px] leading-5 text-muted">
                        {ids.length < LBINA_STAGES ? (
                          <>
                            {t.whoStages} <span className="tabular-nums">{isolateNumbers(stageList(ids))}</span>
                          </>
                        ) : (
                          tpl(t.whoAllStages, base)
                        )}
                      </span>
                    )}
                    <span className="mt-auto flex items-center gap-1.5 pt-3 text-xs font-bold text-gold">
                      {t.who[w].cta}
                      <Icon name="chevron" className="size-4 rtl:rotate-180" />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>

        {/* ══ باقات الانطلاق ══ */}
        <section id="starter-packs" className="lbina-section scroll-mt-20">
          <p className="lbina-kicker">{t.packsEyebrow}</p>
          <h2 className="display mt-1 text-2xl font-extrabold text-brand-deep sm:text-3xl">{t.packsTitle}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-7 text-ink-soft">{t.packsLede}</p>
          <ul className="mt-5 grid gap-4 lg:grid-cols-3">
            {params.packs.map((until, i) => {
              const pack = t.packs[i]
              const main = i === 1
              return (
                <li key={until} className={`lbina-pack ${main ? 'sim-dark is-main' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="lbina-brick num">{tpl(t.packRange, { no: ltr(stageNo(until)) })}</span>
                    <span className={`lbina-pill ${main ? 'lbina-pill-gold' : 'lbina-pill-ok'}`}>
                      <Icon name={PACK_ICONS[i] ?? 'shield'} className="size-3.5" />
                      {tpl(pack.tag)}
                    </span>
                  </div>
                  {main && <p className="mt-3 text-xs font-bold text-gold-light">{t.packAdvised}</p>}
                  <h3 className={`display text-lg leading-snug font-extrabold ${main ? 'mt-1 text-white' : 'mt-3 text-brand-deep'}`}>{isolateNumbers(pack.name)}</h3>
                  <p className={`mt-2 text-sm leading-7 ${main ? 'text-white/80' : 'text-ink-soft'}`}>{isolateNumbers(pack.desc)}</p>
                  <div className={`mt-4 mb-4 rounded-xl p-3 ${main ? 'sim-dark-box' : 'bg-surface-2'}`}>
                    <p className={`text-[11px] ${main ? 'text-white/70' : 'text-muted'}`}>{t.packPrice}</p>
                    <p className={`mt-0.5 text-2xl font-extrabold ${main ? 'text-gold-light' : 'text-ink'}`}>
                      <span className="num">{money(plan.cumul[until - 1])}</span> <span className="text-sm">{dt}</span>
                    </p>
                    <AmountWords amount={plan.cumul[until - 1]} locale={locale} />
                    <p className={`mt-1 text-[11px] font-semibold ${main ? 'text-white/75' : 'text-ink-soft'}`}>{taxLabel}</p>
                  </div>
                  <button type="button" onClick={() => preview(until)} className={`${main ? btnGold : btnGhost} mt-4 min-h-12 w-full gap-2 text-sm`}>
                    <Icon name="play" className="size-4" />
                    {pack.preview}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        {/* ══ الخاتمة ══ */}
        <section id="lbina-end" className="lbina-section pb-10 sm:pb-14">
          <div className="sim-dark rounded-2xl p-5 sm:p-8">
            <p className="display text-xl leading-9 font-extrabold text-gold-light sm:text-2xl">{t.endSlogan}</p>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-white/80">{t.endLine}</p>
            <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
              <CitizenLink citizenHref={startHref} visitorHref={signupHref} className={`${btnGold} min-h-12 gap-2`}>
                <Icon name="bricks" className="size-5" />
                {t.start}
              </CitizenLink>
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="lbina-btn-dark">
                <Icon name="chat" className="size-5" />
                {t.whatsapp}
              </a>
              <button type="button" onClick={() => window.print()} className="lbina-btn-dark">
                <Icon name="file" className="size-5" />
                {tpl(t.print, base)}
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
              <Link href={`${to('/simulateur')}?kind=construction`} className="inline-flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4">
                {t.calcLink}
              </Link>
              <Link href={to('/etapes')} className="inline-flex min-h-11 items-center text-sm font-semibold text-white underline underline-offset-4">
                {t.phasesLink}
              </Link>
            </div>
          </div>
          <p className="mt-4 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">
            <strong className="text-ink">{taxLabel}.</strong> {t.note}
          </p>
        </section>
      </div>
    </>
  )
}
